"""Regression checks for selecting the two platforms independently."""
import unittest
from unittest.mock import patch

import update_latest as updater


APP = {"repo": "GaoJieZou", "slug": "jiezou", "name": "搞节奏"}


def release(tag, filename, *, checksum=True, **fields):
    url = f"https://github.com/UCASerYff/{APP['repo']}/releases"
    files = [filename, filename + ".sha256"] if checksum else [filename]
    return {
        "tag_name": tag,
        "created_at": "2026-11-27T00:00:00Z",
        "published_at": "2026-11-27T00:00:00Z",
        "html_url": f"{url}/tag/{tag}",
        "assets": [{"name": item, "size": 900, "state": "uploaded",
                    "browser_download_url": f"{url}/download/{tag}/{item.replace('+', '%2B')}"}
                   for item in files],
        **fields,
    }


class DownloadsTest(unittest.TestCase):
    def test_windows_builds_compare_numerically_with_both_installer_names(self):
        build_9 = release("windows-v4.12-build.9", "GaoJieZou-Windows-4.12-build9-x64-Setup.exe")
        build_10 = release("windows-v4.12-build.10", "GaoJieZou-4.12+10-Windows-x64.msi")
        interim = release("windows-v4.12-build.11", "GaoJieZou-4.12+11-Windows-x64.msi", checksum=False)
        mismatch = release("windows-v4.12-build.12", "GaoJieZou-4.12+11-Windows-x64.msi")
        prerelease = release("windows-v4.13-build.1", "GaoJieZou-4.13+1-Windows-x64.msi", prerelease=True)
        arm64 = release("windows-v4.13-build.2", "GaoJieZou-4.13+2-Windows-arm64.msi")
        draft = release("windows-v4.13-build.3", "GaoJieZou-4.13+3-Windows-x64.msi", draft=True)
        picked = updater.select_windows(APP["repo"], [build_9, build_10, interim, mismatch, prerelease, arm64, draft])
        self.assertEqual(picked["build"], "10")
        self.assertTrue(picked["url"].endswith("4.12%2B10-Windows-x64.msi"))
        self.assertEqual(picked["sha256_url"], picked["url"] + ".sha256")

    def test_windows_older_tags_and_versions(self):
        short = release("windows-v4.12", "GaoJieZou-4.12-Windows-x64.msi")
        legacy = release("v4.12+4", "GaoJieZou-4.12+4-Windows-x64.msi")
        self.assertIsNone(updater.select_windows(APP["repo"], [short])["build"])
        self.assertEqual(updater.select_windows(APP["repo"], [short, legacy])["tag"], "v4.12+4")
        higher = release("windows-v4.13-build.1", "GaoJieZou-4.13+1-Windows-x64.msi")
        self.assertEqual(updater.select_windows(APP["repo"], [legacy, higher])["tag"], higher["tag_name"])

    def test_macos_latest_is_authoritative_and_falls_back_when_it_is_windows(self):
        macos = release("v4.12", "GaoJieZou-4.12.zip", body="build 13")
        macos["assets"].extend(release("v4.12", "GaoJieZou-4.12.dmg")["assets"])
        after = release("v4.13", "GaoJieZou-4.13-source.zip", body="build 14")
        windows = release("windows-v4.12-build.10", "GaoJieZou-4.12+10-Windows-x64.msi")
        history = [windows, after, macos]
        for latest in (macos, windows):
            with self.subTest(latest=latest["tag_name"]):
                picked = updater.select_mac(APP, latest, history, {})
                self.assertEqual(picked["file"], "GaoJieZou-4.12.dmg")
                self.assertEqual(picked["build"], "13")

    def test_history_failure_preserves_existing_windows_download(self):
        macos = release("v4.12", "GaoJieZou-4.12.zip", body="build 13")
        windows = release("windows-v4.12-build.10", "GaoJieZou-4.12+10-Windows-x64.msi")
        cached = updater.select_windows(APP["repo"], [windows])
        with patch.object(updater, "get", side_effect=[macos, TimeoutError("fixture timeout")]):
            item = updater.entry(APP, {"windows": cached})
        self.assertEqual(item["macos"]["tag"], "v4.12")
        self.assertEqual(item["windows"], cached)


if __name__ == "__main__":
    unittest.main()
