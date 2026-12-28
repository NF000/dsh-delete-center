# dsh-delete-center

[English](README.md) | **简体中文**

[![CI](https://github.com/NF000/dsh-delete-center/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/NF000/dsh-delete-center/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![DSH](https://img.shields.io/badge/DSH-0.3.x%20%7C%200.4.x-4f6ef7)](package.json)
[![Node](https://img.shields.io/badge/Node-%3E%3D20-339933)](package.json)
[![npm](https://img.shields.io/npm/v/dsh-delete-center.svg)](https://www.npmjs.com/package/dsh-delete-center)

![dsh-delete-center 图标](icon.svg)

**在用户确认后，永久删除 DeepSeek Harness 的会话和工作区。**

`dsh-delete-center` 是 DeepSeek Harness（DSH）的一个本地插件。DSH 有意让删除工作区保持非破坏性，会话则提供归档而不是删除；本插件补上这两个操作的用户确认式删除入口，并且不把删除暴露给智能体。

## 功能亮点

- **会话删除**：会话行的右键菜单和 `…` 菜单中都有 `永久删除会话…`，位于菜单最下面，排在自带的 **归档** 之后。
- **工作区级联**：`永久删除工作区及会话…` 会删除该工作区当前列出的每个会话，然后移除工作区登记。
- **先确认再执行**：使用 DSH 主题样式的确认框；只有按最后的确认按钮才会执行，失败原因会留在对话框里。
- **本地、仅用户操作**：没有模型可见工具，没有远程写路径，不采集遥测。
- **范围明确**：删除一个会话不会级联到它的分支或子会话；工作区文件夹和项目文件始终保留。

> [!WARNING]
> 删除是永久操作，没有回收站，也无法撤销。

## 界面截图

![会话右键菜单中的永久删除入口](docs/screenshots/session-menu.png)

![永久删除会话确认框](docs/screenshots/session-dialog.png)

## 安装

需要 DSH `^0.3.0-rc.2 || ^0.4.0-rc.1` 和 Node.js `>= 20`。

从 npm 安装：

```sh
dsh plugin --profile desktop add dsh-delete-center
```

如果 `desktop` 不是你的 profile 名，换成实际名称即可（例如浏览器版用 `web`）。

或者从源码目录安装：

```sh
git clone https://github.com/NF000/dsh-delete-center.git
dsh plugin --profile desktop add ./dsh-delete-center
```

或者指向已有的本地目录：

```sh
dsh plugin --profile desktop add D:\path\to\dsh-delete-center
```

重启 DSH，打开 **Plugins** 页；如果还没来得及启用，请启用 **工作区与会话删除**。

## 使用方式

1. 在侧栏右键会话行（或打开该行的 `…` 菜单），选择 **永久删除会话…**。
2. 要删除工作区及其当前会话清单，打开工作区行的菜单，选择 **永久删除工作区及会话…**。
3. 查看确认框，再按最后的确认删除按钮。

菜单文字和确认框都支持英文和简体中文。DSH 会隐藏空白会话行的右键和 `…` 菜单，所以那里没有本插件的会话删除入口。

## 删除什么

### 会话

1. 停止并归档该会话，包括正在运行的回合和活动提供者报告的工作。
2. 短暂等待运行中的智能体空闲。
3. 删除该会话目录下所有已提交的 JSONL 版本文件（`session.jsonl`、`session.vN.jsonl` 及对应的 `.zstd` 文件）。
4. 从所有工作区的会话清单中移除该会话。
5. 保留归档标记，让侧栏立即隐藏该行；日志删除后这个标记是无害的。

### 工作区

1. 对该工作区当前列出的每个会话执行上面的会话删除流程。
2. 移除工作区登记。

## 保留什么

- 工作区文件夹和全部项目文件。
- 不在该工作区当前会话清单里的会话。
- 被删除会话的分支和子会话。
- 图片附件：附件库按内容寻址并在会话之间共享。
- 会话目录里不属于已提交日志版本的文件；只有目录变空时才会被移除。

如果只想移除工作区登记、保留会话，请使用 DSH 自带的 **删除工作区**。

## 实现方式

Host 半侧是一个 Cordis 插件，注入 DSH 自带的 `webServer`、`workspaceController`、`workspaceRegistry`、`sessionPersistence` 和可选的 `agents` 服务。它在 `/delete-center` 下注册两个路由，让它们共用一条串行队列，并在删除任何文件之前校验会话日志路径确实属于该会话 id 对应的编码目录。

Client 半侧注册：

- 两个 `contextMenus` 贡献（`session` 和 `workspace` 目标）；会话项使用菜单的 `afterContent` 底部区域，order 为 1000，排在 order 为 600 的自带“归档”之后；
- 一个 `contextMenu.icon` 垃圾桶图标；
- 一个使用 DSH 主题变量和 locale 的 `shell.overlay` 确认框。

没有修改 DSH 源码；插件直接使用 Host 服务和 Client slot。

## 路由

| 方法 | 路由 | 请求体 | 作用 |
| --- | --- | --- | --- |
| `POST` | `/delete-center/session` | `{ "sessionId": "<id>" }` | 永久删除一个会话 |
| `POST` | `/delete-center/workspace` | `{ "workspaceId": "<id>" }` | 删除该工作区列出的会话，然后移除工作区登记 |

两个路由都只接受回环、同源 POST 请求，要求 `content-type: application/json` 和 `x-dsh-delete-center: 1` 请求头，且不暴露给智能体。

## 环境要求与限制

- **DSH：** `^0.3.0-rc.2 || ^0.4.0-rc.1`。已在 Windows 上的 DSH `0.3.0-rc.2` 和 `0.4.0-rc.1` 验证。
- **存储：** JSONL 会话存储（DSH 默认，也是本插件能安全识别目录布局的唯一后端）。其他后端的会话会以 `unsupported-storage` 拒绝。
- **仅本机页面：** 写路由拒绝非回环 Host、非 POST、跨站请求、非 JSON 请求体和缺少专用请求头的请求。
- **运行中的会话：** DSH `0.3.0-rc.2` 没有按会话释放 Agent 的公开接口。运行中的会话会立即被停止、归档、从工作区会话清单中移除并删除日志，但当前宿主进程仍保留该 Agent 的内存状态，直到重启 DSH 才会彻底清除。归档写入成功后侧栏立即隐藏该行；要完全清除内存状态请重启 DSH。
- **工作区删除不是原子操作：** 某个成员删除失败时，前面已经删除的会话不会回滚，工作区登记会保留，确认框会说明已经删除了多少个会话。
- **不暴露给智能体：** 包内没有注册模型可见的工具，删除始终是用户操作。
- **没有回收站：** 确认即永久删除。

## 开发

```sh
npm run verify
```

测试覆盖编码路径校验、JSONL 日志删除、失败时的归档恢复、工作区级联删除、回环请求守卫，以及 Client 的 slot / 菜单接线。运行时只依赖 Node.js 内置模块和宿主提供的 React。

## 验证

已执行的检查和尚未验证的项目见 [验证记录](docs/VERIFICATION.md)。

## 贡献

欢迎提交 issue 和 pull request。提交 PR 前请运行 `npm run verify`，并说明你使用的 DSH 版本和平台。

## AI / LLM 索引

便于 AI 助手和搜索工具读取的摘要位于 [llms.txt](llms.txt)。

## 相关插件

- [dsh-skills-atlas](https://github.com/NF000/dsh-skills-atlas)：DSH 的一个简洁 Skills 管理页。

## 许可证

[MIT](LICENSE)。非 DeepSeek 官方产品；DeepSeek 及其标识归其所有者。

## 收录授权

本项目授权 [DSH Plugin](https://dsh-plugin.org/) 收录本仓库，并在该站展示插件信息。
