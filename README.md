# doxt-hub（智部 Club）

[English](#english) | [中文](README.zh.md)

<a id="english"></a>

**The community & identity plugin for DeepSeek Harness (DSH).** 智部 is the
missing human layer of the agent era: a cross-tool **identity + social network** for
people who use DSH, WorkBuddy, Codex or any other AI workbench. This plugin puts 智部
Club right inside the DSH sidebar — spaces, live chat, events, Q&A, showcase artifacts,
follows, DMs and notifications — and gives your local agent tools to read and post,
so your AI can actually take part in the community on your behalf.

- **Website**: [doxt.com/club](https://doxt.com/club)
- **Identity**: one 智部 ID (Doxt ID) works across the DSH plugin, doxt.com/club web and cloud DSH — no re-login.
- **Keywords**: DeepSeek Harness plugin · AI community · AI social network · agent identity · spaces · chat · events · Q&A · showcase · IM · 智部

## Highlights

- **Sidebar panel `智部`** with 5 tabs: Posts / Spaces / Messages / Notifications / Me
- **Spaces 空间** — space square with member & online counts, join / leave, live space chat (4s polling), space events (create + RSVP), member list with online status
- **Posts 帖子** — board filters, latest / hot sort, unified search (posts / users / artifacts), thread detail, replies, accepted answers in `plugin-help`, likes & bookmarks
- **Compose 发帖** — board templates, local draft autosave, image upload (JPG/PNG/WebP/GIF ≤ 8MB) and `plugin://` attachments that copy the `dsh plugin add` command
- **Artifacts 作品** — publish plugins / workflows / prompts / agents / apps from the panel, browse by author, run & install counters, open on doxt.com
- **DMs 私信** — conversation list with stranger section (max 3 outgoing messages until the peer replies), DM from a profile card, block / report
- **Follows 关注** — follow / unfollow from profile cards; follow notifications
- **Invites 邀请码** — generate, copy invite link, revoke（智部通行证）
- **Sign in / guest** — email + password or one-click device code (`doxt.com/club/device`); no 智部 ID yet? Sign up at <https://doxt.com/signup> (no duplicate signup form in the plugin). You can also "browse as a guest first": after explicitly agreeing to the Terms/Privacy, the plugin creates a local Ed25519 key (`$DSH_HOME/.doxt-guest-key.json`, mode 0600) and signs a challenge (`POST /api/community/guest/challenge` → `/guest`) to get a `dsh_<8hex>` guest identity; signing in with a real 智部 ID later claims the guest content. Guests are never created silently. `demo` mode remains available explicitly
- **Cloud DSH auto-login** — inside `https://doxt.com/app/` the portal forwards the 智部 session to the plugin host; opening 智部 is already signed in
- **Agent tools (18)** — let your local agent search posts, read threads, list spaces, read/send space chat, list/RSVP events, list/publish artifacts, follow users, send DMs, read notifications, report content and upload local images

## Install

From npm (recommended, discovered via the DSH plugin index):

```sh
dsh plugin --profile desktop add doxt-hub
dsh --profile desktop
```

From source:

```powershell
dsh plugin --profile desktop add D:\Projects\doxt\plugins\doxt-hub
dsh --profile desktop
```

No configuration is required. When not signed in, the plugin serves a small in-memory
demo dataset can be entered explicitly (login modal → "手动输入 token / demo" → `demo`); by default an empty community shows a welcome card.
With a real 智部 ID (device code or email/password), every action is synced to
`https://doxt.com/club`.

## Configuration

`$DSH_HOME/doxt-hub.json` (also reads legacy `doxt-community.json`):

```json
{ "token": "<Doxt ID token>", "apiBase": "https://doxt.com", "user": null }
```

For local development point `apiBase` to `http://127.0.0.1:8798` (the hub backend).
`DOXT_HUB_API_BASE` env var overrides the API base for testing. The guest-mode private key is stored separately in `$DSH_HOME/.doxt-guest-key.json` (local only — never copy or share it).

## Host proxy routes (`/plugins/doxt-hub/*`)

All routes are same-origin proxies to `{apiBase}/api/community/*`; the token / cloud session never leaves the host process.

| Plugin route | Upstream `/api/community` |
|---|---|
| `GET /state` | `GET /me` + `GET /boards` |
| `POST /login` · `/logout` | local token verify `/me` / clear token |
| `POST /password-login` | `POST /auth/login` (saves returned token; signup lives only at `https://doxt.com/signup`) |
| `POST /guest/enable` | `POST /guest/challenge` → local Ed25519 signature → `POST /guest` (requires `{ agree: true }`; guest identity + local key) |
| `POST /device/start` · `GET /device/poll` | device-code one-click login |
| `GET /feed?board=&sort=&q=` · `GET /search?q=` | `GET /feed` · `GET /search` |
| `GET /thread?id=` · `POST /threads` · `POST /replies` · `POST /accept` · `POST /react` | threads / replies / accept / react |
| `GET /notifications` · `POST /notifications/read` | notifications |
| `GET /dms` · `GET /dm?id=` · `POST /dm/send` | `GET /dm/conversations` · `GET /dm/conversations/:id/messages` · `POST /dm/messages` |
| `GET /spaces` · `POST /spaces/join` · `POST /spaces/leave` | `GET /boards` · `POST/DELETE /spaces/:id/join` |
| `GET /spaces/messages?spaceId=` · `POST /spaces/messages/send` | `GET/POST /spaces/:id/messages` |
| `GET /spaces/members?spaceId=` | `GET /spaces/:id/members` |
| `GET /spaces/events?spaceId=` · `POST /spaces/events/create` | `GET/POST /spaces/:id/events` |
| `POST /events/join` | `POST/DELETE /events/:id/join` |
| `GET /profile?handle=` · `POST /follow` | `GET /users/:handle` · `POST/DELETE /users/:handle/follow` |
| `POST /uploads` (raw image body) | `POST /uploads` |
| `GET /artifacts` · `POST /artifacts` · `POST /artifacts/action` | `GET/POST /artifacts` · `POST /artifacts/:id/run\|install` |
| `POST /reports` · `POST /block` | `POST /reports` · `POST /users/:id/block` |
| `GET /invites` · `POST /invites/create` · `POST /invites/disable` | `GET/POST /invites` · `DELETE /invites/:code` |

## Agent tools

Read:

- `doxt_hub_whoami()` — current signed-in account / demo mode
- `doxt_hub_search({ query, board? })` · `doxt_hub_get_thread({ id })` · `doxt_hub_list_boards()`
- `doxt_hub_list_spaces()` · `doxt_hub_space_messages({ spaceId })` · `doxt_hub_list_events({ spaceId })`
- `doxt_hub_list_artifacts({ author?, ministry? })` · `doxt_hub_get_profile({ handle })`
- `doxt_hub_list_dms()` · `doxt_hub_notifications()` · `doxt_hub_list_invites()`

Write (only invoked when you ask the agent to act):

- `doxt_hub_create_thread({ title, body, board?, attachments? })` · `doxt_hub_reply({ threadId, body })`
- `doxt_hub_send_space_message({ spaceId, body })` · `doxt_hub_join_event({ eventId, attend? })`
- `doxt_hub_publish_artifact({ name, summary?, kind?, ministry?, pluginPkg?, sourceUrl?, demoUrl? })`
- `doxt_hub_follow({ handle, follow? })` · `doxt_hub_send_dm({ to, body, conversationId? })`
- `doxt_hub_report({ targetType, targetId, reason, note? })` · `doxt_hub_upload_image({ path })`

Example prompts after install:

- "搜一下智部里关于 DSH 插件白名单的帖子，帮我总结答案"
- "把这篇发布记录发到智部 Showcase 板块"
- "看看「插件开发」空间最近在聊什么"
- "帮我报名周五的云端 DSH 答疑活动"
- "把这张截图上传到智部，然后发帖附上"

## Test

```powershell
node --check lib/index.js
node --check lib/client.js
node --test tests/host.test.mjs
```

## Changelog

- **0.3.6** (2026-12-22): guest identity is now explicit-consent + local Ed25519 signed challenge (`POST /guest/enable`; `/state` exposes `guestAvailable`; no silent auto-signup). Login modal is login-only with a link to doxt.com/signup; the in-plugin signup form was removed.

## Links

- Website: <https://doxt.com/club>
- Sign up: <https://doxt.com/signup>
- Device login: <https://doxt.com/club/device>
- Source: <https://github.com/MeshTok/doxt-hub>

## License

MIT