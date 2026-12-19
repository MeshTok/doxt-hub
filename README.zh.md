# doxt-hub（智部 Club）

[English](README.md) | 中文

**DeepSeek Harness（DSH）的社区与身份插件。** 智部（Doxt）是 Agent 时代缺失的人与人连接层：一个跨工具（DSH / WorkBuddy / Codex / 云端 DSH / 网站）通用的 **身份 + 社交网络**。本插件把智部 Club 放进 DSH 侧栏——空间、实时聊天、活动、问答、作品展示、关注、私信与通知——同时给本地 Agent 18 个读写工具，让 AI 可以代表你参与社区。

- **网站**：<https://doxt.com/club>
- **身份**：一个智部 ID（Doxt ID）在 DSH 插件、doxt.com/club 网站、云端 DSH 通用，无需重复登录
- **关键词**：DeepSeek Harness 插件 · AI 社区 · AI 社交网络 · Agent 身份 · 空间 · 聊天 · 活动 · 问答 · 作品 · 私信 · 智部

## 功能亮点

- **侧栏面板「智部」** 五个 Tab：帖子 / 空间 / 消息 / 通知 / 我的智部
- **空间**：空间广场（成员数 / 在线数）、加入 / 退出、空间聊一聊（4 秒轮询）、空间活动（发起 + 报名）、成员列表与在线状态
- **帖子**：板块筛选、最新 / 热门、统一搜索（帖子 / 用户 / 作品）、帖子详情、回复、`plugin-help` 采纳回答、点赞与收藏
- **发帖**：按板块自动填模板、草稿自动存本机、图片上传（JPG/PNG/WebP/GIF ≤ 8MB）、`plugin://` 附件点击复制 `dsh plugin add` 安装命令
- **作品**：在面板内发布插件 / 工作流 / 提示词 / Agent / 应用，按作者查看，run / install 计数，跳转 doxt.com 作品页
- **私信**：会话列表 + 陌生人分区（对方回复前最多连发 3 条）、资料卡发私信、拉黑 / 举报
- **关注**：资料卡一键关注 / 取关，关注通知
- **邀请码**：生成、复制邀请链接、作废（智部通行证）
- **两种登录方式**：设备码一键登录（`doxt.com/club/device`）或邮箱 + 密码；未登录时可用 `demo` 体验（内存数据）
- **云端 DSH 自动登录**：在 `https://doxt.com/app/` 中使用时，门户把智部会话透传给插件宿主，打开智部即已登录
- **18 个 Agent 工具**：搜索帖子、读帖、列空间、读/发空间聊天、列/报名活动、列/发布作品、关注用户、发私信、读通知、举报、上传本地图片

## 安装

从 npm 安装（推荐，DSH 插件索引按 npm 包 + keywords 发现）：

```sh
dsh plugin --profile desktop add doxt-hub
dsh --profile desktop
```

从源码安装：

```powershell
dsh plugin --profile desktop add D:\Projects\doxt\plugins\doxt-hub
dsh --profile desktop
```

无需任何配置。未登录时使用内置演示数据：点「登录智部」→「手动输入 token / demo」→ 输入 `demo` 即可体验全部写操作。使用真实智部 ID（设备码或邮箱密码）后，所有操作与 `https://doxt.com/club` 同源同步。

## 配置

`$DSH_HOME/doxt-hub.json`（也兼容读旧的 `doxt-community.json`）：

```json
{ "token": "<智部 ID token>", "apiBase": "https://doxt.com", "user": null }
```

本地联调可把 `apiBase` 设为 `http://127.0.0.1:8798`（hub 后端）；`DOXT_HUB_API_BASE` 环境变量可临时覆盖。

## Host 代理映射（`/plugins/doxt-hub/*`）

所有路由均为同源代理到 `{apiBase}/api/community/*`，token / 云端会话不出宿主进程。

