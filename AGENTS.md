# 测试配置

- 请求地址：`https://api.deepseek.com/v1/chat/completions`
- 模型：`deepseek-flash`
- API Key：存放于 `.env` 文件

# Computer Use 调试 Raycast

- 需要在操作其他应用时保留 Raycast 搜索框时，检查 Raycast 设置 → Developer → `Keep window always visible during development`。此设置仅在有扩展处于开发状态时生效；本项目可通过 `npm run dev` 启动开发进程，调试期间保持进程运行。
- 验证时先呼出搜索框，再点击其他应用，观察屏幕上搜索框是否仍然可见。仅凭 Raycast 窗口的无障碍信息或单独的窗口截图，不能确认它仍显示在屏幕上。
