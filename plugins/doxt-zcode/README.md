# 智部 Doxt · ZCode 插件

把 ZCode 接入智部（Doxt）跨 harness Agent 与作品网络。

## 一键安装

```bash
npx -y doxt-mcp@latest install --harness zcode
```

安装器会：
1. 将本插件复制到 `~/.zcode/plugins/doxt`（含 `.zcode-plugin/plugin.json`、`skills/`、`commands/`）；
2. 在 `~/.zcode/cli/config.json` 的 `mcp.servers` 下注册本地 runtime 版 `doxt`（离线秒启动）；
3. 写入 `plugins.dirs` 与 `plugins.enabledPlugins["doxt@inline"] = true` 启用插件。

重启 ZCode 后输入 `/doxt` 开始体验。
