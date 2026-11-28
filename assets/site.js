/* 搞系列
 * 语言切换、校验值复制，以及各应用自己仓库的最新安装包。
 * 1. 页面里已经写好的链接来自 data/latest.json；
 * 2. 再读一次最新的 data/latest.json；
 * 3. 向各应用仓库独立查询 macOS Release 和 Windows x64 构建。
 * 任一平台的刷新失败时保留该平台已有的结果。 */
(function () {
  "use strict";

  var UI = {};
  try { UI = JSON.parse(document.getElementById("gao-ui").textContent); } catch (err) {}

  function lang() {
    return document.documentElement.lang.indexOf("en") === 0 ? "en" : "zh";
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function bi(pair) {
    if (!pair) return "";
    if (pair.zh === pair.en) return esc(pair.zh);
    return '<span class="t-zh" lang="zh-CN">' + esc(pair.zh) + "</span>"
      + '<span class="t-en" lang="en">' + esc(pair.en) + "</span>";
  }

  function fillText(pair, map) {
    function one(s) {
      return String(s).replace(/\{(\w+)\}/g, function (_, k) {
        return map[k] != null ? String(map[k]) : "";
      });
    }
    return bi({ zh: one(pair.zh), en: one(pair.en) });
  }

  function applyChrome() {
    var l = lang();
    document.querySelectorAll("[data-aria-zh]").forEach(function (el) {
      el.setAttribute("aria-label", el.getAttribute(l === "en" ? "data-aria-en" : "data-aria-zh") || "");
    });
    document.querySelectorAll("[data-set-lang]").forEach(function (btn) {
      var on = btn.getAttribute("data-set-lang") === l;
      btn.setAttribute("aria-checked", on ? "true" : "false");
      btn.tabIndex = on ? 0 : -1;
    });
    var metaEl = document.getElementById("gao-meta");
    if (!metaEl) return;
    try {
      var meta = JSON.parse(metaEl.textContent);
      document.title = meta.title[l];
      var desc = document.querySelector('meta[name="description"]');
      if (desc) desc.setAttribute("content", meta.description[l]);
      var ogt = document.querySelector('meta[property="og:title"]');
      if (ogt) ogt.setAttribute("content", meta.title[l]);
      var ogd = document.querySelector('meta[property="og:description"]');
      if (ogd) ogd.setAttribute("content", meta.description[l]);
    } catch (err) {}
  }

  function setLang(next) {
    var l = next === "en" ? "en" : "zh";
    try { localStorage.setItem("gao-lang", l); } catch (err) {}
    document.documentElement.lang = l === "en" ? "en" : "zh-CN";
    try {
      var url = new URL(location.href);
      url.searchParams.set("lang", l);
      history.replaceState(null, "", url.pathname + url.search + url.hash);
    } catch (err) {}
    applyChrome();
  }

  document.querySelectorAll(".lang").forEach(function (group) {
    var buttons = function () { return [].slice.call(group.querySelectorAll("[data-set-lang]")); };
    group.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-set-lang]");
      if (!btn || !group.contains(btn)) return;
      setLang(btn.getAttribute("data-set-lang"));
    });
    group.addEventListener("keydown", function (e) {
      var btns = buttons();
      if (!btns.length) return;
      var i = btns.indexOf(document.activeElement);
      if (i < 0) i = 0;
      var next = null;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (i + 1) % btns.length;
      else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = (i - 1 + btns.length) % btns.length;
      else if (e.key === "Home") next = 0;
      else if (e.key === "End") next = btns.length - 1;
      else return;
      e.preventDefault();
      setLang(btns[next].getAttribute("data-set-lang"));
      btns[next].focus();
    });
  });

  applyChrome();

  var currentLink = document.querySelector(".nav-apps a[aria-current]");
  if (currentLink && currentLink.parentElement) {
    var scroller = currentLink.parentElement;
    var left = currentLink.offsetLeft - (scroller.clientWidth - currentLink.offsetWidth) / 2;
    scroller.scrollLeft = Math.max(0, left);
  }

  var live = document.getElementById("copy-status");
  var copyTimer = 0;
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy") ? resolve() : reject(new Error("copy"));
      } catch (err) {
        reject(err);
      }
      ta.remove();
    });
  }
  document.addEventListener("click", function (e) {
    var btn = e.target.closest(".copy");
    if (!btn) return;
    var value = btn.getAttribute("data-copy");
    if (!value) return;
    copyText(value).then(function () {
      document.querySelectorAll(".copy.is-done").forEach(function (el) { el.classList.remove("is-done"); });
      btn.classList.add("is-done");
      if (live && UI.copied) live.textContent = UI.copied[lang()];
      clearTimeout(copyTimer);
      copyTimer = setTimeout(function () { btn.classList.remove("is-done"); }, 1600);
    }, function () {
      if (live && UI.copy_fail) live.textContent = UI.copy_fail[lang()];
    });
  });

  var onpage = document.querySelectorAll(".onpage a[href^='#']");
  if (onpage.length && "IntersectionObserver" in window) {
    var byId = {};
    onpage.forEach(function (a) { byId[a.getAttribute("href").slice(1)] = a; });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        onpage.forEach(function (a) { a.removeAttribute("aria-current"); });
        var link = byId[entry.target.id];
        if (link) link.setAttribute("aria-current", "true");
      });
    }, { rootMargin: "-20% 0px -60% 0px", threshold: 0.01 });
    Object.keys(byId).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) io.observe(el);
    });
  }

  var root = document.documentElement.getAttribute("data-root") || "./";
  var slugs = {};
  document.querySelectorAll("[data-app]").forEach(function (el) {
    slugs[el.getAttribute("data-app")] = el.getAttribute("data-repo");
  });
  if (!Object.keys(slugs).length || !UI.download) return;

  var ICON = '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 3v10m0 0l-4-4m4 4l4-4M4 16h12" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function size(n) { return (n / 1e6).toFixed(1) + " MB"; }
  function day(iso) {
    try {
      return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit"
      }).format(new Date(iso));
    } catch (err) { return String(iso).slice(0, 10); }
  }
  function compare(a, b, platform) {
    var x = a.version.split("."), y = b.version.split(".");
    for (var i = 0; i < Math.max(x.length, y.length); i++) {
      var p = parseInt(x[i] || 0, 10), q = parseInt(y[i] || 0, 10);
      if (p !== q) return p - q;
    }
    return platform === "windows" ? Number(a.build || -1) - Number(b.build || -1) : 0;
  }

  function groupHex(value) {
    return esc(value).replace(/([0-9a-f]{8})/gi, "$1<wbr>");
  }

  function copyBtn(value, label) {
    return '<button type="button" class="copy" data-copy="' + esc(value) + '">'
      + '<span class="copy-idle">' + bi(label) + "</span>"
      + '<span class="copy-done">' + bi(UI.copied) + "</span></button>";
  }

  function shaInner(d, platform) {
    if (!d.sha256 && !d.sha256_url) return "";
    var actions = d.sha256 ? copyBtn(d.sha256, UI.copy_sha) : "";
    if (d.sha256_url && d.file) {
      var command = platform === "windows"
        ? "Get-FileHash -Algorithm SHA256 -LiteralPath '.\\" + d.file + "'"
        : "shasum -a 256 -c " + d.file + ".sha256";
      actions += copyBtn(command, UI.copy_cmd);
    }
    return '<p class="sha-file">' + esc(d.file) + "</p>"
      + (d.sha256 ? '<p class="sha-hex"><span class="sha-k">SHA-256</span> ' + groupHex(d.sha256) + "</p>" : "")
      + '<div class="sha-actions">' + actions + "</div>";
  }

  var current = {};
  document.querySelectorAll("[data-version][data-dl], [data-version][data-ver]").forEach(function (el) {
    var key = el.getAttribute("data-dl") || el.getAttribute("data-ver");
    current[key] = { version: el.getAttribute("data-version"), build: el.getAttribute("data-build") };
  });

  function render(slug, platform, d, fromManifest) {
    if (!d || !d.available) return;
    var key = slug + ":" + platform;
    var previous = current[key];
    if (previous) {
      var order = compare(d, previous, platform);
      if (order < 0 || (order === 0 && !fromManifest)) return;
    }
    current[key] = d;
    var label = bi(UI[platform]);
    var releaseListUrl = "https://github.com/UCASerYff/" + slugs[slug] + "/releases";
    document.querySelectorAll('[data-dl="' + key + '"]').forEach(function (el) {
      var slot = el.querySelector(".dl-slot");
      if (!slot) return;
      var links = '<a href="' + esc(d.release_url) + '">' + bi(UI.release_notes) + "</a>"
        + (d.sha256_url ? ' · <a href="' + esc(d.sha256_url) + '">' + bi(UI.sha_file) + "</a>" : "")
        + ' · <a href="' + esc(releaseListUrl) + '">' + bi(UI.all_versions) + "</a>";
      var build = platform === "windows" && d.build ? " · " + fillText(UI.windows_build, { build: d.build }) : "";
      slot.innerHTML = '<a class="dl-btn" href="' + esc(d.url) + '" download>' + ICON
        + "<span>" + bi(UI.download) + " " + label + ' <span class="v">V' + esc(d.version) + "</span></span></a>"
        + '<span class="dl-meta"><b>' + esc(d.file) + "</b><span>"
        + fillText(UI.meta_line, { size: size(d.size), date: day(d.published_at) }) + build
        + "</span><span>" + links + "</span></span>";
    });
    document.querySelectorAll('[data-ver="' + key + '"]').forEach(function (el) {
      var build = platform === "windows" && d.build ? "+" + esc(d.build) : "";
      el.innerHTML = label + " V" + esc(d.version) + build;
      el.classList.remove("off");
    });
    document.querySelectorAll('[data-sha="' + key + '"]').forEach(function (el) {
      el.innerHTML = shaInner(d, platform);
    });
    document.querySelectorAll('[data-notes-for="' + slug + '"]').forEach(function (el) {
      if ((el.getAttribute("data-notes-platform") || "macos") !== platform) return;
      var fresh = el.querySelector(".notes-fresh");
      var stale = el.querySelector(".notes-stale");
      if (!fresh || !stale) return;
      var mismatch = d.version !== el.getAttribute("data-notes-version");
      fresh.hidden = mismatch;
      stale.hidden = !mismatch;
      if (mismatch && UI.stale) {
        var linkZh = '<a href="' + esc(d.release_url) + '">' + esc(UI.release_notes.zh) + "</a>";
        var linkEn = '<a href="' + esc(d.release_url) + '">' + esc(UI.release_notes.en) + "</a>";
        function put(template, link) {
          return String(template).replace("{version}", esc(d.version)).replace("{link}", link);
        }
        stale.innerHTML = '<span class="t-zh" lang="zh-CN">' + put(UI.stale.zh, linkZh) + "</span>"
          + '<span class="t-en" lang="en">' + put(UI.stale.en, linkEn) + "</span>";
      }
    });
  }

  function fromJson() {
    return fetch(root + "data/latest.json", { cache: "no-cache" }).then(function (r) { return r.json(); }).then(function (j) {
      (j.apps || []).forEach(function (a) {
        if (!(a.slug in slugs)) return;
        render(a.slug, "macos", a.macos, true);
        render(a.slug, "windows", a.windows, true);
      });
    }).catch(function () {});
  }

  function fromApi(slug, suffix) {
    var repo = slugs[slug];
    var key = "gao-release-" + repo + suffix;
    try {
      var c = JSON.parse(sessionStorage.getItem(key) || "null");
      if (c && Date.now() - c.t < 15 * 60 * 1000) return Promise.resolve(c.r);
    } catch (err) {}
    return fetch("https://api.github.com/repos/UCASerYff/" + repo + "/releases" + suffix, {
      headers: { Accept: "application/vnd.github+json" }
    }).then(function (r) {
      if (!r.ok) throw r.status;
      return r.json();
    }).then(function (rel) {
      try { sessionStorage.setItem(key, JSON.stringify({ t: Date.now(), r: rel })); } catch (err) {}
      return rel;
    });
  }

  function getHistory(slug, page) {
    return fromApi(slug, "?per_page=100&page=" + page).then(function (batch) {
      return batch.length < 100 ? batch : getHistory(slug, page + 1).then(function (rest) { return batch.concat(rest); });
    });
  }

  var version = "([0-9]+(?:\\.[0-9]+)+)";
  var windowsTag = new RegExp("^windows-v" + version + "(?:-build\\.([0-9]+))?$", "i");
  var legacyTag = new RegExp("^v" + version + "\\+([0-9]+)$", "i");

  function stable(release) {
    return release && release.published_at && !release.draft && !release.prerelease;
  }

  function uploaded(release) {
    return (release.assets || []).filter(function (a) {
      return (!a.state || a.state === "uploaded") && a.browser_download_url;
    });
  }

  function macInstaller(repo, release) {
    var pattern = new RegExp("^" + repo + "-([0-9]+(?:\\.[0-9]+)*)\\.(dmg|zip)$", "i");
    var assets = uploaded(release).filter(function (a) { return pattern.test(a.name); });
    var asset = assets.find(function (a) { return /\.dmg$/i.test(a.name); }) || assets[0];
    return asset ? download(release, asset, asset.name.match(pattern)[1], null) : null;
  }

  function download(release, asset, marketing, build) {
    var sha = uploaded(release).find(function (a) { return a.name === asset.name + ".sha256"; });
    var digest = /^sha256:([a-f0-9]{64})$/i.exec(asset.digest || "");
    return {
      available: true, tag: release.tag_name, version: marketing, build: build,
      file: asset.name, url: asset.browser_download_url, size: asset.size,
      published_at: release.published_at, release_url: release.html_url,
      sha256: digest ? digest[1].toLowerCase() : null,
      sha256_url: sha ? sha.browser_download_url : null
    };
  }

  function isWindowsRelease(repo, release) {
    return windowsTag.test(release.tag_name) || (legacyTag.test(release.tag_name) && !macInstaller(repo, release));
  }

  function windowsInstaller(repo, release) {
    var tag = windowsTag.exec(release.tag_name) || legacyTag.exec(release.tag_name);
    if (!tag) return null;
    var suffix = "-x64(?:\\.msi|-Setup\\.exe)$";
    var leading = new RegExp("^" + repo + "-Windows-" + version + "(?:-build([0-9]+))?" + suffix, "i");
    var trailing = new RegExp("^" + repo + "-" + version + "(?:\\+([0-9]+))?-Windows" + suffix, "i");
    var assets = uploaded(release);
    for (var i = 0; i < assets.length; i++) {
      var asset = assets[i];
      var match = leading.exec(asset.name) || trailing.exec(asset.name);
      if (!match || match[1] !== tag[1] || (tag[2] && match[2] && Number(match[2]) !== Number(tag[2]))) continue;
      var note = /Windows\s*(?:构建(?:号)?|build)\s*([0-9]+)/i.exec(release.body || "");
      var build = tag[2] || match[2] || (note && note[1]);
      var candidate = download(release, asset, tag[1], build ? String(Number(build)) : null);
      if (candidate.sha256_url) return candidate;
    }
    return null;
  }

  function refresh(slug) {
    var repo = slugs[slug];
    var history = getHistory(slug, 1).catch(function () { return []; });
    history.then(function (releases) {
      var candidates = releases.filter(stable).map(function (release) {
        return windowsInstaller(repo, release);
      }).filter(Boolean);
      candidates.sort(function (a, b) {
        return compare(b, a, "windows")
          || Number(/-build\./i.test(b.tag)) - Number(/-build\./i.test(a.tag))
          || b.published_at.localeCompare(a.published_at);
      });
      render(slug, "windows", candidates[0], false);
    }).catch(function () {});
    fromApi(slug, "/latest").catch(function () { return null; }).then(function (release) {
      if (stable(release) && !isWindowsRelease(repo, release)) {
        render(slug, "macos", macInstaller(repo, release), false);
        return;
      }
      if (!release && current[slug + ":macos"]) return;
      return history.then(function (releases) {
        var mac = releases.filter(stable).filter(function (item) {
          return !isWindowsRelease(repo, item) && macInstaller(repo, item);
        }).sort(function (a, b) {
          return (b.created_at || "").localeCompare(a.created_at || "") || b.published_at.localeCompare(a.published_at);
        })[0];
        if (mac) render(slug, "macos", macInstaller(repo, mac), false);
      });
    }).catch(function () {});
  }

  fromJson().then(function () { Object.keys(slugs).forEach(refresh); });
})();
