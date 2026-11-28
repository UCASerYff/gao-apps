# 搞系列 · 介绍与下载站

搞研究、搞节奏、搞积蓄、搞词元、搞机灵、搞门户、搞文件、搞操作、搞佳肴和搞行程的应用介绍。各平台正式安装包发布后，网站显示下载和校验入口。

**网址：<https://ucaseryff.github.io/gao-apps/>**

| 页面 | 地址 | 应用仓库 |
| --- | --- | --- |
| 总览 | [/gao-apps/](https://ucaseryff.github.io/gao-apps/) | — |
| 搞研究 | [/yanjiu/](https://ucaseryff.github.io/gao-apps/yanjiu/) | [GaoYanJiu](https://github.com/UCASerYff/GaoYanJiu) |
| 搞节奏 | [/jiezou/](https://ucaseryff.github.io/gao-apps/jiezou/) | [GaoJieZou](https://github.com/UCASerYff/GaoJieZou) |
| 搞积蓄 | [/jixu/](https://ucaseryff.github.io/gao-apps/jixu/) | [GaoJiXu](https://github.com/UCASerYff/GaoJiXu) |
| 搞词元 | [/ciyuan/](https://ucaseryff.github.io/gao-apps/ciyuan/) | [GaoCiYuan](https://github.com/UCASerYff/GaoCiYuan) |
| 搞机灵 | [/jiling/](https://ucaseryff.github.io/gao-apps/jiling/) | [GaoJiLing](https://github.com/UCASerYff/GaoJiLing) |
| 搞门户 | [/menhu/](https://ucaseryff.github.io/gao-apps/menhu/) | [GaoMenHu](https://github.com/UCASerYff/GaoMenHu) |
| 搞文件 | [/wenjian/](https://ucaseryff.github.io/gao-apps/wenjian/) | [GaoWenJian](https://github.com/UCASerYff/GaoWenJian) |
| 搞操作 | [/caozuo/](https://ucaseryff.github.io/gao-apps/caozuo/) | [GaoCaoZuo](https://github.com/UCASerYff/GaoCaoZuo) |
| 搞佳肴 | [/jiayao/](https://ucaseryff.github.io/gao-apps/jiayao/) | [GaoJiaYao](https://github.com/UCASerYff/GaoJiaYao) |
| 搞行程 | [/xingcheng/](https://ucaseryff.github.io/gao-apps/xingcheng/) | [GaoXingCheng](https://github.com/UCASerYff/GaoXingCheng) |

## 下载链接如何保持最新

每个应用在自己的 GitHub 仓库发版。本站收录 Release 中的正式安装包链接。

1. `tools/update_latest.py` 将每个平台的安装包、发行版本、构建号和 SHA-256 信息写入 `data/latest.json`。macOS 沿用各仓库 `releases/latest`，匹配 `<仓库名>-<版本>.dmg` 或 `.zip`，优先选择 DMG。如果该仓库的 Latest 指向 Windows，则从正式历史发行中选择最近的 macOS 安装包。
2. Windows x64 从各仓库的正式 Release 历史中独立选择。新发行使用 `windows-v<版本>-build.<号>`，发版时设置 `make_latest=false`，保留 macOS 的 GitHub Latest 状态。Windows 按版本各段及构建号逐项比较数字。上传安装包和同名 `.sha256` 后，网页才能收录该构建。
3. Windows 收录 `<仓库名>-Windows-<版本>-build<号>-x64.msi`、`<仓库名>-<版本>+<号>-Windows-x64.msi`，以及这两种命名对应的 `-x64-Setup.exe`。旧式 `windows-v<版本>` 和 `v<版本>+<号>` 标签仍可识别，旧式安装包可以省略文件名中的构建号。
4. `tools/build_site.py` 根据 `tools/content.py`、`tools/i18n.py` 和 `data/latest.json` 生成首页和各应用页。关闭 JavaScript 时，页面仍提供两个平台的下载入口。
5. `.github/workflows/update-latest.yml` 每小时、每次推送 `main` 或手动触发时运行。生成文件有变化并成功推送时，工作流使用内置令牌请求一次 GitHub Pages 构建。Pages 继续从 `main` 根目录部署。
6. `assets/site.js` 在打开页面时重新读取网站清单，并查询各应用仓库，按平台刷新。某个平台查询失败时，该平台保留已有链接。

## 语言

默认中文。每一页导航右侧都有「中文 / EN」。切换后整页界面和正文一起换语言，选择记在 `localStorage`（键 `gao-lang`），地址栏也会带上 `?lang=zh` 或 `?lang=en`，方便把当前语言分享出去。`document.documentElement.lang` 会设成 `zh-CN` 或 `en`。

英文是现有中文的对照翻译，产品名保留中文。中文事实在 `tools/content.py`，界面句子和英文译文在 `tools/i18n.py`。

语言开关是一组单选按钮，可以用 Tab 聚焦，再用左右或上下方向键切换。

## 版本号

macOS 显示发行版本，例如 V4.14。Windows 也显示已知的构建号，例如首页的 V4.14+4。历史 Windows 发行缺少可确认的构建号时只显示发行版本。

可以下载同名 `.sha256` 文件并复制校验命令。macOS 使用 `shasum -a 256 -c`，Windows 使用 PowerShell 的 `Get-FileHash`。

## 维护约定

- 不要把安装包、证书、私钥或应用源码放进本仓库。
- `tools/content.py` 的介绍文字都摘自各应用 README 和正式发布说明，修改前先回原仓库核对，并在 `tools/i18n.py` 里改对应英文。
- 改完文案后运行 `python3 tools/build_site.py`。脚本会检查中英文本、各平台下载链接和校验信息。
