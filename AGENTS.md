# 测试配置

- 请求地址：`https://api.deepseek.com/v1/chat/completions`
- 模型：`deepseek-flash`
- API Key：存放于 `.env` 文件

# 更新本地 Raycast 插件与提示词

- 修改代码或 `src/prompts.ts` 中的内置提示词后，运行 `npm run dev`（`ray develop`），待输出 `ready - built extension successfully` 后停止进程，将产物同步到 `~/.config/raycast/extensions/rewrite-selection/` 使本地 Raycast 扩展生效（`npm run build` 仅输出到 `tmp/build`，不会更新已安装扩展）。
- 验证同步完成：确认 `~/.config/raycast/extensions/rewrite-selection/rewrite.js` 的修改时间已更新且包含最新改动。
- 若此前在 Raycast「提示词设置」中保存过自定义提示词，`LocalStorage`（键 `enhancePromptTemplates`）会覆盖内置 `defaultPrompts`；同步代码后需提醒用户在「提示词设置」中执行「填入内置提示词」并保存，新内置提示词才会生效。

# Computer Use 调试 Raycast

- 需要在操作其他应用时保留 Raycast 搜索框时，检查 Raycast 设置 → Developer → `Keep window always visible during development`。此设置仅在有扩展处于开发状态时生效；本项目可通过 `npm run dev` 启动开发进程，调试期间保持进程运行。
- 验证时先呼出搜索框，再点击其他应用，观察屏幕上搜索框是否仍然可见。仅凭 Raycast 窗口的无障碍信息或单独的窗口截图，不能确认它仍显示在屏幕上。