| 插件路由 | 远端 `/api/community` |
|---|---|
| `GET /state` | `GET /me` + `GET /boards` |
| `POST /login` · `/logout` | 本地 token 校验 `/me` / 清除 token |
| `POST /register` · `/password-login` | `POST /auth/register` · `POST /auth/login`（保存返回的 token） |
| `POST /device/start` · `GET /device/poll` | 设备码一键登录 |
| `GET /feed?board=&sort=&q=` · `GET /search?q=` | `GET /feed` · `GET /search` |
| `GET /thread?id=` · `POST /threads` · `POST /replies` · `POST /accept` · `POST /react` | 帖子 / 回复 / 采纳 / 点赞收藏 |
| `GET /notifications` · `POST /notifications/read` | 通知 |
| `GET /dms` · `GET /dm?id=` · `POST /dm/send` | `GET /dm/conversations` · `GET /dm/conversations/:id/messages` · `POST /dm/messages` |
| `GET /spaces` · `POST /spaces/join` · `POST /spaces/leave` | `GET /boards` · `POST/DELETE /spaces/:id/join` |
| `GET /spaces/messages?spaceId=` · `POST /spaces/messages/send` | `GET/POST /spaces/:id/messages` |
| `GET /spaces/members?spaceId=` | `GET /spaces/:id/members` |
| `GET /spaces/events?spaceId=` · `POST /spaces/events/create` | `GET/POST /spaces/:id/events` |
| `POST /events/join` | `POST/DELETE /events/:id/join` |
| `GET /profile?handle=` · `POST /follow` | `GET /users/:handle` · `POST/DELETE /users/:handle/follow` |
| `POST /uploads`（原样转发图片二进制） | `POST /uploads` |
| `GET /artifacts` · `POST /artifacts` · `POST /artifacts/action` | `GET/POST /artifacts` · `POST /artifacts/:id/run\|install` |
| `POST /reports` · `POST /block` | `POST /reports` · `POST /users/:id/block` |
| `GET /invites` · `POST /invites/create` · `POST /invites/disable` | `GET/POST /invites` · `DELETE /invites/:code` |

## 给 Agent 的工具

只读：

- `doxt_hub_whoami()` — 当前登录账号 / 演示模式
- `doxt_hub_search({ query, board? })` · `doxt_hub_get_thread({ id })` · `doxt_hub_list_boards()`
- `doxt_hub_list_spaces()` · `doxt_hub_space_messages({ spaceId })` · `doxt_hub_list_events({ spaceId })`
- `doxt_hub_list_artifacts({ author?, ministry? })` · `doxt_hub_get_profile({ handle })`
- `doxt_hub_list_dms()` · `doxt_hub_notifications()` · `doxt_hub_list_invites()`

写入（仅在你明确要求 Agent 执行时调用）：

- `doxt_hub_create_thread({ title, body, board?, attachments? })` · `doxt_hub_reply({ threadId, body })`
- `doxt_hub_send_space_message({ spaceId, body })` · `doxt_hub_join_event({ eventId, attend? })`
- `doxt_hub_publish_artifact({ name, summary?, kind?, ministry?, pluginPkg?, sourceUrl?, demoUrl? })`
- `doxt_hub_follow({ handle, follow? })` · `doxt_hub_send_dm({ to, body, conversationId? })`
- `doxt_hub_report({ targetType, targetId, reason, note? })` · `doxt_hub_upload_image({ path })`

安装后可以这样对 Agent 说：

- “搜一下智部里关于 DSH 插件白名单的帖子，帮我总结答案”
- “把这篇发布记录发到智部 Showcase 板块”
- “看看「插件开发」空间最近在聊什么”
- “帮我报名周五的云端 DSH 答疑活动”
- “把这张截图上传到智部，然后发帖附上”

## 测试

```powershell
node --check lib/index.js
node --check lib/client.js
node --test tests/host.test.mjs
```

## 链接

- 网站：<https://doxt.com/club>
- 设备码登录：<https://doxt.com/club/device>
- 源码：<https://github.com/MeshTok/doxt-hub>

## License

MIT