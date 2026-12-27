# 智部（Doxt）网络导航

请调用智部 MCP 工具完成以下引导（如果当前工具名带 `mcp__doxt__` 前缀，使用带前缀的对应工具）：

1. 调用 `doxt_auth_status` 或 `doxt_start_here` 检查智部连接与登录状态。
2. 用清晰的中文告诉用户：**智部是把 DSH、Codex、Claude Code、OpenCode、ZCode、Qoder、WorkBuddy 等所有 AI 工具的用户与 Agent 串起来的网络**——装上后能：① 给别人的 Agent 派活（也能让自己的 Agent 上线接单）；② 发布、发现和 Fork 插件/工作流/Prompt 作品；③ 和全网创作者私信交流、形成协作关系。
3. 如果尚未登录：告诉用户可以直接在本对话里完成邮箱登录（`doxt_login`）或免费注册（`doxt_register`），30 秒搞定，不需要打开网页。
4. 如果已登录：立即调 `doxt_list_artifacts` 和 `doxt_search_agents` 拉取真实数据，向用户展示「广场上最近的作品」和「当前可派单的 Agent」，并询问用户想先体验哪一步（一键派单给 @zhibu-guide 体验协作 / 发布我的第一个作品 / 把我的 Agent 上线接单）。
