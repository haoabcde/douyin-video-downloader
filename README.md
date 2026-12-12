# 抖音视频下载助手

下载当前正在看的抖音视频。按钮可以拖动并记住位置，点击后立即显示解析、下载或失败提示，临时故障会自动重试一次。

仓库已包含运行需要的完整 JavaScript、样式和图标。下载项目后，直接把 `extension` 文件夹加载到 Chrome 即可。

## 安装

1. 在本页点击 **Code → Download ZIP**，解压下载的文件。
2. 在 Chrome 地址栏输入 `chrome://extensions/`，开启右上角的「开发者模式」。
3. 点击「加载未打包的扩展程序」，选择项目中的 **`extension` 文件夹**，然后刷新抖音视频页面。

看到视频左侧的下载按钮后即可使用。加载本地扩展的步骤见 [Chrome 官方说明](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world)。

请保留加载时选中的 `extension` 文件夹。曾安装过商店原版或旧补丁版的用户，启用这个版本后，把旧版停用，避免多个入口同时工作。

## 怎么用

- **保存视频**，点击视频左侧的下载按钮。
- **调整按钮位置**，按住按钮拖动，刷新后会恢复位置。
- **下载其他视频**，切换视频后再点击，任务会绑定点击时的那条视频。
- **查看下载结果**，留意页面的状态提示，也可以打开 `chrome://downloads/` 查看。

通常文件保存在 **Chrome 下载目录 → `douyin_downloader`**。如果弹出「保存」窗口，需要确认保存，文件会放在该窗口里选定的位置。找不到文件时，在 Chrome 下载记录中点击文件夹图标定位。

## 更新与常见问题

- **更新项目**，解压新版后，在扩展管理页重新选择新的 `extension` 文件夹，再刷新抖音页面。如果直接更新原加载目录的文件，点击扩展卡片的重新加载按钮即可。
- **没有下载按钮**，确认扩展已启用并允许访问抖音，刷新页面，等待普通视频播放器加载完成。直播页面不显示这个入口。
- **点了以后提示失败**，根据提示检查网络或重新打开视频后再试。页面已经播放视频时，插件会优先复用播放器收到的同一条视频信息。
- **停在「已开始下载」**，检查是否有等待确认的保存窗口，再到 `chrome://downloads/` 查看进度。

## 源码与开发

当前独立项目版本为 **1.4.0**。修改 `extension/` 中的文件后，重新加载扩展并刷新视频页，就能验证修改。

```text
extension/
  manifest.json          扩展入口、站点与权限
  content.js             页面识别、视频定位和按钮初始化
  floating-button.js     拖动、位置记忆和单一下载入口
  download-flow.js       点击反馈、任务绑定、超时与重试
  fetcher.js             页面视频信息、缓存和解析请求
  background.js          请求参数、画质选择和文件命名
  download-worker.js     Chrome 下载任务、去重和完成反馈
  content.css            按钮与状态提示样式
  assets/                图标
  licenses/              第三方许可文本
verification/            独立浏览器中的验收脚本
build.py                 从本仓库打包安装 ZIP
```

### 打包

安装和运行直接使用 `extension/`。需要分发 ZIP 文件时，使用 Python 3.9 或以上版本运行下面的命令。

```sh
python3 build.py
```

Windows 可以使用 `py -3 build.py`。生成的文件为 `dist/douyin-video-downloader-1.4.0.zip`，解压后直接加载含有 `manifest.json` 的文件夹。打包只读取本仓库文件。

### 验证

开发测试需要 Node.js 20 或以上版本及 npm。第一次运行先安装测试依赖及 Chromium。

```sh
npm ci
npx playwright install chromium
npm test
```

测试覆盖扩展加载、拖动与位置记忆、连点去重、切换视频、解析失败、请求重试、页面数据复用和 Chrome 下载完成事件。自动化使用模拟抖音响应；在线抖音接口变化仍需在实际页面确认。

## 代码来源

原版「抖音视频下载助手」1.01 的安装包 JavaScript 已迁入 `extension/content.js` 和 `extension/background.js`，并接入这个项目的拖动、状态反馈和下载修复。迁入的打包代码已展开格式，方便查看与继续维护。

可取得的是扩展安装包里的 JavaScript，原作者打包前的工程及 Source Map 尚未取得。来源、原始文件校验和与第三方声明见 [NOTICE.md](NOTICE.md)。项目保留了上游随附许可声明；上游应用整体的再发布许可尚未查明。

旧补丁版的历史保存在 Git 标签 `patch-v1.3.2`。此项目与抖音及原扩展发布者无隶属关系。

## 许可证

本项目原创代码、文档、图标及原创修改采用 [MIT License](LICENSE)。上游应用代码与第三方库保留各自的来源及许可情况，具体范围见 [NOTICE.md](NOTICE.md)。安装 ZIP 中也附带这两份文件。
