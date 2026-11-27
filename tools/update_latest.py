#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""从各应用的 GitHub Releases 独立同步 macOS 和 Windows x64 安装包。"""
import datetime
import json
import os
import plistlib
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

from content import APPS, OWNER

OUT = Path(__file__).resolve().parents[1] / "data" / "latest.json"
TOKEN = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")
VERSION = r"[0-9]+(?:\.[0-9]+)+"
WINDOWS_TAG = re.compile(rf"windows-v({VERSION})(?:-build\.([0-9]+))?", re.I)
LEGACY_BUILD_TAG = re.compile(rf"v({VERSION})\+([0-9]+)", re.I)
WINDOWS_BUILD_NOTE = re.compile(r"Windows\s*(?:构建(?:号)?|build)\s*([0-9]+)", re.I)
UNAVAILABLE = {"available": False}


def get(url, raw=False):
    req = urllib.request.Request(url, headers={
        "User-Agent": "gao-apps-updater",
        "Accept": "application/vnd.github.raw" if raw else "application/vnd.github+json",
    })
    if TOKEN and req.host == "api.github.com":
        req.add_header("Authorization", f"Bearer {TOKEN}")
    with urllib.request.urlopen(req, timeout=30) as response:
        data = response.read()
    return data if raw else json.loads(data)


def find_build(app, tag, version, body):
    repo = app["repo"]
    api = f"https://api.github.com/repos/{OWNER}/{repo}"
    if app.get("version_source") == "Info.plist":
        try:
            pl = plistlib.loads(get(f"{api}/contents/Info.plist?ref={tag}", raw=True))
            if str(pl.get("CFBundleShortVersionString")) == version and pl.get("CFBundleVersion"):
                return str(pl["CFBundleVersion"])
        except (OSError, ValueError, plistlib.InvalidFileException) as error:
            print(f"  ! {repo} Info.plist: {error}", file=sys.stderr)
    match = re.search(r"(?:build|构建)\s*(\d+)", body or "", re.I)
    if match:
        return match[1]
    try:
        readme = get(f"{api}/readme?ref={tag}", raw=True).decode("utf-8", "ignore")
        match = re.search(rf"{re.escape(version)}\s*[，,/（(]\s*(?:build|构建)\s*(\d+)", readme, re.I)
        if match:
            return match[1]
    except (OSError, ValueError) as error:
        print(f"  ! {repo} README: {error}", file=sys.stderr)
    return None


def stable(release):
    return release and release.get("published_at") and not release.get("draft") and not release.get("prerelease")


def uploaded_assets(release):
    return [a for a in release.get("assets", [])
            if a.get("state", "uploaded") == "uploaded" and a.get("browser_download_url")]


def mac_installer(repo, release):
    pattern = re.compile(rf"{re.escape(repo)}-([0-9]+(?:\.[0-9]+)*)\.(dmg|zip)", re.I)
    matches = [(match, asset) for asset in uploaded_assets(release)
               if (match := pattern.fullmatch(asset["name"]))]
    return min(matches, key=lambda item: item[0][2].lower() != "dmg", default=None)


def download(release, asset, version, build):
    checksum = next((a for a in uploaded_assets(release) if a["name"] == asset["name"] + ".sha256"), None)
    digest = re.fullmatch(r"sha256:([a-f0-9]{64})", asset.get("digest") or "", re.I)
    return {
        "available": True,
        "tag": release["tag_name"],
        "release_name": release.get("name"),
        "release_url": release["html_url"],
        "version": version,
        "build": build,
        "file": asset["name"],
        "format": asset["name"].rsplit(".", 1)[1].lower(),
        "url": asset["browser_download_url"],
        "size": asset["size"],
        "sha256": digest[1].lower() if digest else None,
        "sha256_url": checksum["browser_download_url"] if checksum else None,
        "published_at": release["published_at"],
    }


def windows_download(repo, release):
    tag = WINDOWS_TAG.fullmatch(release["tag_name"]) or LEGACY_BUILD_TAG.fullmatch(release["tag_name"])
    if not tag:
        return UNAVAILABLE
    version, build = tag.groups()
    prefix = re.escape(repo)
    patterns = (
        re.compile(rf"{prefix}-Windows-({VERSION})(?:-build([0-9]+))?-x64(?:\.msi|-Setup\.exe)", re.I),
        re.compile(rf"{prefix}-({VERSION})(?:\+([0-9]+))?-Windows-x64(?:\.msi|-Setup\.exe)", re.I),
    )
    for asset in uploaded_assets(release):
        match = next((match for pattern in patterns if (match := pattern.fullmatch(asset["name"]))), None)
        if not match or match[1] != version or (build and match[2] and int(match[2]) != int(build)):
            continue
        known_build = build or match[2]
        if not known_build:
            noted = WINDOWS_BUILD_NOTE.search(release.get("body") or "")
            known_build = noted[1] if noted else None
        result = download(release, asset, version, str(int(known_build)) if known_build else None)
        if result["sha256_url"]:
            return result
    return UNAVAILABLE


