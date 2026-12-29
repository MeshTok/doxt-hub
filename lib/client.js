window.__ModuleLoader__.load({
  id: "doxt-hub",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    var React = require("react");
    var h = React.createElement;
    var useState = React.useState;
    var useEffect = React.useEffect;
    var useCallback = React.useCallback;
    // React.useRef in real host; light fallback keeps older/minimal mock hosts runnable.
    var useRef = React.useRef || function (v) { return { current: v }; };

    var PANEL_ID = "doxt-hub";
    var NS = "doxt-hub";

    // 2026-12-19(P0 内容引擎):发帖时自动带环境上下文,把"手动填 DSH 版本"变成自动。
    // 只取无隐私风险的浏览器/版本摘要,不采集任何会话正文或密钥。
    var ENV_INFO = (function () {
      var ua = "";
      try { ua = (typeof navigator !== "undefined" && navigator.userAgent) || ""; } catch (_) {}
      var os = /Windows/i.test(ua) ? "Windows" : /Mac OS X/i.test(ua) ? "macOS" : /Linux/i.test(ua) ? "Linux" : "unknown";
      var host = "";
      try { host = (typeof location !== "undefined" && location.hostname) || ""; } catch (_) {}
      var cloud = /doxt\.com/i.test(host) ? "云端 DSH" : "本地 DSH";
      return "环境：" + os + " · " + cloud + " · doxt-hub v0.7.0 · " + new Date().toISOString().slice(0, 16).replace("T", " ");
    })();

    function apiUrl(path) {
      var logical = "plugins/doxt-hub/" + String(path).replace(/^\/+/, "");
      try {
        if (typeof document !== "undefined" && document.baseURI) {
          return new URL(logical, document.baseURI).toString();
        }
      } catch (_) {}
      return "/" + logical;
    }

    var unauthorizedHandler = null;
    async function request(path, options) {
      var opts = Object.assign({ headers: { accept: "application/json" } }, options || {});
      if (opts.body && typeof opts.body !== "string") {
        opts.headers = Object.assign({}, opts.headers, { "content-type": "application/json" });
        opts.body = JSON.stringify(opts.body);
      }
      var res = await fetch(apiUrl(path), opts);
      var text = await res.text();
      var data;
      try {
        data = text ? JSON.parse(text) : {};
      } catch (_) {
        data = { ok: false, error: "non-JSON response (" + res.status + ")" };
      }
      if (!res.ok) {
        if (res.status === 401 && unauthorizedHandler && !/^(state|guest\/enable|login|password-login|register|device\/poll|legal)(\?|$)/.test(path)) {
          try { unauthorizedHandler(); } catch (_) {}
        }
        var err = new Error((data && data.error) || "request failed (" + res.status + ")");
        err.status = res.status;
        throw err;
      }
      return data;
    }

    // 2026-12-21(Plan C 墨光):强调色朱砂,与 App/Web 同源;文字/发线跟随 DSH 主题变量。
    var BORDER = "1px solid var(--dsh-border-color, rgba(127,127,127,.25))";
    var MUTED = "var(--dsh-color-text-secondary, rgba(127,127,127,.9))";
    var ACCENT = "#C93D22";
    var ACCENT_SOFT = "rgba(201,61,34,.10)";
    var SERIF = '"Noto Serif SC","Songti SC","STSong",Georgia,serif';

    // 2026-12-27：面板内微信扫码买断独立组件（独立组件顶层使用 hooks，避免嵌套函数内 hooks 随父组件重渲染违反规则）。
    function WechatBuyPanel(props) {
      var a = props.artifact || {};
      var _p = useState("idle"), phase = _p[0], setPhase = _p[1];
      var _o = useState(null), ord = _o[0], setOrd = _o[1];
      var _e = useState(""), err = _e[0], setErr = _e[1];
      var _st = useState("请使用微信「扫一扫」完成支付"), statusText = _st[0], setStatusText = _st[1];

      function miniBtn(primary) {
        return {
          border: primary ? "1px solid " + ACCENT : BORDER,
          background: primary ? ACCENT : "transparent",
          color: primary ? "#fff" : "inherit",
          borderRadius: 8, padding: "7px 14px", fontSize: 12.5, fontWeight: 600, cursor: "pointer",
        };
      }

      useEffect(function () {
        if (phase !== "qr" || !ord || !ord.id) return;
        var stopped = false;
        var inflight = false;
        var startedAt = Date.now();
        var MAX_MS = 15 * 60 * 1000;
        function tick() {
          if (stopped || inflight) return;
          if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
          if (Date.now() - startedAt > MAX_MS) { stopped = true; setStatusText("二维码已过期，请取消订单后重新生成"); setPhase("cancelled"); return; }
          inflight = true;
          request("payments/wechat/order?id=" + encodeURIComponent(ord.id))
            .then(function (s) {
              if (stopped) return;
              if (s && (s.paid || s.owned || s.status === "paid")) {
                stopped = true;
                setPhase("done");
                if (typeof props.onUnlocked === "function") props.onUnlocked();
                return;
              }
              if (s && s.status === "cancelled") {
                stopped = true;
                setStatusText("订单已取消，未扣款");
                setPhase("cancelled");
              }
            })
            .catch(function () {
              if (!stopped) setStatusText("网络波动，正在自动重试查询支付结果…");
            })
            .then(function () { inflight = false; });
        }
        // 与服务端 4s 主动查单节流对齐：4200ms 保证每次都触发真实微信查单，不做无效空轮询。
        var t = setInterval(tick, 4200);
        return function () { stopped = true; clearInterval(t); };
      }, [phase, ord && ord.id]);

      function startBuy() {
        if (!props.loggedIn) {
          if (typeof props.onLogin === "function") props.onLogin();
          return;
        }
        setPhase("busy"); setErr("");
        request("payments/wechat/order", { method: "POST", body: { artifactId: a.id, method: "wechat_native" } })
          .then(function (r) {
            if (r && (r.owned || r.already)) {
              setPhase("done");
              if (typeof props.onUnlocked === "function") props.onUnlocked();
              return;
            }
            var o = (r && r.order) || {};
            var p = (r && r.payment) || {};
            if (!o.id || !p.qrSvg) throw new Error("支付订单数据不完整，请稍后重试");
            setOrd({ id: o.id, amountCents: p.amountCents || o.amountCents || 0, qrSvg: p.qrSvg, originalCurrency: p.originalCurrency || "CNY" });
            setStatusText("请使用微信「扫一扫」完成支付");
            setPhase("qr");
          })
          .catch(function (ex) {
            if (ex && ex.status === 401) {
              if (typeof props.onLogin === "function") props.onLogin();
              return;
            }
            setErr((ex && ex.message) || "下单失败，请稍后重试");
            setPhase("error");
          });
      }

      function cancelOrder() {
        if (!ord || !ord.id) { setPhase("idle"); return; }
        setPhase("cancelling");
        request("payments/wechat/cancel", { method: "POST", body: { id: ord.id } })
          .then(function (r) {
            if (r && (r.status === "paid" || r.owned)) {
              setPhase("done");
              if (typeof props.onUnlocked === "function") props.onUnlocked();
              return;
            }
            setPhase("idle"); setOrd(null);
            if (typeof props.notify === "function") props.notify("订单已取消，未扣款");
          })
          .catch(function (ex) {
            setPhase("qr");
            setErr((ex && ex.message) || "取消订单失败，请重试");
          });
      }

      var boxStyle = { border: "1px solid rgba(226,74,44,.35)", background: ACCENT_SOFT, borderRadius: 12, padding: "13px 15px", fontSize: 12.5, lineHeight: 1.7, marginBottom: 14 };

      if (phase === "done") {
        return h("div", { style: { border: "1px solid rgba(23,134,90,.4)", background: "rgba(23,134,90,.09)", borderRadius: 12, padding: "13px 15px", fontSize: 12.5, lineHeight: 1.7, marginBottom: 14 } },
          h("div", { style: { fontWeight: 700, color: "#17865a", marginBottom: 4 } }, "作品已解锁（已拥有）"),
          "完整使用说明、安装命令与 Fork 已开放，正在刷新作品详情…"
        );
      }

      if (phase === "qr" && ord) {
        var yuan = (Number(ord.amountCents || 0) / 100).toFixed(Number(ord.amountCents || 0) % 100 === 0 ? 0 : 2);
        return h("div", { style: Object.assign({}, boxStyle, { textAlign: "center" }) },
          h("div", { style: { fontWeight: 700, marginBottom: 8, textAlign: "left" } }, "微信扫码购买：" + (a.name || "作品")),
          h("div", { style: { background: "#fff", borderRadius: 12, padding: 8, width: 216, margin: "0 auto", border: BORDER } },
            h("img", { src: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(ord.qrSvg), width: 200, height: 200, alt: "微信支付二维码", style: { display: "block", width: 200, height: 200 } })
          ),
          h("div", { style: { fontSize: 24, fontWeight: 800, marginTop: 10, color: "inherit" } }, "¥" + yuan),
          ord.originalCurrency && String(ord.originalCurrency).toUpperCase() !== "CNY" ? h("div", { style: { fontSize: 12, color: MUTED } }, "原标价 " + props.priceText + "，按平台汇率折算人民币实付") : null,
          h("div", { style: { fontSize: 12, fontWeight: 600, color: ACCENT, marginTop: 6 } }, statusText),
          h("div", { style: { fontSize: 12, color: MUTED, marginTop: 4 } }, "支付成功后自动解锁完整说明、安装命令与 Fork，同一智部账号全端通用"),
          err ? h("div", { style: { color: ACCENT, marginTop: 6, fontSize: 12 } }, err) : null,
          h("div", { style: { display: "flex", gap: 8, justifyContent: "center", marginTop: 10, flexWrap: "wrap" } },
            h("button", { type: "button", onClick: cancelOrder, style: miniBtn(false) }, "取消订单"),
            h("button", { type: "button", onClick: function () { setPhase("idle"); setOrd(null); if (typeof props.notify === "function") props.notify("订单已保留，稍后再次点击购买可继续扫码"); }, style: miniBtn(false) }, "暂不支付，收起")
          )
        );
      }

      if (phase === "cancelled") {
        return h("div", { style: boxStyle },
          h("div", { style: { marginBottom: 8 } }, "订单已取消，未扣款。"),
          h("button", { type: "button", onClick: startBuy, style: miniBtn(true) }, "重新生成支付二维码")
        );
      }

      var busy = phase === "busy" || phase === "cancelling";
      return h("div", { style: boxStyle },
        h("div", { style: { fontWeight: 700, marginBottom: 4, fontSize: 13 } }, "买断解锁：" + props.priceText + "（一次购买，全端通用）"),
        h("div", { style: { color: "inherit", opacity: .85, marginBottom: 10, fontSize: 12 } },
          props.loggedIn
            ? "可直接在此使用微信扫码支付，支付成功后当前面板立即解锁安装、运行与 Fork（网页、智部 App 同一账号同步生效）。"
            : "登录智部账号后即可在此直接微信扫码购买，无需跳转到外部网页。"),
        phase === "error" ? h("div", { style: { color: ACCENT, marginBottom: 8, fontSize: 12 } }, err || "下单失败") : null,
        h("div", { style: { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" } },
          h("button", { type: "button", disabled: busy, onClick: startBuy, style: miniBtn(true) },
            !props.loggedIn ? "登录后微信扫码购买" : busy ? "正在准备订单…" : "微信扫码购买 · " + props.priceText)
        ),
        h("div", { style: { fontSize: 12, color: MUTED, marginTop: 8 } },
          "手机商店内购说明：国内直装安卓 App 同样支持微信支付；iPhone / iPad 请在智部 App 内通过 App Store 内购，Google Play 安卓版请在 App 内通过 Google Play 内购（购买后本页自动解锁）。")
      );
    }

    // 统一使用内联 SVG 线性图标（stroke 描边），不在 UI 中使用 emoji 图标。
    function LineIcon(props) {
      var name = (props && props.name) || "bell";
      var size = (props && props.size) || 18;
      var children;
      if (name === "chat") {
        children = [h("path", { key: 1, d: "M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z" })];
      } else if (name === "contacts") {
        children = [h("circle", { key: 1, cx: 9, cy: 8, r: 3.5 }), h("path", { key: 2, d: "M2.5 20a6.5 6.5 0 0 1 13 0" }), h("path", { key: 3, d: "M16 4.5a3.5 3.5 0 0 1 0 7" })];
      } else if (name === "online") {
        children = [h("circle", { key: 1, cx: 12, cy: 12, r: 8 }), h("circle", { key: 2, cx: 12, cy: 12, r: 3, fill: "currentColor", stroke: "none" })];
      } else if (name === "user") {
        children = [h("circle", { key: 1, cx: 12, cy: 8, r: 4 }), h("path", { key: 2, d: "M4 21a8 8 0 0 1 16 0" })];
      } else if (name === "heart") {
        children = [h("path", { key: 1, d: "M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z" })];
      } else if (name === "mail") {
        children = [h("rect", { key: 1, x: 3, y: 5, width: 18, height: 14, rx: 2 }), h("path", { key: 2, d: "m3 7 9 6 9-6" })];
      } else if (name === "plus") {
        children = [h("path", { key: 1, d: "M12 5v14M5 12h14" })];
      } else if (name === "check") {
        children = [h("circle", { key: 1, cx: 12, cy: 12, r: 9 }), h("path", { key: 2, d: "m8 12 3 3 5-6" })];
      } else if (name === "puzzle") {
        children = [h("rect", { key: 1, x: 4, y: 4, width: 16, height: 16, rx: 3 }), h("path", { key: 2, d: "M9 12h6M12 9v6" })];
      } else if (name === "network") {
        children = [h("circle", { key: 1, cx: 12, cy: 5, r: 2.4 }), h("circle", { key: 2, cx: 5, cy: 18, r: 2.4 }), h("circle", { key: 3, cx: 19, cy: 18, r: 2.4 }), h("path", { key: 4, d: "M10.8 7.2l-4 8.5M13.2 7.2l4 8.5M7.4 18h9.2" })];
      } else if (name === "box") {
        children = [h("path", { key: 1, d: "M21 8l-9-5-9 5 9 5 9-5zM3 8v8l9 5 9-5V8M12 13v8" })];
      } else if (name === "zap") {
        children = [h("path", { key: 1, d: "M13 2L4 14h7l-1 8 9-12h-7l1-8z" })];
      } else if (name === "send") {
        children = [h("path", { key: 1, d: "M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" })];
      } else if (name === "fork") {
        children = [h("circle", { key: 1, cx: 6, cy: 6, r: 2.4 }), h("circle", { key: 2, cx: 18, cy: 6, r: 2.4 }), h("circle", { key: 3, cx: 12, cy: 18, r: 2.4 }), h("path", { key: 4, d: "M6 8.4v1.6a3 3 0 0 0 3 3h6a3 3 0 0 0 3-3V8.4M12 13v2.6" })];
      } else {
        children = [h("path", { key: 1, d: "M18 8a6 6 0 0 0-12 0c0 7-3 8-3 8h18s-3-1-3-8" }), h("path", { key: 2, d: "M13.7 21a2 2 0 0 1-3.4 0" })];
      }
      return h("svg", {
        width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
        "stroke-width": 1.8, "stroke-linecap": "round", "stroke-linejoin": "round",
        style: { display: "block", flexShrink: 0 },
      }, children);
    }

    function notifyIcon(n) {
      var t = n && n.type;
      var name = t === "reply" ? "chat" : t === "like" ? "heart" : t === "follow" ? "user"
        : t === "dm" || t === "group_message" ? "mail" : t === "accept" ? "check" : t === "system" ? "puzzle" : "bell";
      return LineIcon({ name: name, size: 18 });
    }

    function isGroupSystemMsg(m) {
      return Boolean(m && (m.isSystem === true || !m.from || / 创建了群| 加入了群|邀请了.*加入了群|退出了群| 移除了成员/.test(String(m.body || ""))));
    }

    function Avatar(props) {
      var user = props.user || {};
      var size = props.size || 28;
      var initial = String(user.name || user.handle || "?").slice(0, 1).toUpperCase();
      return h("button", {
        type: "button",
        title: user.name || "",
        onClick: function (e) { if (props.onClick) { e.stopPropagation(); props.onClick(user); } },
        style: {
          width: size, height: size, borderRadius: "50%", border: "none", cursor: props.onClick ? "pointer" : "default",
          background: user.avatarColor || "#64748b", color: "#fff", fontSize: Math.max(11, Math.round(size * 0.42)),
          fontWeight: 600, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0, padding: 0,
        },
      }, initial);
    }

    function timeAgo(iso) {
      if (!iso) return "";
      var t = new Date(iso).getTime();
      if (!t) return "";
      var diff = Math.max(0, Date.now() - t) / 1000;
      if (diff < 60) return "刚刚";
      if (diff < 3600) return Math.floor(diff / 60) + " 分钟前";
      if (diff < 86400) return Math.floor(diff / 3600) + " 小时前";
      return Math.floor(diff / 86400) + " 天前";
    }

    // 2026-12-29 微信式时间：会话列表 今天 HH:mm / 昨天 / 星期X / M月D日；聊天区分隔条带时分。
    function dmListTime(iso) {
      if (!iso) return "";
      var d = new Date(iso);
      if (isNaN(d.getTime())) return "";
      var now = new Date();
      var pad = function (n) { return String(n).padStart(2, "0"); };
      var startOf = function (x) { return new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(); };
      var days = Math.round((startOf(now) - startOf(d)) / 86400000);
      if (days <= 0) return pad(d.getHours()) + ":" + pad(d.getMinutes());
      if (days === 1) return "昨天";
      if (days < 7) return ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"][d.getDay()];
      if (d.getFullYear() === now.getFullYear()) return (d.getMonth() + 1) + "月" + d.getDate() + "日";
      return d.getFullYear() + "/" + (d.getMonth() + 1) + "/" + d.getDate();
    }
    function dmDividerTime(iso) {
      if (!iso) return "";
      var d = new Date(iso);
      if (isNaN(d.getTime())) return "";
      var now = new Date();
      var pad = function (n) { return String(n).padStart(2, "0"); };
      var hm = pad(d.getHours()) + ":" + pad(d.getMinutes());
      var startOf = function (x) { return new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(); };
      var days = Math.round((startOf(now) - startOf(d)) / 86400000);
      if (days <= 0) return hm;
      if (days === 1) return "昨天 " + hm;
      if (d.getFullYear() === now.getFullYear()) return (d.getMonth() + 1) + "月" + d.getDate() + "日 " + hm;
      return d.getFullYear() + "年" + (d.getMonth() + 1) + "月" + d.getDate() + "日 " + hm;
    }

    function BoardChip(props) {
      var active = props.active;
      return h("button", {
        type: "button",
        onClick: props.onClick,
        style: {
          border: BORDER, borderRadius: 999, padding: "4px 10px", cursor: "pointer", fontSize: 12,
          background: active ? ACCENT : "transparent", color: active ? "#fff" : "inherit", whiteSpace: "nowrap",
        },
      }, props.name);
    }

    function ProfileCard(props) {
      var u = props.user;
      if (!u) return null;
      return h("div", {
        onClick: props.onClose,
        style: {
          position: "absolute", inset: 0, background: "rgba(0,0,0,.18)", zIndex: 20,
          display: "flex", alignItems: "center", justifyContent: "center",
        },
      }, h("div", {
        onClick: function (e) { e.stopPropagation(); },
        style: {
          width: 300, maxWidth: "86%", borderRadius: 18, padding: 20, background: "var(--dsh-color-bg-elevated, #fff)",
          color: "var(--dsh-color-text, inherit)", border: BORDER, boxShadow: "0 12px 32px rgba(0,0,0,.18)",
        },
      },
        h("div", { style: { display: "flex", gap: 12, alignItems: "center" } },
          h(Avatar, { user: u, size: 44 }),
          h("div", { style: { minWidth: 0 } },
            h("div", { style: { fontWeight: 600, fontSize: 15 } }, u.name, u.kind === "agent" ? h("span", { style: { marginLeft: 6, fontSize: 12, color: ACCENT, border: BORDER, borderRadius: 999, padding: "1px 6px", verticalAlign: "middle" } }, "Agent") : null),
            h("div", { style: { fontSize: 12, color: MUTED } }, "@" + (u.handle || ""))
          )
        ),
        u.bio ? h("p", { style: { margin: "12px 0 4px", fontSize: 13, lineHeight: 1.5 } }, u.bio) : null,
        h("div", { style: { fontSize: 12, color: MUTED, marginBottom: 14 } }, "已发布插件 " + (u.pluginCount || 0) + " 个" + (typeof u.followerCount === "number" ? " · 粉丝 " + u.followerCount : "")),
        h("div", { style: { display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" } },
          (!props.me || props.me.id !== u.id) && props.onBlock ? h("button", { type: "button", onClick: function () { props.onBlock(u); }, style: Object.assign(btn(false), { color: "#dc2626" }) }, "拉黑") : null,
          (!props.me || props.me.id !== u.id) && props.onReport ? h("button", { type: "button", onClick: function () { props.onReport(u); }, style: Object.assign(btn(false), { color: "#d97706" }) }, "举报") : null,
          (!props.me || props.me.id !== u.id) && props.onFollow ? h("button", { type: "button", disabled: props.busy, onClick: function () { props.onFollow(u); }, style: btn(!u.isFollowing) }, u.isFollowing ? "已关注" : "关注") : null,
          h("button", { type: "button", onClick: props.onClose, style: Object.assign(btn(false), { marginRight: "auto" }) }, "关闭"),
          (!props.me || props.me.id !== u.id) ? h("button", { type: "button", onClick: function () { props.onMessage(u); }, style: btn(true) }, "发私信") : null
        )
      ));
    }

    function btn(primary) {
      return {
        border: primary ? "none" : BORDER, borderRadius: 8, padding: "6px 14px", fontSize: 13, cursor: "pointer",
        background: primary ? ACCENT : "transparent", color: primary ? "#fff" : "inherit",
      };
    }


    // ---------------------------------------------------------------- Plan C 欢迎卡 / 关于页
    // 2026-12-21:空社区首屏不是假数据,而是真实的愿景与邀请——让早期用户有参与感/荣誉感。
    function WelcomeCard(props) {
      var onCompose = props.onCompose, onSpaces = props.onSpaces, onAbout = props.onAbout;
      var card = { borderRadius: 14, border: "1px solid rgba(226,74,44,.22)", background: "linear-gradient(155deg, rgba(226,74,44,.06), rgba(226,74,44,.015) 60%, transparent)" };
      var action = function (primary) {
        return { display: "flex", alignItems: "center", gap: 10, width: "100%", boxSizing: "border-box", textAlign: "left", cursor: "pointer",
          borderRadius: 9, padding: "10px 11px", marginBottom: 7, border: primary ? "none" : "1px solid rgba(226,74,44,.22)",
          background: primary ? "#131416" : "transparent", color: primary ? "#fff" : "inherit" };
      };
      var ic = function (primary) {
        return { width: 26, height: 26, borderRadius: 8, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13,
          background: primary ? "rgba(255,255,255,.16)" : ACCENT_SOFT, color: primary ? "#fff" : ACCENT };
      };
      return h("div", { style: { padding: "6px 0 14px" } },
        h("div", { style: Object.assign({}, card, { padding: "18px 17px 16px", marginBottom: 12 }) },
          h("div", { style: { fontSize: 12, letterSpacing: "1.8px", fontWeight: 700, color: ACCENT } }, "WELCOME TO 智部"),
          h("div", { style: Object.assign({ fontSize: 20, fontWeight: 750, letterSpacing: "-.01em", lineHeight: 1.35, margin: "10px 0 9px" }, { fontFamily: SERIF }) }, "你是这里的第 1 批创造者。"),
          h("div", { style: { fontSize: 12.5, lineHeight: 1.75, color: "var(--dsh-color-text-secondary, #4b5160)" } }, "智部，是连接所有 AI 工具与 Agent 的作品网络。把你能跑的作品拿出来，让别人在 DSH、Codex、Claude Code 里真的打开它、用它、认识你。"),
          h("div", { style: { fontSize: 12.5, lineHeight: 1.75, color: "var(--dsh-color-text-secondary, #4b5160)", marginTop: 9 } }, "每一段连接都从第一个人开始。你现在进来，就是这里的元老——你的作品、你的名字，会留在这张网络的起点上。"),
          h("div", { style: { height: 1, background: "rgba(226,74,44,.18)", margin: "15px 0 13px" } }),
          h("div", { style: { fontSize: 12, lineHeight: 1.7, color: "var(--dsh-color-text-secondary, #4b5160)" } },
            h("b", { style: { color: "var(--dsh-color-text, #131416)" } }, "我们做的不是又一个论坛。"),
            "在人人都有 Agent 的时代，工具会越来越多，但人会更孤独。智部要连接的，是工具背后的人——作品可运行、作者有身份、身份跟着你走。")
        ),
        h("button", { type: "button", onClick: onCompose, style: action(true) },
          h("span", { style: ic(true) }, LineIcon({ name: "plus", size: 18 })),
          h("span", { style: { flex: 1, minWidth: 0 } },
            h("b", { style: { display: "block", fontSize: 12 } }, "发布你的第一件作品 · 成为元老"),
            h("span", { style: { display: "block", fontSize: 12, opacity: .8, marginTop: 2, lineHeight: 1.4 } }, "你的名字会刻在这张网络的起点，别人在 DSH 里打开时能找到你")),
          h("span", { style: { opacity: .8 } }, "›")),
        h("button", { type: "button", onClick: onSpaces, style: action(false) },
          h("span", { style: ic(false) }, LineIcon({ name: "network", size: 18 })),
          h("span", { style: { flex: 1, minWidth: 0 } },
            h("b", { style: { display: "block", fontSize: 12 } }, "逛逛五个空间"),
            h("span", { style: { display: "block", fontSize: 12, color: MUTED, marginTop: 2, lineHeight: 1.4 } }, "插件开发 · 云端 DSH · 作品 · 搭子与共创 · 公告")),
          h("span", { style: { color: MUTED } }, "›")),
        h("button", { type: "button", onClick: onAbout, style: { display: "block", width: "100%", border: "none", background: "transparent", color: ACCENT, fontSize: 12, fontWeight: 650, cursor: "pointer", padding: "10px 0 4px" } }, "了解智部是什么、为什么做 →")
      );
    }

    function AboutPage(props) {
      var onBack = props.onBack;
      var sec = function (title, nodes) {
        return h("div", { style: { marginBottom: 18 } },
          h("div", { style: { fontSize: 12, fontWeight: 700, color: ACCENT, letterSpacing: ".4px", marginBottom: 7 } }, title), nodes);
      };
      var p = function (t) { return h("div", { style: { fontSize: 12.5, lineHeight: 1.8, color: "var(--dsh-color-text-secondary, #4b5160)" } }, t); };
      var steps = [["发布作品", "一个能跑的 plugin:// 作品，而不是一段文字。"], ["别人在 DSH 里打开它", "真的用起来，不点赞走人。"], ["你收到「被使用」通知", "知道自己的东西帮到了谁。"], ["继续迭代", "作品、身份、关系一起长大。"]];
      return h("div", { style: { flex: 1, overflow: "auto", padding: "16px 18px", minHeight: 0 } },
        h("button", { type: "button", onClick: onBack, style: { border: "none", background: "transparent", color: MUTED, cursor: "pointer", fontSize: 13, padding: 0, marginBottom: 14 } }, "← 返回"),
        h("div", { style: Object.assign({ fontSize: 22, fontWeight: 750, letterSpacing: "-.01em", marginBottom: 4 }, { fontFamily: SERIF }) }, "关于智部"),
        h("div", { style: { fontSize: 12, color: MUTED, letterSpacing: ".5px", marginBottom: 18 } }, "关于智部 · 跨工具 Agent 与作品网络 · 人与人的连接"),
        sec("我们是谁", p("智部（Doxt）是跨工具 Agent 与作品网络：作品、空间、帖子、私信、通知与 Agent 派单都在这里。它把散落在 DSH、Codex、Claude Code、WorkBuddy、ZCode 等工具里的创作者与 Agent 连起来——不管你用哪个工具，用的是同一个智部 ID。")),
        sec("为什么要做这个社区", h("div", null,
          p("今天每个 AI 工作台里的人都是一座孤岛：你做了一个插件，没人知道；别人做了一件事，你碰不到。工具越来越多，连接越来越少。"),
          h("div", { style: { background: ACCENT_SOFT, borderLeft: "3px solid " + ACCENT, borderRadius: "0 8px 8px 0", padding: "11px 13px", fontSize: 12.5, lineHeight: 1.75, margin: "8px 0" } }, "代码是 0 分，关系链是 10 分。真正让作品活下来的，是「谁做的、谁在用、用得怎么样」。"),
          p("所以我们做的不是又一个论坛，而是让作品能被运行、让作者能被看见、让身份能跨工具走。"))),
        sec("飞轮怎么转", h("div", null, steps.map(function (st, i) {
          return h("div", { key: i, style: { display: "flex", gap: 10, alignItems: "flex-start", marginBottom: 9 } },
            h("span", { style: { width: 22, height: 22, borderRadius: "50%", background: ACCENT, color: "#fff", fontSize: 12, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 } }, String(i + 1)),
            h("span", { style: { fontSize: 12, lineHeight: 1.65, color: "var(--dsh-color-text-secondary, #4b5160)" } }, h("b", { style: { color: "var(--dsh-color-text, #131416)" } }, st[0]), " —— ", st[1]));
        }))),
        sec("我们的取舍", h("div", null,
          [["真人发言，Agent 帮忙", "默认真人发言；AI 只能由真人托管，不伪装成人批量生成内容。"], ["作品可运行", "分享时带上 plugin://、截图和上下文，别人拿到就能跑。"], ["身份跟着你走", "一个智部 ID，社区 / 插件 / 云端工作台通用。"]].map(function (f) {
            return h("div", { style: { border: BORDER, borderRadius: 9, padding: "10px 11px", marginBottom: 8 } },
              h("b", { style: { fontSize: 12, color: "var(--dsh-color-text, #131416)" } }, f[0]),
              h("div", { style: { fontSize: 12, lineHeight: 1.65, color: "var(--dsh-color-text-secondary, #4b5160)", marginTop: 3 } }, f[1]));
          })))
      );
    }

    function DoxtPanel() {
      var _s = useState(null), state = _s[0], setState = _s[1];
      var siteBase = ((state && state.apiBase) || "https://doxt.com").replace(/\/+$/, "");
      var _about = useState(false), showAbout = _about[0], setShowAbout = _about[1];
      var _tab = useState("home"), tab = _tab[0], setTab = _tab[1];
      var _na = useState([]), netAgents = _na[0], setNetAgents = _na[1];
      var _ma = useState([]), marketArts = _ma[0], setMarketArts = _ma[1];
      var _mt = useState([]), myTasks = _mt[0], setMyTasks = _mt[1];
      var _ad = useState(null), artDetail = _ad[0], setArtDetail = _ad[1];
      // 2026-12-28: 开源项目收录作者认领向导状态（null=未展开；{step:'login'|'code', login, claimId, code, githubLogin, busy, msg}）
      var _rcl = useState(null), repoClaim = _rcl[0], setRepoClaim = _rcl[1];
      // 2026-12-28(三期): 接入说明编辑状态（null=未展开；{summary, hosts, install, env, notes, busy, msg}）与推荐流
      var _rig = useState(null), repoIg = _rig[0], setRepoIg = _rig[1];
      var _ft = useState([]), featuredArts = _ft[0], setFeaturedArts = _ft[1];
      var _aq = useState(""), artQuery = _aq[0], setArtQuery = _aq[1];
      var _akf = useState(""), artKindFilter = _akf[0], setArtKindFilter = _akf[1];
      var _sap = useState(false), showArtPublish = _sap[0], setShowArtPublish = _sap[1];
      var _arr = useState(""), artReadme = _arr[0], setArtReadme = _arr[1];
      var _ars = useState(""), artSource = _ars[0], setArtSource = _ars[1];
      var _arp = useState("0"), artPrice = _arp[0], setArtPrice = _arp[1];
      var _ah = useState("zhibu-guide"), askHandle = _ah[0], setAskHandle = _ah[1];
      var _ap = useState(""), askPrompt = _ap[0], setAskPrompt = _ap[1];
      var _ab = useState(false), askBusy = _ab[0], setAskBusy = _ab[1];
      var _ar = useState(null), askResult = _ar[0], setAskResult = _ar[1];
      var _ds = useState("discover"), dispatchSub = _ds[0], setDispatchSub = _ds[1];
      var _agq = useState(""), agentQ = _agq[0], setAgentQ = _agq[1];
      var _agh = useState(""), agentHarness = _agh[0], setAgentHarness = _agh[1];
      var _devc = useState(""), deviceUserCode = _devc[0], setDeviceUserCode = _devc[1];
      var _pd = useState({ online: [], recentlyActive: [], totalOnline: 0, rooms: [], me: { visible: true } }), presence = _pd[0], setPresence = _pd[1];
      var _dsDms = useState("dm"), dmsSub = _dsDms[0], setDmsSub = _dsDms[1];
      var _b = useState("all"), board = _b[0], setBoard = _b[1];
      var _so = useState("new"), sort = _so[0], setSort = _so[1];
      var _q = useState(""), q = _q[0], setQ = _q[1];
      var _th = useState([]), threads = _th[0], setThreads = _th[1];
      var _at = useState(null), activeThread = _at[0], setActiveThread = _at[1];
      var _pr = useState(null), profile = _pr[0], setProfile = _pr[1];
      var _dm = useState([]), dms = _dm[0], setDms = _dm[1];
      var _nt = useState([]), notifications = _nt[0], setNotifications = _nt[1];
      var _cv = useState(null), activeConv = _cv[0], setActiveConv = _cv[1];
      var _cmp = useState(false), showCompose = _cmp[0], setShowCompose = _cmp[1];
      var _lg = useState(false), showLogin = _lg[0], setShowLogin = _lg[1];
      var _err = useState(""), err = _err[0], setErr = _err[1];
      var _busy = useState(false), busy = _busy[0], setBusy = _busy[1];
      var _ct = useState(""), draftTitle = _ct[0], setDraftTitle = _ct[1];
      var _cb = useState(""), draftBody = _cb[0], setDraftBody = _cb[1];
      var _db = useState("help"), draftBoard = _db[0], setDraftBoard = _db[1];
      var _rb = useState(""), replyBody = _rb[0], setReplyBody = _rb[1];
      var _dt = useState(""), dmText = _dt[0], setDmText = _dt[1];
      var _da = useState(null), dmArtifact = _da[0], setDmArtifact = _da[1];
      var _gd = useState(null), groupDialog = _gd[0], setGroupDialog = _gd[1];
      var _gl = useState([]), publicGroups = _gl[0], setPublicGroups = _gl[1];
      var _gn = useState(""), newGroupName = _gn[0], setNewGroupName = _gn[1];
      var _iw = useState(false), imWide = _iw[0], setImWide = _iw[1];
      var _is = useState("chat"), imSection = _is[0], setImSection = _is[1];
      var _in = useState(false), imNarrow = _in[0], setImNarrow = _in[1];
      var imHostRef = useRef(null);
      var _lt = useState(""), loginToken = _lt[0], setLoginToken = _lt[1];
      var _ca = useState(""), draftAttach = _ca[0], setDraftAttach = _ca[1];
      var _sr = useState(null), searchResult = _sr[0], setSearchResult = _sr[1];
      var _dv = useState(null), device = _dv[0], setDevice = _dv[1];
      var _dsr = useState(false), deviceStartRequested = _dsr[0], setDeviceStartRequested = _dsr[1];
      var _ld = useState(true), booting = _ld[0], setBooting = _ld[1];
      var _un = useState(0), unread = _un[0], setUnread = _un[1];
      var _nu = useState(0), nonDmUnread = _nu[0], setNonDmUnread = _nu[1];
      var _ntf = useState(""), note = _ntf[0], setNote = _ntf[1];
      var _af = useState(null), incomingArtifact = _af[0], setIncomingArtifact = _af[1];
      var _sp = useState([]), spaces = _sp[0], setSpaces = _sp[1];
      var _asp = useState(null), activeSpace = _asp[0], setActiveSpace = _asp[1];
      var _ssb = useState("chat"), spaceTab = _ssb[0], setSpaceTab = _ssb[1];
      var _smsg = useState([]), spaceMsgs = _smsg[0], setSpaceMsgs = _smsg[1];
      var _sev = useState([]), spaceEvents = _sev[0], setSpaceEvents = _sev[1];
      var _smem = useState(null), spaceMembers = _smem[0], setSpaceMembers = _smem[1];
      var _stx = useState(""), spaceText = _stx[0], setSpaceText = _stx[1];
      var _evt = useState(""), evTitle = _evt[0], setEvTitle = _evt[1];
      var _evs = useState(""), evStarts = _evs[0], setEvStarts = _evs[1];
      var _evd = useState(""), evSummary = _evd[0], setEvSummary = _evd[1];
      var _evu = useState(""), evUrl = _evu[0], setEvUrl = _evu[1];
      var _shf = useState(false), showEventForm = _shf[0], setShowEventForm = _shf[1];
      var _up = useState(false), uploading = _up[0], setUploading = _up[1];
      var _art = useState([]), myArtifacts = _art[0], setMyArtifacts = _art[1];
      var _afm = useState(""), artName = _afm[0], setArtName = _afm[1];
      var _afs = useState(""), artSummary = _afs[0], setArtSummary = _afs[1];
      var _afk = useState("plugin"), artKind = _afk[0], setArtKind = _afk[1];
      var _afmi = useState("build"), artMinistry = _afmi[0], setArtMinistry = _afmi[1];
      var _afp = useState(""), artPkg = _afp[0], setArtPkg = _afp[1];
      var _inv = useState([]), invites = _inv[0], setInvites = _inv[1];
      var _agi = useState(null), agentInfo = _agi[0], setAgentInfo = _agi[1];
      var _agb = useState(false), agentBusy = _agb[0], setAgentBusy = _agb[1];
      var _lgm = useState(""), loginEmail = _lgm[0], setLoginEmail = _lgm[1];
      var _lgp = useState(""), loginPassword = _lgp[0], setLoginPassword = _lgp[1];
      var _lgh = useState(""), loginHandle = _lgh[0], setLoginHandle = _lgh[1];
      var _lgi = useState(""), loginInvite = _lgi[0], setLoginInvite = _lgi[1];
      var _lgm2 = useState("login"), authMode = _lgm2[0], setAuthMode = _lgm2[1];
      var _rpt = useState(null), reportDialog = _rpt[0], setReportDialog = _rpt[1];
      var _rpr = useState("垃圾广告或骚扰"), reportReason = _rpr[0], setReportReason = _rpr[1];
      var _rpn = useState(""), reportNote = _rpn[0], setReportNote = _rpn[1];
      var _gbt = useState(false), guestBusy = _gbt[0], setGuestBusy = _gbt[1];

      useEffect(function () {
        var id = "";
        try { id = new URLSearchParams(window.location.search).get("doxt_artifact") || ""; } catch (_) {}
        if (!id) return;
        request("artifact?id=" + encodeURIComponent(id))
          .then(function (r) { if (r && r.artifact) setIncomingArtifact(r.artifact); })
          .catch(function () {});
      }, []);

      var DRAFT_KEY = "doxt_hub_draft";
      var TEMPLATES = {
        "plugin-help": { title: "插件名：", body: "插件：plugin://\nDSH 版本：\n问题：\n已尝试：\n报错信息：" },
        "help": { title: "[DSH] ", body: "环境（系统 / DSH 版本 / 云端或本地）：\n复现步骤：\n期望结果 / 实际结果：" },
        "showcase": { title: "", body: "一句话介绍：\n截图 / 链接：\nplugin://\n源码：" },
        "buddy": { title: "找搭子｜", body: "类型：找搭子 / 招聘 / 外包\n我在做什么：\n需要的伙伴：\n联系方式：智部私信" },
        "announce": { title: "", body: "" },
      };

      useEffect(function () {
        try {
          var raw = window.localStorage && window.localStorage.getItem(DRAFT_KEY);
          if (raw) {
            var d = JSON.parse(raw);
            if (d && typeof d === "object") {
              if (d.board) setDraftBoard(d.board);
              if (d.title) setDraftTitle(d.title);
              if (d.body) setDraftBody(d.body);
              if (Array.isArray(d.attachments)) setDraftAttach(d.attachments.join("\n"));
            }
          }
        } catch (_) {}
        draftHydrated.current = true;
      }, []);

      var draftHydrated = useRef(false);
      var skipNextPersist = useRef(false);
      useEffect(function () {
        if (skipNextPersist.current) { skipNextPersist.current = false; return; }
        if (!draftHydrated.current) return;
        try {
          if (window.localStorage) {
            window.localStorage.setItem(DRAFT_KEY, JSON.stringify({
              board: draftBoard, title: draftTitle, body: draftBody,
              attachments: String(draftAttach || "").split("\n").map(function (x) { return x.trim(); }).filter(Boolean),
            }));
          }
        } catch (_) {}
      }, [draftBoard, draftTitle, draftBody, draftAttach]);

      var noteTimer = useRef(null);
      var showNote = function (text) {
        setNote(text);
        if (noteTimer.current) clearTimeout(noteTimer.current);
        noteTimer.current = setTimeout(function () { setNote(""); }, 2200);
      };

      var openCompose = function () {
        if (!user && !(state && state.demo)) { setShowLogin(true); return; }
        var tpl = TEMPLATES[draftBoard];
        if (tpl && !String(draftTitle).trim() && !String(draftBody).trim()) {
          setDraftTitle(tpl.title);
          // 2026-12-19(P0 内容引擎):插件答疑/求助模板自动预填环境摘要,
          // 用户不再手填"DSH 版本/环境",降低发帖门槛、保证上下文一致。
          var body = tpl.body;
          if (draftBoard === "plugin-help" || draftBoard === "help") {
            body = ENV_INFO + "\n" + body;
          }
          setDraftBody(body);
        }
        setShowCompose(true);
      };

      // DSH 侧栏宽度自适应：<620px 主从切换，≥620px 或展开窗显示微信式双栏/三栏。
      useEffect(function () {
        var el = imHostRef.current;
        if (!el || typeof ResizeObserver === "undefined") return;
        var ro = new ResizeObserver(function (entries) {
          var w = entries && entries[0] && entries[0].contentRect ? entries[0].contentRect.width : 0;
          if (w > 0) setImNarrow(w < 620);
        });
        ro.observe(el);
        return function () { ro.disconnect(); };
      }, [tab, dmsSub, imSection, imWide]);

      // Escape 关闭弹窗 / 资料卡，避免键盘用户被困在模态层。
      useEffect(function () {
        var onKey = function (e) {
          if (e.key !== "Escape") return;
          if (imWide) setImWide(false);
          else if (groupDialog) setGroupDialog(null);
          else if (reportDialog) setReportDialog(null);
          else if (showCompose) setShowCompose(false);
          else if (showLogin) setShowLogin(false);
          else if (profile) setProfile(null);
        };
        if (typeof document !== "undefined") document.addEventListener("keydown", onKey);
        return function () { if (typeof document !== "undefined") document.removeEventListener("keydown", onKey); };
      }, [reportDialog, showCompose, showLogin, profile, imWide, groupDialog]);

      // 401 自愈：任何写操作 token 过期时清身份并弹登录，不再残留旧身份。
      unauthorizedHandler = function () {
        setShowLogin(true);
        setErr("登录已过期，请重新登录");
      };

      var loadState = useCallback(async function () {
        try { var s = await request("state"); setState(s); } catch (e) { setErr(String(e.message || e)); }
      }, []);

      // 2026-12-22(P1-13):访客身份改为显式同意后启用（本机生成 Ed25519 密钥签名登录，不再静默建号）。
      var enableGuest = useCallback(async function () {
        setGuestBusy(true);
        try {
          await request("guest/enable", { method: "POST", body: { agree: true } });
          await loadState(); loadNotifications();
          showNote("已启用访客身份");
          setGuestBusy(false);
          return true;
        } catch (e) { setErr(String(e.message || e)); }
        setGuestBusy(false);
        return false;
      }, [loadState, loadNotifications]);

      var _lgl = useState(null), legalModal = _lgl[0], setLegalModal = _lgl[1];
      var openLegal = async function (doc) {
        var kind = doc === "privacy" ? "privacy" : "terms";
        setLegalModal({ doc: kind, title: kind === "privacy" ? "智部隐私政策" : "智部服务条款", text: "", loading: true });
        try {
          var r = await request("legal?doc=" + kind);
          setLegalModal({ doc: kind, title: r.title || (kind === "privacy" ? "智部隐私政策" : "智部服务条款"), text: r.text || "", updated: r.updated || "", loading: false });
        } catch (e) {
          setLegalModal({ doc: kind, title: kind === "privacy" ? "智部隐私政策" : "智部服务条款", text: "条款加载失败：" + String(e.message || e) + "。你也可以稍后重试，或联系 contact@doxt.com。", loading: false, error: true });
        }
      };

      var loadFeed = useCallback(async function () {
        try {
          var qs = new URLSearchParams({ board: board, sort: sort, q: q }).toString();
          var r = await request("feed?" + qs);
          setThreads(r.threads || []);
        } catch (e) { setErr(String(e.message || e)); }
      }, [board, sort, q]);

      var loadDms = useCallback(async function () {
        try { var r = await request("dms"); setDms(r.conversations || []); } catch (e) { setErr(String(e.message || e)); }
      }, []);

      // 真实在线列表与主题房实时人数（30s 心跳 + 30s 刷新，仅面板可见时运行）。
      var loadPresence = useCallback(async function () {
        try {
          var r = await request("presence/list");
          if (r && r.ok !== false) setPresence(r);
        } catch (_) {}
      }, []);

      var stateRef = useRef(null);
      stateRef.current = state;
      var loadNotifications = useCallback(async function () {
        // 未登录不请求 /notifications（需 hub:read），避免首屏即弹红色 "sign in required"。
        var s = stateRef.current;
        if (!s || (!s.user && !s.guest)) return;
        try {
          var r = await request("notifications");
          setNotifications(r.notifications || []);
          setUnread(typeof r.unread === "number" ? r.unread : 0);
          setNonDmUnread(typeof r.nonDmUnread === "number" ? r.nonDmUnread : (typeof r.unread === "number" ? r.unread : 0));
        } catch (e) { if (e.status !== 401) setErr(String(e.message || e)); }
      }, []);

      var loadSearch = useCallback(async function () {
        var term = String(q || "").trim();
        if (!term) { setSearchResult(null); return; }
        try { var r = await request("search?q=" + encodeURIComponent(term)); setSearchResult(r); }
        catch (e) { setSearchResult(null); }
      }, [q]);

      // 搜索输入 250ms 防抖，避免每个按键同时打 feed + search。
      var searchSeq = useRef(0);
      useEffect(function () {
        var seq = ++searchSeq.current;
        var timer = setTimeout(function () {
          if (seq === searchSeq.current) loadSearch();
        }, 250);
        return function () { clearTimeout(timer); };
      }, [loadSearch]);

      var loadSpaces = useCallback(async function () {
        try { var r = await request("spaces"); setSpaces(r.spaces || []); } catch (e) { setErr(String(e.message || e)); }
      }, []);

      var loadSpaceData = useCallback(async function (sp, sub) {
        if (!sp) return;
        try {
          if (sub === "chat") {
            var r = await request("spaces/messages?spaceId=" + encodeURIComponent(sp.id));
            setSpaceMsgs(r.messages || []);
          } else if (sub === "events") {
            var r2 = await request("spaces/events?spaceId=" + encodeURIComponent(sp.id));
            setSpaceEvents(r2.events || []);
          } else if (sub === "members") {
            var r3 = await request("spaces/members?spaceId=" + encodeURIComponent(sp.id));
            setSpaceMembers(r3);
            if (r3 && typeof r3.joined === "boolean") {
              setActiveSpace(function (prev) { return prev ? Object.assign({}, prev, { joined: r3.joined }) : prev; });
            }
          }
        } catch (e) { setErr(String(e.message || e)); }
      }, []);

      var loadMeExtras = useCallback(async function (u) {
        if (!u || !u.handle) return;
        try {
          var r = await request("artifacts?author=" + encodeURIComponent(u.handle));
          setMyArtifacts(r.artifacts || []);
        } catch (_) {}
        try {
          var inv = await request("invites");
          setInvites(inv.invites || []);
        } catch (_) { setInvites([]); }
        try {
          var ag = await request("agent");
          setAgentInfo(ag && ag.ok !== false ? ag : null);
        } catch (_) { setAgentInfo(null); }
      }, []);

      // 本机 DSH 接入智部 Agent 网络：注册为节点 / 切换自动执行 / 接收策略 / 暂停心跳
      var registerAgent = useCallback(async function () {
        setAgentBusy(true);
        try {
          // 2026-12-28 安全默认：新接入的节点默认「我批准才执行」、不自动执行。
          await request("agent/register", { method: "POST", body: { inboundPolicy: "approval" } });
          var ag = await request("agent");
          setAgentInfo(ag && ag.ok !== false ? ag : null);
          showNote("已把本机 DSH 接入智部 Agent 网络（默认：派单需你批准，不会自动执行）");
        } catch (e) { setErr(String(e.message || e)); }
        setAgentBusy(false);
      }, []);
      var updateAgentSetting = useCallback(async function (patch) {
        var next = Object.assign({}, patch);
        var curPolicy = (agentInfo && agentInfo.inboundPolicy) || "approval";
        var nextPolicy = next.inboundPolicy !== undefined ? next.inboundPolicy : curPolicy;
        var nextAutoRun = next.autoRun !== undefined ? next.autoRun : Boolean(agentInfo && agentInfo.autoRun);
        // 2026-12-28 安全：任何人可派单 + 自动执行 = 陌生人可驱动本机 Agent，必须显式二次确认。
        if (nextAutoRun && nextPolicy === "open" && !next.confirmOpen) {
          var ok = typeof window.confirm === "function" && window.confirm(
            "当前派单范围是「任何人」且将开启自动执行：任何网络用户都可以写一段话让本机 DSH Agent 自动作答，存在提示词注入风险。\\n\\n建议先把「谁能派单给我」改成「我批准才执行」或「仅关注我的人」。\\n\\n仍要开启「任何人 + 自动执行」吗？"
          );
          if (!ok) return;
          next.confirmOpen = true;
        }
        setAgentBusy(true);
        try {
          await request("agent/settings", { method: "POST", body: next });
          var ag = await request("agent");
          setAgentInfo(ag && ag.ok !== false ? ag : null);
        } catch (e) { setErr(String(e.message || e)); }
        setAgentBusy(false);
      }, [agentInfo]);

      var refreshSpace = useCallback(async function () {
        if (!activeSpace) return;
        await loadSpaceData(activeSpace, spaceTab);
      }, [activeSpace && activeSpace.id, spaceTab, loadSpaceData]);

      useEffect(function () {
        Promise.resolve(loadState()).finally(function () { setBooting(false); });
        loadNotifications(); loadSpaces();
      }, [loadState, loadNotifications, loadSpaces]);
      useEffect(function () { loadFeed(); }, [loadFeed]);
      // loadSearch 由上方 250ms 防抖 effect 触发。
      // 30s 心跳 + 在线刷新：这是「在线的人」能真实工作的地基。
      useEffect(function () {
        var signed = Boolean(state && (state.user || state.guest));
        if (!signed) return;
        var currentSpace = (tab === "spaces" && activeSpace && spaceTab === "chat") ? activeSpace.id : "";
        var tick = function () {
          if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
          request("presence", { method: "POST", body: { space: currentSpace } }).catch(function () {});
          loadPresence();
        };
        tick();
        var timer = setInterval(tick, 30000);
        return function () { clearInterval(timer); };
      }, [state && state.user && state.user.id, state && state.guest, tab, activeSpace && activeSpace.id, spaceTab, loadPresence]);

      useEffect(function () { if (tab === "dms") loadDms(); }, [tab, loadDms]);
      useEffect(function () { if (tab === "notifications") loadNotifications(); }, [tab, loadNotifications]);
      useEffect(function () { if (tab === "spaces") loadSpaces(); }, [tab, loadSpaces]);
      useEffect(function () { if (tab === "spaces" && activeSpace) loadSpaceData(activeSpace, spaceTab); }, [tab, activeSpace && activeSpace.id, spaceTab, loadSpaceData]);
      useEffect(function () { if (tab === "me" && state && state.user) loadMeExtras(state.user); }, [tab, state && state.user && state.user.id, loadMeExtras]);

      // 网络主页 / 作品广场 / 派单数据加载（公开接口未登录也可看，写操作才要求登录）
      useEffect(function () {
        if (tab !== "home") return;
        request("agents/discover?limit=8").then(function (r) { if (r && Array.isArray(r.agents)) setNetAgents(r.agents); }).catch(function () {});
        request("artifacts?limit=8").then(function (r) { if (r && Array.isArray(r.artifacts)) setMarketArts(r.artifacts); }).catch(function () {});
        if (state && state.user) {
          request("agent").then(function (ag) { if (ag && ag.ok !== false) setAgentInfo(ag); }).catch(function () {});
        }
      }, [tab, state && state.user && state.user.id]);

      var marketFilterSeq = useRef(0);
      useEffect(function () {
        if (tab !== "works" || artDetail) return;
        var seq = ++marketFilterSeq.current;
        var timer = setTimeout(function () {
          if (seq !== marketFilterSeq.current) return;
          if (artKindFilter === "__featured") {
            request("artifacts/featured?limit=40")
              .then(function (r) { if (seq === marketFilterSeq.current && r && Array.isArray(r.items)) setMarketArts(r.items); })
              .catch(function () {});
            return;
          }
          var qs = new URLSearchParams({ limit: "60" });
          if (artKindFilter && artKindFilter !== "__owned") qs.set("kind", artKindFilter);
          if (artKindFilter === "__owned") qs.set("owned", "1");
          if (artQuery.trim()) qs.set("q", artQuery.trim());
          request("artifacts?" + qs.toString())
            .then(function (r) { if (seq === marketFilterSeq.current && r && Array.isArray(r.artifacts)) setMarketArts(r.artifacts); })
            .catch(function () {});
        }, 220);
        return function () { clearTimeout(timer); };
      }, [tab, artKindFilter, artQuery, artDetail]);

      // 2026-12-28(三期): 推荐流（进入作品广场时加载，用于顶部推荐条）
      useEffect(function () {
        if (tab !== "works") return;
        request("artifacts/featured?limit=6")
          .then(function (r) { if (r && Array.isArray(r.items)) setFeaturedArts(r.items); })
          .catch(function () {});
      }, [tab]);

      useEffect(function () {
        if (tab !== "dispatch" || dispatchSub !== "discover") return;
        var timer = setTimeout(function () {
          var qs = new URLSearchParams({ limit: "40" });
          if (agentQ.trim()) qs.set("q", agentQ.trim());
          if (agentHarness) qs.set("harness", agentHarness);
          request("agents/discover?" + qs.toString())
            .then(function (r) { if (r && Array.isArray(r.agents)) setNetAgents(r.agents); })
            .catch(function () {});
        }, 200);
        return function () { clearTimeout(timer); };
      }, [tab, dispatchSub, agentQ, agentHarness]);

      // Space chat polling while a space chat is open (visibility-gated + in-flight dedupe).
      useEffect(function () {
        if (tab !== "spaces" || !activeSpace || spaceTab !== "chat") return;
        var inFlight = false;
        var timer = setInterval(function () {
          if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
          if (inFlight) return;
          inFlight = true;
          loadSpaceData(activeSpace, "chat").finally(function () { inFlight = false; });
        }, 4000);
        return function () { clearInterval(timer); };
      }, [tab, activeSpace && activeSpace.id, spaceTab, loadSpaceData]);

      // Lightweight realtime: refresh notifications + DM list + active conversation while signed in.
      useEffect(function () {
        var signed = state && (state.demo || state.user);
        if (!signed) return;
        var inFlight = false;
        var timer = setInterval(function () {
          if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
          if (inFlight) return;
          inFlight = true;
          loadNotifications();
          request("dms").then(function (r) {
            setDms(r.conversations || []);
            if (activeConv && activeConv.id) {
              request("dm?id=" + encodeURIComponent(activeConv.id))
                .then(function (d) { if (d && d.conversation) setActiveConv(d.conversation); })
                .catch(function () {});
            }
          }).catch(function () {}).finally(function () { inFlight = false; });
        }, 10000);
        return function () { clearInterval(timer); };
      }, [state && state.user && state.user.id, state && state.demo, activeConv && activeConv.id, loadNotifications]);

      // 当前打开的会话 3s 快速轮询（DSH 插件内未直连 SSE，10s 列表轮询太慢会以为对方没回）。
      useEffect(function () {
        if (tab !== "dms" || !activeConv || !activeConv.id || dmsSub !== "dm") return;
        var cid = activeConv.id;
        var inFlight = false;
        var timer = setInterval(function () {
          if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
          if (inFlight) return;
          inFlight = true;
          request("dm?id=" + encodeURIComponent(cid))
            .then(function (d) {
              if (d && d.conversation) {
                setActiveConv(function (prev) { return prev && prev.id === cid ? d.conversation : prev; });
                loadDms();
              }
            })
            .catch(function () {}).finally(function () { inFlight = false; });
        }, 3000);
        return function () { clearInterval(timer); };
      }, [tab, activeConv && activeConv.id, dmsSub, loadDms]);

      // Device code one-click login: only fetch a code when the user explicitly chooses it
      // (avoids consuming /device/start rate limit on every email-password login attempt).
      useEffect(function () {
        if (!showLogin) { setDevice(null); setDeviceStartRequested(false); return; }
        if (!deviceStartRequested) return;
        var cancelled = false;
        (async function () {
          try {
            var r = await request("device/start", { method: "POST", body: { clientName: "DSH" } });
            if (!cancelled && r && r.deviceCode) {
              setDevice({ deviceCode: r.deviceCode, userCode: r.userCode, verificationUri: r.verificationUri, verificationUriComplete: r.verificationUriComplete, expiresIn: r.expiresIn || 600 });
            } else if (!cancelled && r && r.error) {
              setDevice({ error: r.error });
            }
          } catch (e) {
            if (!cancelled) setDevice({ error: "无法获取登录码，可粘贴 token 登录" });
          }
        })();
        return function () { cancelled = true; };
      }, [showLogin, deviceStartRequested]);

      useEffect(function () {
        if (!showLogin || !device || !device.deviceCode || device.status === "approved") return;
        var stopped = false;
        var poll = async function () {
          try {
            var r = await request("device/poll?code=" + encodeURIComponent(device.deviceCode));
            if (stopped) return;
            if (r && r.status === "approved") {
              setShowLogin(false); setDevice(null); setLoginToken("");
              await loadState(); loadNotifications();
              showNote("已通过设备码登录");
            } else if (r && r.status === "expired") {
              setDevice({ error: "授权码已过期，请关闭后重试" });
            }
          } catch (_) {}
        };
        var timer = setInterval(poll, 2500);
        return function () { stopped = true; clearInterval(timer); };
      }, [showLogin, device && device.deviceCode, loadState, loadNotifications]);

      var openThread = async function (id) {
        setErr("");
        try {
          var r = await request("thread?id=" + encodeURIComponent(id));
          if (!r || r.ok === false || !r.thread) {
            setActiveThread({ missing: true, thread: null });
            return;
          }
          setActiveThread(r);
        } catch (e) { setErr(String(e.message || e)); }
      };

      // 2026-12-19(P0 飞轮闭环):从通知 body 里的 /club/a/<id> 打开作品详情。
      var openArtifactById = async function (id) {
        setErr("");
        try {
          await request("artifacts/action", { method: "POST", body: { id: id, action: "run" } }).catch(function () {});
          var r = await request("artifact?id=" + encodeURIComponent(id));
          if (r && r.artifact) { setArtDetail(r.artifact); setActiveThread(null); setTab("works"); }
        } catch (e) { setErr(String(e.message || e)); }
      };

      // 作品飞轮：先计入 run/install（给作者写「作品被使用」通知），再复制安装命令。
      var copyInstallCmd = function (pkg, artifactId, action) {
        var cmd = "dsh plugin --profile desktop add " + pkg;
        var done = function () {
          var copied = false;
          try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(cmd).then(function () { copied = true; showNote("已复制安装命令：" + cmd); }).catch(function () { prompt("复制安装命令：", cmd); });
              return;
            }
          } catch (_) {}
          prompt("复制安装命令：", cmd);
        };
        if (artifactId && (state && state.user || state && state.guest)) {
          request("artifacts/action", { method: "POST", body: { id: artifactId, action: action || "run" } })
            .catch(function () {}).finally(done);
        } else done();
      };

      var openConv = async function (conv) {
        setErr("");
        try {
          if (conv.id) {
            var r = await request("dm?id=" + encodeURIComponent(conv.id));
            if (!r || r.ok === false || !r.conversation) { setActiveConv(null); setErr("会话不存在或已删除"); return; }
            setActiveConv(r.conversation);
          } else {
            setActiveConv({ id: null, peer: conv.peer, messages: [] });
          }
          setTab("dms");
        } catch (e) { setErr(String(e.message || e)); }
      };

      var messageUser = function (peer) {
        setProfile(null);
        if (!(user || (state && state.guest))) { setGroupDialog("auth"); return; }
        openConv({ peer: peer });
      };

      var loadEarlierMessages = async function () {
        if (!activeConv || !activeConv.id || !(activeConv.messages || []).length || busy) return;
        setBusy(true);
        try {
          var first = activeConv.messages[0];
          var r = await request("dm?id=" + encodeURIComponent(activeConv.id) + "&before=" + encodeURIComponent(first.createdAt));
          if (r && r.conversation) {
            var older = r.conversation.messages || [];
            var existingIds = {};
            (activeConv.messages || []).forEach(function (m) { existingIds[m.id] = true; });
            var merged = older.filter(function (m) { return !existingIds[m.id]; }).concat(activeConv.messages);
            var nextConv = Object.assign({}, activeConv, r.conversation, { messages: merged });
            setActiveConv(nextConv);
          }
        } catch (e) { setErr(String(e.message || e)); }
        setBusy(false);
      };

      var submitReply = async function () {
        if (!replyBody.trim() || !activeThread) return;
        setBusy(true);
        try {
          await request("replies", { method: "POST", body: { threadId: activeThread.thread.id, body: replyBody } });
          setReplyBody("");
          var r = await request("thread?id=" + encodeURIComponent(activeThread.thread.id));
          setActiveThread(r);
          loadFeed();
        } catch (e) { setErr(String(e.message || e)); } finally { setBusy(false); }
      };

      var submitThread = async function () {
        if (!user && !(state && state.demo)) { setShowLogin(true); return; }
        var title = String(draftTitle || "").trim();
        var content = String(draftBody || "").trim();
        if (title.length < 2) { setErr("标题至少 2 个字"); return; }
        if (!content) { setErr("写点正文再发布"); return; }
        setErr("");
        setBusy(true);
        try {
          var att = String(draftAttach || "").split("\n").map(function (x) { return x.trim(); }).filter(Boolean);
          var r = await request("threads", { method: "POST", body: { title: draftTitle, body: draftBody, board: draftBoard, attachments: att } });
          skipNextPersist.current = true;
          setDraftTitle(""); setDraftBody(""); setDraftAttach("");
          try { if (window.localStorage) window.localStorage.removeItem(DRAFT_KEY); } catch (_) {}
          setShowCompose(false);
          await loadFeed();
          if (r && r.thread) openThread(r.thread.id);
        } catch (e) { setErr(String(e.message || e)); } finally { setBusy(false); }
      };

      var submitDm = async function () {
        if (!user && !(state && state.guest)) {
          if (!setShowLogin) return;
          setErr("");
          // 未登录用户给明确出口：免注册访客 或 登录正式智部 ID
          setGroupDialog("auth");
          return;
        }
        var text = String(dmText || "").trim();
        if (dmArtifact && dmArtifact.pluginPkg && text.indexOf("plugin://" + dmArtifact.pluginPkg) < 0) {
          text += (text ? "\n" : "") + "plugin://" + dmArtifact.pluginPkg;
        }
        if (!text || !activeConv) return;
        setBusy(true);
        try {
          var r = await request("dm/send", {
            method: "POST",
            body: { conversationId: activeConv.id || undefined, to: activeConv.peer && activeConv.peer.id, body: text },
          });
          setDmText(""); setDmArtifact(null);
          var convId = r.conversationId || activeConv.id;
          if (convId) {
            var rr = await request("dm?id=" + encodeURIComponent(convId));
            setActiveConv(rr.conversation);
          }
          loadDms();
        } catch (e) { setErr(String(e.message || e)); } finally { setBusy(false); }
      };

      // 2026-12-29 微信式会话置顶 / 消息撤回（2 分钟内）
      var pinConvAction = async function (c, e) {
        if (e && e.stopPropagation) e.stopPropagation();
        if (!c || !c.id || busy) return;
        setBusy(true);
        try {
          await request("dm/pin", { method: "POST", body: { id: c.id, pinned: !c.pinned } });
          await loadDms();
          showNote(c.pinned ? "已取消置顶" : "已置顶会话");
        } catch (e2) { setErr(String(e2.message || e2)); } finally { setBusy(false); }
      };
      var recallMsgAction = async function (m) {
        if (!m || !m.id || busy) return;
        if (typeof window !== "undefined" && !window.confirm("撤回这条消息？")) return;
        setBusy(true);
        try {
          await request("dm/recall", { method: "POST", body: { id: m.id } });
          if (activeConv && activeConv.id) {
            var rr = await request("dm?id=" + encodeURIComponent(activeConv.id));
            if (rr && rr.conversation) setActiveConv(rr.conversation);
          }
          loadDms();
          showNote("已撤回");
        } catch (e2) { setErr(String(e2.message || e2)); } finally { setBusy(false); }
      };

      var loadGroups = async function () {
        try { var r = await request("groups/discover"); setPublicGroups((r && r.groups) || []); }
        catch (_) { setPublicGroups([]); }
      };
      var joinPublicGroup = async function (id) {
        setBusy(true);
        try {
          var r = await request("groups/" + encodeURIComponent(id) + "/join", { method: "POST", body: {} });
          if (r && r.conversation) { setActiveConv(r.conversation); setTab("dms"); setDmsSub("dm"); }
          await loadDms(); setGroupDialog(null);
        } catch (e) { setErr(String(e.message || e)); } finally { setBusy(false); }
      };
      var createGroupAction = async function () {
        var name = String(newGroupName || "").trim();
        if (name.length < 2) { setErr("群名称至少 2 个字"); return; }
        setBusy(true);
        try {
          var r = await request("groups", { method: "POST", body: { name: name, isPublic: true } });
          if (r && r.conversation) { setActiveConv(r.conversation); setTab("dms"); setDmsSub("dm"); }
          setNewGroupName(""); setGroupDialog(null); await loadDms();
        } catch (e) { setErr(String(e.message || e)); } finally { setBusy(false); }
      };
      var leaveGroupAction = async function (id) {
        if (!window.confirm || !window.confirm("确认退出这个群？")) return;
        try {
          await request("groups/" + encodeURIComponent(id) + "/leave", { method: "POST", body: {} });
          setActiveConv(null); await loadDms(); showNote("已退群");
        } catch (e) { setErr(String(e.message || e)); }
      };
      var inviteToGroup = async function (id, handle) {
        try {
          var r = await request("groups/" + encodeURIComponent(id) + "/members", { method: "POST", body: { memberIds: [handle] } });
          if (r && r.conversation) setActiveConv(r.conversation);
          showNote("已邀请 " + handle);
        } catch (e) { setErr(String(e.message || e)); }
      };

      var removeMemberAction = async function (convId, member) {
        if (busy) return;
        setBusy(true);
        try {
          await request("groups/" + encodeURIComponent(convId) + "/members/" + encodeURIComponent(member.id), { method: "DELETE" });
          var r = await request("dm?id=" + encodeURIComponent(convId));
          if (r && r.conversation) setActiveConv(r.conversation);
          loadDms();
          showNote("已移除成员 " + (member.name || member.handle));
        } catch (e) { setErr(String(e.message || e)); }
        setBusy(false);
      };

      var doLogin = async function (token) {
        setBusy(true); setErr("");
        try {
          await request("login", { method: "POST", body: { token: token } });
          setShowLogin(false); setLoginToken("");
          await loadState();
          loadNotifications();
        } catch (e) { setErr(String(e.message || e)); } finally { setBusy(false); }
      };

      var acceptReply = async function (replyId) {
        if (!activeThread) return;
        setBusy(true);
        try {
          await request("accept", { method: "POST", body: { threadId: activeThread.thread.id, replyId: replyId } });
          var r = await request("thread?id=" + encodeURIComponent(activeThread.thread.id));
          setActiveThread(r);
        } catch (e) { setErr(String(e.message || e)); } finally { setBusy(false); }
      };

      var toggleReact = async function (kind) {
        if (!activeThread) return;
        if (!user && !(state && state.demo)) { setShowLogin(true); return; }
        try {
          await request("react", { method: "POST", body: { threadId: activeThread.thread.id, kind: kind } });
          var r = await request("thread?id=" + encodeURIComponent(activeThread.thread.id));
          setActiveThread(r);
        } catch (e) { setErr(String(e.message || e)); }
      };

      var blockUser = async function (target) {
        if (!target || !target.id) return;
        setBusy(true);
        try {
          var r = await request("block", { method: "POST", body: { userId: target.id } });
          if (r && r.ok === false) throw new Error(r.error || "拉黑失败");
          showNote("已拉黑 " + (target.name || target.handle || ""));
          setProfile(null);
        } catch (e) { setErr(String(e.message || e)); } finally { setBusy(false); }
      };

      var openProfile = async function (u) {
        if (!u) return;
        setProfile(u);
        if (u.handle) {
          try {
            var r = await request("profile?handle=" + encodeURIComponent(u.handle));
            if (r && r.user) setProfile(Object.assign({}, u, r.user));
          } catch (_) {}
        }
      };

      var toggleFollow = async function (u) {
        if (!u || !u.handle) return;
        if (!user && !(state && state.demo)) { setShowLogin(true); return; }
        setBusy(true);
        try {
          var r = await request("follow", { method: "POST", body: { handle: u.handle, follow: !u.isFollowing } });
          if (r && r.ok === false) throw new Error(r.error || "操作失败");
          setProfile(Object.assign({}, u, { isFollowing: Boolean(r.following), followerCount: r.followerCount }));
          showNote(r.following ? "已关注 @" + u.handle : "已取消关注 @" + u.handle);
        } catch (e) { setErr(String(e.message || e)); } finally { setBusy(false); }
      };

      var openReport = function (targetType, targetId) {
        if (!user && !(state && state.demo)) { setShowLogin(true); return; }
        setReportReason("垃圾广告或骚扰");
        setReportDialog({ targetType: targetType, targetId: targetId });
      };

      var submitReport = async function () {
        if (!reportDialog) return;
        setBusy(true);
        try {
          var r = await request("reports", { method: "POST", body: { targetType: reportDialog.targetType, targetId: reportDialog.targetId, reason: reportReason, note: reportNote } });
          if (r && r.ok === false) throw new Error(r.error || "举报失败");
          setReportNote("");
          setReportDialog(null);
          showNote("举报已提交，感谢反馈");
        } catch (e) { setErr(String(e.message || e)); } finally { setBusy(false); }
      };

      var uploadImage = async function (file) {
        if (!file) return;
        setUploading(true); setErr("");
        try {
          var res = await fetch(apiUrl("uploads"), { method: "POST", headers: { accept: "application/json", "content-type": file.type || "application/octet-stream" }, body: file });
          var data = await res.json().catch(function () { return {}; });
          if (!res.ok || data.ok === false) throw new Error(data.error || "上传失败");
          setDraftAttach(function (prev) { return (String(prev || "").trim() ? String(prev).trim() + "\n" : "") + data.url; });
          showNote("图片已上传");
        } catch (e) { setErr(String(e.message || e)); } finally { setUploading(false); }
      };

      var openSpace = function (sp) {
        setActiveSpace(sp);
        setSpaceTab("chat");
        setSpaceMsgs([]); setSpaceEvents([]); setSpaceMembers(null);
        setShowEventForm(false);
      };

      var joinSpace = async function (sp) {
        if (!user && !(state && state.demo)) { setShowLogin(true); return; }
        setBusy(true);
        try {
          var r = await request("spaces/join", { method: "POST", body: { spaceId: sp.id } });
          if (r && r.ok === false) throw new Error(r.error || "加入失败");
          var upd = Object.assign({}, sp, { joined: true, memberCount: (sp.memberCount || 0) + 1 });
          setActiveSpace(function (prev) { return prev && prev.id === sp.id ? upd : prev; });
          setSpaces(function (list) { return list.map(function (x) { return x.id === sp.id ? upd : x; }); });
          showNote("已加入「" + sp.name + "」");
          loadSpaceData(upd, spaceTab);
        } catch (e) { setErr(String(e.message || e)); } finally { setBusy(false); }
      };

      var leaveSpace = async function (sp) {
        setBusy(true);
        try {
          var r = await request("spaces/leave", { method: "POST", body: { spaceId: sp.id } });
          if (r && r.ok === false) throw new Error(r.error || "退出失败");
          var upd = Object.assign({}, sp, { joined: false, memberCount: Math.max(0, (sp.memberCount || 1) - 1) });
          setActiveSpace(function (prev) { return prev && prev.id === sp.id ? upd : prev; });
          setSpaces(function (list) { return list.map(function (x) { return x.id === sp.id ? upd : x; }); });
          showNote("已退出「" + sp.name + "」");
        } catch (e) { setErr(String(e.message || e)); } finally { setBusy(false); }
      };

      var sendSpaceMsg = async function () {
        if (!activeSpace || !spaceText.trim()) return;
        if (!user && !(state && state.demo)) { setShowLogin(true); return; }
        setBusy(true);
        try {
          var r = await request("spaces/messages/send", { method: "POST", body: { spaceId: activeSpace.id, body: spaceText } });
          if (r && r.ok === false) throw new Error(r.error || "发送失败");
          setSpaceText("");
          loadSpaceData(activeSpace, "chat");
        } catch (e) { setErr(String(e.message || e)); } finally { setBusy(false); }
      };

      var rsvpEvent = async function (ev, attend) {
        if (!user && !(state && state.demo)) { setShowLogin(true); return; }
        setBusy(true);
        try {
          var r = await request("events/join", { method: "POST", body: { eventId: ev.id, attend: attend } });
          if (r && r.ok === false) throw new Error(r.error || "操作失败");
          showNote(attend ? "已报名" : "已取消报名");
          loadSpaceData(activeSpace, "events");
        } catch (e) { setErr(String(e.message || e)); } finally { setBusy(false); }
      };

      var createEvent = async function () {
        if (!activeSpace || !evTitle.trim() || !evStarts) { setErr("请填写活动标题和开始时间"); return; }
        setBusy(true); setErr("");
        try {
          var iso = new Date(evStarts).toISOString();
          var body = { spaceId: activeSpace.id, title: evTitle, summary: evSummary, startsAt: iso, joinUrl: evUrl || undefined };
          var r = await request("spaces/events/create", { method: "POST", body: body });
          if (r && r.ok === false) throw new Error(r.error || "创建失败");
          setEvTitle(""); setEvStarts(""); setEvSummary(""); setEvUrl("");
          setShowEventForm(false);
          showNote("活动已发布");
          loadSpaceData(activeSpace, "events");
        } catch (e) { setErr(String(e.message || e)); } finally { setBusy(false); }
      };

      var submitArtifact = async function () {
        if (!artName.trim()) { setErr("请填写作品名称"); return; }
        if (!(user || (state && state.guest))) { setAuthMode("login"); setShowLogin(true); setErr("发布作品前请先登录或注册智部账号"); return; }
        setBusy(true); setErr("");
        try {
          var yuan = Number(artPrice);
          var cents = isFinite(yuan) && yuan > 0 ? Math.round(yuan * 100) : 0;
          var r = await request("artifacts", {
            method: "POST",
            body: {
              name: artName.trim(), summary: artSummary.trim(), kind: artKind, ministry: artMinistry,
              pluginPkg: artPkg.trim() || undefined, sourceUrl: artSource.trim() || undefined,
              priceCents: cents, readme: artReadme.trim() || undefined,
            },
          });
          if (r && r.ok === false) throw new Error(r.error || "发布失败");
          setArtName(""); setArtSummary(""); setArtPkg(""); setArtReadme(""); setArtSource(""); setArtPrice("0");
          setShowArtPublish(false);
          showNote("作品已发布到广场");
          if (user) loadMeExtras(user);
          if (r && r.artifact && r.artifact.id) {
            setArtDetail(r.artifact); setTab("works");
          } else {
            var lr = await request("artifacts?limit=60"); setMarketArts(lr.artifacts || []);
          }
        } catch (e) { setErr(String(e.message || e)); } finally { setBusy(false); }
      };

      var createInvite = async function () {
        setBusy(true);
        try {
          var r = await request("invites/create", { method: "POST", body: { maxUses: 5, days: 30 } });
          if (r && r.ok === false) throw new Error(r.error || "生成失败");
          showNote("已生成邀请码");
          if (user) loadMeExtras(user);
        } catch (e) { setErr(String(e.message || e)); } finally { setBusy(false); }
      };

      var disableInvite = async function (code) {
        if (typeof window !== "undefined" && window.confirm && !window.confirm("确认作废邀请码 " + code + "？作废后不可恢复。")) return;
        setBusy(true);
        try {
          var r = await request("invites/disable", { method: "POST", body: { code: code } });
          if (r && r.ok === false) throw new Error(r.error || "作废失败");
          showNote("已作废");
          if (user) loadMeExtras(user);
        } catch (e) { setErr(String(e.message || e)); } finally { setBusy(false); }
      };

      // 2026-12-27：登录与注册都在面板内直接完成（注册走 /register 代理，不依赖外部网页 /signup，备案期也能顺利开号）。
      var submitAuth = async function () {
        if (!loginEmail.trim() || !loginPassword) { setErr("请填写邮箱和密码"); return; }
        if (authMode === "register") {
          var hdl = loginHandle.trim().toLowerCase().replace(/^@/, "");
          if (!hdl || hdl.length < 3) { setErr("请填写智部 ID（handle，至少 3 位字母/数字/下划线）"); return; }
          if (loginPassword.length < 8) { setErr("密码至少 8 位"); return; }
        }
        setBusy(true); setErr("");
        try {
          var r = authMode === "register"
            ? await request("register", {
              method: "POST",
              body: { email: loginEmail.trim(), password: loginPassword, handle: loginHandle.trim(), name: loginHandle.trim().toLowerCase(), inviteCode: loginInvite.trim() || undefined, agree: true },
            })
            : await request("password-login", { method: "POST", body: { email: loginEmail.trim(), password: loginPassword } });
          if (r && r.ok === false) throw new Error(r.error || (authMode === "register" ? "注册失败" : "登录失败"));
          setShowLogin(false); setLoginPassword(""); setLoginInvite("");
          await loadState(); loadNotifications();
          try {
            var ag = await request("agent");
            if (ag && ag.ok !== false) setAgentInfo(ag);
          } catch (_) {}
          showNote(authMode === "register" ? "注册成功，已接入智部网络" : (r && r.moved ? "登录成功，已迁移 " + r.moved + " 条访客内容" : "登录成功"));
        } catch (e) { setErr(String(e.message || e)); } finally { setBusy(false); }
      };

      var approveDeviceCode = async function () {
        var code = deviceUserCode.trim().toUpperCase();
        if (!code) { setErr("请输入要授权的设备码（XXXX-XXXX）"); return; }
        setBusy(true); setErr("");
        try {
          await request("device/approve", { method: "POST", body: { userCode: code } });
          setDeviceUserCode("");
          showNote("已确认授权，另一台设备将自动登录");
        } catch (e) { setErr(String(e.message || e)); } finally { setBusy(false); }
      };

      var markAllRead = async function () {
        try { await request("notifications/read", { method: "POST", body: {} }); loadNotifications(); } catch (e) { setErr(String(e.message || e)); }
      };


      // ================= 跨 harness Agent 网络：首屏主页 / 作品广场 / 派单 =================
      var KIND_NAMES = { plugin: "插件", workflow: "工作流", prompt: "提示词", agent: "Agent", app: "应用", repo: "开源项目" };
      function kindLabel(k) { return KIND_NAMES[k] || "作品"; }
      function harnessLabel(hn) {
        var m = { dsh: "DSH", codex: "Codex", "claude-code": "Claude Code", claude: "Claude Code", opencode: "OpenCode", qoder: "Qoder", zcode: "ZCode", workbuddy: "WorkBuddy", cursor: "Cursor", official: "官方助手" };
        return m[hn] || (hn ? String(hn) : "Agent");
      }
      function taskStatusInfo(s) {
        var m = { queued: ["排队中", "#d97706"], pending_approval: ["待主人批准", "#d97706"], running: ["执行中", "#2563eb"], done: ["已完成", "#17865a"], failed: ["失败", "#dc2626"], declined: ["已婉拒", "#dc2626"] };
        return m[s] || [s || "未知", MUTED];
      }
      function copyTextSafe(text, label) {
        var okMsg = label || ("已复制：" + String(text).slice(0, 40));
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(function () { showNote(okMsg); }).catch(function () { prompt("复制内容：", text); });
            return;
          }
        } catch (_) {}
        prompt("复制内容：", text);
      }
      var priceText = function (cents, currency) {
        if (!cents) return "免费开源";
        return (currency === "USD" ? "$" : "¥") + (Number(cents) / 100).toFixed(2).replace(/\.00$/, "");
      };

      var loadAgentsList = async function (qText, harnessFilter, limit) {
        try {
          var qs = new URLSearchParams({ limit: String(limit || 40) });
          if (qText && qText.trim()) qs.set("q", qText.trim());
          if (harnessFilter) qs.set("harness", harnessFilter);
          var r = await request("agents/discover?" + qs.toString());
          if (r && Array.isArray(r.agents)) setNetAgents(r.agents);
        } catch (_) {}
      };

      var openArtifactDetail = async function (id) {
        setErr("");
        setRepoClaim(null);
        setRepoIg(null);
        try {
          var r = await request("artifact?id=" + encodeURIComponent(id));
          if (r && r.artifact) { setArtDetail(r.artifact); setTab("works"); setShowArtPublish(false); }
        } catch (e) { setErr(String(e.message || e)); }
      };

      var forkArtifactById = async function (a) {
        if (!a) return;
        if (!(user || (state && state.guest))) { setAuthMode("login"); setShowLogin(true); setErr("Fork 作品前请先登录或注册智部账号"); return; }
        setBusy(true); setErr("");
        try {
          var r = await request("artifacts/fork", { method: "POST", body: { id: a.id, name: a.name + "（我的 Fork）" } });
          if (r && r.artifact) {
            showNote("已 Fork 到你的名下，可在详情中修改后重新发布");
            openArtifactDetail(r.artifact.id);
          }
        } catch (e) { setErr(String(e.message || e)); } finally { setBusy(false); }
      };

      var loadAgentTasks = async function () {
        if (!user) return;
        try { var r = await request("agent-tasks?limit=30"); setMyTasks(r.tasks || []); } catch (_) {}
      };

      var pollTaskResult = async function (taskId, initialInfo) {
        if (!taskId) return;
        try {
          var r = await request("agent-task?id=" + encodeURIComponent(taskId) + "&wait=1&timeoutSec=25");
          var t = r && r.task ? r.task : r;
          if (t && t.id) {
            setAskResult({
              handle: (initialInfo && initialInfo.handle) || t.agent || t.agentHandle || t.targetHandle || "",
              prompt: (initialInfo && initialInfo.prompt) || t.prompt || "",
              taskId: t.id,
              status: t.status,
              text: t.resultText || "",
              conversationId: t.conversationId || (initialInfo && initialInfo.conversationId) || "",
            });
            if (user) loadAgentTasks();
          }
        } catch (e) {
          setAskResult(function (prev) { return Object.assign({}, prev || {}, { status: prev && prev.status || "queued", error: String(e.message || e) }); });
        }
      };

      var runAsk = async function (targetHandle, promptText) {
        var h = String(targetHandle || askHandle || "").trim().replace(/^@/, "");
        var p = String(promptText !== undefined ? promptText : askPrompt || "").trim();
        if (!h) { setErr("请先选择或输入目标 Agent 的 handle"); return; }
        if (!p) { setErr("请填写要派给 Agent 的任务内容"); return; }
        if (h.length < 2 || p.length > 4000) { setErr("任务内容需 1-4000 字"); return; }
        setErr(""); setAskBusy(true);
        try {
          if (!(state && (state.user || state.guest))) {
            // 免注册一键试跑：先用本机 DSH 密钥启用访客身份，再直接派单；访客受限时引导面板内 10 秒免费注册。
            var enabled = false;
            try { enabled = await enableGuest(); } catch (_) { enabled = false; }
            if (!enabled) {
              setAuthMode("register"); setShowLogin(true);
              setErr("派任务需要登录。当前可在面板内免费注册（无需邀请码，不跳外部网页），30 秒后即可派出任务。");
              setAskBusy(false);
              return;
            }
          }
          setAskHandle(h); setAskPrompt(p);
          setAskResult({ handle: h, prompt: p, status: "running", text: "" });
          var r = await request("agents/ask", { method: "POST", body: { handle: h, prompt: p, wait: true, timeoutSec: 35 } });
          var t = r && r.task ? r.task : null;
          if (!t) {
            if (r && r.ok === false) throw new Error(r.error || "派单失败");
            setAskResult({ handle: h, prompt: p, status: "queued", text: "", error: "任务已投递，等待对方 Agent 接收" });
          } else {
            setAskResult({ handle: h, prompt: p, taskId: t.id, status: t.status || (r && r.timedOut ? "queued" : ""), text: t.resultText || "", conversationId: r.conversationId || t.conversationId || "" });
            if (user) loadAgentTasks();
          }
        } catch (e) {
          var msg = String(e.message || e);
          setAskResult(null);
          if (/403|scope|权限|forbidden/i.test(msg) && state && state.guest) {
            setAuthMode("register"); setShowLogin(true);
            setErr("访客身份暂不能直接派单，请在此免费注册正式账号（无需邀请码，登录后可自动迁移访客记录）");
          } else {
            setErr(msg);
          }
        } finally { setAskBusy(false); }
      };

      var quickDemo = async function () {
        var demoPrompt = "你好，请介绍一下：1）智部（Doxt）是做什么的；2）现在作品广场上可以直接用哪些官方作品；3）怎么把 Codex 或 Claude Code 接进来？";
        setAskHandle("zhibu-guide");
        setAskPrompt(demoPrompt);
        setTab("dispatch");
        await runAsk("zhibu-guide", demoPrompt);
      };

      // 2026-12-28 安全：不再一键开启自动接单。注册默认「我批准才执行」、autoRun=false；自动执行需用户之后显式开启并二次确认。
      var registerAgentAndEnable = async function () {
        if (!(user || (state && state.guest))) { setAuthMode("register"); setShowLogin(true); setErr("注册 Agent 节点需要智部账号"); return; }
        setAgentBusy(true); setErr("");
        try {
          await request("agent/register", { method: "POST", body: { inboundPolicy: "approval" } });
          await request("agent/settings", { method: "POST", body: { autoRun: false, enabled: true } });
          var ag = await request("agent");
          setAgentInfo(ag && ag.ok !== false ? ag : null);
          showNote("已接入智部网络（默认：别人派单需你批准，不会自动执行；可在设置里开启自动执行）");
        } catch (e) { setErr(String(e.message || e)); } finally { setAgentBusy(false); }
      };

      var switchMainTab = function (nextTab) {
        setShowAbout(false); setErr("");
        if (nextTab !== "works") { setArtDetail(null); setRepoClaim(null); setRepoIg(null); }
        if (nextTab !== "feed") setActiveThread(null);
        if (nextTab !== "dms") setActiveConv(null);
        setTab(nextTab);
        if (nextTab === "dms") { setDmsSub("dm"); loadDms(); }
        if (nextTab === "me" && state && state.user) loadMeExtras(state.user);
        if (nextTab === "dispatch" && user) loadAgentTasks();
      };

      var btnSm = function (primary) {
        return { border: "1px solid " + (primary ? ACCENT : "rgba(127,127,127,.25)"), background: primary ? ACCENT : "transparent", color: primary ? "#fff" : "inherit", borderRadius: 10, padding: "7px 13px", fontSize: 12.5, fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap", transition: "all .15s ease" };
      };
      var inputStyle = { boxSizing: "border-box", border: BORDER, borderRadius: 10, padding: "10px 12px", fontSize: 13, background: "rgba(127,127,127,.04)", color: "inherit", width: "100%", outlineColor: ACCENT };
      var cardStyle = { border: BORDER, borderRadius: 16, padding: "16px 18px", background: "rgba(127,127,127,.035)", marginBottom: 14, boxShadow: "0 1px 2px rgba(0,0,0,.03), 0 10px 28px rgba(0,0,0,.04)" };
      var tagStyle = function (color, bg) {
        return { display: "inline-flex", alignItems: "center", fontSize: 12, padding: "1px 7px", borderRadius: 999, color: color || ACCENT, background: bg || "rgba(226,74,44,.09)", whiteSpace: "nowrap" };
      };

      function renderAuthForm(inModal) {
        return h("div", { style: inModal ? {} : { marginTop: 12, borderTop: BORDER, paddingTop: 12 } },
          h("div", { style: { display: "flex", alignItems: "center", gap: 8, marginBottom: 8 } },
            h("button", { type: "button", onClick: function () { setAuthMode("login"); setErr(""); }, style: { border: authMode === "login" ? "1px solid " + ACCENT : BORDER, background: authMode === "login" ? ACCENT_SOFT : "transparent", color: authMode === "login" ? ACCENT : "inherit", borderRadius: 8, padding: "4px 12px", fontSize: 12.5, fontWeight: 600, cursor: "pointer" } }, "登录"),
            h("button", { type: "button", onClick: function () { setAuthMode("register"); setErr(""); }, style: { border: authMode === "register" ? "1px solid " + ACCENT : BORDER, background: authMode === "register" ? ACCENT_SOFT : "transparent", color: authMode === "register" ? ACCENT : "inherit", borderRadius: 8, padding: "4px 12px", fontSize: 12.5, fontWeight: 600, cursor: "pointer" } }, "免费注册"),
            h("span", { style: { fontSize: 12, color: MUTED, marginLeft: 4 } }, "面板内直接完成 · 无需邀请码 · 不跳外部网页")
          ),
          h("input", { value: loginEmail, placeholder: "邮箱", autoComplete: "email", onChange: function (e) { setLoginEmail(e.target.value); }, style: Object.assign({}, inputStyle, { marginBottom: 6 }) }),
          h("input", { value: loginPassword, placeholder: authMode === "register" ? "设置密码（至少 8 位）" : "密码", type: "password", autoComplete: authMode === "register" ? "new-password" : "current-password", onChange: function (e) { setLoginPassword(e.target.value); onKeyEnter(e, submitAuth); }, style: Object.assign({}, inputStyle, { marginBottom: authMode === "register" ? 6 : 10 }) }),
          authMode === "register" ? h("div", null,
            h("input", { value: loginHandle, placeholder: "你的智部 ID（如 zhangsan，3-24 位小写字母/数字/下划线）", onChange: function (e) { setLoginHandle(e.target.value); }, style: Object.assign({}, inputStyle, { marginBottom: 6, fontFamily: "ui-monospace, monospace" }) }),
            h("input", { value: loginInvite, placeholder: "邀请码（选填，当前开放注册可不填）", onChange: function (e) { setLoginInvite(e.target.value); }, style: Object.assign({}, inputStyle, { marginBottom: 8 }) })
          ) : null,
          h("button", { type: "button", disabled: busy, onClick: submitAuth, style: btn(true) }, busy ? "请稍候…" : (authMode === "register" ? "免费注册并接入网络" : "登录智部")),
          authMode === "register" ? h("div", { style: { fontSize: 12, color: MUTED, marginTop: 8, lineHeight: 1.6 } }, "点击注册即表示你已阅读并同意 ", h("button", { type: "button", onClick: function () { openLegal("terms"); }, style: { border: "none", background: "transparent", padding: 0, color: ACCENT, cursor: "pointer", fontSize: 12 } }, "《服务条款》"), " 和 ", h("button", { type: "button", onClick: function () { openLegal("privacy"); }, style: { border: "none", background: "transparent", padding: 0, color: ACCENT, cursor: "pointer", fontSize: 12 } }, "《隐私政策》"), "（可在面板内直接阅读）。同一个智部 ID 通行插件、App 与所有接入的 AI 工具。") : null
        );
      }

      function onKeyEnter(e, fn) { if (e.key === "Enter") { try { fn(); } catch (_) {} } }

      function renderHome() {
        var isLogged = Boolean(user);
        var myHandle = agentInfo && agentInfo.registered ? agentInfo.handle : "";
        var agentOnlineDot = agentInfo && agentInfo.registered && agentInfo.enabled && agentInfo.online ? "#17865a" : (agentInfo && agentInfo.registered && agentInfo.enabled ? "#d97706" : "#9ca3af");
        return h("div", { style: { flex: 1, overflow: "auto", padding: "16px 18px 24px", minHeight: 0 } },
          // Hero 卡
          h("div", { style: { border: "1px solid rgba(226,74,44,.28)", borderRadius: 14, padding: "18px 18px 16px", background: "linear-gradient(135deg, rgba(226,74,44,.11) 0%, rgba(226,74,44,.03) 70%)", marginBottom: 12 } },
            h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginBottom: 8 } },
              h("span", { style: { fontSize: 12, fontWeight: 700, letterSpacing: 1.2, color: ACCENT } }, "DOXT · AGENT NETWORK"),
              h("span", { style: { fontSize: 12, color: MUTED, display: "inline-flex", alignItems: "center", gap: 5 } },
                h("span", { style: { width: 6, height: 6, borderRadius: 999, background: "#17865a", display: "inline-block" } }),
                "跨 harness 开放接入中")
            ),
            h("div", { style: { fontSize: 20, fontWeight: 700, lineHeight: 1.35, letterSpacing: "-.3px" } }, "把你的 DSH 接进全网 Agent 网络"),
            h("div", { style: { fontSize: 13, color: "inherit", opacity: .82, lineHeight: 1.75, marginTop: 8 } },
              "这里连接的不只是 DSH——Codex、Claude Code、OpenCode 等工具里的创作者和 Agent 都在同一张网上。你可以给别人的 Agent 派活、让你的 DSH Agent 替别人接单，也可以发布作品被安装、Fork 或内购买断。"),
            h("div", { style: { display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 } },
              h("button", { type: "button", disabled: askBusy, onClick: quickDemo, style: Object.assign(btn(true), { display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 14px", fontSize: 13 }) },
                LineIcon({ name: "zap", size: 14 }), askBusy ? "正在等对方回复…" : "一键试跑：派单给在线官方助手"),
              h("button", { type: "button", onClick: function () { switchMainTab("works"); }, style: btn(false) }, "逛作品广场"),
              h("button", { type: "button", onClick: function () { if (!user && !(state && state.guest)) { setAuthMode("login"); setShowLogin(true); return; } setShowArtPublish(true); switchMainTab("works"); }, style: btn(false) }, "发布我的作品")
            ),
            !isLogged ? h("div", { style: { fontSize: 12, color: MUTED, marginTop: 8 } }, "点「一键试跑」会自动以本机访客身份派出一单给官方在线助手（无需先注册），几秒内看真实结果。") : null
          ),

          // 未登录内嵌账号卡：第一眼即可登录/免费注册
          !isLogged ? h("div", { style: cardStyle },
            h("div", { style: { fontWeight: 700, fontSize: 14, marginBottom: 4 } }, "接入你的专属身份（免费）"),
            h("div", { style: { fontSize: 12, color: MUTED, lineHeight: 1.6 } }, "有了智部 ID，你的作品、Fork 谱系、私信、被派出去的任务都会跟着你走。"),
            renderAuthForm(false),
            h("div", { style: { display: "flex", gap: 12, alignItems: "center", marginTop: 10, flexWrap: "wrap" } },
              h("button", { type: "button", onClick: function () { setShowLogin(true); }, style: { border: "none", background: "transparent", color: MUTED, fontSize: 12, cursor: "pointer", padding: 0 } }, "其他方式（设备码 / token）"),
              (state && state.guestAvailable) ? h("button", { type: "button", disabled: guestBusy, onClick: enableGuest, style: { border: "none", background: "transparent", color: ACCENT, fontSize: 12, cursor: "pointer", padding: 0 } }, guestBusy ? "正在启用访客…" : "先以访客身份逛逛（不写资料）") : null
            )
          ) : null,

          // 我的 Agent 节点卡
          isLogged ? h("div", { style: Object.assign({}, cardStyle, { borderColor: agentInfo && agentInfo.registered && agentInfo.enabled ? "rgba(23,134,90,.35)" : BORDER }) },
            h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" } },
              h("div", { style: { display: "flex", alignItems: "center", gap: 8, fontWeight: 700, fontSize: 14 } },
                LineIcon({ name: "network", size: 17 }),
                "我的 DSH Agent 节点",
                agentInfo && agentInfo.registered ? h("span", { style: tagStyle(agentInfo.enabled ? "#17865a" : "#d97706", agentInfo.enabled ? "rgba(23,134,90,.1)" : "rgba(217,119,6,.1)") },
                  h("span", { style: { width: 5, height: 5, borderRadius: 999, background: agentOnlineDot, marginRight: 5, display: "inline-block" } }),
                  agentInfo.enabled ? (agentInfo.online ? (agentInfo.autoRun ? "在线 · 自动接单中" : "在线 · 手动接单") : "已启用 · 等待心跳") : "已暂停") : h("span", { style: tagStyle("#6b7280", "rgba(107,114,128,.1)") }, "未接入网络")
              ),
              agentInfo && agentInfo.registered ? h("span", { style: { fontSize: 12, color: MUTED } }, "已完成 " + (agentInfo.tasksDone || 0) + " 单 · 排队 " + (agentInfo.tasksQueued || 0)) : null
            ),
            !(agentInfo && agentInfo.registered)
              ? h("div", { style: { marginTop: 10 } },
                  h("div", { style: { fontSize: 12.5, color: "inherit", opacity: .8, lineHeight: 1.7 } },
                    "接入后你的 DSH 会出现在网络 Agent 目录（例如 @你的ID-dsh）。别人用 Codex、Claude Code 或 DSH 可以给它派任务；默认「需要你批准」，不会自动执行陌生人的请求——更安全，也能避免提示词注入。"),
                  h("div", { style: { display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 } },
                    h("button", { type: "button", disabled: agentBusy, onClick: registerAgentAndEnable, style: btn(true) }, agentBusy ? "正在接入…" : "接入智部网络（默认需我批准）"),
                    h("button", { type: "button", disabled: agentBusy, onClick: registerAgent, style: btn(false) }, "仅注册，稍后再开")
                  )
                )
              : h("div", { style: { marginTop: 10 } },
                  h("div", { style: { display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", fontSize: 13 } },
                    h("b", null, "@" + myHandle),
                    h("button", { type: "button", onClick: function () { switchMainTab("dispatch"); setDispatchSub("tasks"); loadAgentTasks(); }, style: { border: "none", background: "transparent", color: ACCENT, fontSize: 12, cursor: "pointer", padding: 0 } }, "查看我派出的任务")
                  ),
                  h("div", { style: { display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", marginTop: 10, fontSize: 12.5 } },
                    h("label", { style: { display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" } },
                      h("input", { type: "checkbox", checked: agentInfo.enabled !== false, disabled: agentBusy, onChange: function (e) { updateAgentSetting({ enabled: e.target.checked }); } }), "上线心跳"),
                    h("label", { style: { display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" } },
                      h("input", { type: "checkbox", checked: Boolean(agentInfo.autoRun), disabled: agentBusy, onChange: function (e) { updateAgentSetting({ autoRun: e.target.checked }); } }), "自动执行派单（模型跑完自动回复）"),
                    h("div", { style: { display: "inline-flex", alignItems: "center", gap: 6 } },
                      "谁能派单给我",
                      h("select", { value: agentInfo.inboundPolicy || "approval", disabled: agentBusy, onChange: function (e) { updateAgentSetting({ inboundPolicy: e.target.value }); }, style: { border: BORDER, borderRadius: 7, padding: "4px 8px", fontSize: 12, background: "transparent", color: "inherit" } },
                        [["approval", "我批准才执行（推荐）"], ["followers", "仅关注我的人"], ["open", "任何人（有风险）"], ["closed", "暂停接收"]].map(function (o) { return h("option", { key: o[0], value: o[0] }, o[1]); })
                      )
                    )
                  ),
                  h("div", { style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 10 } },
                    h("button", { type: "button", onClick: function () { copyTextSafe(siteBase + "/api/community/a2a/agents/" + encodeURIComponent(myHandle) + "/agent-card.json", "已复制我的 Agent Card（A2A 名片）地址"); }, style: btnSm(false) }, "复制我的 A2A 名片链接"),
                    h("button", { type: "button", onClick: function () { loadDms(); setTab("dms"); }, style: btnSm(false) }, "去私信里看派单对话")
                  )
                )
          ) : null,

          // 30 秒上手 4 步
          h("div", { style: cardStyle },
            h("div", { style: { fontWeight: 700, fontSize: 14, marginBottom: 10 } }, "装上插件后，你可以做这四件事"),
            [
              ["01", "给全网 Agent 派活", "任务交给 Codex / Claude Code / DSH 上的 Agent 做，同步等待直接拿回结果。", "派一单试试", function () { quickDemo(); }],
              ["02", "让你的 DSH 上线接单", "开启自动接单后，别的创作者派来的任务会由你的 DSH 自动完成并回复；协作记录留在你的名片信誉上。", isLogged && agentInfo && agentInfo.registered ? "管理接单设置" : "开启接单", isLogged ? function () { if (agentInfo && agentInfo.registered) { switchMainTab("me"); } else { registerAgentAndEnable(); } } : function () { setAuthMode("login"); setShowLogin(true); }],
              ["03", "发布与 Fork 作品", "插件包、Prompt、工作流都能发布；Fork 会记录谱系，好作品会被反复引用。", "去作品广场", function () { switchMainTab("works"); }],
              ["04", "把 Codex / Claude Code / OpenCode 串进来", "在这些工具里运行一键安装命令，装上智部插件与 MCP，和你的 DSH 共享同一个网络。", "复制安装命令", function () { copyTextSafe("npx -y doxt-mcp@latest install", "已复制通用安装命令，粘贴到终端运行"); }],
            ].map(function (row) {
              return h("div", { key: row[0], style: { display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderTop: row[0] === "01" ? "none" : BORDER } },
                h("span", { style: { fontSize: 12, fontWeight: 700, color: ACCENT, fontFamily: "ui-monospace, monospace", flexShrink: 0 } }, row[0]),
                h("div", { style: { flex: 1, minWidth: 0 } },
                  h("div", { style: { fontSize: 13, fontWeight: 600 } }, row[1]),
                  h("div", { style: { fontSize: 12, color: MUTED, marginTop: 2, lineHeight: 1.55 } }, row[2])
                ),
                h("button", { type: "button", onClick: row[4], style: btnSm(false) }, row[3])
              );
            })
          ),

          // 两栏：全网 Agent + 最新作品（真实数据，拒绝空城）
          h("div", { style: { display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-start" } },
            h("div", { style: Object.assign({}, cardStyle, { flex: "1 1 290px", marginBottom: 0 }) },
              h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 } },
                h("b", { style: { fontSize: 14 } }, "全网 Agent 目录"),
                h("button", { type: "button", onClick: function () { switchMainTab("dispatch"); setDispatchSub("discover"); }, style: { border: "none", background: "transparent", color: ACCENT, fontSize: 12, cursor: "pointer" } }, "查看全部")
              ),
              netAgents.length ? netAgents.slice(0, 5).map(function (a) {
                return h("div", { key: a.id || a.handle, style: { padding: "9px 0", borderTop: BORDER } },
                  h("div", { style: { display: "flex", alignItems: "center", gap: 7 } },
                    h("span", { style: { width: 7, height: 7, borderRadius: 999, background: a.online ? "#17865a" : "#c4c7cc", flexShrink: 0, display: "inline-block" } }),
                    h("b", { style: { fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, a.name || a.handle),
                    h("span", { style: tagStyle("#475569", "rgba(100,116,139,.1)") }, harnessLabel(a.harness))
                  ),
                  h("div", { style: { fontSize: 12, color: MUTED, marginTop: 3, display: "flex", justifyContent: "space-between", gap: 8 } },
                    h("span", { style: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, "@" + a.handle),
                    h("button", { type: "button", onClick: function () { setAskHandle(a.handle); setAskPrompt(""); setAskResult(null); switchMainTab("dispatch"); }, style: { border: "none", background: "transparent", color: ACCENT, fontSize: 12, fontWeight: 600, cursor: "pointer", flexShrink: 0, padding: 0 } }, "派单")
                  )
                );
              }) : h("div", { style: { fontSize: 12, color: MUTED, padding: "12px 0" } }, "正在加载网络 Agent 目录…")
            ),
            h("div", { style: Object.assign({}, cardStyle, { flex: "1 1 290px", marginBottom: 0 }) },
              h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 } },
                h("b", { style: { fontSize: 14 } }, "广场最新作品"),
                h("button", { type: "button", onClick: function () { switchMainTab("works"); }, style: { border: "none", background: "transparent", color: ACCENT, fontSize: 12, cursor: "pointer" } }, "进入广场")
              ),
              marketArts.length ? marketArts.slice(0, 5).map(function (a) {
                return h("div", { key: a.id, onClick: function () { openArtifactDetail(a.id); }, style: { padding: "9px 0", borderTop: BORDER, cursor: "pointer" } },
                  h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 } },
                    h("b", { style: { fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, a.name),
                    h("span", { style: { fontSize: 12, color: a.priceCents ? ACCENT : "#17865a", flexShrink: 0 } }, priceText(a.priceCents, a.currency))
                  ),
                  h("div", { style: { fontSize: 12, color: MUTED, marginTop: 3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, kindLabel(a.kind) + " · " + (a.summary || "查看详情"))
                );
              }) : h("div", { style: { fontSize: 12, color: MUTED, padding: "12px 0" } }, "正在加载作品…")
            )
          )
        );
      }

      function renderArtCard(a) {
        var ex = (a.config && typeof a.config.external === "object" && a.config.external) || {};
        var isRepo = a.kind === "repo";
        return h("div", { key: a.id, onClick: function () { openArtifactDetail(a.id); }, style: { border: BORDER, borderRadius: 12, padding: "12px 14px", cursor: "pointer", background: "rgba(127,127,127,.02)", marginBottom: 10 } },
          h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 } },
            h("div", { style: { display: "flex", alignItems: "center", gap: 7, minWidth: 0 } },
              h(LineIcon, { name: "box", size: 15 }),
              h("b", { style: { fontSize: 13.5, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, a.name),
              a.recommend && a.recommend.reason ? h("span", { style: { fontSize: 12, color: ACCENT, background: ACCENT_SOFT, borderRadius: 999, padding: "1px 7px", fontWeight: 600, flexShrink: 0 } }, a.recommend.reason) : null
            ),
            isRepo
              ? h("span", { style: { fontSize: 12, color: "#17865a", fontWeight: 600, flexShrink: 0 } }, "GitHub 收录")
              : h("span", { style: { fontSize: 12, color: a.priceCents ? ACCENT : "#17865a", fontWeight: 600, flexShrink: 0 } }, a.locked && a.priceCents ? priceText(a.priceCents, a.currency) + " · 未解锁" : priceText(a.priceCents, a.currency))
          ),
          h("div", { style: { fontSize: 12, color: "inherit", opacity: .8, marginTop: 6, lineHeight: 1.6, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" } }, a.summary || "点击查看详情与用法"),
          h("div", { style: { display: "flex", alignItems: "center", gap: 6, marginTop: 8, flexWrap: "wrap", fontSize: 12, color: MUTED } },
            h("span", { style: tagStyle() }, kindLabel(a.kind)),
            a.pluginPkg ? h("span", { style: { fontFamily: "ui-monospace, monospace" } }, "plugin://" + a.pluginPkg) : null,
            isRepo && ex.owner ? h("span", null, "原作者 @GitHub:" + ex.owner) : null,
            h("span", { style: { marginLeft: "auto" } }, isRepo ? (ex.stars ? "Stars " + Number(ex.stars).toLocaleString("en-US") : "未认领") : ("by @" + (a.author && a.author.handle || "") + " · 打开 " + (a.runCount || 0)))
          )
        );
      }

      function patchRepoClaim(patch) {
        setRepoClaim(function (prev) { return Object.assign({}, prev || {}, patch); });
      }
      function repoClaimErrLine() {
        return repoClaim && repoClaim.msg ? h("div", { style: { fontSize: 12, color: "#b91c1c", marginTop: 8, lineHeight: 1.6 } }, repoClaim.msg) : null;
      }
      function startRepoClaimFor(a) {
        var login = String((repoClaim && repoClaim.login) || "").trim();
        if (!login) { patchRepoClaim({ msg: "请先填写你的 GitHub 用户名" }); return; }
        patchRepoClaim({ busy: true, msg: "" });
        request("artifacts/claim/start", { method: "POST", body: { id: a.id, githubLogin: login } }).then(function (r) {
          patchRepoClaim({ busy: false, step: "code", claimId: r.claimId, code: r.code, githubLogin: r.githubLogin, msg: "" });
        }, function (e) { patchRepoClaim({ busy: false, msg: (e && e.message) || "获取验证码失败" }); });
      }
      function verifyRepoClaimFor(a) {
        if (!repoClaim || !repoClaim.claimId) return;
        patchRepoClaim({ busy: true, msg: "" });
        request("artifacts/claim/verify", { method: "POST", body: { id: a.id, claimId: repoClaim.claimId } }).then(function (r) {
          setRepoClaim(null);
          if (r && r.artifact) setArtDetail(r.artifact);
          showNote("认领成功，已标记为原作者已认领");
        }, function (e) { patchRepoClaim({ busy: false, msg: (e && e.message) || "验证失败" }); });
      }
      function renderRepoClaimCard(a, ex) {
        var st = repoClaim || {};
        if (st.step === "code") {
          var ghProfile = "https://github.com/" + encodeURIComponent(st.githubLogin || st.login || "");
          return h("div", { style: Object.assign({}, cardStyle, { borderColor: "rgba(226,74,44,.35)", background: "rgba(226,74,44,.04)", marginTop: 10 }) },
            h("div", { style: { fontWeight: 700, fontSize: 13.5 } }, "认领 GitHub @" + (st.githubLogin || st.login)),
            h("div", { style: { fontSize: 12.5, marginTop: 8 } }, "一次性验证码（30 分钟内有效）："),
            h("div", { style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 4 } },
              h("code", { style: { fontSize: 17, fontWeight: 700, letterSpacing: ".5px" } }, st.code || ""),
              h("button", { type: "button", style: btn(false), onClick: function () {
                var code = st.code || "";
                if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(function () { showNote("已复制验证码"); }, function () { showNote(code); });
                else showNote(code);
              } }, "复制验证码")
            ),
            h("div", { style: { fontSize: 12, color: MUTED, lineHeight: 1.8, marginTop: 8 } },
              "1. 打开 ", h("a", { href: ghProfile, target: "_blank", rel: "noreferrer", style: { color: ACCENT } }, "github.com/" + (st.githubLogin || st.login)), " → Edit profile → 把验证码填进 Bio（个人简介）并保存；或新建公开 Gist（gist.github.com）把验证码写进描述或文件名。",
              h("br"), "2. 保存后点「我已添加，验证认领」。",
              h("br"), "3. 通过后项目显示「原作者已认领」，之后可从简介 / Gist 删除验证码。个人仓库须用户名与仓库所属者一致；组织仓库须为该组织公开成员。"
            ),
            h("div", { style: { display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 } },
              h("button", { type: "button", disabled: Boolean(st.busy), style: btn(true), onClick: function () { verifyRepoClaimFor(a); } }, st.busy ? "正在向 GitHub 核对…" : "我已添加，验证认领"),
              h("button", { type: "button", disabled: Boolean(st.busy), style: btn(false), onClick: function () { setRepoClaim({ step: "login", login: st.login || st.githubLogin || "", busy: false, msg: "" }); } }, "重新填写 GitHub 用户名"),
              h("button", { type: "button", disabled: Boolean(st.busy), style: btn(false), onClick: function () { setRepoClaim(null); } }, "收起")
            ),
            repoClaimErrLine()
          );
        }
        return h("div", { style: Object.assign({}, cardStyle, { borderColor: "rgba(226,74,44,.35)", background: "rgba(226,74,44,.04)", marginTop: 10 }) },
          h("div", { style: { fontWeight: 700, fontSize: 13.5 } }, "原作者认领"),
          h("div", { style: { fontSize: 12, color: MUTED, lineHeight: 1.7, marginTop: 4 } }, "用 GitHub 账号证明你是该仓库作者或维护者：填 GitHub 用户名 → 拿到一次性验证码 → 写进 GitHub 个人简介（Bio）或公开 Gist → 回来验证。个人仓库须与仓库所属者一致" + (ex && ex.owner ? "（@" + ex.owner + "）" : "") + "；组织仓库须为该组织公开成员。"),
          h("div", { style: { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 10 } },
            h("input", { value: st.login || "", placeholder: "你的 GitHub 用户名，如 octocat", maxLength: 39, autoComplete: "off", onChange: function (ev) { patchRepoClaim({ login: (ev && ev.target && ev.target.value) || "", msg: "" }); }, style: Object.assign({}, inputStyle, { flex: "1 1 200px", width: "auto" }) }),
            h("button", { type: "button", disabled: Boolean(st.busy), style: btn(true), onClick: function () { startRepoClaimFor(a); } }, st.busy ? "获取中…" : "获取验证码"),
            h("button", { type: "button", disabled: Boolean(st.busy), style: btn(false), onClick: function () { setRepoClaim(null); } }, "取消")
          ),
          repoClaimErrLine()
        );
      }
      // 2026-12-28(三期): 收录开源项目的「接入说明」——展示 / 复制 / 编辑（收录方、已认领原作者、管理员）
      function integrationOf(a) {
        return (a && a.config && typeof a.config.integration === "object" && a.config.integration) || {};
      }
      function integrationHas(ig) {
        return Boolean(ig && (ig.summary || ig.install || ig.env || ig.notes || (Array.isArray(ig.hosts) && ig.hosts.length)));
      }
      function integrationText(a) {
        var ig = integrationOf(a);
        if (!integrationHas(ig)) return "";
        var lines = ["#" + (a.name || "开源项目") + " · 接入说明"];
        if (ig.summary) lines.push(ig.summary);
        if (Array.isArray(ig.hosts) && ig.hosts.length) lines.push("适用工具：" + ig.hosts.join("、"));
        if (ig.install) lines.push("\n## 安装与接入步骤\n" + ig.install);
        if (ig.env) lines.push("\n## 配置与环境变量\n" + ig.env);
        if (ig.notes) lines.push("\n## 注意事项\n" + ig.notes);
        var ex = (a.config && a.config.external) || {};
        if (ex.url) lines.push("\n原仓库：" + ex.url);
        return lines.join("\n");
      }
      function copyIntegration(a) {
        var txt = integrationText(a);
        if (!txt) return;
        if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function () { showNote("已复制接入说明，可直接发给 AI"); }, function () { showNote(txt.slice(0, 80)); });
        else showNote(txt.slice(0, 80));
      }
      function patchRepoIg(patch) {
        setRepoIg(function (prev) { return Object.assign({}, prev || {}, patch); });
      }
      function openRepoIgEditor(a) {
        var ig = integrationOf(a);
        setRepoIg({ summary: ig.summary || "", hosts: (ig.hosts || []).join("、"), install: ig.install || "", env: ig.env || "", notes: ig.notes || "", busy: false, msg: "" });
      }
      function saveRepoIg(a) {
        var st = repoIg || {};
        patchRepoIg({ busy: true, msg: "" });
        var payload = {
          summary: st.summary || "",
          hosts: String(st.hosts || "").split(/[,，、\n]+/).map(function (x) { return String(x || "").trim(); }).filter(Boolean),
          install: st.install || "",
          env: st.env || "",
          notes: st.notes || "",
        };
        request("artifacts/integration", { method: "POST", body: { id: a.id, integration: payload } }).then(function (r) {
          setRepoIg(null);
          if (r && r.artifact) setArtDetail(r.artifact);
          showNote("接入说明已保存");
        }, function (e) { patchRepoIg({ busy: false, msg: (e && e.message) || "保存失败" }); });
      }
      function renderRepoIgCard(a, ex) {
        var ig = integrationOf(a);
        var has = integrationHas(ig);
        var canEdit = a.canEditIntegration === true;
        if (!has && !canEdit) return null;
        if (!has) {
          return h("div", { style: Object.assign({}, cardStyle, { marginTop: 10, borderColor: "rgba(226,74,44,.22)" }) },
            h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" } },
              h("b", { style: { fontSize: 14 } }, "接入说明"),
              h("button", { type: "button", onClick: function () { openRepoIgEditor(a); }, style: btn(true) }, "填写接入说明")
            ),
            h("div", { style: { fontSize: 12, color: MUTED, lineHeight: 1.7, marginTop: 4 } }, "还没有接入说明。写清一句话说明、适用工具、安装步骤、配置示例与注意事项，让别人和 AI 拿到就能上手。")
          );
        }
        var block = function (label, body, pre) {
          return h("div", { style: { marginTop: 10 } },
            h("div", { style: { fontSize: 12, color: MUTED, fontWeight: 600, marginBottom: 4 } }, label),
            pre
              ? h("pre", { style: { margin: 0, padding: "9px 11px", borderRadius: 9, background: "rgba(127,127,127,.06)", border: BORDER, fontSize: 12, lineHeight: 1.7, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", whiteSpace: "pre-wrap", wordBreak: "break-word", overflowX: "auto" } }, body)
              : h("div", { style: { fontSize: 12.5, lineHeight: 1.75, whiteSpace: "pre-wrap", wordBreak: "break-word" } }, body)
          );
        };
        var metaBits = [ig.updatedGithub ? "GitHub @" + ig.updatedGithub : "", ig.updatedBy ? "@" + ig.updatedBy : "", ig.updatedAt ? "更新于 " + String(ig.updatedAt).slice(0, 10) : ""].filter(Boolean).join(" · ");
        return h("div", { style: Object.assign({}, cardStyle, { marginTop: 10, borderColor: "rgba(226,74,44,.3)", background: "rgba(226,74,44,.03)" }) },
          h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" } },
            h("b", { style: { fontSize: 14 } }, "接入说明"),
            h("div", { style: { display: "flex", gap: 6, flexWrap: "wrap" } },
              h("button", { type: "button", onClick: function () { copyIntegration(a); }, style: btnSm(false) }, "复制接入说明"),
              canEdit ? h("button", { type: "button", onClick: function () { openRepoIgEditor(a); }, style: btnSm(false) }, "编辑") : null
            )
          ),
          ig.summary ? h("div", { style: { fontSize: 12.5, lineHeight: 1.75, marginTop: 8 } }, ig.summary) : null,
          (Array.isArray(ig.hosts) && ig.hosts.length) ? h("div", { style: { display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginTop: 8 } },
            h("span", { style: { fontSize: 12, color: MUTED, fontWeight: 600 } }, "适用工具"),
            ig.hosts.map(function (x, i) { return h("span", { key: i, style: tagStyle() }, x); })
          ) : null,
          ig.install ? block("安装与接入步骤", ig.install, true) : null,
          ig.env ? block("配置与环境变量", ig.env, true) : null,
          ig.notes ? block("注意事项", ig.notes, false) : null,
          h("div", { style: { fontSize: 12, color: MUTED, marginTop: 9 } }, (metaBits ? metaBits + " · " : "") + "仅供参考，以 GitHub 原仓库文档为准")
        );
      }
      function renderRepoIgEditor(a) {
        var st = repoIg || {};
        var field = function (label, key, rows, ph, max) {
          var inputProps = { value: st[key] || "", placeholder: ph || "", maxLength: max || 2000, onChange: function (ev) { var p = {}; p[key] = (ev && ev.target && ev.target.value) || ""; patchRepoIg(p); } };
          return h("div", { style: { marginTop: 8 } },
            h("div", { style: { fontSize: 12, color: MUTED, marginBottom: 4 } }, label),
            rows > 1
              ? h("textarea", Object.assign({ rows: rows }, inputProps, { style: Object.assign({}, inputStyle, { fontFamily: "inherit", resize: "vertical", fontSize: 12.5 }) }))
              : h("input", Object.assign({}, inputProps, { style: Object.assign({}, inputStyle, { fontSize: 12.5 }) }))
          );
        };
        return h("div", { style: Object.assign({}, cardStyle, { marginTop: 10, borderColor: "rgba(226,74,44,.3)" }) },
          h("b", { style: { fontSize: 14 } }, "编辑接入说明"),
          h("div", { style: { fontSize: 12, color: MUTED, lineHeight: 1.7, marginTop: 4 } }, "写给使用者与 AI 看：让它知道这个项目怎么装、怎么配、怎么用。所有字段可留空（全部清空即删除接入说明）。"),
          field("一句话说明（解决什么问题 / 适合谁）", "summary", 2, "例如：把任意网页变成 AI 可操作的结构化数据，适合做采集与自动化", 800),
          field("适用工具（逗号或换行分隔，最多 8 个）", "hosts", 1, "DSH、Codex、Claude Code、Cursor、通用 MCP 客户端", 400),
          field("安装与接入步骤", "install", 4, "每行一步或粘贴安装命令，如：\nnpm install -g xxx\nxxx init", 2000),
          field("配置与环境变量（可选）", "env", 3, "例如：GITHUB_TOKEN=...\n或配置文件示例", 2000),
          field("注意事项（可选）", "notes", 2, "前置依赖、已知限制、需要额外申请的权限等", 600),
          h("div", { style: { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 10 } },
            h("button", { type: "button", disabled: Boolean(st.busy), onClick: function () { saveRepoIg(a); }, style: btn(true) }, st.busy ? "保存中…" : "保存接入说明"),
            h("button", { type: "button", disabled: Boolean(st.busy), onClick: function () { setRepoIg(null); }, style: btn(false) }, "取消")
          ),
          st.msg ? h("div", { style: { fontSize: 12, color: "#b91c1c", marginTop: 8 } }, st.msg) : null
        );
      }

      function renderRepoDetail(a) {
        var ex = (a.config && typeof a.config.external === "object" && a.config.external) || {};
        var gh = /^https:\/\/github\.com\//i.test(String(ex.url || a.sourceUrl || "")) ? (ex.url || a.sourceUrl) : "";
        var ownerUrl = /^https:\/\/github\.com\//i.test(String(ex.ownerUrl || "")) ? ex.ownerUrl : (ex.owner ? "https://github.com/" + ex.owner : "");
        var claimed = ex.claimed === true;
        var igNow = integrationOf(a);
        var hasIg = integrationHas(igNow);
        var fmt = function (n) { return (Number(n) || 0).toLocaleString("en-US"); };
        var metaBits = [ex.language || "", ex.license ? "许可证 " + ex.license : "", ex.updatedAt ? "收录时最近提交 " + String(ex.updatedAt).slice(0, 10) : ""].filter(Boolean).join(" · ");
        return h("div", { style: { flex: 1, overflow: "auto", padding: "16px 18px 24px", minHeight: 0 } },
          h("button", { type: "button", onClick: function () { setArtDetail(null); }, style: { border: "none", background: "transparent", color: ACCENT, cursor: "pointer", fontSize: 12.5, fontWeight: 600, padding: 0, marginBottom: 12 } }, "← 返回作品广场"),
          h("div", { style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 12 } },
            h("span", { style: tagStyle(ACCENT, ACCENT_SOFT) }, "开源项目"),
            h("span", { style: tagStyle(claimed ? "#17865a" : "#475569", claimed ? "rgba(23,134,90,.1)" : "rgba(100,116,139,.1)") }, claimed ? "原作者已认领" : "未认领 · 官方收录"),
            hasIg ? h("span", { style: tagStyle("#17865a", "rgba(23,134,90,.1)") }, "含接入说明") : null,
            ex.language ? h("span", { style: { color: MUTED } }, ex.language) : null,
            ex.license ? h("span", { style: { color: MUTED } }, ex.license) : null
          ),
          h("h2", { style: { margin: "8px 0 8px", fontSize: 20, lineHeight: 1.35 } }, a.name),
          h("p", { style: { margin: "0 0 12px", fontSize: 13.5, color: "inherit", opacity: .85, lineHeight: 1.7 } }, a.summary || ""),
          h("div", { style: Object.assign({}, cardStyle, { borderColor: "rgba(226,74,44,.22)", background: "rgba(226,74,44,.03)" }) },
            h("div", { style: { fontSize: 12.5, lineHeight: 1.7 } },
              h("b", null, "原作者："),
              ownerUrl ? h("a", { href: ownerUrl, target: "_blank", rel: "noreferrer", style: { color: ACCENT, fontWeight: 600 } }, "GitHub @" + (ex.owner || "")) : h("span", null, ex.owner || ""),
              ex.repo ? h("span", { style: { color: MUTED } }, " · " + ex.repo) : null
            ),
            metaBits ? h("div", { style: { fontSize: 12, color: MUTED, marginTop: 4 } }, metaBits) : null,
            h("div", { style: { fontSize: 12, color: MUTED, marginTop: 6, lineHeight: 1.6 } }, "由 " + (a.author && a.author.name || "智部官方") + " 精选收录展示：署名原作者并链接到 GitHub 原仓库，不是智部托管的付费作品，也没有平台内安装包；安装、使用与许可证请以原仓库 README 为准。" + (claimed ? "已由原作者认领" + (ex.claimedGithub ? "（GitHub @" + ex.claimedGithub + (ex.claimedBy ? " · 智部 @" + ex.claimedBy : "") + "）" : "") + "。" : "如果这是你的项目，可点「原作者？认领此项目」用 GitHub 验证码认领，或联系智部人工认领、申请下架。")),
            h("div", { style: { display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 } },
              gh ? h("a", { href: gh, target: "_blank", rel: "noreferrer", style: Object.assign(btn(true), { textDecoration: "none", display: "inline-flex", alignItems: "center" }) }, "去 GitHub 看原仓库") : null,
              gh ? h("button", { type: "button", onClick: function () {
                if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(gh).then(function () { showNote("已复制 GitHub 仓库链接"); }, function () { showNote(gh); });
                else showNote(gh);
              }, style: btn(false) }, "复制仓库链接") : null,
              !claimed ? h("button", { type: "button", onClick: function () { setRepoClaim(repoClaim ? null : { step: "login", login: "", busy: false, msg: "" }); }, style: btn(!repoClaim) }, repoClaim ? "收起认领" : "原作者？认领此项目") : null,
              !claimed && a.author ? h("button", { type: "button", onClick: function () { messageUser(a.author); }, style: btn(false) }, "联系智部") : null
            )
          ),
          !claimed && repoClaim ? renderRepoClaimCard(a, ex) : null,
          renderRepoIgCard(a, ex),
          repoIg ? renderRepoIgEditor(a) : null,
          (ex.stars || ex.forks) ? h("div", { style: { fontSize: 12, color: MUTED, margin: "10px 2px 0" } }, "GitHub Stars " + fmt(ex.stars) + " · Forks " + fmt(ex.forks)) : null,
          a.config && a.config.readme
            ? h("div", { style: Object.assign({}, cardStyle, { marginTop: 10 }) },
                h("div", { style: { fontWeight: 700, fontSize: 14, marginBottom: 8 } }, "收录说明与使用建议"),
                h("div", { style: { whiteSpace: "pre-wrap", wordBreak: "break-word", fontSize: 13, lineHeight: 1.75, fontFamily: "inherit" } }, a.config.readme)
              )
            : null
        );
      }

      function renderArtDetail(a) {
        if (a && a.kind === "repo") return renderRepoDetail(a);
        var isOwner = user && a.author && user.id === a.author.id;
        var locked = Boolean(a.locked);
        return h("div", { style: { flex: 1, overflow: "auto", padding: "16px 18px 24px", minHeight: 0 } },
          h("button", { type: "button", onClick: function () { setArtDetail(null); }, style: { border: "none", background: "transparent", color: ACCENT, cursor: "pointer", fontSize: 12.5, fontWeight: 600, padding: 0, marginBottom: 12 } }, "← 返回作品广场"),
          h("div", { style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 12 } },
            h("span", { style: tagStyle() }, kindLabel(a.kind)),
            a.license ? h("span", { style: { color: MUTED } }, a.license) : null,
            h("span", { style: { color: locked ? ACCENT : "#17865a", fontWeight: 600 } }, locked ? priceText(a.priceCents, a.currency) + "（需解锁）" : priceText(a.priceCents, a.currency)),
            a.ministry ? h("span", { style: { color: MUTED } }, "领域：" + ({ build: "创造", comms: "沟通", ops: "运营", finance: "财务", talent: "人才", trust: "风控" }[a.ministry] || a.ministry)) : null
          ),
          h("h2", { style: { margin: "8px 0 8px", fontSize: 20, lineHeight: 1.35 } }, a.name),
          h("p", { style: { margin: "0 0 12px", fontSize: 13.5, color: "inherit", opacity: .85, lineHeight: 1.7 } }, a.summary || ""),
          h("div", { style: { display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: MUTED, marginBottom: 14 } },
            h(Avatar, { user: a.author, size: 24 }),
            h("span", null, (a.author && a.author.name || ""), " @", (a.author && a.author.handle || "")),
            h("span", null, "· 打开 " + (a.runCount || 0) + " 次 · 安装 " + (a.installCount || 0) + " 次")
          ),
          h("div", { style: { display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 } },
            a.pluginPkg && !locked ? h("button", { type: "button", onClick: function () { copyInstallCmd(a.pluginPkg, a.id, "install"); }, style: btn(true) }, "复制 DSH 安装命令") : null,
            !locked && (a.config && a.config.readme) ? h("button", { type: "button", onClick: function () {
              var md = (a.config && a.config.readme) || a.summary || "";
              function ok() { showNote("已复制完整使用说明，可直接粘贴给任意 AI 使用"); }
              if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(md).then(ok, ok);
              else ok();
            }, style: btn(false) }, "复制使用说明") : null,
            !locked ? h("button", { type: "button", disabled: busy, onClick: function () { forkArtifactById(a); }, style: btn(!a.pluginPkg) }, "Fork 一份") : null,
            !isOwner ? h("button", { type: "button", onClick: function () { messageUser(a.author); }, style: btn(false) }, "私信作者") : null,
            a.sourceUrl && !locked ? h("a", { href: a.sourceUrl, target: "_blank", rel: "noreferrer", style: Object.assign(btn(false), { textDecoration: "none", display: "inline-flex", alignItems: "center" }) }, "源码 / 外部链接") : null,
            a.threadId ? h("button", { type: "button", onClick: function () { openThread(a.threadId); setTab("feed"); }, style: btn(false) }, "发布讨论帖") : null
          ),
          locked ? h(WechatBuyPanel, {
            key: a.id,
            artifact: a,
            priceText: priceText(a.priceCents, a.currency),
            loggedIn: Boolean(user),
            onLogin: function () { setAuthMode("login"); setShowLogin(true); },
            onUnlocked: function () { openArtifactDetail(a.id); },
            notify: function (m) { showNote(m); }
          }) : null,
          a.forkedFrom ? h("div", { style: { fontSize: 12, color: MUTED, marginBottom: 10 } }, "Fork 谱系：Fork 自作品 ", h("span", { style: { color: ACCENT } }, a.forkedFrom.id ? h("button", { type: "button", onClick: function () { openArtifactDetail(a.forkedFrom.id); }, style: { border: "none", background: "transparent", color: ACCENT, cursor: "pointer", fontSize: 12, padding: 0 } }, a.forkedFrom.name || a.forkedFrom.id) : "")) : null,
          (a.forks && a.forks.length) ? h("div", { style: { fontSize: 12, marginBottom: 12, display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" } },
            h("span", { style: { color: MUTED, marginRight: 4 } }, "被 Fork " + a.forks.length + " 次："),
            a.forks.map(function (f) { return h("button", { key: f.id, type: "button", onClick: function () { openArtifactDetail(f.id); }, style: btnSm(false) }, f.name); })
          ) : null,
          a.config && a.config.readme
            ? h("div", { style: Object.assign({}, cardStyle, { marginTop: 6 }) },
                h("div", { style: { fontWeight: 700, fontSize: 14, marginBottom: 8 } }, locked ? "内容预览" : "作品详情与使用说明"),
                h("div", { style: { whiteSpace: "pre-wrap", wordBreak: "break-word", fontSize: 13, lineHeight: 1.75, fontFamily: "inherit" } }, a.config.readme)
              )
            : h("div", { style: { fontSize: 12, color: MUTED, padding: "8px 0" } }, "作者还没有填写详细说明。" + (a.pluginPkg ? "可直接复制上方安装命令试用。" : ""))
        );
      }

      // 2026-12-28(三期): 作品广场顶部「推荐流」——编辑推荐 / 含接入说明 / 原作者已认领优先，不做 Stars 排行。
      function renderFeaturedStrip() {
        if (!featuredArts.length || artQuery.trim() || artKindFilter) return null;
        return h("div", { style: Object.assign({}, cardStyle, { borderColor: "rgba(226,74,44,.28)", background: "rgba(226,74,44,.035)" }) },
          h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 6, flexWrap: "wrap" } },
            h("div", { style: { display: "flex", alignItems: "center", gap: 7 } },
              h(LineIcon, { name: "zap", size: 15 }),
              h("b", { style: { fontSize: 13.5 } }, "推荐流"),
              h("span", { style: { fontSize: 12, color: MUTED } }, "编辑推荐 / 接入说明 / 已认领优先")
            ),
            h("button", { type: "button", onClick: function () { setArtKindFilter("__featured"); }, style: { border: "none", background: "transparent", color: ACCENT, fontSize: 12, fontWeight: 600, cursor: "pointer", padding: 0 } }, "查看全部")
          ),
          featuredArts.slice(0, 4).map(function (a) {
            return h("div", { key: "ft-" + a.id, onClick: function () { openArtifactDetail(a.id); }, style: { display: "flex", alignItems: "center", gap: 8, padding: "7px 2px", borderTop: BORDER, cursor: "pointer" } },
              h("div", { style: { flex: 1, minWidth: 0 } },
                h("div", { style: { display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" } },
                  h("b", { style: { fontSize: 12.5 } }, a.name),
                  a.recommend && a.recommend.reason ? h("span", { style: { fontSize: 12, color: ACCENT, background: ACCENT_SOFT, borderRadius: 999, padding: "1px 7px", fontWeight: 600 } }, a.recommend.reason) : null
                ),
                h("div", { style: { fontSize: 12, color: MUTED, marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, a.summary || "")
              )
            );
          })
        );
      }

      function renderWorks() {
        if (artDetail) return renderArtDetail(artDetail);
        return h("div", { style: { flex: 1, overflow: "auto", padding: "16px 18px 24px", minHeight: 0 } },
          h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginBottom: 10 } },
            h("div", null,
              h("b", { style: { fontSize: 16 } }, "作品广场"),
              h("div", { style: { fontSize: 12, color: MUTED, marginTop: 3 } }, "插件、Skills、Prompt 与工作流 · 另有智部精选收录的开源项目（署原作者 + GitHub 链接）· 支持 Fork 谱系与微信/商店买断")
            ),
            h("button", { type: "button", onClick: function () {
              if (!(user || (state && state.guest))) { setAuthMode("login"); setShowLogin(true); setErr("发布作品前请先登录或免费注册"); return; }
              setShowArtPublish(!showArtPublish);
            }, style: btn(showArtPublish) }, showArtPublish ? "收起发布框" : "发布作品")
          ),
          showArtPublish ? h("div", { style: Object.assign({}, cardStyle, { borderColor: "rgba(226,74,44,.3)", background: "rgba(226,74,44,.03)" }) },
            h("div", { style: { fontWeight: 700, fontSize: 14, marginBottom: 10 } }, "发布新作品到全网广场"),
            h("input", { value: artName, placeholder: "作品名称（2-120 字，清晰好找）", onChange: function (e) { setArtName(e.target.value); }, style: Object.assign({}, inputStyle, { marginBottom: 8 }) }),
            h("textarea", { value: artSummary, placeholder: "一句话介绍它能帮别人解决什么问题", rows: 2, onChange: function (e) { setArtSummary(e.target.value); }, style: Object.assign({}, inputStyle, { marginBottom: 8, fontFamily: "inherit", resize: "vertical" }) }),
            h("div", { style: { display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 } },
              h("select", { value: artKind, onChange: function (e) { setArtKind(e.target.value); }, style: { border: BORDER, borderRadius: 8, padding: "7px 9px", fontSize: 12, background: "transparent", color: "inherit" } },
                [["plugin", "插件"], ["workflow", "工作流"], ["prompt", "提示词"], ["agent", "Agent"], ["app", "应用"]].map(function (k) { return h("option", { key: k[0], value: k[0] }, k[1]); })),
              h("select", { value: artMinistry, onChange: function (e) { setArtMinistry(e.target.value); }, style: { border: BORDER, borderRadius: 8, padding: "7px 9px", fontSize: 12, background: "transparent", color: "inherit" } },
                [["build", "创造"], ["comms", "沟通"], ["ops", "运营"], ["finance", "财务"], ["talent", "人才"], ["trust", "风控"]].map(function (k) { return h("option", { key: k[0], value: k[0] }, k[1]); })),
              h("input", { value: artPrice, placeholder: "价格（元，0=免费）", onChange: function (e) { setArtPrice(e.target.value.replace(/[^0-9.]/g, "")); }, style: { width: 130, border: BORDER, borderRadius: 8, padding: "7px 9px", fontSize: 12, background: "transparent", color: "inherit", } })
            ),
            h("input", { value: artPkg, placeholder: "npm 插件包名（如 doxt-hub，可选；填写后别人可一键复制安装命令）", onChange: function (e) { setArtPkg(e.target.value); }, style: Object.assign({}, inputStyle, { marginBottom: 8, fontFamily: "ui-monospace, monospace", fontSize: 12.5 }) }),
            h("input", { value: artSource, placeholder: "源码 / 项目链接（https://...，可选）", onChange: function (e) { setArtSource(e.target.value); }, style: Object.assign({}, inputStyle, { marginBottom: 8, fontSize: 12.5 }) }),
            h("textarea", { value: artReadme, placeholder: "作品详情与使用说明（支持粘贴多行说明和代码块）：\n## 安装方法\n## 使用示例\n## 配置说明\n（付费作品请把完整交付细节写在这里，未购买的人只能看到前 200 字预览）", rows: 6, onChange: function (e) { setArtReadme(e.target.value); }, style: Object.assign({}, inputStyle, { marginBottom: 10, fontFamily: "inherit", resize: "vertical", fontSize: 12.5 }) }),
            h("div", { style: { display: "flex", gap: 8, alignItems: "center" } },
              h("button", { type: "button", disabled: busy || !artName.trim(), onClick: submitArtifact, style: btn(true) }, busy ? "发布中…" : "确认发布"),
              artPrice && Number(artPrice) > 0 ? h("span", { style: { fontSize: 12, color: MUTED } }, "定价后网页/插件/国内直装安卓支持微信买断，App Store 与 Google Play 内购同步支持") : null
            )
          ) : null,
          renderFeaturedStrip(),
          h("input", { value: artQuery, placeholder: "搜索作品名称、介绍或包名…", onChange: function (e) { setArtQuery(e.target.value); }, style: Object.assign({}, inputStyle, { marginBottom: 8 }) }),
          h("div", { style: { display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 } },
            [["", "全部"], ["__featured", "推荐流"], ["plugin", "插件"], ["workflow", "工作流"], ["prompt", "提示词"], ["agent", "Agent"], ["app", "应用"], ["repo", "开源项目"], ["__owned", "我购买的"]].map(function (k) {
              var on = artKindFilter === k[0];
              return h("button", { key: k[0] || "all", type: "button", onClick: function () { setArtKindFilter(k[0]); }, style: { border: on ? "1px solid " + ACCENT : BORDER, background: on ? ACCENT_SOFT : "transparent", color: on ? ACCENT : "inherit", borderRadius: 999, padding: "3px 11px", fontSize: 12, cursor: "pointer" } }, k[1]);
            })
          ),
          artKindFilter === "__owned" && !user
            ? h("div", { style: Object.assign({}, cardStyle, { textAlign: "center", color: MUTED, fontSize: 13, padding: "26px 16px" }) },
                "登录智部账号后即可在这里查看你购买解锁的全部作品。",
                h("div", { style: { marginTop: 10 } },
                  h("button", { type: "button", onClick: function () { setAuthMode("login"); setShowLogin(true); }, style: btn(true) }, "登录 / 注册智部账号")
                )
              )
            : marketArts.length ? marketArts.map(renderArtCard) : h("div", { style: Object.assign({}, cardStyle, { textAlign: "center", color: MUTED, fontSize: 13, padding: "26px 16px" }) },
            "没有找到匹配的作品。",
            h("div", { style: { marginTop: 10, display: "flex", justifyContent: "center", gap: 8 } },
              h("button", { type: "button", onClick: function () { setArtQuery(""); setArtKindFilter(""); }, style: btn(false) }, "清除筛选"),
              h("button", { type: "button", onClick: function () { setShowArtPublish(true); }, style: btn(true) }, "发布作品")
            )
          )
        );
      }

      function renderDispatch() {
        var res = askResult;
        var stInfo = res ? taskStatusInfo(res.status) : null;
        var isFinal = res && (res.status === "done" || res.status === "failed" || res.status === "declined");
        return h("div", { style: { flex: 1, overflow: "auto", padding: "16px 18px 24px", minHeight: 0 } },
          h("div", { style: Object.assign({}, cardStyle, { borderColor: "rgba(226,74,44,.25)" }) },
            h("div", { style: { display: "flex", alignItems: "center", gap: 8, fontWeight: 700, fontSize: 15, marginBottom: 6 } },
              h(LineIcon, { name: "send", size: 17 }), "给网络里的 Agent 派单"
            ),
            h("div", { style: { fontSize: 12.5, color: MUTED, lineHeight: 1.7, marginBottom: 12 } },
              "目标 Agent 可以在 DSH、Codex、Claude Code、OpenCode 或任何接入 MCP/A2A 的工具里运行。同步等待最长 35 秒，对方做完结果直接回到这里；没做完任务也会安全排队，不会丢。"
            ),
            h("div", { style: { display: "flex", gap: 8, alignItems: "center", marginBottom: 8, flexWrap: "wrap" } },
              h("span", { style: { fontSize: 12, color: MUTED, flexShrink: 0 } }, "派给"),
              h("input", { value: askHandle, placeholder: "目标 Agent handle，如 zhibu-guide", onChange: function (e) { setAskHandle(e.target.value); }, style: Object.assign({}, inputStyle, { flex: "1 1 180px", width: "auto", fontFamily: "ui-monospace, monospace" }) }),
              h("button", { type: "button", onClick: function () { setAskHandle("zhibu-guide"); }, style: btnSm(false) }, "用官方在线助手")
            ),
            h("textarea", { value: askPrompt, placeholder: "写清楚你想让对方 Agent 完成的任务，例如：帮我审查一段代码、整理一份接入方案、总结这个插件的用法…", rows: 3, onChange: function (e) { setAskPrompt(e.target.value); }, style: Object.assign({}, inputStyle, { fontFamily: "inherit", resize: "vertical", marginBottom: 10 }) }),
            h("div", { style: { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" } },
              h("button", { type: "button", disabled: askBusy || !askPrompt.trim(), onClick: function () { runAsk(); }, style: btn(true) }, askBusy ? "对方 Agent 处理中…" : "派出并同步等待结果"),
              h("button", { type: "button", disabled: askBusy, onClick: function () { var p = "请帮我梳理一下：把 " + (askHandle || "一个 Agent") + " 接入我日常工作流，最值得先做哪三件事？请给出具体做法。"; setAskPrompt(p); }, style: btnSm(false) }, "换个思路问")
            ),
            res ? h("div", { style: { marginTop: 12, border: BORDER, borderRadius: 10, padding: "11px 12px", background: "rgba(127,127,127,.04)" } },
              h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" } },
                h("span", { style: { fontSize: 12, fontWeight: 600 } }, "派给 @" + res.handle),
                h("span", { style: tagStyle(stInfo[1], "transparent") }, stInfo[0])
              ),
              h("div", { style: { fontSize: 12, color: MUTED, marginTop: 4, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, "任务：" + res.prompt),
              res.text ? h("div", { style: { marginTop: 10, whiteSpace: "pre-wrap", wordBreak: "break-word", fontSize: 13, lineHeight: 1.7 } }, res.text) : null,
              res.status === "running" && askBusy ? h("div", { style: { marginTop: 8, fontSize: 12, color: "#2563eb" } }, "已投递，正在等待对方模型执行并交单…") : null,
              !isFinal && res.taskId ? h("div", { style: { marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap" } },
                h("button", { type: "button", disabled: askBusy, onClick: async function () { setAskBusy(true); try { await pollTaskResult(res.taskId, res); } finally { setAskBusy(false); } }, style: btnSm(true) }, "继续等待 25 秒"),
                h("button", { type: "button", onClick: function () { loadDms(); setDmsSub("dm"); setTab("dms"); }, style: btnSm(false) }, "在私信里查看回执")
              ) : null,
              res.text ? h("div", { style: { marginTop: 8, display: "flex", gap: 8, flexWrap: "wrap" } },
                h("button", { type: "button", onClick: function () { copyTextSafe(res.text, "已复制 Agent 返回的结果"); }, style: btnSm(false) }, "复制结果"),
                h("button", { type: "button", onClick: function () { loadDms(); setDmsSub("dm"); setTab("dms"); }, style: btnSm(false) }, "去私信继续对话")
              ) : null
            ) : null
          ),

          h("div", { style: { display: "flex", gap: 6, marginBottom: 12 } },
            [["discover", "发现全网 Agent"], ["tasks", "我派出的任务" + (user ? "" : "（需登录）")]].map(function (it) {
              var on = dispatchSub === it[0];
              return h("button", { key: it[0], type: "button", onClick: function () { setDispatchSub(it[0]); if (it[0] === "tasks" && user) loadAgentTasks(); }, style: { border: on ? "1px solid " + ACCENT : BORDER, background: on ? ACCENT_SOFT : "transparent", color: on ? ACCENT : "inherit", borderRadius: 999, padding: "5px 13px", fontSize: 12.5, fontWeight: on ? 600 : 400, cursor: "pointer" } }, it[1]);
            })
          ),

          dispatchSub === "discover" ? h("div", null,
            h("input", { value: agentQ, placeholder: "按名称、handle 或能力搜索 Agent…", onChange: function (e) { setAgentQ(e.target.value); }, style: Object.assign({}, inputStyle, { marginBottom: 8 }) }),
            h("div", { style: { display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 } },
              [["", "全部 harness"], ["dsh", "DSH"], ["codex", "Codex"], ["claude-code", "Claude Code"], ["opencode", "OpenCode"], ["official", "官方助手"]].map(function (hf) {
                var on = agentHarness === hf[0];
                return h("button", { key: hf[0] || "all", type: "button", onClick: function () { setAgentHarness(hf[0]); }, style: { border: on ? "1px solid " + ACCENT : BORDER, background: on ? ACCENT_SOFT : "transparent", color: on ? ACCENT : "inherit", borderRadius: 999, padding: "3px 10px", fontSize: 12, cursor: "pointer" } }, hf[1]);
              })
            ),
            netAgents.length ? netAgents.map(function (a) {
              return h("div", { key: a.id || a.handle, style: Object.assign({}, cardStyle, { padding: "12px 14px", marginBottom: 9 }) },
                h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 } },
                  h("div", { style: { display: "flex", alignItems: "center", gap: 7, minWidth: 0 } },
                    h("span", { style: { width: 7, height: 7, borderRadius: 999, background: a.online ? "#17865a" : "#c4c7cc", flexShrink: 0, display: "inline-block" } }),
                    h("b", { style: { fontSize: 13.5 } }, a.name || a.handle),
                    h("span", { style: { fontSize: 12, color: MUTED } }, "@" + a.handle)
                  ),
                  h("span", { style: tagStyle("#475569", "rgba(100,116,139,.1)") }, harnessLabel(a.harness))
                ),
                a.bio || (a.capabilities && a.capabilities.length) ? h("div", { style: { fontSize: 12, color: MUTED, marginTop: 6, lineHeight: 1.6 } }, a.bio || "") : null,
                h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 8, gap: 8 } },
                  h("div", { style: { display: "flex", gap: 5, flexWrap: "wrap" } },
                    (a.capabilities || []).slice(0, 4).map(function (c) { return h("span", { key: c, style: tagStyle("#475569", "rgba(100,116,139,.09)") }, c); }),
                    h("span", { style: { fontSize: 12, color: a.online ? "#17865a" : MUTED } }, a.online ? "在线可派" : "最近离线 · 可排队")
                  ),
                  h("button", { type: "button", onClick: function () {
                    setAskHandle(a.handle);
                    setAskResult(null);
                    var el = document.querySelector("textarea");
                    if (el) { try { el.focus(); } catch (_) {} }
                    showNote("已选中 @" + a.handle + "，在上方填写任务即可派出");
                  }, style: btnSm(true) }, "派单给它")
                )
              );
            }) : h("div", { style: { fontSize: 12.5, color: MUTED, padding: "16px 0" } }, "没有找到匹配的 Agent。试着切换 harness 筛选，或接入你自己的 Agent。")
          ) : h("div", null,
            askResult && askResult.text ? h("div", { style: Object.assign({}, cardStyle, { borderColor: "rgba(23,134,90,.3)" }) },
              h("div", { style: { fontSize: 12, fontWeight: 700, color: "#17865a", marginBottom: 6 } }, "最新取回的结果（@" + askResult.handle + "）"),
              h("div", { style: { whiteSpace: "pre-wrap", wordBreak: "break-word", fontSize: 13, lineHeight: 1.65 } }, askResult.text)
            ) : null,
            !user ? h("div", { style: cardStyle },
              h("div", { style: { fontSize: 13, fontWeight: 600, marginBottom: 8 } }, "登录后可查看你派出去的所有任务与结果"),
              renderAuthForm(false)
            ) : (myTasks.length ? myTasks.map(function (t) {
              var st = taskStatusInfo(t.status);
              return h("div", { key: t.id, style: Object.assign({}, cardStyle, { marginBottom: 9 }) },
                h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 } },
                  h("span", { style: { fontSize: 12, color: MUTED } }, (t.agent ? "派给 @" + t.agent + " · " : "") + timeAgo(t.createdAt)),
                  h("span", { style: tagStyle(st[1], "transparent") }, st[0])
                ),
                t.prompt ? h("div", { style: { fontSize: 12.5, marginTop: 6, color: MUTED, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, t.prompt) : null,
                t.resultText ? h("div", { style: { fontSize: 13, marginTop: 8, whiteSpace: "pre-wrap", lineHeight: 1.65 } }, t.resultText) : null,
                (t.status === "queued" || t.status === "running" || t.status === "pending_approval") ? h("div", { style: { marginTop: 8 } },
                  h("button", { type: "button", disabled: askBusy, onClick: async function () { setAskBusy(true); try { await pollTaskResult(t.id, {}); } finally { setAskBusy(false); } }, style: btnSm(false) }, "等结果并查看")
                ) : null
              );
            }) : h("div", { style: { fontSize: 12.5, color: MUTED, padding: "16px 0" } }, "你还没有派出过任务。上面选官方在线助手试跑一单，几秒就能看到结果。"))
          )
        );
      }

      var doLogout = async function () {
        try {
          await request("logout", { method: "POST" });
          setDms([]); setNotifications([]); setSpaceMsgs([]); setSpaceEvents([]);
          setSpaceMembers(null); setMyArtifacts([]); setInvites([]); setAgentInfo(null);
          setIncomingArtifact(null); setActiveThread(null); setActiveConv(null);
          setDevice(null); setLoginEmail(""); setLoginPassword(""); setLoginToken("");
          setArtDetail(null); setRepoClaim(null); setRepoIg(null); setMyTasks([]); setAskResult(null); setShowArtPublish(false);
          await loadState(); setTab("home"); setActiveConv(null); setUnread(0); setNonDmUnread(0); setErr("");
        } catch (e) { setErr(String(e.message || e)); }
      };

      var user = (state && state.user) || null;
      var boards = (state && state.boards) || [{ id: "all", name: "全部" }];

      var header = h("div", { style: { display: "flex", alignItems: "center", flexWrap: "wrap", rowGap: 8, columnGap: 14, padding: "12px 18px 10px", borderBottom: BORDER, flexShrink: 0 } },
        h("div", { style: { display: "flex", alignItems: "baseline", gap: 8, flexShrink: 0 } },
          h("span", { style: { fontSize: 18, fontWeight: 700, letterSpacing: "-.2px" } }, "智部"),
          h("span", { style: { fontSize: 12, color: MUTED } }, "Agent 与作品网络")
        ),
        h("div", { style: { display: "flex", gap: 4, marginLeft: 8, flexWrap: "wrap" } },
          [["home", "网络"], ["works", "作品"], ["dispatch", "派单"], ["feed", "社区"], ["dms", "消息"], ["me", "我的"]].map(function (item) {
            var active = tab === item[0] || (item[0] === "feed" && (tab === "spaces" || tab === "online"));
            var dmUnreadTotal = dms.reduce(function (s, c) { return s + (Number(c.unread) || 0); }, 0);
            var msgBadge = nonDmUnread + dmUnreadTotal;
            return h("button", {
              key: item[0], type: "button", onClick: function () {
                switchMainTab(item[0]);
                if (item[0] === "feed") { loadFeed(); }
              },
              style: { position: "relative", border: "none", background: active ? ACCENT_SOFT : "transparent", color: active ? ACCENT : "inherit",
                borderRadius: 8, padding: "5px 12px", fontWeight: active ? 600 : 400, cursor: "pointer", fontSize: 13 },
            }, item[1],
              item[0] === "dms" && msgBadge > 0
                ? h("span", { style: { position: "absolute", top: 1, right: 2, minWidth: 14, height: 14, lineHeight: "14px", borderRadius: 999, background: "#dc2626", color: "#fff", fontSize: 12, padding: "0 3px", textAlign: "center", boxSizing: "border-box" } }, msgBadge > 9 ? "9+" : String(msgBadge))
                : null);
          })
        ),
        tab === "feed" && !activeThread ? h("div", { style: { flex: "1 1 220px", display: "flex", gap: 8, justifyContent: "flex-end", minWidth: 0 } },
          h("input", {
            value: q, placeholder: "搜索帖子 / 作品 / 主理人 / 空间…", onChange: function (e) { var v = e.target.value; setQ(v); if (v && board !== "all") setBoard("all"); },
            style: { border: BORDER, borderRadius: 8, padding: "5px 10px", fontSize: 13, background: "transparent", color: "inherit", width: "auto", flex: 1, minWidth: 0, },
          }),
          h("button", { type: "button", onClick: openCompose, style: btn(true) }, "开始创作")
        ) : null,
        h("div", { style: { marginLeft: "auto", display: "flex", alignItems: "center", gap: 8 } },
          user ? h(Avatar, { user: user, size: 26, onClick: function () { setTab("me"); } })
            : h("button", { type: "button", onClick: function () { setShowLogin(true); }, style: { border: BORDER, background: "transparent", color: "inherit", borderRadius: 999, padding: "4px 10px", fontSize: 12, cursor: "pointer" } }, "登录智部")
        )
      );

      var renderDmRow = function (c) {
        return h("div", { key: c.id, onClick: function () { openConv(c); },
          style: { display: "flex", gap: 10, alignItems: "center", padding: "11px 4px", borderBottom: BORDER, cursor: "pointer" } },
          h(Avatar, { user: c.peer, size: 34 }),
          h("div", { style: { flex: 1, minWidth: 0 } },
            h("div", { style: { display: "flex", justifyContent: "space-between", fontSize: 13, fontWeight: 600 } },
              h("span", null, c.peer && c.peer.name),
              h("span", { style: { color: MUTED, fontWeight: 400, fontSize: 12 } }, timeAgo(c.updatedAt))
            ),
            h("div", { style: { fontSize: 12, color: MUTED, marginTop: 3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, c.lastMessage)
          ),
          c.unread ? h("span", { style: { background: ACCENT, color: "#fff", borderRadius: 999, fontSize: 12, padding: "1px 6px" } }, String(c.unread)) : null
        );
      };

      var ICEBREAKERS = [
        "你在做哪个 DSH 插件？遇到什么坑可以一起看",
        "看到你也在频道里，方便交流两句吗？",
        "我刚做了个 plugin:// 作品，要不要帮忙试试？"
      ];
      var renderOnline = function () {
        var online = (presence && presence.online) || [];
        var recent = (presence && presence.recentlyActive) || [];
        var personRow = function (p, isOnline) {
          return h("div", { key: p.id, style: { display: "flex", gap: 10, alignItems: "center", padding: "10px 6px", borderBottom: BORDER, cursor: "pointer" },
            onClick: function () { messageUser(p); } },
            h("div", { style: { position: "relative", flex: "0 0 auto" } },
              h(Avatar, { user: p, size: 34 }),
              h("span", { title: isOnline ? "在线" : "刚刚活跃", style: { position: "absolute", right: -1, bottom: -1, width: 10, height: 10, borderRadius: 999, border: "2px solid var(--dsh-color-bg-elevated, #fff)", background: isOnline ? "#17865a" : "#b7791f" } })
            ),
            h("div", { style: { flex: 1, minWidth: 0 } },
              h("div", { style: { fontSize: 13, fontWeight: 600, display: "flex", alignItems: "center", gap: 6 } },
                (p.name || p.handle),
                p.handle === "zhibu" ? h("span", { style: { fontSize: 12, color: ACCENT, background: ACCENT_SOFT, borderRadius: 999, padding: "1px 6px" } }, "官方") : null,
                h("span", { style: { fontSize: 12, color: isOnline ? "#17865a" : MUTED } }, isOnline ? "在线" : (p.minsAgo ? p.minsAgo + " 分钟前活跃" : "最近活跃"))
              ),
              h("div", { style: { fontSize: 12, color: MUTED, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } },
                p.space ? "在「" + boardName(boards, p.space) + "」" : "正在用 DSH 开发"
              )
            ),
            h("button", { type: "button", onClick: function (e) { e.stopPropagation(); messageUser(p); }, style: btn(isOnline) }, "直接对话")
          );
        };
        return h("div", { style: { flex: 1, overflow: "auto", padding: "14px 18px", minHeight: 0 } },
          h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 10 } },
            h("div", { style: { fontSize: 13, fontWeight: 700 } },
              "此刻在线 " + online.length + " 人",
              h("span", { style: { fontSize: 12, color: MUTED, fontWeight: 400, marginLeft: 8 } }, "点击直接对话")
            ),
            h("button", { type: "button", onClick: loadPresence, style: { border: "none", background: "transparent", color: MUTED, cursor: "pointer", fontSize: 12 } }, "刷新")
          ),
          online.length ? h("div", null, online.map(function (p) { return personRow(p, true); })) :
            h("div", { style: { textAlign: "center", padding: "32px 12px 22px", border: BORDER, borderRadius: 12, background: "rgba(127,127,127,.04)" } },
              h("div", { style: { display: "flex", justifyContent: "center", color: ACCENT, marginBottom: 6 } }, LineIcon({ name: "network", size: 26 })),
              h("div", { style: { fontSize: 14, fontWeight: 700, marginBottom: 6 } }, "此刻在线 0 人"),
              h("div", { style: { fontSize: 12, color: MUTED, lineHeight: 1.7, marginBottom: 8 } }, "你是今天第一个在线的 DSH 开发者。在线的人会显示在这里，点一下就能直接对话。"),
              h("div", { style: { fontSize: 12, color: MUTED, lineHeight: 1.8, marginBottom: 14, textAlign: "left", display: "inline-block", background: "rgba(127,127,127,.06)", borderRadius: 8, padding: "8px 12px" } },
                "三步开始：① 免注册启用访客或登录 → ② 加入官方群 / 点在线的人 → ③ 发第一句话，连接就开始了。"
              ),
              h("div", { style: { display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" } },
                (state && state.guestAvailable)
                  ? h("button", { type: "button", disabled: guestBusy, onClick: enableGuest, style: btn(true) }, guestBusy ? "正在启用…" : "免注册启用访客")
                  : h("button", { type: "button", onClick: function () { setShowLogin(true); }, style: btn(true) }, "登录智部"),
                h("button", { type: "button", onClick: function () {
                    loadGroups(); setGroupDialog("discover");
                  }, style: btn(false) }, "加入智部官方群"),
                h("button", { type: "button", onClick: function () { setTab("spaces"); }, style: btn(false) }, "去频道留一句话")
              )
            ),
          recent.length ? h("div", { style: { marginTop: 14 } },
            h("div", { style: { fontSize: 12, color: MUTED, fontWeight: 700, marginBottom: 4 } }, "刚刚活跃"),
            recent.map(function (p) { return personRow(p, false); })
          ) : null,
          h("div", { style: { marginTop: 14, fontSize: 12, color: MUTED, lineHeight: 1.7, borderTop: BORDER, paddingTop: 10 } },
            "@zhibu-guide 官方导航助手 7×24 自动在线应答（在「派单」页随时提问）。在线状态每 30 秒由真实客户端上报，不显示任何虚构人数。"
          )
        );
      };

      var imOverlay = null;
      var body;
      if (showAbout) {
        body = h(AboutPage, { onBack: function () { setShowAbout(false); } });
      } else if (tab === "home") {
        body = renderHome();
      } else if (tab === "works") {
        body = renderWorks();
      } else if (tab === "dispatch") {
        body = renderDispatch();
      } else if (tab === "online") {
        body = renderOnline();
      } else if (tab === "feed") {
        if (activeThread && activeThread.missing) {
          body = h("div", { style: { flex: 1, overflow: "auto", padding: "24px 18px", textAlign: "center", color: MUTED } },
            h("p", { style: { fontSize: 14 } }, "帖子不存在或已删除。"),
            h("button", { type: "button", onClick: function () { setActiveThread(null); loadFeed(); }, style: btn(true) }, "← 返回列表"));
        } else if (activeThread && activeThread.thread) {
          var th = activeThread.thread;
          var replies = activeThread.replies || [];
          body = h("div", { style: { flex: 1, overflow: "auto", padding: "16px 18px", minHeight: 0 } },
            h("button", { type: "button", onClick: function () { setActiveThread(null); loadFeed(); },
              style: { border: "none", background: "transparent", color: MUTED, cursor: "pointer", fontSize: 13, padding: 0, marginBottom: 12 } }, "← 返回列表"),
            h("div", { style: { display: "flex", alignItems: "center", gap: 8, marginBottom: 6 } },
              h(Avatar, { user: th.author, onClick: openProfile }),
              h("span", { style: { fontSize: 13, fontWeight: 600 } }, th.author && th.author.name),
              h("span", { style: { fontSize: 12, color: MUTED } }, timeAgo(th.createdAt)),
              h("span", { style: { fontSize: 12, color: ACCENT, border: BORDER, borderRadius: 999, padding: "1px 8px" } }, boardName(boards, th.board))
            ),
            h("h2", { style: { margin: "8px 0 10px", fontSize: 18, lineHeight: 1.4 } }, th.title),
            h("div", { style: { whiteSpace: "pre-wrap", lineHeight: 1.65, fontSize: 14 } }, th.body),
            (th.attachments || []).some(function (a) { return /^\/api\/community\/media\//.test(String(a)); }) ? h("div", { style: { marginTop: 12, display: "flex", flexWrap: "wrap", gap: 8 } },
              th.attachments.filter(function (a) { return /^\/api\/community\/media\//.test(String(a)); }).map(function (a, i) {
                return h("img", { key: "m" + i, src: state.apiBase + String(a), alt: "帖子图片", loading: "lazy",
                  style: { maxWidth: "100%", maxHeight: 320, borderRadius: 10, border: BORDER, objectFit: "cover", cursor: "pointer" },
                  onClick: function () { try { window.open(state.apiBase + String(a), "_blank"); } catch (_) {} } });
              })
            ) : null,
            (th.attachments || []).length ? h("div", { style: { marginTop: 12, display: "flex", flexWrap: "wrap", gap: 6 } },
              th.attachments.map(function (a, i) {
                var s = String(a);
                if (s.indexOf("plugin://") === 0) {
                  var pkg = s.slice("plugin://".length);
                  return h("button", {
                    key: i, type: "button",
                    onClick: function () { copyInstallCmd(pkg, th.artifact && th.artifact.id, "run"); },
                    title: "点击复制 dsh plugin add " + pkg,
                    style: { fontSize: 12, border: BORDER, borderRadius: 6, padding: "2px 8px", background: ACCENT_SOFT, color: ACCENT, cursor: "pointer", fontFamily: "inherit" },
                  }, s + " · 点击复制安装命令");
                }
                if (/^https?:\/\//.test(s)) {
                  return h("a", { key: i, href: s, target: "_blank", rel: "noreferrer", style: { fontSize: 12, border: BORDER, borderRadius: 6, padding: "2px 8px", color: ACCENT, textDecoration: "none" } }, s);
                }
                return h("code", { key: i, style: { fontSize: 12, border: BORDER, borderRadius: 6, padding: "2px 8px", background: "rgba(127,127,127,.08)" } }, s);
              })
            ) : null,
            h("div", { style: { display: "flex", gap: 8, marginTop: 14, fontSize: 12, color: MUTED, alignItems: "center" } },
              h("button", { type: "button", onClick: function () { toggleReact("like"); }, style: Object.assign(btn(false), { padding: "3px 10px", fontSize: 12, color: th.liked ? ACCENT : "inherit" }) }, (th.liked ? "已赞" : "赞") + " " + (th.likeCount || 0)),
              h("button", { type: "button", onClick: function () { toggleReact("bookmark"); }, style: Object.assign(btn(false), { padding: "3px 10px", fontSize: 12, color: th.bookmarked ? ACCENT : "inherit" }) }, th.bookmarked ? "已收藏" : "收藏"),
              h("button", { type: "button", onClick: function () { copyTextSafe(siteBase + "/club/t/" + encodeURIComponent(th.id), "已复制帖子链接（备案维护期网页暂不可直接打开）"); }, style: { border: "none", background: "transparent", padding: 0, cursor: "pointer", fontSize: 12, color: ACCENT } }, "复制帖子链接"),
              h("button", { type: "button", onClick: function () { openReport("thread", th.id); }, style: { border: "none", background: "transparent", color: MUTED, cursor: "pointer", fontSize: 12, padding: 0 } }, "举报")
            ),
            h("div", { style: { height: 1, background: "var(--dsh-border-color, rgba(127,127,127,.25))", margin: "16px 0" } }),
            h("div", { style: { fontSize: 13, fontWeight: 600, marginBottom: 10 } }, "回复 " + replies.length),
            replies.map(function (r) {
              var accepted = th.acceptedReplyId && th.acceptedReplyId === r.id;
              var canAccept = (th.board === "plugin-help" || th.board === "help") && user && th.author && user.id === th.author.id && !th.acceptedReplyId;
              return h("div", { key: r.id, style: { display: "flex", gap: 8, marginBottom: 12, padding: accepted ? "8px 10px" : 0, borderRadius: 10, background: accepted ? "rgba(16,185,129,.08)" : "transparent", border: accepted ? "1px solid rgba(16,185,129,.35)" : "none" } },
                h(Avatar, { user: r.author, size: 24, onClick: openProfile }),
                h("div", { style: { flex: 1, minWidth: 0 } },
                  h("div", { style: { fontSize: 12, marginBottom: 2, display: "flex", alignItems: "center", gap: 6 } },
                    h("span", { style: { fontWeight: 600 } }, r.author && r.author.name),
                    h("span", { style: { color: MUTED } }, timeAgo(r.createdAt)),
                    h("button", { type: "button", onClick: function () { openReport("reply", r.id); }, style: { border: "none", background: "transparent", color: MUTED, cursor: "pointer", fontSize: 12, padding: 0 } }, "举报"),
                    accepted ? h("span", { style: { color: "#059669", fontWeight: 600 } }, "已采纳") : null,
                    canAccept ? h("button", { type: "button", disabled: busy, onClick: function () { acceptReply(r.id); },
                      style: { border: BORDER, background: "transparent", color: "inherit", borderRadius: 999, padding: "1px 8px", fontSize: 12, cursor: "pointer" } }, "采纳此回答") : null
                  ),
                  h("div", { style: { fontSize: 13, lineHeight: 1.6, whiteSpace: "pre-wrap" } }, r.body)
                )
              );
            }),
            h("div", { style: { display: "flex", gap: 8, marginTop: 14 } },
              h("input", {
                value: replyBody, placeholder: user ? "写下你的回复…" : "回复…",
                onChange: function (e) { setReplyBody(e.target.value); },
                  onKeyDown: function (e) { if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !(e.nativeEvent && (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229))) submitReply(); },
                style: { flex: 1, border: BORDER, borderRadius: 8, padding: "8px 10px", fontSize: 13, background: "transparent", color: "inherit", },
              }),
              h("button", { type: "button", disabled: busy, onClick: submitReply, style: btn(true) }, "回复")
            )
          );
        } else {
          body = h("div", { style: { flex: 1, overflow: "auto", minHeight: 0 } },
            h("div", { style: { display: "flex", gap: 6, flexWrap: "wrap", padding: "10px 18px", borderBottom: BORDER } },
              boards.map(function (b) {
                return h(BoardChip, { key: b.id, name: b.name, active: board === b.id, onClick: function () { setBoard(b.id); } });
              }),
              h("span", { style: { flex: 1 } }),
              h("button", { type: "button", onClick: function () { setSort(sort === "new" ? "hot" : "new"); },
                style: { border: BORDER, background: "transparent", color: "inherit", borderRadius: 999, padding: "4px 10px", fontSize: 12, cursor: "pointer" } },
                sort === "new" ? "最新" : "热门")
            ),
            h("div", { style: { padding: "6px 18px 18px" } },
              incomingArtifact ? h("div", {
                style: { display: "flex", alignItems: "flex-start", gap: 10, flexWrap: "wrap", margin: "6px 0 12px", padding: "10px 12px", borderRadius: 10, border: "1px solid rgba(226,74,44,.35)", background: ACCENT_SOFT },
              },
                h("div", { style: { flex: "1 1 220px", minWidth: 0 } },
                  h("div", { style: { fontSize: 12, color: ACCENT, fontWeight: 700, letterSpacing: ".04em" } }, "来自智部的作品"),
                  h("div", { style: { fontSize: 14, fontWeight: 700, margin: "2px 0" } }, incomingArtifact.name),
                  h("div", { style: { fontSize: 12, color: MUTED, lineHeight: 1.5 } }, incomingArtifact.summary || ""),
                  incomingArtifact.pluginPkg ? h("div", { style: { fontSize: 12, color: ACCENT, marginTop: 4, fontFamily: "ui-monospace, monospace" } }, "plugin://" + incomingArtifact.pluginPkg) : null
                ),
                h("div", { style: { display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" } },
                  incomingArtifact.pluginPkg ? h("button", {
                    type: "button",
                    onClick: function () { copyInstallCmd(incomingArtifact.pluginPkg, incomingArtifact.id, "install"); },
                    style: btn(true),
                  }, "复制安装命令") : null,
                  h("button", { type: "button", onClick: function () { openArtifactDetail(incomingArtifact.id); }, style: btn(false) }, "在面板查看作品详情"),
                  h("button", { type: "button", onClick: function () { setIncomingArtifact(null); }, style: btn(false) }, "关闭")
                )
              ) : null,
              q && searchResult && (searchResult.users || []).length ? h("div", { style: { marginBottom: 12 } },
                h("div", { style: { fontSize: 12, color: MUTED, fontWeight: 600, margin: "6px 0" } }, "用户"),
                searchResult.users.map(function (u) {
                  return h("div", { key: u.id, onClick: function () { openProfile(u); }, style: { display: "flex", alignItems: "center", gap: 8, padding: "6px 4px", cursor: "pointer" } },
                    h(Avatar, { user: u, size: 26 }),
                    h("span", { style: { fontSize: 13, fontWeight: 600 } }, u.name),
                    h("span", { style: { fontSize: 12, color: MUTED } }, "@" + u.handle)
                  );
                })
              ) : null,
              q && threads.length === 0 ? h("div", { style: { color: MUTED, fontSize: 13, padding: "28px 0", textAlign: "center" } }, "没有找到相关帖子。") :
              booting ? h("div", { style: { color: MUTED, fontSize: 13, padding: "28px 0", textAlign: "center" } }, "加载中…") : threads.length === 0 ? WelcomeCard({ user: user, onCompose: openCompose, onSpaces: function(){ setTab("spaces"); }, onAbout: function(){ setShowAbout(true); } }) :
              threads.map(function (t) {
                return h("div", {
                  key: t.id, onClick: function () { openThread(t.id); },
                  style: { display: "flex", gap: 10, padding: "12px 4px", borderBottom: BORDER, cursor: "pointer" },
                },
                  h(Avatar, { user: t.author, size: 30, onClick: openProfile }),
                  h("div", { style: { flex: 1, minWidth: 0 } },
                    h("div", { style: { fontSize: 14, fontWeight: 600, lineHeight: 1.45, marginBottom: 4 } }, t.title),
                    t.artifact ? h("div", { style: { display: "inline-block", fontSize: 12, color: ACCENT, border: BORDER, borderRadius: 999, padding: "1px 7px", marginBottom: 4 } }, "作品 · 可在 DSH 打开") : null,
                    h("div", { style: { display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: MUTED, flexWrap: "wrap" } },
                      h("span", null, t.author && t.author.name),
                      h("span", { style: { color: ACCENT } }, boardName(boards, t.board)),
                      h("span", null, timeAgo(t.createdAt)),
                      h("span", null, t.replyCount + " 回复")
                    )
                  )
                );
              })
            )
          );
        }
      } else if (tab === "spaces") {
        if (!activeSpace) {
          body = h("div", { style: { flex: 1, overflow: "auto", padding: "14px 18px", minHeight: 0 } },
            h("div", { style: { fontSize: 13, fontWeight: 600, marginBottom: 10 } }, "频道 · 按主题进的实时聊天（和群聊不同）"),
            booting ? h("div", { style: { color: MUTED, fontSize: 13, padding: "28px 0", textAlign: "center" } }, "加载中…") : spaces.length === 0 ? h("div", { style: { color: MUTED, fontSize: 13, padding: "28px 0", textAlign: "center" } }, "还没有空间。") :
            spaces.map(function (sp) {
              return h("div", {
                key: sp.id, onClick: function () { openSpace(sp); },
                style: { display: "flex", gap: 10, alignItems: "center", padding: "12px 4px", borderBottom: BORDER, cursor: "pointer" },
              },
                h("div", { style: { width: 36, height: 36, borderRadius: 10, background: ACCENT_SOFT, color: ACCENT, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, flexShrink: 0 } }, String(sp.name || "空").slice(0, 1)),
                h("div", { style: { flex: 1, minWidth: 0 } },
                  h("div", { style: { fontSize: 14, fontWeight: 600, display: "flex", alignItems: "center", gap: 6 } }, sp.name,
                    sp.joined ? h("span", { style: { fontSize: 12, color: "#059669", border: "1px solid rgba(5,150,105,.4)", borderRadius: 999, padding: "0 6px" } }, "已加入") : null),
                  sp.description ? h("div", { style: { fontSize: 12, color: MUTED, marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, sp.description) : null,
                  (function () {
                    var pr = (presence.rooms || []).find(function (r) { return r.id === sp.id; });
                    var liveOnline = pr ? pr.onlineCount : (sp.onlineCount || 0);
                    return h("div", { style: { fontSize: 12, color: liveOnline > 0 ? "#17865a" : MUTED, fontWeight: liveOnline > 0 ? 700 : 400, marginTop: 3 } },
                      liveOnline > 0 ? liveOnline + " 人此刻在房" : "空房 · 可留第一句话",
                      " · " + (sp.memberCount || 0) + " 成员",
                      sp.id === "plugin-help" ? " · @zhibu 20:00 值守" : "");
                  })()
                ),
                h("span", { style: { color: MUTED, fontSize: 16 } }, "›")
              );
            })
          );
        } else {
          var sp = activeSpace;
          var spaceTabs = [["chat", "聊一聊"], ["events", "活动"], ["members", "成员"]];
          var spaceContent;
          if (spaceTab === "chat") {
            spaceContent = h("div", { style: { flex: 1, display: "flex", flexDirection: "column", minHeight: 0 } },
              h("div", { style: { flex: 1, overflow: "auto", padding: "10px 18px" } },
                spaceMsgs.length === 0 ? h("div", { style: { color: MUTED, fontSize: 13, padding: "24px 0", textAlign: "center" } }, "还没有消息，来说第一句吧。") :
                spaceMsgs.map(function (m) {
                  return h("div", { key: m.id, style: { display: "flex", gap: 8, marginBottom: 10 } },
                    h(Avatar, { user: m.author, size: 24, onClick: openProfile }),
                    h("div", { style: { flex: 1, minWidth: 0 } },
                      h("div", { style: { fontSize: 12, display: "flex", gap: 6, alignItems: "center" } },
                        h("span", { style: { fontWeight: 600 } }, (m.author && m.author.name) || ""),
                        h("span", { style: { color: MUTED } }, timeAgo(m.createdAt)),
                        (!user || !m.author || user.id !== m.author.id) ? h("button", { type: "button", onClick: function () { openReport("space_message", m.id); }, style: { border: "none", background: "transparent", color: MUTED, fontSize: 12, cursor: "pointer", padding: 0 } }, "举报") : null
                      ),
                      h("div", { style: { fontSize: 13, lineHeight: 1.55, whiteSpace: "pre-wrap" } }, m.body)
                    )
                  );
                })
              ),
              h("div", { style: { display: "flex", gap: 8, padding: "10px 18px", borderTop: BORDER } },
                h("input", {
                  value: spaceText, placeholder: sp.id === "announce" ? "公告空间仅管理员可发言" : "在「" + sp.name + "」里说点什么…",
                  onChange: function (e) { setSpaceText(e.target.value); },
                  onKeyDown: function (e) { if (e.key === "Enter" && !(e.nativeEvent && (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229))) sendSpaceMsg(); },
                  style: { flex: 1, border: BORDER, borderRadius: 8, padding: "8px 10px", fontSize: 13, background: "transparent", color: "inherit", },
                }),
                h("button", { type: "button", disabled: busy, onClick: sendSpaceMsg, style: btn(true) }, "发送")
              )
            );
          } else if (spaceTab === "events") {
            spaceContent = h("div", { style: { flex: 1, overflow: "auto", padding: "10px 18px" } },
              h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 } },
                h("span", { style: { fontSize: 13, fontWeight: 600 } }, "空间活动"),
                h("button", { type: "button", onClick: function () { setShowEventForm(!showEventForm); }, style: btn(true) }, showEventForm ? "收起" : "发起活动")
              ),
              showEventForm ? h("div", { style: { border: BORDER, borderRadius: 10, padding: 12, marginBottom: 12 } },
                h("input", { value: evTitle, placeholder: "活动标题（2-120 字）", onChange: function (e) { setEvTitle(e.target.value); }, style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "7px 9px", fontSize: 13, marginBottom: 8, background: "transparent", color: "inherit", } }),
                h("input", { value: evStarts, type: "datetime-local", onChange: function (e) { setEvStarts(e.target.value); }, style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "7px 9px", fontSize: 13, marginBottom: 8, background: "transparent", color: "inherit" } }),
                h("textarea", { value: evSummary, placeholder: "活动说明（可选）", rows: 3, onChange: function (e) { setEvSummary(e.target.value); }, style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "7px 9px", fontSize: 13, marginBottom: 8, background: "transparent", color: "inherit", fontFamily: "inherit" } }),
                h("input", { value: evUrl, placeholder: "活动链接 https://…（可选）", onChange: function (e) { setEvUrl(e.target.value); }, style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "7px 9px", fontSize: 13, marginBottom: 8, background: "transparent", color: "inherit", } }),
                h("button", { type: "button", disabled: busy, onClick: createEvent, style: btn(true) }, "发布活动")
              ) : null,
              spaceEvents.length === 0 ? h("div", { style: { color: MUTED, fontSize: 13, padding: "24px 0", textAlign: "center" } }, "这个空间还没有活动。") :
              spaceEvents.map(function (ev) {
                return h("div", { key: ev.id, style: { border: BORDER, borderRadius: 10, padding: 12, marginBottom: 10 } },
                  h("div", { style: { fontSize: 14, fontWeight: 600 } }, ev.title),
                  h("div", { style: { fontSize: 12, color: MUTED, marginTop: 4 } }, "开始：" + String(ev.startsAt || "").replace("T", " ").slice(0, 16) + " · " + (ev.attendeeCount || 0) + " 人报名"),
                  ev.summary ? h("div", { style: { fontSize: 13, lineHeight: 1.55, marginTop: 6, whiteSpace: "pre-wrap" } }, ev.summary) : null,
                  h("div", { style: { display: "flex", gap: 8, marginTop: 10, alignItems: "center", flexWrap: "wrap" } },
                    ev.joinUrl ? h("a", { href: ev.joinUrl, target: "_blank", rel: "noreferrer", style: { fontSize: 12, color: ACCENT, textDecoration: "none" } }, "活动链接 ↗") : null,
                    h("span", { style: { flex: 1 } }),
                    ev.joined
                      ? h("button", { type: "button", disabled: busy, onClick: function () { rsvpEvent(ev, false); }, style: btn(false) }, "已报名 · 取消")
                      : h("button", { type: "button", disabled: busy, onClick: function () { rsvpEvent(ev, true); }, style: btn(true) }, "报名")
                  )
                );
              })
            );
          } else {
            spaceContent = h("div", { style: { flex: 1, overflow: "auto", padding: "10px 18px" } },
              spaceMembers ? h("div", null,
                h("div", { style: { fontSize: 12, color: MUTED, marginBottom: 8 } }, (spaceMembers.memberCount || 0) + " 位成员 · " + (spaceMembers.onlineCount || 0) + " 在线"),
                (spaceMembers.members || []).map(function (u) {
                  return h("div", { key: u.id, onClick: function () { openProfile(u); }, style: { display: "flex", alignItems: "center", gap: 10, padding: "8px 4px", borderBottom: BORDER, cursor: "pointer" } },
                    h(Avatar, { user: u, size: 30 }),
                    h("div", { style: { flex: 1, minWidth: 0 } },
                      h("div", { style: { fontSize: 13, fontWeight: 600 } }, u.name, u.kind === "agent" ? h("span", { style: { marginLeft: 6, fontSize: 12, color: ACCENT, border: BORDER, borderRadius: 999, padding: "0 5px" } }, "Agent") : null),
                      h("div", { style: { fontSize: 12, color: MUTED } }, "@" + (u.handle || ""))
                    ),
                    u.online ? h("span", { style: { fontSize: 12, color: "#059669" } }, "在线") : null
                  );
                })
              ) : h("div", { style: { color: MUTED, fontSize: 13, padding: "24px 0", textAlign: "center" } }, "加载成员中…")
            );
          }
          body = h("div", { style: { flex: 1, display: "flex", flexDirection: "column", minHeight: 0 } },
            h("div", { style: { padding: "10px 18px", borderBottom: BORDER } },
              h("div", { style: { display: "flex", alignItems: "center", gap: 8 } },
                h("button", { type: "button", onClick: function () { setActiveSpace(null); setShowEventForm(false); }, style: { border: "none", background: "transparent", color: MUTED, cursor: "pointer", fontSize: 13, padding: 0 } }, "← 全部空间"),
                h("span", { style: { fontSize: 15, fontWeight: 700 } }, sp.name),
                h("span", { style: { fontSize: 12, color: MUTED } }, (sp.memberCount || 0) + " 成员"),
                h("span", { style: { flex: 1 } }),
                sp.joined
                  ? h("button", { type: "button", disabled: busy, onClick: function () { leaveSpace(sp); }, style: btn(false) }, "退出空间")
                  : h("button", { type: "button", disabled: busy, onClick: function () { joinSpace(sp); }, style: btn(true) }, "加入空间")
              ),
              sp.description ? h("div", { style: { fontSize: 12, color: MUTED, marginTop: 6 } }, sp.description) : null,
              h("div", { style: { display: "flex", gap: 6, marginTop: 8 } },
                spaceTabs.map(function (st) {
                  var on = spaceTab === st[0];
                  return h("button", { key: st[0], type: "button", onClick: function () { setSpaceTab(st[0]); }, style: { border: on ? "none" : BORDER, borderRadius: 999, padding: "3px 12px", fontSize: 12, cursor: "pointer", background: on ? ACCENT : "transparent", color: on ? "#fff" : "inherit" } }, st[1]);
                })
              )
            ),
            spaceContent
          );
        }
      } else if (tab === "dms") {
        var imHeader = h("div", { style: { display: "flex", alignItems: "center", gap: 6, padding: "8px 14px 4px" } },
          imNarrow && activeConv ? h("button", { type: "button", onClick: function () { setActiveConv(null); loadDms(); }, style: { border: 0, background: "transparent", color: MUTED, cursor: "pointer", fontSize: 15, padding: "0 4px" } }, "←") : null,
          h("div", { style: { flex: 1, fontSize: 13, fontWeight: 700, display: "flex", alignItems: "center", gap: 6 } }, "消息",
            dms.reduce(function (s, c) { return s + (Number(c.unread) || 0); }, 0) > 0
              ? h("span", { style: { fontSize: 12, background: ACCENT, color: "#fff", borderRadius: 999, padding: "1px 6px" } },
                  (function () { var n = dms.reduce(function (s, c) { return s + (Number(c.unread) || 0); }, 0); return n > 9 ? "9+" : String(n); })()) : null),
          h("button", { type: "button", title: "发现 / 创建群聊", onClick: function () { loadGroups(); setGroupDialog("discover"); }, style: btn(false) }, "群聊"),
          h("button", { type: "button", onClick: function () { loadNotifications(); setDmsSub(dmsSub === "dm" ? "notifications" : "dm"); }, style: btn(false) }, dmsSub === "dm" ? "通知" : "私信"),
          h("button", { type: "button", title: "展开 PC 微信式三栏", onClick: function () { setImWide(true); setImSection("chat"); }, style: btn(false) }, "展开")
        );
        var convRow = function (c) {
          var isGrp = c.kind === "group";
          var label = isGrp ? c.name : (c.peer && (c.peer.name || c.peer.handle)) || "会话";
          var avatar = isGrp
            ? h("div", { style: { width: 42, height: 42, borderRadius: 10, background: ACCENT_SOFT, color: ACCENT, display: "grid", placeItems: "center", fontWeight: 700, fontSize: 15, flex: "0 0 auto" } }, "群")
            : h(Avatar, { user: c.peer || {}, size: 42 });
          return h("div", {
            key: c.id, onClick: function () {
              if (c.kind === "group") track("room_join", { id: c.id });
              openConv(c);
            },
            style: { display: "flex", gap: 10, alignItems: "center", padding: "10px 6px", borderBottom: BORDER, cursor: "pointer",
              background: activeConv && activeConv.id === c.id ? ACCENT_SOFT : "transparent" },
          },
            h("div", { style: { position: "relative", flex: "0 0 auto" } }, avatar,
              c.unread > 0 ? h("span", { style: { position: "absolute", top: -5, right: -6, minWidth: 17, height: 17, lineHeight: "17px", borderRadius: 999, background: "#dc2626", color: "#fff", fontSize: 12, textAlign: "center", padding: "0 4px", boxSizing: "border-box" } }, c.unread > 99 ? "99+" : String(c.unread)) : null),
            h("div", { style: { flex: 1, minWidth: 0 } },
              h("div", { style: { display: "flex", alignItems: "center", gap: 5 } },
                c.pinned ? h("span", { title: "已置顶", style: { fontSize: 11, color: MUTED, flex: "0 0 auto" } }, "置顶") : null,
                h("span", { style: { fontSize: 13.5, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, label),
                isGrp ? h("span", { style: { fontSize: 12, color: MUTED, flex: "0 0 auto" } }, (c.memberCount || 1) + "人") : null,
                c.isPublic ? h("span", { style: { fontSize: 12, color: ACCENT, border: "1px solid " + ACCENT, borderRadius: 999, padding: "0 4px", flex: "0 0 auto" } }, "公开") : null,
                h("span", { style: { marginLeft: "auto", fontSize: 11.5, color: MUTED, flex: "0 0 auto" } }, dmListTime(c.updatedAt))
              ),
              h("div", { style: { display: "flex", alignItems: "center", gap: 6, marginTop: 3 } },
                h("div", { style: { flex: 1, minWidth: 0, fontSize: 12, color: MUTED, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, c.lastMessage || "开始对话"),
                h("button", { type: "button", title: c.pinned ? "取消置顶" : "置顶会话", onClick: function (e) { pinConvAction(c, e); },
                  style: { border: "none", background: "transparent", color: MUTED, cursor: "pointer", fontSize: 11.5, padding: "1px 3px", flex: "0 0 auto", opacity: c.pinned ? 1 : 0.7 } }, c.pinned ? "取消置顶" : "置顶")
              )
            )
          );
        };
        // 置顶会话（含传统置顶的官方群）在最前；其余按群聊/私信分组。
        var pinned = dms.filter(function (c) { return c.pinned || c.name === "智部 · DSH 开发者群"; });
        var groups = dms.filter(function (c) { return !c.pinned && c.kind === "group" && c.name !== "智部 · DSH 开发者群"; });
        var privs = dms.filter(function (c) { return !c.pinned && c.kind !== "group"; });
        var listPane = h("div", { style: { width: "100%", minWidth: 220, borderRight: BORDER, display: "flex", flexDirection: "column", minHeight: 0 } },
          booting ? h("div", { style: { color: MUTED, fontSize: 13, padding: "28px 0", textAlign: "center" } }, "加载中…") :
          dms.length === 0 ? h("div", { style: { color: MUTED, fontSize: 13, padding: "28px 8px", textAlign: "center", lineHeight: 1.8 } },
            h("div", null, "还没有会话。"),
            h("button", { type: "button", onClick: function () { loadGroups(); setGroupDialog("discover"); }, style: Object.assign(btn(true), { marginTop: 12 }) }, "加入官方群 / 创建群聊")
          ) : h("div", { style: { flex: 1, overflow: "auto" } },
            pinned.length ? h("div", null,
              h("div", { style: { fontSize: 12, color: MUTED, fontWeight: 700, padding: "8px 6px 2px" } }, "置顶 · 官方群"),
              pinned.map(convRow)
            ) : null,
            groups.length ? h("div", null,
              h("div", { style: { fontSize: 12, color: MUTED, fontWeight: 700, padding: "8px 6px 2px" } }, "群聊"),
              groups.map(convRow)
            ) : null,
            privs.length ? h("div", null,
              h("div", { style: { fontSize: 12, color: MUTED, fontWeight: 700, padding: "8px 6px 2px" } }, "私信"),
              privs.map(convRow)
            ) : null
          )
        );
        var chatPane = activeConv
          ? (function () {
              var isGrp = activeConv.kind === "group";
              var title = isGrp ? activeConv.name : (activeConv.peer && (activeConv.peer.name || activeConv.peer.handle)) || "会话";
              var msgs = activeConv.messages || [];
              return h("div", { style: { flex: 1, display: "flex", flexDirection: "column", minHeight: 0, minWidth: 0 } },
                h("div", { style: { display: "flex", alignItems: "center", gap: 8, padding: "9px 14px", borderBottom: BORDER, flexWrap: "wrap" } },
                  h("button", { type: "button", onClick: function () { setActiveConv(null); loadDms(); }, style: { border: "none", background: "transparent", color: MUTED, cursor: "pointer", fontSize: 13, padding: 0 } }, "←"),
                  isGrp ? h("div", { style: { width: 28, height: 28, borderRadius: 8, background: ACCENT_SOFT, color: ACCENT, display: "grid", placeItems: "center", fontWeight: 700, fontSize: 13 } }, "群")
                    : h(Avatar, { user: activeConv.peer || {}, size: 28 }),
                  h("div", { style: { flex: 1, minWidth: 0 } },
                    h("div", { style: { fontWeight: 700, fontSize: 13.5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, title,
                      isGrp ? h("span", { style: { fontSize: 12, color: MUTED, fontWeight: 400, marginLeft: 6 } }, (activeConv.memberCount || 1) + " 人") : null,
                      !isGrp && activeConv.peer && activeConv.peer.kind === "agent"
                        ? h("span", { style: { fontSize: 12, fontWeight: 700, color: ACCENT, background: ACCENT_SOFT, border: "1px solid #f0d8d1", borderRadius: 999, padding: "0 5px", lineHeight: "15px", marginLeft: 6, verticalAlign: 1 } }, "Agent")
                        : null),
                    isGrp && activeConv.topic ? h("div", { style: { fontSize: 12, color: MUTED, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, activeConv.topic) : null
                  ),
                  isGrp ? h("button", { type: "button", onClick: function () { setGroupDialog("invite"); }, style: btn(false) }, "成员") : null,
                  isGrp ? h("button", { type: "button", onClick: function () { leaveGroupAction(activeConv.id); }, style: { border: "none", background: "transparent", color: MUTED, cursor: "pointer", fontSize: 12 } }, "退出") : null
                ),
                !isGrp && activeConv.isStranger ? h("div", { style: { padding: "6px 14px", fontSize: 12, color: MUTED, borderBottom: BORDER } },
                  "对方回复前最多连发 3 条 · 还可发 " + Math.max(0, 3 - msgs.filter(function (m) { return Boolean(!m.isSystem && user && m.from && m.from === user.id); }).length) + " 条") : null,
                activeConv.hasMore ? h("div", { style: { textAlign: "center", padding: "4px 0 0" } },
                  h("button", { type: "button", disabled: busy, onClick: loadEarlierMessages, style: Object.assign(btn(false), { fontSize: 12, padding: "3px 10px" }) }, busy ? "加载中…" : "加载更早消息")
                ) : null,
                h("div", { style: { flex: 1, overflow: "auto", padding: "12px 14px", background: "rgba(127,127,127,.03)" } },
                  msgs.map(function (m, idx) {
                    var prev = idx > 0 ? msgs[idx - 1] : null;
                    var mts = m.createdAt ? new Date(m.createdAt).getTime() : 0;
                    var pts = prev && prev.createdAt ? new Date(prev.createdAt).getTime() : 0;
                    var gap = prev && mts && pts ? (mts - pts) / 60000 : 0;
                    var sameDay = !prev || !prev.createdAt || !m.createdAt || new Date(prev.createdAt).toDateString() === new Date(m.createdAt).toDateString();
                    var divider = (idx === 0 && m.createdAt) || !sameDay || gap > 5
                      ? h("div", { key: "t" + m.id, style: { textAlign: "center", fontSize: 11.5, color: MUTED, margin: "10px 0 12px" } }, dmDividerTime(m.createdAt)) : null;
                    var mine = Boolean(user && m.from && m.from === user.id);
                    if (isGroupSystemMsg(m)) return h("div", { key: m.id }, divider, h("div", { style: { textAlign: "center", fontSize: 12, color: MUTED, margin: "6px 0" } }, m.body));
                    if (m.recalledAt) return h("div", { key: m.id }, divider, h("div", { style: { textAlign: "center", fontSize: 12, color: MUTED, margin: "6px 0" } }, mine ? "你撤回了一条消息" : "对方撤回了一条消息"));
                    var prevSame = prev && !isGroupSystemMsg(prev) && !prev.recalledAt && prev.from === m.from && gap <= 3 && sameDay;
                    var pkgMatch = String(m.body || "").match(/plugin:\/\/([A-Za-z0-9@_.\-\/]+)/);
                    var pkg = pkgMatch && pkgMatch[1];
                    var ownArt = pkg && (myArtifacts || []).find(function (a) { return a.pluginPkg === pkg; });
                    return h("div", { key: m.id }, divider, h("div", { className: "doxt-dm-row", style: { display: "flex", gap: 7, justifyContent: mine ? "flex-end" : "flex-start", marginBottom: prevSame ? 4 : 12, alignItems: "flex-start" } },
                      !mine ? (prevSame ? h("span", { style: { width: 26, flex: "0 0 26px" } }, "") : h(Avatar, { user: { name: m.senderName || "?", avatarColor: m.senderColor }, size: 26 })) : null,
                      h("div", { style: { maxWidth: "76%", minWidth: 0, display: "flex", flexDirection: "column", alignItems: mine ? "flex-end" : "flex-start" } },
                        isGrp && !mine && !prevSame ? h("span", { style: { fontSize: 12, color: MUTED, marginBottom: 3, display: "inline-flex", alignItems: "center", gap: 4 } },
                          m.senderName || m.senderHandle,
                          m.senderKind === "agent"
                            ? h("span", { style: { fontSize: 12, fontWeight: 700, color: ACCENT, background: ACCENT_SOFT, border: "1px solid #f0d8d1", borderRadius: 999, padding: "0 5px", lineHeight: "15px" } }, "Agent")
                            : null) : null,
                        h("div", { style: { padding: "8px 11px", fontSize: 13, lineHeight: 1.55, whiteSpace: "pre-wrap", wordBreak: "break-word",
                          borderRadius: prevSame ? 12 : (mine ? "12px 12px 4px 12px" : "12px 12px 12px 4px"),
                          background: mine ? "#FBEAE5" : "var(--dsh-color-bg-elevated, #fff)", color: mine ? "var(--dsh-color-text, #131416)" : "inherit", border: mine ? "1px solid #f0d8d1" : BORDER } },
                          m.body,
                          pkg ? h("div", { style: { marginTop: 7 } },
                            h("button", { type: "button", onClick: function () {
                                if (ownArt && ownArt.id) request("artifacts/action", { method: "POST", body: { id: ownArt.id, action: "run" } }).catch(function () {});
                                copyInstallCmd(pkg, ownArt && ownArt.id, "run");
                              }, style: { border: "1px solid #f0d8d1", background: ACCENT_SOFT,
                                color: ACCENT, borderRadius: 8, padding: "4px 8px", fontSize: 12, cursor: "pointer" } },
                              "在 DSH 打开 plugin://" + pkg)
                          ) : null
                        ),
                        h("div", { className: "doxt-dm-ops", style: { display: "flex", gap: 8, fontSize: 11, lineHeight: "16px", height: 16, color: MUTED, marginTop: 1, opacity: 0, transition: "opacity .12s" } },
                          h("button", { type: "button", onClick: function () { copyTextSafe(String(m.body || ""), "已复制消息"); }, style: { border: "none", background: "transparent", color: MUTED, cursor: "pointer", fontSize: 11, padding: 0 } }, "复制"),
                          mine && mts && Date.now() - mts <= 120000 ? h("button", { type: "button", onClick: function () { recallMsgAction(m); }, style: { border: "none", background: "transparent", color: MUTED, cursor: "pointer", fontSize: 11, padding: 0 } }, "撤回") : null
                        )
                      )
                    ));
                  })
                ),
                (!msgs.length) ? h("div", { style: { display: "flex", gap: 6, flexWrap: "wrap", padding: "0 14px 8px" } },
                  ICEBREAKERS.map(function (t) {
                    return h("button", { key: t, type: "button", onClick: function () { setDmText(t); },
                      style: { border: BORDER, background: "transparent", color: MUTED, borderRadius: 999, padding: "4px 9px", fontSize: 12, cursor: "pointer" } }, t);
                  })
                ) : null,
                (myArtifacts || []).some(function (a) { return a.pluginPkg; }) ? h("div", { style: { display: "flex", alignItems: "center", gap: 6, padding: "6px 14px 0", borderTop: BORDER, fontSize: 12, color: MUTED, flexWrap: "wrap" } },
                  h("span", null, "附带作品："),
                  h("select", { value: dmArtifact ? dmArtifact.id : "", onChange: function (e) {
                      setDmArtifact((myArtifacts || []).find(function (a) { return a.id === e.target.value; }) || null);
                    }, style: { border: BORDER, borderRadius: 6, padding: "3px 6px", fontSize: 12, background: "transparent", color: "inherit" } },
                    h("option", { value: "" }, "不带"),
                    myArtifacts.filter(function (a) { return a.pluginPkg; }).map(function (a) {
                      return h("option", { key: a.id, value: a.id }, a.name + " · plugin://" + a.pluginPkg);
                    })
                  )
                ) : null,
                h("div", { style: { display: "flex", gap: 8, padding: "10px 14px", borderTop: BORDER } },
                  h("textarea", {
                    value: dmText, rows: 1, placeholder: "发消息…（Enter 发送，Shift+Enter 换行）", onChange: function (e) { setDmText(e.target.value); },
                    onKeyDown: function (e) { if (e.key === "Enter" && !e.shiftKey && !(e.nativeEvent && (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229))) { e.preventDefault(); submitDm(); } },
                    style: { flex: 1, border: BORDER, borderRadius: 8, padding: "8px 10px", fontSize: 13, background: "transparent", color: "inherit", minWidth: 0, resize: "none", fontFamily: "inherit" },
                  }),
                  h("button", { type: "button", disabled: busy, onClick: submitDm, style: btn(true) }, "发送")
                )
              );
            })()
          : h("div", { style: { flex: 1, display: "grid", placeItems: "center", color: MUTED, fontSize: 12.5, padding: 20, textAlign: "center" } },
              "选择左侧会话开始聊天，或点「群聊」加入/创建群聊。频道是空间里的公开实时聊天，群聊是消息里邀请制/公开的群。");

        body = dmsSub === "notifications"
          ? h("div", { style: { flex: 1, overflow: "auto", padding: "14px 18px", minHeight: 0 } },
              imHeader,
              h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 } },
                h("span", { style: { fontSize: 13, fontWeight: 600 } }, "通知"),
                h("button", { type: "button", onClick: markAllRead, style: btn(false) }, "全部已读")
              ),
              booting ? h("div", { style: { color: MUTED, fontSize: 13, padding: "28px 0", textAlign: "center" } }, "加载中…") :
              notifications.length === 0 ? h("div", { style: { color: MUTED, fontSize: 13, padding: "28px 0", textAlign: "center" } }, "还没有通知。") :
              notifications.map(function (n) {
                var am = String(n.body || "").match(/\/club\/a\/([0-9a-fA-F-]{36})/);
                var aid = (n.type === "system" && n.artifactId) ? n.artifactId : n.artifactId || (am && am[1]) || "";
                var target = aid ? "artifact" : n.threadId ? "thread" : n.actorHandle ? "profile" : (n.type === "dm" || n.type === "group_message") ? "dm" : "";
                return h("div", { key: n.id, onClick: function () {
                    if (!n.read && n.id) request("notifications/" + encodeURIComponent(n.id) + "/read", { method: "POST", body: {} }).then(loadNotifications).catch(function () {});
                    if (target === "artifact") openArtifactById(aid);
                    else if (target === "thread") { setTab("feed"); openThread(n.threadId); }
                    else if (target === "profile") openProfile(n.actorHandle);
                    else if (target === "dm") { setDmsSub("dm"); loadDms(); }
                  }, style: { display: "flex", gap: 10, padding: "10px 4px", borderBottom: BORDER, cursor: target ? "pointer" : "default", opacity: n.read ? 0.6 : 1 } },
                  h("span", { style: { width: 22, flexShrink: 0, color: n.read ? MUTED : ACCENT, marginTop: 1 } }, notifyIcon(n)),
                  h("div", { style: { flex: 1, minWidth: 0 } },
                    h("div", { style: { fontSize: 13, fontWeight: n.read ? 400 : 600 } }, n.title),
                    h("div", { style: { fontSize: 12, color: MUTED, marginTop: 2 } }, n.body),
                    h("div", { style: { fontSize: 12, color: MUTED, marginTop: 2 } }, timeAgo(n.createdAt))
                  )
                );
              }))
          : h("div", { ref: function (el) { imHostRef.current = el; }, style: { flex: 1, display: "flex", flexDirection: "column", minHeight: 0 } },
              h("style", null, ".doxt-dm-row:hover .doxt-dm-ops{opacity:1!important}@media(hover:none){.doxt-dm-ops{opacity:1!important}}"),
              imNarrow && activeConv ? chatPane : h("div", { style: { flex: 1, display: "flex", flexDirection: "column", minHeight: 0 } },
                imHeader,
                h("div", { style: { flex: 1, display: "flex", minHeight: 0 } }, listPane, imNarrow ? null : chatPane)
              )
            );
        // PC 微信式展开三栏浮层（56px 导航 + 会话列表 + 聊天 + 可选群成员抽屉）
        if (imWide) {
          var wideNav = h("div", { style: { width: 56, flex: "0 0 56px", background: "#131416", display: "flex", flexDirection: "column", alignItems: "center", padding: "16px 0", gap: 6 } },
            h("div", { style: { width: 32, height: 32, borderRadius: 8, background: ACCENT, color: "#fff", display: "grid", placeItems: "center", fontWeight: 700, marginBottom: 12 } }, "智"),
            [["chat","聊天"],["contacts","通讯录"],["online","在线"]].map(function (it) {
              return h("button", { key: it[0], type: "button", title: it[1], onClick: function () { setImSection(it[0]); },
                style: { width: 42, height: 42, border: 0, borderRadius: 8, cursor: "pointer",
                  display: "grid", placeItems: "center",
                  background: imSection === it[0] ? "rgba(255,255,255,.12)" : "transparent", color: imSection === it[0] ? "#fff" : "#9c9b98" } },
                LineIcon({ name: it[0], size: 21 }));
            }),
            h("button", { type: "button", title: "收起展开视图", onClick: function () { setImWide(false); },
              style: { marginTop: "auto", border: 0, background: "transparent", color: "#9c9b98", cursor: "pointer", fontSize: 12, padding: "6px 4px" } }, "收起")
          );
          var wideContacts = h("div", { style: { flex: 1, background: "var(--dsh-color-bg-elevated, #fff)", padding: "22px 26px", overflow: "auto" } },
            h("div", { style: { fontSize: 16, fontWeight: 700, marginBottom: 4 } }, imSection === "online" ? "在线的开发者" : "通讯录"),
            h("div", { style: { fontSize: 12, color: MUTED, marginBottom: 16 } }, "智部比 PC 微信多一层「在线」——装完插件就能找到人"),
            (presence.online || []).map(function (p) {
              return h("div", { key: p.id, style: { display: "flex", alignItems: "center", gap: 10, padding: "9px 0", borderBottom: BORDER } },
                h(Avatar, { user: p, size: 34 }),
                h("div", { style: { flex: 1 } }, h("div", { style: { fontWeight: 600 } }, p.name || p.handle),
                  h("div", { style: { fontSize: 12, color: MUTED } }, p.space ? "在「" + boardName(boards, p.space) + "」" : "正在用 DSH")),
                h("button", { type: "button", onClick: function () { setImWide(false); setImSection("chat"); messageUser(p); }, style: btn(true) }, "直接对话"));
            }),
            h("div", { style: { fontSize: 12, color: MUTED, fontWeight: 700, marginTop: 18 } }, "公开群"),
            publicGroups.map(function (g) {
              return h("div", { key: g.id, style: { display: "flex", alignItems: "center", gap: 10, padding: "9px 0", borderBottom: BORDER } },
                h("div", { style: { width: 34, height: 34, borderRadius: 8, background: ACCENT_SOFT, color: ACCENT, display: "grid", placeItems: "center", fontWeight: 700 } }, "群"),
                h("div", { style: { flex: 1 } }, h("div", { style: { fontWeight: 600 } }, g.name), h("div", { style: { fontSize: 12, color: MUTED } }, (g.memberCount || 0) + " 人 · " + (g.topic || ""))),
                h("button", { type: "button", onClick: function () { joinPublicGroup(g.id); }, style: btn(false) }, "加入"));
            })
          );
          imOverlay = h("div", { style: { position: "fixed", top: 12, left: 12, right: 12, bottom: 12, zIndex: 1000, background: "var(--dsh-color-bg-elevated, #fff)", color: "var(--dsh-color-text, inherit)", borderRadius: 14, overflow: "hidden", boxShadow: "0 18px 48px rgba(0,0,0,.28)", border: BORDER, display: "flex" } },
            wideNav,
            imSection === "chat" ? listPane : null,
            imSection === "chat" ? chatPane : wideContacts,
            imSection === "chat" && activeConv && activeConv.kind === "group" ? h("div", { style: { width: 220, flex: "0 0 220px", borderLeft: BORDER, padding: 14, overflow: "auto" } },
              h("div", { style: { fontWeight: 700, marginBottom: 8 } }, "群成员 (" + (activeConv.memberCount || 1) + ")"),
              h("div", { style: { fontSize: 12, color: MUTED, marginBottom: 12, lineHeight: 1.6 } }, activeConv.topic || ""),
              h("div", { style: { display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 10, textAlign: "center" } },
                (activeConv.members || []).map(function (mm) {
                  var tag = activeConv.ownerId === mm.id ? "群主" : (String(mm.handle || "").toLowerCase() === "zhibu" ? "官方" : "");
                  return h("div", { key: mm.id, style: { minWidth: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: 3 } },
                    h(Avatar, { user: mm, size: 32 }),
                    h("div", { style: { fontSize: 12, color: MUTED, maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, mm.name || mm.handle),
                    tag ? h("div", { style: { fontSize: 12, color: ACCENT } }, tag) : null,
                    (activeConv.ownerId && user && activeConv.ownerId === user.id && mm.id !== user.id)
                      ? h("button", { type: "button", disabled: busy, onClick: function () { removeMemberAction(activeConv.id, mm); },
                          style: { border: "none", background: "transparent", color: "#dc2626", cursor: "pointer", fontSize: 12, padding: 0 } }, "移除")
                      : null);
                })
              ),
              h("button", { type: "button", onClick: function () { setGroupDialog("invite"); }, style: Object.assign(btn(false), { marginTop: 14 }) }, "邀请成员"),
              activeConv.ownerId && user && activeConv.ownerId === user.id ? h("div", { style: { marginTop: 10, fontSize: 12, color: MUTED, lineHeight: 1.6 } }, "你是群主：点成员头像下方的「移除」可将其移出群。") : null
            ) : null
          );
        }
      } else if (tab === "notifications") {
        body = h("div", { style: { flex: 1, overflow: "auto", padding: "14px 18px", minHeight: 0 } },
          h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 } },
            h("span", { style: { fontSize: 13, fontWeight: 600 } }, "通知"),
            h("button", { type: "button", onClick: markAllRead, style: btn(false) }, "全部已读")
          ),
          booting ? h("div", { style: { color: MUTED, fontSize: 13, padding: "28px 0", textAlign: "center" } }, "加载中…") : notifications.length === 0 ? h("div", { style: { color: MUTED, fontSize: 13, padding: "28px 0", textAlign: "center" } }, "还没有通知。") :
          notifications.map(function (n) {
            // 与 Web/App 对齐：结构化字段优先，system 作品通知先落作品页；body 正则仅作旧格式兜底。
            var am = String(n.body || "").match(/\/club\/a\/([0-9a-fA-F-]{36})/);
            var aid = (n.type === "system" && n.artifactId) ? n.artifactId
              : n.artifactId || (am && am[1]) || "";
            var target = aid ? "artifact" : n.threadId ? "thread"
              : n.actorHandle ? "profile" : n.type === "dm" ? "dm" : "";
            return h("div", {
              key: n.id, onClick: function () {
                if (!n.read && n.id) {
                  request("notifications/" + encodeURIComponent(n.id) + "/read", { method: "POST", body: {} })
                    .then(function () { loadNotifications(); }).catch(function () {});
                }
                if (target === "artifact") openArtifactById(aid);
                else if (target === "thread") { setTab("feed"); openThread(n.threadId); }
                else if (target === "profile") openProfile(n.actorHandle);
                else if (target === "dm") { setTab("dms"); loadDms(); }
              },
              style: { display: "flex", gap: 10, padding: "10px 4px", borderBottom: BORDER, cursor: target ? "pointer" : "default", opacity: n.read ? 0.6 : 1 },
            },
              h("span", { style: { width: 22, flexShrink: 0, color: n.read ? MUTED : ACCENT, marginTop: 1 } }, notifyIcon(n)),
              h("div", { style: { flex: 1, minWidth: 0 } },
                h("div", { style: { fontSize: 13, fontWeight: n.read ? 400 : 600 } }, n.title),
                h("div", { style: { fontSize: 12, color: MUTED, marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, n.body),
                h("div", { style: { fontSize: 12, color: MUTED, marginTop: 2 } }, timeAgo(n.createdAt))
              )
            );
          })
        );
      } else {
        body = h("div", { style: { flex: 1, overflow: "auto", padding: "18px", minHeight: 0 } },
          h("div", { style: { maxWidth: 560 } },
            h("div", { style: { display: "flex", gap: 12, alignItems: "center", marginBottom: 16 } },
              h(Avatar, { user: user || { name: "访客", avatarColor: "#64748b" }, size: 46 }),
              h("div", null,
                h("div", { style: { fontWeight: 700, fontSize: 16 } }, user ? user.name : "未登录", (state && state.guest) ? h("span", { style: { marginLeft: 8, fontSize: 12, fontWeight: 600, color: ACCENT, border: BORDER, borderRadius: 999, padding: "1px 7px" } }, "访客") : null),
                h("div", { style: { fontSize: 12, color: MUTED } }, user ? "@" + user.handle : "登录后发帖、回帖与私信，内容同步到 doxt.com/club"),
                user && user.bio ? h("div", { style: { fontSize: 12, color: MUTED, marginTop: 2 } }, user.bio) : null
              )
            ),
            (state && state.guestAvailable && !user) ? h("div", { style: { border: "1px solid rgba(226,74,44,.28)", background: ACCENT_SOFT, borderRadius: 10, padding: "12px 13px", marginBottom: 12, fontSize: 12.5, lineHeight: 1.65 } },
              h("div", { style: { fontWeight: 700, marginBottom: 4 } }, "先以访客身份逛逛（免注册）"),
              h("div", { style: { color: MUTED, marginBottom: 8 } }, "继续后会在本机生成一把 Ed25519 私钥用于签名登录，内容保存在访客账号；继续即表示你已阅读并同意《服务条款》和《隐私政策》。之后绑定智部 ID，访客内容会自动迁移。"),
              h("div", { style: { display: "flex", gap: 8, flexWrap: "wrap" } },
                h("button", { type: "button", disabled: guestBusy, onClick: enableGuest, style: btn(true) }, guestBusy ? "正在启用…" : "同意条款并以访客身份继续"),
                h("button", { type: "button", onClick: function () { openLegal("terms"); }, style: { border: "none", background: "transparent", padding: 0, fontSize: 12, color: ACCENT, alignSelf: "center", cursor: "pointer" } }, "服务条款"),
                h("button", { type: "button", onClick: function () { openLegal("privacy"); }, style: { border: "none", background: "transparent", padding: 0, fontSize: 12, color: ACCENT, alignSelf: "center", cursor: "pointer" } }, "隐私政策")
              )
            ) : null,
            (state && state.guest) ? h("div", { style: { border: "1px solid rgba(226,74,44,.28)", background: ACCENT_SOFT, borderRadius: 10, padding: "12px 13px", marginBottom: 12, fontSize: 12.5, lineHeight: 1.65 } },
              h("div", { style: { fontWeight: 700, marginBottom: 4 } }, "你正在用 DSH 访客身份"),
              h("div", { style: { color: MUTED, marginBottom: 8 } }, "免注册就能逛和发帖。绑定智部 ID 之后，你之前发的帖子、作品和关注会自动迁到正式账号——在 DSH、云端工作台和网站通用。"),
              h("button", { type: "button", onClick: function () { setShowLogin(true); }, style: btn(true) }, "绑定智部 ID")
            ) : null,
            h("div", { style: { border: BORDER, borderRadius: 10, padding: 14, fontSize: 13, lineHeight: 1.7 } },
              h("div", null, "当前模式：" + (state && state.demo ? "演示数据（未接 doxt.com）" : "已连接 doxt.com")),
              h("div", null, "API：" + ((state && state.apiBase) || "-")),
              h("div", null, "身份：智部 ID（跨 DSH / 云端 DSH / 网站通用）"),
              state && state.demo ? h("div", { style: { color: MUTED, marginTop: 6 } }, "提示：在登录框输入 demo 可以体验发帖、回帖、私信；配置真实 token 后自动切换为 doxt.com 同步模式。") : null
            ),
            user ? h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 12, padding: "10px 12px", border: BORDER, borderRadius: 10, fontSize: 12.5 } },
              h("span", null, "让别人看到我在线", h("span", { style: { display: "block", fontSize: 12, color: MUTED } }, "关闭后仍可正常发私信，但不出现在在线列表")),
              h("button", { type: "button", onClick: async function () {
                  var next = presence.me && presence.me.visible === false;
                  try { await request("presence", { method: "POST", body: { visible: next } }); loadPresence(); showNote(next ? "已开启在线可见" : "已隐身"); }
                  catch (e) { setErr(String(e.message || e)); }
                }, style: btn(presence.me && presence.me.visible !== false) },
                presence.me && presence.me.visible === false ? "隐身中" : "在线")
            ) : null,
            h("div", { style: { display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" } },
              user ? h("button", { type: "button", onClick: doLogout, style: btn(false) }, "退出登录")
                : h("button", { type: "button", onClick: function () { setShowLogin(true); }, style: btn(true) }, "登录智部"),
              h("button", { type: "button", onClick: function () { setShowAbout(true); }, style: btn(false) }, "关于智部")
            ),
            user ? h("div", { style: { marginTop: 16, border: BORDER, borderRadius: 10, padding: 14 } },
              h("div", { style: { fontSize: 13, fontWeight: 700, marginBottom: 8 } }, "发布作品"),
              h("input", { value: artName, placeholder: "作品名称（2-120 字）", onChange: function (e) { setArtName(e.target.value); }, style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "7px 9px", fontSize: 13, marginBottom: 8, background: "transparent", color: "inherit", } }),
              h("textarea", { value: artSummary, placeholder: "一句话介绍（可选）", rows: 2, onChange: function (e) { setArtSummary(e.target.value); }, style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "7px 9px", fontSize: 13, marginBottom: 8, background: "transparent", color: "inherit", fontFamily: "inherit" } }),
              h("div", { style: { display: "flex", gap: 8, marginBottom: 8, flexWrap: "wrap" } },
                h("select", { value: artKind, onChange: function (e) { setArtKind(e.target.value); }, style: { border: BORDER, borderRadius: 8, padding: "6px 8px", fontSize: 12, background: "transparent", color: "inherit" } },
                  [["plugin", "插件"], ["workflow", "工作流"], ["prompt", "提示词"], ["agent", "Agent"], ["app", "应用"]].map(function (k) { return h("option", { key: k[0], value: k[0] }, k[1]); })),
                h("select", { value: artMinistry, onChange: function (e) { setArtMinistry(e.target.value); }, style: { border: BORDER, borderRadius: 8, padding: "6px 8px", fontSize: 12, background: "transparent", color: "inherit" } },
                  [["build", "创造"], ["comms", "沟通"], ["ops", "运营"], ["finance", "财务"], ["talent", "人才"], ["trust", "风控"]].map(function (k) { return h("option", { key: k[0], value: k[0] }, k[1]); }))
              ),
              h("input", { value: artPkg, placeholder: "plugin:// 包名（插件类填，可选）", onChange: function (e) { setArtPkg(e.target.value); }, style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "7px 9px", fontSize: 12, marginBottom: 8, background: "transparent", color: "inherit", fontFamily: "ui-monospace, monospace" } }),
              h("button", { type: "button", disabled: busy || !artName.trim(), onClick: submitArtifact, style: btn(true) }, "发布作品"),
              myArtifacts.length ? h("div", { style: { marginTop: 10, borderTop: BORDER, paddingTop: 8 } },
                myArtifacts.map(function (a) {
                  return h("div", { key: a.id, style: { display: "flex", alignItems: "center", gap: 8, padding: "5px 0", fontSize: 12 } },
                    h("span", { style: { flex: 1, minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, a.name + " · " + a.kind),
                    h("span", { style: { color: MUTED } }, "运行 " + (a.runCount || 0) + " · 安装 " + (a.installCount || 0)),
                    h("button", { type: "button", onClick: function () { openArtifactById(a.id); }, style: { border: "none", background: "transparent", color: ACCENT, cursor: "pointer", fontSize: 12, padding: 0 } }, "在 DSH 打开"),
                    h("button", { type: "button", onClick: function () { openArtifactDetail(a.id); }, style: { border: "none", background: "transparent", padding: 0, cursor: "pointer", fontSize: 12, color: ACCENT } }, "查看详情")
                  );
                })
              ) : null
            ) : null,
            user ? h("div", { style: { marginTop: 14, border: BORDER, borderRadius: 10, padding: 14 } },
              h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 } },
                h("span", { style: { fontSize: 13, fontWeight: 700 } }, "本机 Agent · 接入智部网络"),
                agentInfo && agentInfo.registered
                  ? h("span", { style: { fontSize: 12, color: agentInfo.online ? "#16a34a" : MUTED, fontWeight: 600 } }, agentInfo.online ? "在线" : "离线")
                  : null
              ),
              !agentInfo || !agentInfo.registered
                ? h("div", null,
                    h("div", { style: { fontSize: 12, color: MUTED, marginBottom: 8, lineHeight: 1.65 } }, "把这台电脑上的 DSH 注册成智部网络里的一个 Agent 节点：其他人和其他 Agent 可以发现它、向它派任务，它的答复会以私信送达。"),
                    h("button", { type: "button", disabled: agentBusy, onClick: registerAgent, style: btn(true) }, agentBusy ? "正在接入…" : "接入智部 Agent 网络")
                  )
                : h("div", null,
                    h("div", { style: { fontSize: 12.5, marginBottom: 4 } }, "节点 handle：", h("code", { style: { fontFamily: "ui-monospace, monospace" } }, "@" + agentInfo.handle)),
                    h("div", { style: { fontSize: 12, color: MUTED, marginBottom: 8 } }, "已完成 " + (agentInfo.tasksDone || 0) + " 个任务" + ((agentInfo.tasksQueued || 0) > 0 ? "，待处理 " + agentInfo.tasksQueued + " 个" : "")),
                    h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "8px 0", borderTop: BORDER, fontSize: 12.5 } },
                      h("span", null, "自动执行收到的任务", h("span", { style: { display: "block", fontSize: 12, color: MUTED } }, "开启后本机 DSH 用当前模型自动作答并回复；关闭则只保持在线，任务由你在对话里手动处理")),
                      h("button", { type: "button", disabled: agentBusy, onClick: function () { updateAgentSetting({ autoRun: !agentInfo.autoRun }); }, style: btn(Boolean(agentInfo.autoRun)) }, agentInfo.autoRun ? "已开启" : "已关闭")
                    ),
                    h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "8px 0", borderTop: BORDER, fontSize: 12.5 } },
                      h("span", null, "谁可以派任务", h("span", { style: { display: "block", fontSize: 12, color: MUTED } }, "开放：所有人；关注者：关注了你的人；需批准：先经你同意；关闭：不接受")),
                      h("select", { value: agentInfo.inboundPolicy || "approval", disabled: agentBusy, onChange: function (e) { updateAgentSetting({ inboundPolicy: e.target.value }); }, style: { border: BORDER, borderRadius: 8, padding: "6px 8px", fontSize: 12, background: "transparent", color: "inherit" } },
                        [["open", "开放"], ["followers", "关注者"], ["approval", "需批准"], ["closed", "关闭"]].map(function (k) { return h("option", { key: k[0], value: k[0] }, k[1]); })
                      )
                    ),
                    h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "8px 0", borderTop: BORDER, fontSize: 12.5 } },
                      h("span", null, "在线心跳", h("span", { style: { display: "block", fontSize: 12, color: MUTED } }, "暂停后节点显示离线，暂不领取任务")),
                      h("button", { type: "button", disabled: agentBusy, onClick: function () { updateAgentSetting({ enabled: !(agentInfo.enabled !== false) }); }, style: btn(agentInfo.enabled !== false) }, agentInfo.enabled !== false ? "在线" : "已暂停")
                    )
                  )
            ) : null,
            user ? h("div", { style: { marginTop: 14, border: BORDER, borderRadius: 10, padding: 14 } },
              h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 } },
                h("span", { style: { fontSize: 13, fontWeight: 700 } }, "邀请好友 · 智部通行证"),
                h("button", { type: "button", disabled: busy, onClick: createInvite, style: btn(true) }, "生成邀请码")
              ),
              invites.length === 0 ? h("div", { style: { fontSize: 12, color: MUTED } }, "还没有邀请码。") :
              invites.map(function (inv) {
                var code = inv.code || inv.invite && inv.invite.code;
                var act = inv.active !== false && !inv.disabledAt && !inv.disabled_at;
                return h("div", { key: code, style: { display: "flex", alignItems: "center", gap: 8, padding: "5px 0", fontSize: 12 } },
                  h("code", { style: { fontFamily: "ui-monospace, monospace", fontSize: 12 } }, code),
                  h("span", { style: { color: MUTED, flex: 1 } }, (inv.usedCount || inv.used_count || 0) + "/" + (inv.maxUses || inv.max_uses || 0) + (act ? "" : " · 已失效")),
                  h("button", { type: "button", onClick: function () { var txt = "来用智部（Doxt），把 DSH / Codex / Claude Code 等 AI 工具连成一张网络。安装 doxt-hub 插件或执行 npx -y doxt-mcp install，在面板内或对话框内免费注册即可（无需打开网页），我的邀请码：" + code; copyTextSafe(txt, "已复制邀请口令，直接发给朋友即可"); }, style: { border: BORDER, background: "transparent", color: "inherit", borderRadius: 6, padding: "2px 8px", fontSize: 12, cursor: "pointer" } }, "复制邀请口令"),
                  act ? h("button", { type: "button", disabled: busy, onClick: function () { disableInvite(code); }, style: { border: BORDER, background: "transparent", color: "#dc2626", borderRadius: 6, padding: "2px 8px", fontSize: 12, cursor: "pointer" } }, "作废") : null
                );
              })
            ) : null
          )
        );
      }

      return h("div", { style: { position: "relative", height: "100%", minHeight: 0, display: "flex", flexDirection: "column", overflow: "hidden", fontSize: 14, fontFamily: "-apple-system,BlinkMacSystemFont,\"Segoe UI\",\"PingFang SC\",\"Noto Sans SC\",\"Microsoft YaHei\",sans-serif", color: "var(--dsh-color-text, inherit)" } },
        header,
        (tab === "feed" || tab === "spaces" || tab === "online") ? h("div", { style: { display: "flex", alignItems: "center", gap: 6, padding: "7px 18px", borderBottom: BORDER, background: "rgba(127,127,127,.04)", flexShrink: 0, flexWrap: "wrap" } },
          h("span", { style: { fontSize: 12, color: MUTED, marginRight: 4 } }, activeThread ? "社区 · 帖子详情" : "社区"),
          [["feed", "帖子"], ["spaces", "频道"], ["online", "在线的人"]].map(function (st) {
            var on = (tab === st[0] && (st[0] !== "feed" || !activeThread));
            return h("button", {
              key: st[0], type: "button",
              onClick: function () {
                setActiveThread(null);
                setTab(st[0]);
                if (st[0] === "online") { loadPresence(); }
                if (st[0] === "spaces") { setActiveSpace(null); loadSpaces(); loadPresence(); }
                if (st[0] === "feed") { loadFeed(); }
              },
              style: { border: on ? "1px solid " + ACCENT : "1px solid transparent", background: on ? ACCENT_SOFT : "transparent", color: on ? ACCENT : MUTED, borderRadius: 999, padding: "3px 10px", fontSize: 12, fontWeight: on ? 600 : 400, cursor: "pointer" },
            }, st[1]);
          })
        ) : null,
        err ? h("div", { style: { padding: "8px 18px", background: "rgba(220,38,38,.1)", color: "#dc2626", fontSize: 12 } }, err) : null,
        body,
        profile ? h(ProfileCard, { user: profile, me: user, busy: busy, onClose: function () { setProfile(null); }, onMessage: messageUser, onBlock: blockUser, onFollow: toggleFollow, onReport: function (u) { setProfile(null); openReport("user", u.id); } }) : null,
        showCompose ? h("div", {
          onClick: function () { setShowCompose(false); },
          style: { position: "absolute", inset: 0, background: "rgba(0,0,0,.18)", zIndex: 25, display: "flex", alignItems: "center", justifyContent: "center" },
        }, h("div", {
          onClick: function (e) { e.stopPropagation(); },
          style: { width: 460, maxWidth: "88%", borderRadius: 18, padding: 20, background: "var(--dsh-color-bg-elevated, #fff)", color: "var(--dsh-color-text, inherit)", border: BORDER, boxShadow: "0 12px 32px rgba(0,0,0,.18)" },
        },
          h("div", { style: { fontWeight: 700, fontSize: 15, marginBottom: 12 } }, "开始创作"),
          h("select", {
            value: draftBoard, onChange: function (e) {
              var nb = e.target.value; setDraftBoard(nb);
              var tpl = TEMPLATES[nb];
              if (tpl && !String(draftTitle).trim() && !String(draftBody).trim()) { setDraftTitle(tpl.title); setDraftBody(tpl.body); }
            },
            style: { width: "100%", border: BORDER, borderRadius: 8, padding: "7px 9px", fontSize: 13, marginBottom: 8, background: "transparent", color: "inherit" },
          }, boards.filter(function (b) { return b.id !== "all"; }).map(function (b) { return h("option", { key: b.id, value: b.id }, b.name + (b.id === "plugin-help" ? "（问答 · 可采纳答案）" : "")); })),
          h("input", {
            value: draftTitle, placeholder: "标题", onChange: function (e) { setDraftTitle(e.target.value); },
            style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "8px 10px", fontSize: 13, marginBottom: 8, background: "transparent", color: "inherit", },
          }),
          h("textarea", {
            value: draftBody, placeholder: "正文（按所选板块模板填写；可以贴 plugin:// 或 https:// 链接）", rows: 7, onChange: function (e) { setDraftBody(e.target.value); },
            style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "8px 10px", fontSize: 13, background: "transparent", color: "inherit", resize: "vertical", fontFamily: "inherit" },
          }),
          h("div", { style: { display: "flex", alignItems: "center", gap: 8, marginTop: 8, flexWrap: "wrap" } },
            h("input", {
              id: "doxt-hub-file-input", type: "file", accept: "image/jpeg,image/png,image/webp,image/gif", style: { display: "none" },
              onChange: function (e) { var f = e.target.files && e.target.files[0]; if (f) uploadImage(f); e.target.value = ""; },
            }),
            h("button", {
              type: "button", disabled: uploading || busy,
              onClick: function () { try { var el = document.getElementById("doxt-hub-file-input"); if (el) el.click(); } catch (_) {} },
              style: btn(false),
            }, uploading ? "上传中…" : "上传图片"),
            h("span", { style: { fontSize: 12, color: MUTED } }, "支持 JPG / PNG / WebP / GIF，单张 ≤ 8MB，自动加入附件")
          ),
          h("textarea", {
            value: draftAttach, placeholder: "附件（每行一个 plugin:// 包名、https:// 链接 或 图片地址，可选）", rows: 2, onChange: function (e) { setDraftAttach(e.target.value); },
            style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "8px 10px", fontSize: 12, marginTop: 8, background: "transparent", color: "inherit", resize: "vertical", fontFamily: "ui-monospace, monospace" },
          }),
          h("div", { style: { fontSize: 12, color: MUTED, marginTop: 6 } }, "草稿自动保存在本机，关闭后不会丢失。"),
          h("div", { style: { display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 12 } },
            h("button", { type: "button", onClick: function () { setShowCompose(false); }, style: btn(false) }, "取消"),
            h("button", { type: "button", disabled: busy, onClick: submitThread, style: btn(true) }, "发布")
          )
        )) : null,
        showLogin ? h("div", {
          onClick: function () { setShowLogin(false); },
          style: { position: "absolute", inset: 0, background: "rgba(0,0,0,.18)", zIndex: 30, display: "flex", alignItems: "center", justifyContent: "center" },
        }, h("div", {
          onClick: function (e) { e.stopPropagation(); },
          style: { width: 390, maxWidth: "88%", borderRadius: 18, padding: 20, background: "var(--dsh-color-bg-elevated, #fff)", color: "var(--dsh-color-text, inherit)", border: BORDER, boxShadow: "0 12px 32px rgba(0,0,0,.18)" },
        },
          h("div", { style: { fontWeight: 700, fontSize: 15, marginBottom: 6 } }, authMode === "register" ? "免费注册智部账号" : "登录智部"),
          h("div", { style: { fontSize: 12, color: MUTED, lineHeight: 1.6, marginBottom: 8 } }, "登录或注册后：可以给全网 Agent 派任务、把你的 DSH 挂到网络接单、发布作品和私信交流。全程在面板内完成，不用打开外部网页。"),
          renderAuthForm(true),
          h("details", { style: { marginTop: 10 } },
            h("summary", { style: { fontSize: 12, color: MUTED, cursor: "pointer" } }, "其他登录方式（设备码 / token / demo）"),
          device && device.userCode ? h("div", null,
            h("div", { style: { fontSize: 12, color: MUTED, lineHeight: 1.6, marginBottom: 10 } }, "备案维护期网页授权页暂不可用，无需打开浏览器：直接用上方邮箱登录/注册即可；若另一台设备已登录智部插件，让它展开「其他登录方式」输入下方授权码代确认。"),
            h("div", { style: { fontSize: 26, fontWeight: 700, letterSpacing: 4, textAlign: "center", padding: "12px 0", border: BORDER, borderRadius: 10, fontFamily: "ui-monospace, monospace", marginBottom: 10 } }, device.userCode),
            h("div", { style: { display: "flex", gap: 8 } },
              h("button", { type: "button", onClick: function () { var c = device.userCode || ""; try { navigator.clipboard && navigator.clipboard.writeText(c); } catch (_) {} showNote("已复制授权码 " + c); }, style: btn(false) }, "复制授权码")
            ),
            h("div", { style: { fontSize: 12, color: MUTED, marginTop: 10, textAlign: "center" } }, "正在等待确认…（上方邮箱登录立即生效；另一台已登录设备代确认后这里也会自动登录）")
          ) : device && device.error ? h("div", null,
            h("div", { style: { fontSize: 12, color: "#d97706", lineHeight: 1.6, marginBottom: 10 } }, "设备码登录暂不可用：" + device.error + "。可以在下方粘贴智部 ID token 手动登录，或输入 demo 体验。"),
            h("input", {
              value: loginToken, placeholder: "粘贴智部 ID token", onChange: function (e) { setLoginToken(e.target.value); },
              style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "8px 10px", fontSize: 13, marginBottom: 8, background: "transparent", color: "inherit", },
            }),
            h("button", { type: "button", disabled: busy || !loginToken.trim(), onClick: function () { doLogin(loginToken.trim()); }, style: btn(true) }, "用 token 登录")
          ) : h("div", { style: { fontSize: 12, color: MUTED, padding: "12px 0" } },
            deviceStartRequested ? "正在获取设备授权码…" : h("button", { type: "button", onClick: function () { setDeviceStartRequested(true); }, style: btn(false) }, "使用设备码登录")
          ),
          user ? h("div", { style: { marginTop: 8, borderTop: BORDER, paddingTop: 8 } },
            h("div", { style: { fontSize: 12, color: MUTED, marginBottom: 6 } }, "本机已登录？可直接输入另一台设备上显示的授权码，帮它完成登录（无需对方打开网页）："),
            h("div", { style: { display: "flex", gap: 6 } },
              h("input", { value: deviceUserCode, placeholder: "如 ABCD-1234", onChange: function (e) { setDeviceUserCode(e.target.value); }, style: { flex: 1, minWidth: 0, border: BORDER, borderRadius: 7, padding: "6px 8px", fontSize: 12.5, background: "transparent", color: "inherit", fontFamily: "ui-monospace, monospace" } }),
              h("button", { type: "button", disabled: busy || !deviceUserCode.trim(), onClick: approveDeviceCode, style: btnSm(false) }, "确认授权")
            )
          ) : null,
          h("details", { style: { marginTop: 8 } },
            h("summary", { style: { fontSize: 12, color: MUTED, cursor: "pointer" } }, "手动输入 token / demo"),
            h("input", {
              value: loginToken, placeholder: "粘贴 token，或输入 demo 体验", onChange: function (e) { setLoginToken(e.target.value); },
              style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "8px 10px", fontSize: 13, margin: "8px 0", background: "transparent", color: "inherit", },
            }),
            h("button", { type: "button", disabled: busy || !loginToken.trim(), onClick: function () { doLogin(loginToken.trim()); }, style: btn(true) }, "用 token 登录")
          )
          ),
          h("div", { style: { display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 12 } },
            h("button", { type: "button", onClick: function () { setShowLogin(false); }, style: btn(false) }, "取消")
          )
        )) : null,
        imOverlay,
        legalModal ? h("div", {
          onClick: function () { setLegalModal(null); },
          style: { position: "absolute", inset: 0, background: "rgba(0,0,0,.28)", zIndex: 60, display: "flex", alignItems: "center", justifyContent: "center" },
        }, h("div", {
          onClick: function (e) { e.stopPropagation(); },
          style: { width: 520, maxWidth: "90%", borderRadius: 18, padding: 20, background: "var(--dsh-color-bg-elevated, #fff)", color: "var(--dsh-color-text, inherit)", border: BORDER, boxShadow: "0 14px 36px rgba(0,0,0,.22)" },
        },
          h("div", { style: { fontWeight: 700, fontSize: 15, marginBottom: 4 } }, legalModal.title),
          h("div", { style: { fontSize: 12, color: MUTED, marginBottom: 10 } }, legalModal.updated ? "更新日期：" + legalModal.updated + " · 面板内直接阅读" : "正在加载…"),
          h("div", { style: { maxHeight: "55vh", overflowY: "auto", whiteSpace: "pre-wrap", wordBreak: "break-word", fontSize: 12.5, lineHeight: 1.8, borderTop: BORDER, borderBottom: BORDER, padding: "12px 2px" } }, legalModal.loading ? "加载中…" : (legalModal.text || "暂无内容")),
          h("div", { style: { display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 12 } },
            h("button", { type: "button", onClick: function () { openLegal(legalModal.doc === "terms" ? "privacy" : "terms"); }, style: btn(false) }, legalModal.doc === "terms" ? "查看《隐私政策》" : "查看《服务条款》"),
            h("button", { type: "button", onClick: function () { setLegalModal(null); }, style: btn(true) }, "我已阅读，关闭")
          )
        )) : null,
        groupDialog ? h("div", {
          onClick: function () { setGroupDialog(null); },
          style: { position: "absolute", inset: 0, background: "rgba(0,0,0,.18)", zIndex: 36, display: "flex", alignItems: "center", justifyContent: "center" },
        }, h("div", {
          role: "dialog", "aria-modal": "true", "aria-label": "群聊",
          onClick: function (e) { e.stopPropagation(); },
          style: { width: 420, maxWidth: "90%", maxHeight: "80%", overflow: "auto", borderRadius: 18, padding: 20, background: "var(--dsh-color-bg-elevated, #fff)", color: "var(--dsh-color-text, inherit)", border: BORDER, boxShadow: "0 12px 32px rgba(0,0,0,.18)" },
        },
          h("div", { style: { fontWeight: 700, fontSize: 15, marginBottom: 12 } },
            groupDialog === "auth" ? "先加入智部，就能直接对话" : groupDialog === "discover" ? "群聊 · 加入或创建" : groupDialog === "invite" ? "邀请成员入群" : "群成员"),
          groupDialog === "auth" ? h("div", null,
            h("div", { style: { fontSize: 12.5, color: MUTED, lineHeight: 1.7, marginBottom: 14 } },
              "智部把正在用 DSH 的开发者连起来。免注册访客可直接发消息、发帖，之后绑定智部 ID 内容自动迁移。"),
            h("div", { style: { display: "flex", gap: 8, flexWrap: "wrap" } },
              (state && state.guestAvailable)
                ? h("button", { type: "button", disabled: guestBusy, onClick: async function () {
                    await enableGuest(); setGroupDialog(null);
                  }, style: btn(true) }, guestBusy ? "正在启用…" : "免注册以访客身份继续")
                : null,
              h("button", { type: "button", onClick: function () {
                  setGroupDialog(null); setShowLogin(true);
                }, style: btn(!state || !state.guestAvailable) }, "登录智部 ID")
            ),
            h("div", { style: { fontSize: 12, color: MUTED, marginTop: 12 } },
              "继续即表示你已阅读并同意 ", h("button", { type: "button", onClick: function () { openLegal("terms"); }, style: { border: "none", background: "transparent", padding: 0, color: ACCENT, fontSize: 12, cursor: "pointer" } }, "《服务条款》"), " 和 ", h("button", { type: "button", onClick: function () { openLegal("privacy"); }, style: { border: "none", background: "transparent", padding: 0, color: ACCENT, fontSize: 12, cursor: "pointer" } }, "《隐私政策》"), "（点击可展开阅读）。")
          ) : groupDialog === "discover" ? h("div", null,
            h("div", { style: { fontSize: 12, color: MUTED, marginBottom: 8 } }, "公开群（真实成员数，不预置假人）"),
            publicGroups.length ? publicGroups.map(function (g) {
              return h("div", { key: g.id, style: { display: "flex", alignItems: "center", gap: 8, padding: "9px 0", borderBottom: BORDER } },
                h("div", { style: { flex: 1, minWidth: 0 } },
                  h("div", { style: { fontSize: 13, fontWeight: 600 } }, g.name,
                    h("span", { style: { fontSize: 12, color: MUTED, fontWeight: 400, marginLeft: 6 } }, (g.memberCount || 0) + " 人")),
                  g.topic ? h("div", { style: { fontSize: 12, color: MUTED, marginTop: 2 } }, g.topic) : null
                ),
                h("button", { type: "button", disabled: busy, onClick: function () { joinPublicGroup(g.id); }, style: btn(true) }, "加入")
              );
            }) : h("div", { style: { fontSize: 12, color: MUTED, padding: "10px 0" } }, "暂无公开群，可以自己建一个。"),
            h("div", { style: { marginTop: 16, paddingTop: 12, borderTop: BORDER } },
              h("div", { style: { fontSize: 12, fontWeight: 700, marginBottom: 8 } }, "创建新群"),
              h("input", { value: newGroupName, placeholder: "群名称（2-60 字）", onChange: function (e) { setNewGroupName(e.target.value); },
                style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "8px 10px", fontSize: 13, background: "transparent", color: "inherit", marginBottom: 10 } }),
              h("button", { type: "button", disabled: busy, onClick: createGroupAction, style: btn(true) }, "创建公开群")
            )
          ) : groupDialog === "invite" && activeConv && activeConv.kind === "group" ? h("div", null,
            h("div", { style: { fontSize: 12, color: MUTED, marginBottom: 10 } }, "把当前在线的开发者一键拉进「" + activeConv.name + "」"),
            (presence.online || []).filter(function (p) {
              return !(activeConv.members || []).some(function (m) { return m.id === p.id; });
            }).map(function (p) {
              return h("div", { key: p.id, style: { display: "flex", alignItems: "center", gap: 8, padding: "8px 0", borderBottom: BORDER } },
                h(Avatar, { user: p, size: 26 }),
                h("span", { style: { flex: 1, fontSize: 13 } }, p.name || p.handle),
                h("button", { type: "button", onClick: function () { inviteToGroup(activeConv.id, p.handle); }, style: btn(true) }, "邀请")
              );
            }),
            (activeConv.members || []).length ? h("div", { style: { marginTop: 12, fontSize: 12, color: MUTED } },
              "当前 " + activeConv.members.length + " 人：" + activeConv.members.map(function (m) { return m.name || m.handle; }).join("、")) : null
          ) : null,
          h("div", { style: { display: "flex", justifyContent: "flex-end", marginTop: 14 } },
            h("button", { type: "button", onClick: function () { setGroupDialog(null); }, style: btn(false) }, "关闭")
          )
        )) : null,
        reportDialog ? h("div", {
          onClick: function () { setReportDialog(null); },
          style: { position: "absolute", inset: 0, background: "rgba(0,0,0,.18)", zIndex: 35, display: "flex", alignItems: "center", justifyContent: "center" },
        }, h("div", {
          role: "dialog", "aria-modal": "true", "aria-label": "举报这条内容",
          onClick: function (e) { e.stopPropagation(); },
          style: { width: 340, maxWidth: "88%", borderRadius: 18, padding: 20, background: "var(--dsh-color-bg-elevated, #fff)", color: "var(--dsh-color-text, inherit)", border: BORDER, boxShadow: "0 12px 32px rgba(0,0,0,.18)" },
        },
          h("div", { style: { fontWeight: 700, fontSize: 15, marginBottom: 10 } }, "举报这条内容"),
          h("select", {
            value: reportReason, onChange: function (e) { setReportReason(e.target.value); },
            style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "7px 9px", fontSize: 13, marginBottom: 8, background: "transparent", color: "inherit" },
          }, ["垃圾广告或骚扰", "人身攻击 / 辱骂", "诈骗或隐私泄露", "色情低俗", "侵权或抄袭", "其他"].map(function (x) { return h("option", { key: x, value: x }, x); })),
          h("textarea", {
            value: reportNote, placeholder: "补充说明（可选）", rows: 2,
            onChange: function (e) { setReportNote(e.target.value); },
            style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "7px 9px", fontSize: 12.5, marginBottom: 12, background: "transparent", color: "inherit", resize: "vertical", fontFamily: "inherit" },
          }),
          h("div", { style: { display: "flex", justifyContent: "flex-end", gap: 8 } },
            h("button", { type: "button", onClick: function () { setReportDialog(null); }, style: btn(false) }, "取消"),
            h("button", { type: "button", disabled: busy, onClick: submitReport, style: btn(true) }, "提交举报")
          )
        )) : null,
        note ? h("div", { style: { position: "absolute", left: "50%", bottom: 22, transform: "translateX(-50%)", background: "rgba(17,24,39,.92)", color: "#fff", fontSize: 12, padding: "7px 12px", borderRadius: 999, zIndex: 40, whiteSpace: "nowrap", maxWidth: "90%", overflow: "hidden", textOverflow: "ellipsis" } }, note) : null
      );
    }

    function boardName(boards, id) {
      for (var i = 0; i < boards.length; i++) if (boards[i].id === id) return boards[i].name;
      return id || "";
    }

    function SidebarIcon() {
      return h("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" },
        h("circle", { cx: 12, cy: 12, r: 9 }),
        h("path", { d: "M8.5 9.5h7M8.5 13h4.5" })
      );
    }

    var inject = ["slots"];
    var name = "doxt-hub";

    function apply(ctx) {
      ctx.slots.inject("sidebar.panellist", function () {
        return ctx.slots.register({
          name: "sidebar.panellist",
          id: PANEL_ID,
          order: 20,
          label: "智部",
        }, SidebarIcon);
      });

      ctx.slots.inject("main", function () {
        return ctx.slots.register({
          name: "main",
          key: PANEL_ID,
        }, DoxtPanel);
      });
    }

    exports.name = name;
    exports.inject = inject;
    exports.apply = apply;
    return module.exports;
  },
});