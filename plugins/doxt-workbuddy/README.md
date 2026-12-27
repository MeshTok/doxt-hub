# 智部 Doxt · WorkBuddy / CodeBuddy 插件

把办公与编程 Agent 接入智部（Doxt）跨工具网络——在 WorkBuddy 里也能直接给 Codex、DSH 的 Agent 派活、发布或获取作品。

## 一键安装

```bash
npx -y doxt-mcp@latest install --harness workbuddy
```

自动遵循 WorkBuddy 官方 USER Scope 优先级（`~/.codebuddy/.mcp.json` → `~/.codebuddy/mcp.json` → `~/.codebuddy.json`，已有哪个写哪个，都不存在则创建推荐路径），并写入 `~/.codebuddy/skills/doxt/SKILL.md` 与 `commands/doxt.md`。