def is_windows_release(repo, release):
    tag = release["tag_name"]
    return WINDOWS_TAG.fullmatch(tag) or (
        LEGACY_BUILD_TAG.fullmatch(tag) and not mac_installer(repo, release)
    )


def version_key(version):
    return tuple(map(int, re.sub(r"(?:\.0+)+$", "", version).split(".")))


def select_windows(repo, history):
    candidates = (windows_download(repo, release) for release in history if stable(release))
    return max(
        (item for item in candidates if item["available"]),
        key=lambda item: (version_key(item["version"]), int(item["build"] or -1),
                          "-build." in item["tag"].lower(), item["published_at"]),
        default=UNAVAILABLE,
    )


def select_mac(app, latest, history, previous):
    repo = app["repo"]
    if not stable(latest) or is_windows_release(repo, latest):
        latest = max(
            (release for release in history if stable(release) and not is_windows_release(repo, release)
             and mac_installer(repo, release)),
            key=lambda release: (release.get("created_at") or "", release["published_at"]),
            default=None,
        )
    match = mac_installer(repo, latest) if latest else None
    if not match:
        return UNAVAILABLE
    name, asset = match
    version = name[1]
    if previous.get("tag") == latest["tag_name"] and previous.get("version") == version and previous.get("build"):
        build = previous["build"]
    else:
        build = find_build(app, latest["tag_name"], version, latest.get("body", ""))
    return download(latest, asset, version, build)


def releases(api):
    history = []
    page = 1
    while True:
        batch = get(f"{api}?per_page=100&page={page}")
        history.extend(batch)
        if len(batch) < 100:
            return history
        page += 1


def entry(app, previous):
    repo = app["repo"]
    api = f"https://api.github.com/repos/{OWNER}/{repo}/releases"
    # 前一版清单的应用记录本身就是 macOS 记录。
    previous_mac = previous.get("macos")
    if previous_mac is None and "available" in previous:
        previous_mac = {key: value for key, value in previous.items()
                        if key not in ("slug", "name", "repo", "releases_url")}
    macos = previous_mac or UNAVAILABLE
    windows = previous.get("windows", UNAVAILABLE)
    latest = None
    history = None
    try:
        latest = get(f"{api}/latest")
    except urllib.error.HTTPError as error:
        if error.code != 404:
            print(f"  ! {repo} latest: {error}", file=sys.stderr)
    except (OSError, ValueError) as error:
        print(f"  ! {repo} latest: {error}", file=sys.stderr)
    try:
        history = releases(api)
    except (OSError, ValueError) as error:
        print(f"  ! {repo} releases: {error}", file=sys.stderr)

    if stable(latest) and not is_windows_release(repo, latest):
        macos = select_mac(app, latest, [], macos)
    elif history is not None and (latest or not macos.get("available")):
        macos = select_mac(app, latest, history, macos)
    if history is not None:
        windows = select_windows(repo, history)

    return {
        "slug": app["slug"],
        "name": app["name"],
        "repo": f"{OWNER}/{repo}",
        "releases_url": f"https://github.com/{OWNER}/{repo}/releases",
        "macos": macos,
        "windows": windows,
    }


def main():
    old = json.loads(OUT.read_text(encoding="utf-8")) if OUT.is_file() else {}
    previous = {app["slug"]: app for app in old.get("apps", [])}
    apps = []
    for app in APPS:
        item = entry(app, previous.get(app["slug"], {}))
        print(item["name"], *(item[platform].get("file", "暂不可下载") for platform in ("macos", "windows")))
        apps.append(item)
    if old.get("apps") == apps:
        print("no change")
        return
    data = {
        "generated_at": datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
        "note": "由 tools/update_latest.py 自动生成；每个应用独立更新 macOS 和 Windows x64 正式安装包。",
        "apps": apps,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    temporary = OUT.with_suffix(".tmp")
    temporary.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temporary.replace(OUT)
    print("updated", OUT)


if __name__ == "__main__":
    main()
