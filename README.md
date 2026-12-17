# 表达优化

在 macOS 应用中选中文字，通过 Raycast 直接优化编程提示词。扩展会把选中的文字交给你配置的 OpenAI Chat Completions 接口，然后替换原选区或复制到剪贴板。

特点：
- 只扩写、不续写，严格忠于原文范围，不凭空编造需求或通用套话。
- 将口语化描述自动升级为准确、自然的专业术语，并按复杂度自动排版（多要点编号分点，单目标简洁段落）。
- 逐字符保留 `/` 命令（如 `/plan`、`/计划`）与 `@` 路径/文件引用及其前后空格，内置结构化输出解析与前缀缓存纠错重试。
- 支持任意 OpenAI 兼容服务商及本地模型，可在「提示词设置」中自由查看和自定义提示词模板。

## 安装

环境要求：macOS、[Raycast](https://www.raycast.com/)、Node.js（建议 >= 20）、Xcode Command Line Tools（提供 swiftc）。

在终端中运行：

```sh
git clone https://github.com/tttnny/raycast_prompt_optimization.git
cd raycast_prompt_optimization
npm ci
npm run dev
```

待终端输出 `ready - built extension successfully` 后，按 `Ctrl+C` 停止即可，扩展会保留在 Raycast 中。随后在 Raycast 中搜索「优化选中文字」或「提示词设置」即可使用。

### 更新

```sh
cd raycast_prompt_optimization
git pull
npm ci
npm run dev
```

构建完成后按 `Ctrl+C` 停止。若你此前在「提示词设置」中保存过自定义提示词，打开「提示词设置」执行一次「填入内置提示词」并保存，即可切换为最新内置模板。

## 配置

在 Raycast 设置的 **Extensions → 表达优化** 中填写：

| 设置 | 填法 |
| --- | --- |
| API 地址 | 填完整的 Chat Completions 地址，默认是 `https://api.openai.com/v1/chat/completions`。自建服务可填对应地址，例如 `http://localhost:8000/v1/chat/completions`。 |
| 模型名称 | 填服务商提供的模型 ID。 |
| API 密钥 | 填服务商提供的密钥。服务无需认证时可留空。 |
| 思考强度 | 默认由服务商决定，也可选择关闭、低、中、高，具体取值以模型支持为准。 |
| 结果处理 | 默认替换选中文字，并同时把优化结果复制到剪贴板。也可以选「复制到剪贴板」，只复制优化结果。 |

在 Raycast 中运行「提示词设置」，可以查看和编辑编程提示词优化的系统提示词（`system`）和用户提示词模板（`user`，使用 `{input}` 作为选中原文占位符）。清空某个文本框并保存，即可恢复对应的内置提示词。

## 使用

1. 在原应用中选中文字，再打开 Raycast 运行「优化选中文字」（建议给这个命令设置快捷键）。
2. 命令会直接发送优化请求，完成后自动替换原选区并复制到剪贴板（或按设置仅复制到剪贴板）。

所有应用（包括 Raycast Notes）统一通过 macOS 辅助功能读取选区。请在「系统设置 → 隐私与安全性 → 辅助功能」中允许 Raycast。若编辑器没有提供选中文字，扩展会停止，不会使用剪贴板里的旧内容。

回填前会核对应用、窗口、编辑框、选区位置和原文，再调用目标应用的「粘贴」菜单。选区已变、无法核对位置或应用没有提供标准粘贴菜单时，结果只会复制到剪贴板。可用 ⌘V 手动粘贴，或在原应用中撤销替换。

`npm run dev` 和 `npm run build` 会将 `native/Selection.swift` 编译到扩展资源目录。修改 Swift 文件后需重新运行构建命令。

接口会收到改写指令和选中的原文。项目文件、对话历史和选区以外的内容都不会随请求发送。扩展本身不保存原文或改写结果。
