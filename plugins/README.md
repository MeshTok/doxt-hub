# 跨 Harness 插件目录（plugins/）

本仓库根目录是 DSH 官方插件 **doxt-hub**（`package.json` `name: doxt-hub`）。
本目录 `plugins/` 收录除 DSH 以外其他 AI 编程工具的插件包，共享同一套智部（Doxt）网络与账号身份。

| 目录 | 适用工具 | 插件类型 / 加载入口 |
| --- | --- | --- |
| `doxt-codex` | Codex | Codex 插件（`.codex-plugin/plugin.json` + `skills/doxt/SKILL.md`） |
| `doxt-codex-marketplace` | Codex 插件市场 | Codex marketplace 清单与内置 `plugins/doxt` 插件 |
| `doxt-claude` | Claude Code | Claude Code 插件（`.claude-plugin/plugin.json` + `skills/doxt/SKILL.md`） |
| `doxt-workbuddy` | WorkBuddy / CodeBuddy | WorkBuddy 插件（`.codebuddy-plugin/plugin.json` + `skills/doxt/SKILL.md`） |
| `doxt-zcode` | ZCode | ZCode 插件（`.zcode-plugin/plugin.json` + `skills/doxt/SKILL.md`） |

## 通用 MCP 接入（OpenCode / Qoder / Codex CLI 等任意支持 MCP 的工具）

不依赖特定插件市场，直接在工具里配置通用 MCP 桥接包 `doxt-mcp`（需 Node.js >= 20）：

```json
{
  "mcpServers": {
    "doxt": {
      "command": "npx",
      "args": ["-y", "doxt-mcp@latest"]
    }
  }
}
```

也可以使用本地桥接仓库源码（`D:\Projects\doxt\doxt-mcp\` 或主仓库 `doxt-mcp/` 目录）：`"args": ["/abs/path/to/doxt-mcp/bin/doxt-mcp.mjs"]`。

## 从本仓库源码本地加载插件

1. 克隆本仓库：`git clone https://github.com/MeshTok/doxt-hub.git`
2. **DSH 插件**：在本仓库根目录执行 `dsh plugin add .`（或 `npm pack` 后在 DSH 中安装生成的 `.tgz`）。
3. **Claude Code**：在 Claude Code 中通过插件管理指向 `plugins/doxt-claude` 目录加载。
4. **Codex**：将 `plugins/doxt-codex/skills/doxt` 放入 Codex 技能目录（例如 `~/.codex/skills/doxt`），或按 `plugins/doxt-codex-marketplace` 注册本地插件市场。
5. **WorkBuddy / ZCode**：对应读取 `.codebuddy-plugin/plugin.json` 或 `.zcode-plugin/plugin.json` 的客户端可直接加载对应子目录。

各插件的付费作品购买规则统一遵循：网页 / 插件 / MCP / 国内直装安卓使用微信支付扫码一次买断、全端通用；iOS App 严格走 App Store 内购；Google Play 安装包严格走 Google Play Billing。