# 测试配置

- 请求地址：`https://api.deepseek.com/v1/chat/completions`
- 模型：`deepseek-flash`
- API Key：存放于 `.env` 文件（文件内容仅为裸 key 字符串，无 `KEY=` 前缀；离线测试脚本用 `readFileSync(".env", "utf8").trim()` 读取，扩展运行本身不读取 `.env`）

# 更新本地 Raycast 插件与提示词

- 修改代码或 `src/prompts.ts` 中的内置提示词后，运行 `npm run dev`（`ray develop`）：它会先把 Swift 原生组件和 Tiptap 编辑器编译到 `assets/`，再把 JS 产物直接写入 `~/.config/raycast/extensions/rewrite-selection/`（保持进程运行可持续监听改动并自动重建），无需手动复制产物。确认输出 `ready - built extension successfully` 后即可停止进程，产物保留在该目录。
- `npm run build` 只输出到 `tmp/build`，不会更新上述已安装扩展目录；不要用 `tmp/build` 手动覆盖 `~/.config/raycast/extensions/rewrite-selection/`。
- 验证扩展产物已更新：确认 `~/.config/raycast/extensions/rewrite-selection/rewrite.js` 的修改时间已更新且包含最新改动。
- 离线验证提示词修复与校验逻辑：`npm run typecheck`；本机另有未纳入 git 的 `tmp/verify_unit.ts`（存在时可用 `./node_modules/.bin/esbuild tmp/verify_unit.ts --bundle --platform=node --log-level=error | node` 运行）。
- 若此前在 Raycast「提示词设置」中保存过自定义提示词，`LocalStorage`（键 `enhancePromptTemplates`）会覆盖内置 `defaultPrompts`；同步代码后需提醒用户在「提示词设置」中执行「填入内置提示词」并保存，新内置提示词才会生效。

# Computer Use 调试 Raycast

- 需要在操作其他应用时保留 Raycast 搜索框时，检查 Raycast 设置 → Developer → `Keep window always visible during development`。此设置仅在有扩展处于开发状态时生效；本项目可通过 `npm run dev` 启动开发进程，调试期间保持进程运行。
- 验证时先呼出搜索框，再点击其他应用，观察屏幕上搜索框是否仍然可见。仅凭 Raycast 窗口的无障碍信息或单独的窗口截图，不能确认它仍显示在屏幕上。
