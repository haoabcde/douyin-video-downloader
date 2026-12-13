# 代码来源与许可记录

## MIT 许可的范围

本项目原创的代码、文档和图标，以及对上游代码的原创修改，采用根目录 [LICENSE](LICENSE) 中的 MIT 许可，版权归 haoabcde 所有。

这包括 `floating-button.js`、`download-flow.js`、`download-worker.js`、`fetcher.js`、自制图标、打包与验收脚本，以及在上游文件中的原创修改。上游文件的格式化不改变其版权归属。

MIT 授权仅适用于本项目有权授权的部分，不覆盖下列上游应用代码及第三方库，也不代表已取得这些代码的再许可授权。它们的来源、已有许可及未确认事项继续按下文记录。

## 上游扩展

- 名称为「抖音视频下载助手」，发布者为 sailei。
- 商店版本为 1.01，本地 Chrome 显示为 1.1，安装目录为 `1.1_0`。
- [原版商店页面](https://chromewebstore.google.com/detail/nkffbmomkmgaoogcenpadgmclfnjjfbk)。
- `extension/content.js` 包含原包页面识别与运行时支持代码，并接入本项目的页面入口。
- `extension/background.js` 包含原包画质选择、命名与运行时支持代码，并接入本项目的下载任务处理。1.4.1 移除了原包的后台开页和请求参数采集。
- 复制来源为此前本机安装包的备份。源文件是打包后的 JavaScript，安装包没有 Source Map。格式化只用于提高可读性。

原始输入文件的 SHA-256 如下，供核对迁移来源。

```text
content.js     9afcfa921f2397566811c915f68c2009fd1ff0e61cd28f72d6ca9b9a0df0f9c0
background.js  20312aa3fd8e37030554a02a6bde65f93cd4eb4f8bf8ce9a0a93c127060dfce6
```

原包只附带运行时库的许可片段，未发现上游应用整体的开源许可声明。本项目保留这些声明，整体再发布许可尚未确认。下列库的许可仅适用于对应库。

## 随包运行时库

- `regenerator-runtime`，原包声明 Copyright (c) 2014-present, Facebook, Inc.，MIT。保留了 `extension/content.js.LICENSE.txt` 与 `extension/background.js.LICENSE.txt`，并补入完整 [MIT 许可](extension/licenses/regenerator-runtime-MIT.txt)。[库来源](https://github.com/facebook/regenerator)。
- 原包中的浏览器 API 包装器与 Mozilla `webextension-polyfill` 对应，随迁入代码保留。许可为 [MPL 2.0](extension/licenses/webextension-polyfill-MPL-2.0.txt)，源代码及声明参见 [库仓库](https://github.com/mozilla/webextension-polyfill)。

## 本项目修改

拖动按钮、位置记忆、点击即时反馈、下载重试、任务去重、页面数据复用、完成状态处理和验收脚本为本项目的修改与新增部分。项目使用独立绘制的图标。
