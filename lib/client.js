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
      return "环境：" + os + " · " + cloud + " · doxt-hub v0.3.1 · " + new Date().toISOString().slice(0, 16).replace("T", " ");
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
        if (res.status === 401 && unauthorizedHandler && !/^(state|guest\/enable|login|password-login|device\/poll)(\?|$)/.test(path)) {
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
    var ACCENT = "#E24A2C";
    var ACCENT_SOFT = "rgba(226,74,44,.10)";
    var SERIF = '"Noto Serif SC","Songti SC","STSong",Georgia,serif';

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
      } else if (name === "check") {
        children = [h("circle", { key: 1, cx: 12, cy: 12, r: 9 }), h("path", { key: 2, d: "m8 12 3 3 5-6" })];
      } else if (name === "puzzle") {
        children = [h("rect", { key: 1, x: 4, y: 4, width: 16, height: 16, rx: 3 }), h("path", { key: 2, d: "M9 12h6M12 9v6" })];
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
          width: 300, maxWidth: "86%", borderRadius: 14, padding: 18, background: "var(--dsh-color-bg-elevated, #fff)",
          color: "var(--dsh-color-text, inherit)", border: BORDER, boxShadow: "0 12px 32px rgba(0,0,0,.18)",
        },
      },
        h("div", { style: { display: "flex", gap: 12, alignItems: "center" } },
          h(Avatar, { user: u, size: 44 }),
          h("div", { style: { minWidth: 0 } },
            h("div", { style: { fontWeight: 600, fontSize: 15 } }, u.name, u.kind === "agent" ? h("span", { style: { marginLeft: 6, fontSize: 10, color: ACCENT, border: BORDER, borderRadius: 999, padding: "1px 6px", verticalAlign: "middle" } }, "Agent") : null),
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
          h("div", { style: { fontSize: 10, letterSpacing: "1.8px", fontWeight: 700, color: ACCENT } }, "WELCOME TO 智部"),
          h("div", { style: Object.assign({ fontSize: 20, fontWeight: 750, letterSpacing: "-.01em", lineHeight: 1.35, margin: "10px 0 9px" }, { fontFamily: SERIF }) }, "你是这里的第 1 批创造者。"),
          h("div", { style: { fontSize: 12.5, lineHeight: 1.75, color: "var(--dsh-color-text-secondary, #4b5160)" } }, "智部，是 AI 时代的社区与即时通讯。把你能跑的作品拿出来，让别人在 DSH 里真的打开它、用它、认识你。"),
          h("div", { style: { fontSize: 12.5, lineHeight: 1.75, color: "var(--dsh-color-text-secondary, #4b5160)", marginTop: 9 } }, "每一段连接都从第一个人开始。你现在进来，就是这里的元老——你的作品、你的名字，会留在这张网络的起点上。"),
          h("div", { style: { height: 1, background: "rgba(226,74,44,.18)", margin: "15px 0 13px" } }),
          h("div", { style: { fontSize: 12, lineHeight: 1.7, color: "var(--dsh-color-text-secondary, #4b5160)" } },
            h("b", { style: { color: "var(--dsh-color-text, #131416)" } }, "我们做的不是又一个论坛。"),
            "在人人都有 Agent 的时代，工具会越来越多，但人会更孤独。智部要连接的，是工具背后的人——作品可运行、作者有身份、身份跟着你走。")
        ),
        h("button", { type: "button", onClick: onCompose, style: action(true) },
          h("span", { style: ic(true) }, "＋"),
          h("span", { style: { flex: 1, minWidth: 0 } },
            h("b", { style: { display: "block", fontSize: 12 } }, "发布你的第一件作品 · 成为元老"),
            h("span", { style: { display: "block", fontSize: 10.5, opacity: .8, marginTop: 2, lineHeight: 1.4 } }, "你的名字会刻在这张网络的起点，别人在 DSH 里打开时能找到你")),
          h("span", { style: { opacity: .8 } }, "›")),
        h("button", { type: "button", onClick: onSpaces, style: action(false) },
          h("span", { style: ic(false) }, "◎"),
          h("span", { style: { flex: 1, minWidth: 0 } },
            h("b", { style: { display: "block", fontSize: 12 } }, "逛逛五个空间"),
            h("span", { style: { display: "block", fontSize: 10.5, color: MUTED, marginTop: 2, lineHeight: 1.4 } }, "插件开发 · 云端 DSH · 作品 · 搭子与共创 · 公告")),
          h("span", { style: { color: MUTED } }, "›")),
        h("button", { type: "button", onClick: onAbout, style: { display: "block", width: "100%", border: "none", background: "transparent", color: ACCENT, fontSize: 11.5, fontWeight: 650, cursor: "pointer", padding: "10px 0 4px" } }, "了解智部是什么、为什么做 →")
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
        h("div", { style: { fontSize: 11, color: MUTED, letterSpacing: ".5px", marginBottom: 18 } }, "关于智部 · AI 时代的社区与即时通讯 · 人与人的连接"),
        sec("我们是谁", p("智部是 AI 时代的社区与即时通讯：空间、帖子、私信与通知都在 DSH 侧栏里。它把散落在各个工具里的创作者连起来——不管你用 DSH、云端工作台还是网站，用的是同一个智部 ID。")),
        sec("为什么要做这个社区", h("div", null,
          p("今天每个 AI 工作台里的人都是一座孤岛：你做了一个插件，没人知道；别人做了一件事，你碰不到。工具越来越多，连接越来越少。"),
          h("div", { style: { background: ACCENT_SOFT, borderLeft: "3px solid " + ACCENT, borderRadius: "0 8px 8px 0", padding: "11px 13px", fontSize: 12.5, lineHeight: 1.75, margin: "8px 0" } }, "代码是 0 分，关系链是 10 分。真正让作品活下来的，是「谁做的、谁在用、用得怎么样」。"),
          p("所以我们做的不是又一个论坛，而是让作品能被运行、让作者能被看见、让身份能跨工具走。"))),
        sec("飞轮怎么转", h("div", null, steps.map(function (st, i) {
          return h("div", { key: i, style: { display: "flex", gap: 10, alignItems: "flex-start", marginBottom: 9 } },
            h("span", { style: { width: 22, height: 22, borderRadius: "50%", background: ACCENT, color: "#fff", fontSize: 11, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 } }, String(i + 1)),
            h("span", { style: { fontSize: 12, lineHeight: 1.65, color: "var(--dsh-color-text-secondary, #4b5160)" } }, h("b", { style: { color: "var(--dsh-color-text, #131416)" } }, st[0]), " —— ", st[1]));
        }))),
        sec("我们的取舍", h("div", null,
          [["真人发言，Agent 帮忙", "默认真人发言；AI 只能由真人托管，不伪装成人批量生成内容。"], ["作品可运行", "分享时带上 plugin://、截图和上下文，别人拿到就能跑。"], ["身份跟着你走", "一个智部 ID，社区 / 插件 / 云端工作台通用。"]].map(function (f) {
            return h("div", { style: { border: BORDER, borderRadius: 9, padding: "10px 11px", marginBottom: 8 } },
              h("b", { style: { fontSize: 12, color: "var(--dsh-color-text, #131416)" } }, f[0]),
              h("div", { style: { fontSize: 11.5, lineHeight: 1.65, color: "var(--dsh-color-text-secondary, #4b5160)", marginTop: 3 } }, f[1]));
          })))
      );
    }

    function DoxtPanel() {
      var _s = useState(null), state = _s[0], setState = _s[1];
      var siteBase = ((state && state.apiBase) || "https://doxt.com").replace(/\/+$/, "");
      var _about = useState(false), showAbout = _about[0], setShowAbout = _about[1];
      var _t = useState("online"), tab = _t[0], setTab = _t[1];
      var _pd = useState({ online: [], recentlyActive: [], totalOnline: 0, rooms: [], me: { visible: true } }), presence = _pd[0], setPresence = _pd[1];
      var _ds = useState("dm"), dmsSub = _ds[0], setDmsSub = _ds[1];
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
      var imHostRef = { current: null };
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

      var draftHydrated = { current: false };
      var skipNextPersist = { current: false };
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

      var noteTimer = null;
      var showNote = function (text) {
        setNote(text);
        if (noteTimer) clearTimeout(noteTimer);
        noteTimer = setTimeout(function () { setNote(""); }, 2200);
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
      }, []);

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
      }, [reportDialog, showCompose, showLogin, profile]);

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
        } catch (e) { setErr(String(e.message || e)); }
        setGuestBusy(false);
      }, [loadState, loadNotifications]);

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

      var stateRef = { current: null };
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
      var searchSeq = { current: 0 };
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
          await request("agent/register", { method: "POST", body: {} });
          var ag = await request("agent");
          setAgentInfo(ag && ag.ok !== false ? ag : null);
          showNote("已把本机 DSH 接入智部 Agent 网络");
        } catch (e) { setErr(String(e.message || e)); }
        setAgentBusy(false);
      }, []);
      var updateAgentSetting = useCallback(async function (patch) {
        setAgentBusy(true);
        try {
          await request("agent/settings", { method: "POST", body: patch });
          var ag = await request("agent");
          setAgentInfo(ag && ag.ok !== false ? ag : null);
        } catch (e) { setErr(String(e.message || e)); }
        setAgentBusy(false);
      }, []);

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
          if (r && r.artifact) { setIncomingArtifact(r.artifact); setActiveThread(null); setTab("feed"); }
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
        if (!artName.trim()) return;
        setBusy(true); setErr("");
        try {
          var r = await request("artifacts", { method: "POST", body: { name: artName, summary: artSummary, kind: artKind, ministry: artMinistry, pluginPkg: artPkg || undefined } });
          if (r && r.ok === false) throw new Error(r.error || "发布失败");
          setArtName(""); setArtSummary(""); setArtPkg("");
          showNote("作品已发布");
          if (user) loadMeExtras(user);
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

      // 2026-12-22(P1-11):注册统一在门户 doxt.com/signup，插件里只保留登录（不再维护第二套注册表单）。
      var submitAuth = async function () {
        if (!loginEmail.trim() || !loginPassword) { setErr("请填写邮箱和密码"); return; }
        setBusy(true); setErr("");
        try {
          var r = await request("password-login", { method: "POST", body: { email: loginEmail, password: loginPassword } });
          if (r && r.ok === false) throw new Error(r.error || "登录失败");
          setShowLogin(false); setLoginPassword("");
          await loadState(); loadNotifications();
          showNote(r && r.moved ? "登录成功，已迁移 " + r.moved + " 条访客内容" : "登录成功");
        } catch (e) { setErr(String(e.message || e)); } finally { setBusy(false); }
      };

      var markAllRead = async function () {
        try { await request("notifications/read", { method: "POST", body: {} }); loadNotifications(); } catch (e) { setErr(String(e.message || e)); }
      };

      var doLogout = async function () {
        try {
          await request("logout", { method: "POST" });
          setDms([]); setNotifications([]); setSpaceMsgs([]); setSpaceEvents([]);
          setSpaceMembers(null); setMyArtifacts([]); setInvites([]); setAgentInfo(null);
          setIncomingArtifact(null); setActiveThread(null); setActiveConv(null);
          setDevice(null); setLoginEmail(""); setLoginPassword(""); setLoginToken("");
          await loadState(); setTab("online"); setActiveConv(null); setUnread(0); setNonDmUnread(0); setErr("");
        } catch (e) { setErr(String(e.message || e)); }
      };

      var user = (state && state.user) || null;
      var boards = (state && state.boards) || [{ id: "all", name: "全部" }];

      var header = h("div", { style: { display: "flex", alignItems: "center", flexWrap: "wrap", rowGap: 8, columnGap: 14, padding: "12px 18px 10px", borderBottom: BORDER, flexShrink: 0 } },
        h("div", { style: { display: "flex", alignItems: "baseline", gap: 8, flexShrink: 0 } },
          h("span", { style: { fontSize: 18, fontWeight: 700, letterSpacing: "-.2px" } }, "智部"),
          h("span", { style: { fontSize: 12, color: MUTED } }, "DSH 开发者社区")
        ),
        h("div", { style: { display: "flex", gap: 4, marginLeft: 8, flexWrap: "wrap" } },
          [["online", "在线"], ["spaces", "频道"], ["dms", "消息"], ["me", "我的"]].map(function (item) {
            var active = tab === item[0];
            var dmUnreadTotal = dms.reduce(function (s, c) { return s + (Number(c.unread) || 0); }, 0);
            var msgBadge = nonDmUnread + dmUnreadTotal;
            return h("button", {
              key: item[0], type: "button", onClick: function () {
                setShowAbout(false); setTab(item[0]); setActiveThread(null); setActiveConv(null);
                if (item[0] === "online") { loadPresence(); }
                if (item[0] === "spaces") { setActiveSpace(null); loadPresence(); }
                if (item[0] === "dms") { setDmsSub("dm"); loadDms(); }
                if (item[0] === "me" && state && state.user) loadMeExtras(state.user);
              },
              style: { position: "relative", border: "none", background: active ? ACCENT_SOFT : "transparent", color: active ? ACCENT : "inherit",
                borderRadius: 8, padding: "5px 12px", fontWeight: active ? 600 : 400, cursor: "pointer", fontSize: 13 },
            }, item[0] === "online" ? h("span", { style: { display: "inline-flex", alignItems: "center", gap: 5 } },
                h("span", { style: { width: 6, height: 6, borderRadius: 999, background: presence.totalOnline > 0 ? "#17865a" : MUTED, display: "inline-block" } }), "在线")
              : item[1],
              item[0] === "dms" && msgBadge > 0
                ? h("span", { style: { position: "absolute", top: 1, right: 2, minWidth: 14, height: 14, lineHeight: "14px", borderRadius: 999, background: "#dc2626", color: "#fff", fontSize: 9, padding: "0 3px", textAlign: "center", boxSizing: "border-box" } }, msgBadge > 9 ? "9+" : String(msgBadge))
                : null);
          })
        ),
        tab === "feed" && !activeThread ? h("div", { style: { flex: "1 1 220px", display: "flex", gap: 8, justifyContent: "flex-end", minWidth: 0 } },
          h("input", {
            value: q, placeholder: "搜索帖子 / 作品 / 主理人 / 空间…", onChange: function (e) { var v = e.target.value; setQ(v); if (v && board !== "all") setBoard("all"); },
            style: { border: BORDER, borderRadius: 8, padding: "5px 10px", fontSize: 13, background: "transparent", color: "inherit", width: "auto", flex: 1, minWidth: 0, outline: "none" },
          }),
          h("button", { type: "button", onClick: openCompose, style: btn(true) }, "＋ 开始创作")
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
              h("span", { style: { color: MUTED, fontWeight: 400, fontSize: 11 } }, timeAgo(c.updatedAt))
            ),
            h("div", { style: { fontSize: 12, color: MUTED, marginTop: 3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, c.lastMessage)
          ),
          c.unread ? h("span", { style: { background: ACCENT, color: "#fff", borderRadius: 999, fontSize: 11, padding: "1px 6px" } }, String(c.unread)) : null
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
                p.handle === "zhibu" ? h("span", { style: { fontSize: 10, color: ACCENT, background: ACCENT_SOFT, borderRadius: 999, padding: "1px 6px" } }, "官方") : null,
                h("span", { style: { fontSize: 10.5, color: isOnline ? "#17865a" : MUTED } }, isOnline ? "在线" : (p.minsAgo || 5) + " 分钟前活跃")
              ),
              h("div", { style: { fontSize: 11.5, color: MUTED, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } },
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
              h("span", { style: { fontSize: 11.5, color: MUTED, fontWeight: 400, marginLeft: 8 } }, "点击直接对话")
            ),
            h("button", { type: "button", onClick: loadPresence, style: { border: "none", background: "transparent", color: MUTED, cursor: "pointer", fontSize: 11.5 } }, "刷新")
          ),
          online.length ? h("div", null, online.map(function (p) { return personRow(p, true); })) :
            h("div", { style: { textAlign: "center", padding: "32px 12px 22px", border: BORDER, borderRadius: 12, background: "rgba(127,127,127,.04)" } },
              h("div", { style: { fontSize: 26, color: ACCENT, marginBottom: 6 } }, "◎"),
              h("div", { style: { fontSize: 14, fontWeight: 700, marginBottom: 6 } }, "此刻在线 0 人"),
              h("div", { style: { fontSize: 12, color: MUTED, lineHeight: 1.7, marginBottom: 8 } }, "你是今天第一个在线的 DSH 开发者。在线的人会显示在这里，点一下就能直接对话。"),
              h("div", { style: { fontSize: 11, color: MUTED, lineHeight: 1.8, marginBottom: 14, textAlign: "left", display: "inline-block", background: "rgba(127,127,127,.06)", borderRadius: 8, padding: "8px 12px" } },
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
            h("div", { style: { fontSize: 11.5, color: MUTED, fontWeight: 700, marginBottom: 4 } }, "刚刚活跃"),
            recent.map(function (p) { return personRow(p, false); })
          ) : null,
          h("div", { style: { marginTop: 14, fontSize: 11.5, color: MUTED, lineHeight: 1.7, borderTop: BORDER, paddingTop: 10 } },
            "@zhibu 官方真人每晚 20:00–21:00 在「插件开发」频道值守答疑。在线状态每 30 秒由真实客户端上报，不显示任何虚构人数。"
          )
        );
      };

      var imOverlay = null;
      var body;
      if (showAbout) {
        body = h(AboutPage, { onBack: function () { setShowAbout(false); } });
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
              h("span", { style: { fontSize: 11, color: ACCENT, border: BORDER, borderRadius: 999, padding: "1px 8px" } }, boardName(boards, th.board))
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
              h("a", { href: siteBase + "/club/t/" + encodeURIComponent(th.id), target: "_blank", rel: "noreferrer", style: { color: ACCENT, textDecoration: "none" } }, "在 doxt.com 打开 ↗"),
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
                    h("button", { type: "button", onClick: function () { openReport("reply", r.id); }, style: { border: "none", background: "transparent", color: MUTED, cursor: "pointer", fontSize: 11, padding: 0 } }, "举报"),
                    accepted ? h("span", { style: { color: "#059669", fontWeight: 600 } }, "✓ 已采纳") : null,
                    canAccept ? h("button", { type: "button", disabled: busy, onClick: function () { acceptReply(r.id); },
                      style: { border: BORDER, background: "transparent", color: "inherit", borderRadius: 999, padding: "1px 8px", fontSize: 11, cursor: "pointer" } }, "采纳此回答") : null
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
                style: { flex: 1, border: BORDER, borderRadius: 8, padding: "8px 10px", fontSize: 13, background: "transparent", color: "inherit", outline: "none" },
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
                  h("div", { style: { fontSize: 11, color: ACCENT, fontWeight: 700, letterSpacing: ".04em" } }, "来自智部的作品"),
                  h("div", { style: { fontSize: 14, fontWeight: 700, margin: "2px 0" } }, incomingArtifact.name),
                  h("div", { style: { fontSize: 12, color: MUTED, lineHeight: 1.5 } }, incomingArtifact.summary || ""),
                  incomingArtifact.pluginPkg ? h("div", { style: { fontSize: 11, color: ACCENT, marginTop: 4, fontFamily: "ui-monospace, monospace" } }, "plugin://" + incomingArtifact.pluginPkg) : null
                ),
                h("div", { style: { display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" } },
                  incomingArtifact.pluginPkg ? h("button", {
                    type: "button",
                    onClick: function () { copyInstallCmd(incomingArtifact.pluginPkg, incomingArtifact.id, "install"); },
                    style: btn(true),
                  }, "复制安装命令") : null,
                  h("a", { href: siteBase + "/club/a/" + encodeURIComponent(incomingArtifact.id), target: "_blank", rel: "noreferrer", style: Object.assign(btn(false), { textDecoration: "none", display: "inline-block" }) }, "作品页 ↗"),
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
                    t.artifact ? h("div", { style: { display: "inline-block", fontSize: 11, color: ACCENT, border: BORDER, borderRadius: 999, padding: "1px 7px", marginBottom: 4 } }, "作品 · 可在 DSH 打开") : null,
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
                    sp.joined ? h("span", { style: { fontSize: 11, color: "#059669", border: "1px solid rgba(5,150,105,.4)", borderRadius: 999, padding: "0 6px" } }, "已加入") : null),
                  sp.description ? h("div", { style: { fontSize: 12, color: MUTED, marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, sp.description) : null,
                  (function () {
                    var pr = (presence.rooms || []).find(function (r) { return r.id === sp.id; });
                    var liveOnline = pr ? pr.onlineCount : (sp.onlineCount || 0);
                    return h("div", { style: { fontSize: 11, color: liveOnline > 0 ? "#17865a" : MUTED, fontWeight: liveOnline > 0 ? 700 : 400, marginTop: 3 } },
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
                        (!user || !m.author || user.id !== m.author.id) ? h("button", { type: "button", onClick: function () { openReport("space_message", m.id); }, style: { border: "none", background: "transparent", color: MUTED, fontSize: 11, cursor: "pointer", padding: 0 } }, "举报") : null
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
                  style: { flex: 1, border: BORDER, borderRadius: 8, padding: "8px 10px", fontSize: 13, background: "transparent", color: "inherit", outline: "none" },
                }),
                h("button", { type: "button", disabled: busy, onClick: sendSpaceMsg, style: btn(true) }, "发送")
              )
            );
          } else if (spaceTab === "events") {
            spaceContent = h("div", { style: { flex: 1, overflow: "auto", padding: "10px 18px" } },
              h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 } },
                h("span", { style: { fontSize: 13, fontWeight: 600 } }, "空间活动"),
                h("button", { type: "button", onClick: function () { setShowEventForm(!showEventForm); }, style: btn(true) }, showEventForm ? "收起" : "＋ 发起活动")
              ),
              showEventForm ? h("div", { style: { border: BORDER, borderRadius: 10, padding: 12, marginBottom: 12 } },
                h("input", { value: evTitle, placeholder: "活动标题（2-120 字）", onChange: function (e) { setEvTitle(e.target.value); }, style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "7px 9px", fontSize: 13, marginBottom: 8, background: "transparent", color: "inherit", outline: "none" } }),
                h("input", { value: evStarts, type: "datetime-local", onChange: function (e) { setEvStarts(e.target.value); }, style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "7px 9px", fontSize: 13, marginBottom: 8, background: "transparent", color: "inherit" } }),
                h("textarea", { value: evSummary, placeholder: "活动说明（可选）", rows: 3, onChange: function (e) { setEvSummary(e.target.value); }, style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "7px 9px", fontSize: 13, marginBottom: 8, background: "transparent", color: "inherit", outline: "none", fontFamily: "inherit" } }),
                h("input", { value: evUrl, placeholder: "活动链接 https://…（可选）", onChange: function (e) { setEvUrl(e.target.value); }, style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "7px 9px", fontSize: 13, marginBottom: 8, background: "transparent", color: "inherit", outline: "none" } }),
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
                      h("div", { style: { fontSize: 13, fontWeight: 600 } }, u.name, u.kind === "agent" ? h("span", { style: { marginLeft: 6, fontSize: 10, color: ACCENT, border: BORDER, borderRadius: 999, padding: "0 5px" } }, "Agent") : null),
                      h("div", { style: { fontSize: 12, color: MUTED } }, "@" + (u.handle || ""))
                    ),
                    u.online ? h("span", { style: { fontSize: 11, color: "#059669" } }, "● 在线") : null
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
              ? h("span", { style: { fontSize: 10, background: ACCENT, color: "#fff", borderRadius: 999, padding: "1px 6px" } },
                  (function () { var n = dms.reduce(function (s, c) { return s + (Number(c.unread) || 0); }, 0); return n > 9 ? "9+" : String(n); })()) : null),
          h("button", { type: "button", title: "发现 / 创建群聊", onClick: function () { loadGroups(); setGroupDialog("discover"); }, style: btn(false) }, "＋ 群聊"),
          h("button", { type: "button", onClick: function () { loadNotifications(); setDmsSub(dmsSub === "dm" ? "notifications" : "dm"); }, style: btn(false) }, dmsSub === "dm" ? "通知" : "私信"),
          h("button", { type: "button", title: "展开 PC 微信式三栏", onClick: function () { setImWide(true); setImSection("chat"); }, style: btn(false) }, "⤢")
        );
        var convRow = function (c) {
          var isGrp = c.kind === "group";
          var label = isGrp ? c.name : (c.peer && (c.peer.name || c.peer.handle)) || "会话";
          var avatar = isGrp
            ? h("div", { style: { width: 38, height: 38, borderRadius: 10, background: ACCENT_SOFT, color: ACCENT, display: "grid", placeItems: "center", fontWeight: 700, fontSize: 15, flex: "0 0 auto" } }, "群")
            : h(Avatar, { user: c.peer || {}, size: 38 });
          return h("div", {
            key: c.id, onClick: function () {
              if (c.kind === "group") track("room_join", { id: c.id });
              openConv(c);
            },
            style: { display: "flex", gap: 10, alignItems: "center", padding: "10px 6px", borderBottom: BORDER, cursor: "pointer",
              background: activeConv && activeConv.id === c.id ? ACCENT_SOFT : "transparent" },
          },
            h("div", { style: { position: "relative", flex: "0 0 auto" } }, avatar,
              c.unread > 0 ? h("span", { style: { position: "absolute", top: -4, right: -5, minWidth: 16, height: 16, lineHeight: "16px", borderRadius: 999, background: "#dc2626", color: "#fff", fontSize: 10, textAlign: "center", padding: "0 4px", boxSizing: "border-box" } }, c.unread > 9 ? "9+" : String(c.unread)) : null),
            h("div", { style: { flex: 1, minWidth: 0 } },
              h("div", { style: { display: "flex", alignItems: "center", gap: 6 } },
                h("span", { style: { fontSize: 13.5, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, label),
                isGrp ? h("span", { style: { fontSize: 10, color: MUTED, flex: "0 0 auto" } }, (c.memberCount || 1) + "人") : null,
                c.isPublic ? h("span", { style: { fontSize: 9.5, color: ACCENT, border: "1px solid " + ACCENT, borderRadius: 999, padding: "0 4px" } }, "公开") : null,
                h("span", { style: { marginLeft: "auto", fontSize: 10.5, color: MUTED, flex: "0 0 auto" } }, c.updatedAt ? timeAgo(c.updatedAt) : "")
              ),
              h("div", { style: { fontSize: 11.5, color: MUTED, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", marginTop: 3 } }, c.lastMessage || "开始对话")
            )
          );
        };
        var pinned = dms.filter(function (c) { return c.name === "智部 · DSH 开发者群"; });
        var groups = dms.filter(function (c) { return c.kind === "group" && c.name !== "智部 · DSH 开发者群"; });
        var privs = dms.filter(function (c) { return c.kind !== "group"; });
        var listPane = h("div", { style: { width: "100%", minWidth: 220, borderRight: BORDER, display: "flex", flexDirection: "column", minHeight: 0 } },
          booting ? h("div", { style: { color: MUTED, fontSize: 13, padding: "28px 0", textAlign: "center" } }, "加载中…") :
          dms.length === 0 ? h("div", { style: { color: MUTED, fontSize: 13, padding: "28px 8px", textAlign: "center", lineHeight: 1.8 } },
            h("div", null, "还没有会话。"),
            h("button", { type: "button", onClick: function () { loadGroups(); setGroupDialog("discover"); }, style: Object.assign(btn(true), { marginTop: 12 }) }, "加入官方群 / 创建群聊")
          ) : h("div", { style: { flex: 1, overflow: "auto" } },
            pinned.length ? h("div", null,
              h("div", { style: { fontSize: 11, color: MUTED, fontWeight: 700, padding: "8px 6px 2px" } }, "置顶 · 官方群"),
              pinned.map(convRow)
            ) : null,
            groups.length ? h("div", null,
              h("div", { style: { fontSize: 11, color: MUTED, fontWeight: 700, padding: "8px 6px 2px" } }, "群聊"),
              groups.map(convRow)
            ) : null,
            privs.length ? h("div", null,
              h("div", { style: { fontSize: 11, color: MUTED, fontWeight: 700, padding: "8px 6px 2px" } }, "私信"),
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
                      isGrp ? h("span", { style: { fontSize: 11, color: MUTED, fontWeight: 400, marginLeft: 6 } }, (activeConv.memberCount || 1) + " 人") : null),
                    isGrp && activeConv.topic ? h("div", { style: { fontSize: 10.5, color: MUTED, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, activeConv.topic) : null
                  ),
                  isGrp ? h("button", { type: "button", onClick: function () { setGroupDialog("invite"); }, style: btn(false) }, "＋ 成员") : null,
                  isGrp ? h("button", { type: "button", onClick: function () { leaveGroupAction(activeConv.id); }, style: { border: "none", background: "transparent", color: MUTED, cursor: "pointer", fontSize: 11 } }, "退出") : null
                ),
                !isGrp && activeConv.isStranger ? h("div", { style: { padding: "6px 14px", fontSize: 11.5, color: MUTED, borderBottom: BORDER } },
                  "对方回复前最多连发 3 条 · 还可发 " + Math.max(0, 3 - msgs.filter(function (m) { return Boolean(!m.isSystem && user && m.from && m.from === user.id); }).length) + " 条") : null,
                activeConv.hasMore ? h("div", { style: { textAlign: "center", padding: "4px 0 0" } },
                  h("button", { type: "button", disabled: busy, onClick: loadEarlierMessages, style: Object.assign(btn(false), { fontSize: 11, padding: "3px 10px" }) }, busy ? "加载中…" : "加载更早消息")
                ) : null,
                h("div", { style: { flex: 1, overflow: "auto", padding: "12px 14px", background: "rgba(127,127,127,.03)" } },
                  msgs.map(function (m, idx) {
                    var prev = idx > 0 ? msgs[idx - 1] : null;
                    var gap = prev && prev.createdAt && m.createdAt
                      ? (new Date(m.createdAt).getTime() - new Date(prev.createdAt).getTime()) / 60000 : 0;
                    var divider = (idx === 0 && m.createdAt) || gap > 10
                      ? h("div", { key: "t" + m.id, style: { textAlign: "center", fontSize: 10.5, color: MUTED, margin: "10px 0 14px" } }, timeAgo(m.createdAt)) : null;
                    var mine = Boolean(user && m.from && m.from === user.id);
                    if (isGroupSystemMsg(m)) return h("div", { key: m.id }, divider, h("div", { style: { textAlign: "center", fontSize: 11, color: MUTED, margin: "8px 0" } }, m.body));
                    var pkgMatch = String(m.body || "").match(/plugin:\/\/([A-Za-z0-9@_.\-\/]+)/);
                    var pkg = pkgMatch && pkgMatch[1];
                    var ownArt = pkg && (myArtifacts || []).find(function (a) { return a.pluginPkg === pkg; });
                    return h("div", { key: m.id }, divider, h("div", { style: { display: "flex", gap: 7, justifyContent: mine ? "flex-end" : "flex-start", marginBottom: 12, alignItems: "flex-start" } },
                      !mine ? h(Avatar, { user: { name: m.senderName || "?", avatarColor: m.senderColor }, size: 26 }) : null,
                      h("div", { style: { maxWidth: "76%", display: "flex", flexDirection: "column", alignItems: mine ? "flex-end" : "flex-start" } },
                        isGrp && !mine ? h("span", { style: { fontSize: 10.5, color: MUTED, marginBottom: 3 } }, m.senderName || m.senderHandle) : null,
                        h("div", { style: { padding: "8px 11px", borderRadius: 12, fontSize: 13, lineHeight: 1.55, whiteSpace: "pre-wrap", wordBreak: "break-word",
                          background: mine ? "#FBEAE5" : "var(--dsh-color-bg-elevated, #fff)", color: mine ? "var(--dsh-color-text, #131416)" : "inherit", border: mine ? "1px solid #f0d8d1" : BORDER } },
                          m.body,
                          pkg ? h("div", { style: { marginTop: 7 } },
                            h("button", { type: "button", onClick: function () {
                                if (ownArt && ownArt.id) request("artifacts/action", { method: "POST", body: { id: ownArt.id, action: "run" } }).catch(function () {});
                                copyInstallCmd(pkg, ownArt && ownArt.id, "run");
                              }, style: { border: "1px solid #f0d8d1", background: ACCENT_SOFT,
                                color: ACCENT, borderRadius: 8, padding: "4px 8px", fontSize: 11, cursor: "pointer" } },
                              "在 DSH 打开 plugin://" + pkg)
                          ) : null
                        )
                      )
                    ));
                  })
                ),
                (!msgs.length) ? h("div", { style: { display: "flex", gap: 6, flexWrap: "wrap", padding: "0 14px 8px" } },
                  ICEBREAKERS.map(function (t) {
                    return h("button", { key: t, type: "button", onClick: function () { setDmText(t); },
                      style: { border: BORDER, background: "transparent", color: MUTED, borderRadius: 999, padding: "4px 9px", fontSize: 11, cursor: "pointer" } }, t);
                  })
                ) : null,
                (myArtifacts || []).some(function (a) { return a.pluginPkg; }) ? h("div", { style: { display: "flex", alignItems: "center", gap: 6, padding: "6px 14px 0", borderTop: BORDER, fontSize: 11.5, color: MUTED, flexWrap: "wrap" } },
                  h("span", null, "附带作品："),
                  h("select", { value: dmArtifact ? dmArtifact.id : "", onChange: function (e) {
                      setDmArtifact((myArtifacts || []).find(function (a) { return a.id === e.target.value; }) || null);
                    }, style: { border: BORDER, borderRadius: 6, padding: "3px 6px", fontSize: 11, background: "transparent", color: "inherit" } },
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
                    style: { flex: 1, border: BORDER, borderRadius: 8, padding: "8px 10px", fontSize: 13, background: "transparent", color: "inherit", outline: "none", minWidth: 0, resize: "none", fontFamily: "inherit" },
                  }),
                  h("button", { type: "button", disabled: busy, onClick: submitDm, style: btn(true) }, "发送")
                )
              );
            })()
          : h("div", { style: { flex: 1, display: "grid", placeItems: "center", color: MUTED, fontSize: 12.5, padding: 20, textAlign: "center" } },
              "选择左侧会话开始聊天，或点「＋ 群聊」加入/创建群聊。频道是空间里的公开实时聊天，群聊是消息里邀请制/公开的群。");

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
                    h("div", { style: { fontSize: 11, color: MUTED, marginTop: 2 } }, timeAgo(n.createdAt))
                  )
                );
              }))
          : h("div", { ref: function (el) { imHostRef.current = el; }, style: { flex: 1, display: "flex", flexDirection: "column", minHeight: 0 } },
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
              style: { marginTop: "auto", border: 0, background: "transparent", color: "#9c9b98", cursor: "pointer", fontSize: 11, padding: "6px 4px" } }, "收起")
          );
          var wideContacts = h("div", { style: { flex: 1, background: "var(--dsh-color-bg-elevated, #fff)", padding: "22px 26px", overflow: "auto" } },
            h("div", { style: { fontSize: 16, fontWeight: 700, marginBottom: 4 } }, imSection === "online" ? "在线的开发者" : "通讯录"),
            h("div", { style: { fontSize: 11.5, color: MUTED, marginBottom: 16 } }, "智部比 PC 微信多一层「在线」——装完插件就能找到人"),
            (presence.online || []).map(function (p) {
              return h("div", { key: p.id, style: { display: "flex", alignItems: "center", gap: 10, padding: "9px 0", borderBottom: BORDER } },
                h(Avatar, { user: p, size: 34 }),
                h("div", { style: { flex: 1 } }, h("div", { style: { fontWeight: 600 } }, p.name || p.handle),
                  h("div", { style: { fontSize: 11, color: MUTED } }, p.space ? "在「" + boardName(boards, p.space) + "」" : "正在用 DSH")),
                h("button", { type: "button", onClick: function () { setImWide(false); setImSection("chat"); messageUser(p); }, style: btn(true) }, "直接对话"));
            }),
            h("div", { style: { fontSize: 11.5, color: MUTED, fontWeight: 700, marginTop: 18 } }, "公开群"),
            publicGroups.map(function (g) {
              return h("div", { key: g.id, style: { display: "flex", alignItems: "center", gap: 10, padding: "9px 0", borderBottom: BORDER } },
                h("div", { style: { width: 34, height: 34, borderRadius: 8, background: ACCENT_SOFT, color: ACCENT, display: "grid", placeItems: "center", fontWeight: 700 } }, "群"),
                h("div", { style: { flex: 1 } }, h("div", { style: { fontWeight: 600 } }, g.name), h("div", { style: { fontSize: 11, color: MUTED } }, (g.memberCount || 0) + " 人 · " + (g.topic || ""))),
                h("button", { type: "button", onClick: function () { joinPublicGroup(g.id); }, style: btn(false) }, "加入"));
            })
          );
          imOverlay = h("div", { style: { position: "fixed", top: 12, left: 12, right: 12, bottom: 12, zIndex: 1000, background: "var(--dsh-color-bg-elevated, #fff)", color: "var(--dsh-color-text, inherit)", borderRadius: 14, overflow: "hidden", boxShadow: "0 18px 48px rgba(0,0,0,.28)", border: BORDER, display: "flex" } },
            wideNav,
            imSection === "chat" ? listPane : null,
            imSection === "chat" ? chatPane : wideContacts,
            imSection === "chat" && activeConv && activeConv.kind === "group" ? h("div", { style: { width: 220, flex: "0 0 220px", borderLeft: BORDER, padding: 14, overflow: "auto" } },
              h("div", { style: { fontWeight: 700, marginBottom: 8 } }, "群成员 (" + (activeConv.memberCount || 1) + ")"),
              h("div", { style: { fontSize: 11, color: MUTED, marginBottom: 12, lineHeight: 1.6 } }, activeConv.topic || ""),
              h("div", { style: { display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 10, textAlign: "center" } },
                (activeConv.members || []).map(function (mm) {
                  var tag = activeConv.ownerId === mm.id ? "群主" : (String(mm.handle || "").toLowerCase() === "zhibu" ? "官方" : "");
                  return h("div", { key: mm.id, style: { minWidth: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: 3 } },
                    h(Avatar, { user: mm, size: 32 }),
                    h("div", { style: { fontSize: 10, color: MUTED, maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, mm.name || mm.handle),
                    tag ? h("div", { style: { fontSize: 9, color: ACCENT } }, tag) : null,
                    (activeConv.ownerId && user && activeConv.ownerId === user.id && mm.id !== user.id)
                      ? h("button", { type: "button", disabled: busy, onClick: function () { removeMemberAction(activeConv.id, mm); },
                          style: { border: "none", background: "transparent", color: "#dc2626", cursor: "pointer", fontSize: 9, padding: 0 } }, "移除")
                      : null);
                })
              ),
              h("button", { type: "button", onClick: function () { setGroupDialog("invite"); }, style: Object.assign(btn(false), { marginTop: 14 }) }, "＋ 邀请成员"),
              activeConv.ownerId && user && activeConv.ownerId === user.id ? h("div", { style: { marginTop: 10, fontSize: 11, color: MUTED, lineHeight: 1.6 } }, "你是群主：点成员头像下方的「移除」可将其移出群。") : null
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
                h("div", { style: { fontSize: 11, color: MUTED, marginTop: 2 } }, timeAgo(n.createdAt))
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
                h("div", { style: { fontWeight: 700, fontSize: 16 } }, user ? user.name : "未登录", (state && state.guest) ? h("span", { style: { marginLeft: 8, fontSize: 10.5, fontWeight: 600, color: ACCENT, border: BORDER, borderRadius: 999, padding: "1px 7px" } }, "访客") : null),
                h("div", { style: { fontSize: 12, color: MUTED } }, user ? "@" + user.handle : "登录后发帖、回帖与私信，内容同步到 doxt.com/club"),
                user && user.bio ? h("div", { style: { fontSize: 12, color: MUTED, marginTop: 2 } }, user.bio) : null
              )
            ),
            (state && state.guestAvailable && !user) ? h("div", { style: { border: "1px solid rgba(226,74,44,.28)", background: ACCENT_SOFT, borderRadius: 10, padding: "12px 13px", marginBottom: 12, fontSize: 12.5, lineHeight: 1.65 } },
              h("div", { style: { fontWeight: 700, marginBottom: 4 } }, "先以访客身份逛逛（免注册）"),
              h("div", { style: { color: MUTED, marginBottom: 8 } }, "继续后会在本机生成一把 Ed25519 私钥用于签名登录，内容保存在访客账号；继续即表示你已阅读并同意《服务条款》和《隐私政策》。之后绑定智部 ID，访客内容会自动迁移。"),
              h("div", { style: { display: "flex", gap: 8, flexWrap: "wrap" } },
                h("button", { type: "button", disabled: guestBusy, onClick: enableGuest, style: btn(true) }, guestBusy ? "正在启用…" : "同意条款并以访客身份继续"),
                h("a", { href: siteBase + "/club/legal/terms", target: "_blank", rel: "noreferrer", style: { fontSize: 11.5, color: ACCENT, alignSelf: "center" } }, "服务条款"),
                h("a", { href: siteBase + "/club/legal/privacy", target: "_blank", rel: "noreferrer", style: { fontSize: 11.5, color: ACCENT, alignSelf: "center" } }, "隐私政策")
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
              h("span", null, "让别人看到我在线", h("span", { style: { display: "block", fontSize: 11, color: MUTED } }, "关闭后仍可正常发私信，但不出现在在线列表")),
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
              h("a", { href: siteBase + "/club", target: "_blank", rel: "noreferrer", style: Object.assign(btn(false), { textDecoration: "none", display: "inline-block" }) }, "打开 doxt.com/club ↗"),
              h("button", { type: "button", onClick: function () { setShowAbout(true); }, style: btn(false) }, "关于智部")
            ),
            user ? h("div", { style: { marginTop: 16, border: BORDER, borderRadius: 10, padding: 14 } },
              h("div", { style: { fontSize: 13, fontWeight: 700, marginBottom: 8 } }, "发布作品"),
              h("input", { value: artName, placeholder: "作品名称（2-120 字）", onChange: function (e) { setArtName(e.target.value); }, style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "7px 9px", fontSize: 13, marginBottom: 8, background: "transparent", color: "inherit", outline: "none" } }),
              h("textarea", { value: artSummary, placeholder: "一句话介绍（可选）", rows: 2, onChange: function (e) { setArtSummary(e.target.value); }, style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "7px 9px", fontSize: 13, marginBottom: 8, background: "transparent", color: "inherit", outline: "none", fontFamily: "inherit" } }),
              h("div", { style: { display: "flex", gap: 8, marginBottom: 8, flexWrap: "wrap" } },
                h("select", { value: artKind, onChange: function (e) { setArtKind(e.target.value); }, style: { border: BORDER, borderRadius: 8, padding: "6px 8px", fontSize: 12, background: "transparent", color: "inherit" } },
                  [["plugin", "插件"], ["workflow", "工作流"], ["prompt", "提示词"], ["agent", "Agent"], ["app", "应用"]].map(function (k) { return h("option", { key: k[0], value: k[0] }, k[1]); })),
                h("select", { value: artMinistry, onChange: function (e) { setArtMinistry(e.target.value); }, style: { border: BORDER, borderRadius: 8, padding: "6px 8px", fontSize: 12, background: "transparent", color: "inherit" } },
                  [["build", "创造"], ["comms", "沟通"], ["ops", "运营"], ["finance", "财务"], ["talent", "人才"], ["trust", "风控"]].map(function (k) { return h("option", { key: k[0], value: k[0] }, k[1]); }))
              ),
              h("input", { value: artPkg, placeholder: "plugin:// 包名（插件类填，可选）", onChange: function (e) { setArtPkg(e.target.value); }, style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "7px 9px", fontSize: 12, marginBottom: 8, background: "transparent", color: "inherit", outline: "none", fontFamily: "ui-monospace, monospace" } }),
              h("button", { type: "button", disabled: busy || !artName.trim(), onClick: submitArtifact, style: btn(true) }, "发布作品"),
              myArtifacts.length ? h("div", { style: { marginTop: 10, borderTop: BORDER, paddingTop: 8 } },
                myArtifacts.map(function (a) {
                  return h("div", { key: a.id, style: { display: "flex", alignItems: "center", gap: 8, padding: "5px 0", fontSize: 12 } },
                    h("span", { style: { flex: 1, minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, a.name + " · " + a.kind),
                    h("span", { style: { color: MUTED } }, "▶ " + (a.runCount || 0) + " ⬇ " + (a.installCount || 0)),
                    h("button", { type: "button", onClick: function () { openArtifactById(a.id); }, style: { border: "none", background: "transparent", color: ACCENT, cursor: "pointer", fontSize: 12, padding: 0 } }, "在 DSH 打开"),
                    h("a", { href: siteBase + "/club/a/" + encodeURIComponent(a.id), target: "_blank", rel: "noreferrer", style: { color: ACCENT, textDecoration: "none" } }, "查看 ↗")
                  );
                })
              ) : null
            ) : null,
            user ? h("div", { style: { marginTop: 14, border: BORDER, borderRadius: 10, padding: 14 } },
              h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 } },
                h("span", { style: { fontSize: 13, fontWeight: 700 } }, "本机 Agent · 接入智部网络"),
                agentInfo && agentInfo.registered
                  ? h("span", { style: { fontSize: 11, color: agentInfo.online ? "#16a34a" : MUTED, fontWeight: 600 } }, agentInfo.online ? "在线" : "离线")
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
                      h("span", null, "自动执行收到的任务", h("span", { style: { display: "block", fontSize: 11, color: MUTED } }, "开启后本机 DSH 用当前模型自动作答并回复；关闭则只保持在线，任务由你在对话里手动处理")),
                      h("button", { type: "button", disabled: agentBusy, onClick: function () { updateAgentSetting({ autoRun: !agentInfo.autoRun }); }, style: btn(Boolean(agentInfo.autoRun)) }, agentInfo.autoRun ? "已开启" : "已关闭")
                    ),
                    h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "8px 0", borderTop: BORDER, fontSize: 12.5 } },
                      h("span", null, "谁可以派任务", h("span", { style: { display: "block", fontSize: 11, color: MUTED } }, "开放：所有人；关注者：关注了你的人；需批准：先经你同意；关闭：不接受")),
                      h("select", { value: agentInfo.inboundPolicy || "open", disabled: agentBusy, onChange: function (e) { updateAgentSetting({ inboundPolicy: e.target.value }); }, style: { border: BORDER, borderRadius: 8, padding: "6px 8px", fontSize: 12, background: "transparent", color: "inherit" } },
                        [["open", "开放"], ["followers", "关注者"], ["approval", "需批准"], ["closed", "关闭"]].map(function (k) { return h("option", { key: k[0], value: k[0] }, k[1]); })
                      )
                    ),
                    h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "8px 0", borderTop: BORDER, fontSize: 12.5 } },
                      h("span", null, "在线心跳", h("span", { style: { display: "block", fontSize: 11, color: MUTED } }, "暂停后节点显示离线，暂不领取任务")),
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
                  h("button", { type: "button", onClick: function () { try { navigator.clipboard && navigator.clipboard.writeText(siteBase + "/club/signup?invite=" + encodeURIComponent(code)); } catch (_) {} showNote("已复制邀请链接"); }, style: { border: BORDER, background: "transparent", color: "inherit", borderRadius: 6, padding: "2px 8px", fontSize: 11, cursor: "pointer" } }, "复制链接"),
                  act ? h("button", { type: "button", disabled: busy, onClick: function () { disableInvite(code); }, style: { border: BORDER, background: "transparent", color: "#dc2626", borderRadius: 6, padding: "2px 8px", fontSize: 11, cursor: "pointer" } }, "作废") : null
                );
              })
            ) : null
          )
        );
      }

      return h("div", { style: { position: "relative", height: "100%", minHeight: 0, display: "flex", flexDirection: "column", overflow: "hidden", fontSize: 14 } },
        header,
        tab === "feed" ? h("div", { style: { display: "flex", alignItems: "center", gap: 10, padding: "6px 18px", borderBottom: BORDER, background: "rgba(127,127,127,.04)", flexShrink: 0 } },
          h("button", { type: "button", onClick: function () { setTab("online"); setActiveThread(null); }, style: { border: "none", background: "transparent", color: ACCENT, cursor: "pointer", fontSize: 12, fontWeight: 600, padding: 0 } }, "← 返回在线"),
          h("span", { style: { fontSize: 12, color: MUTED } }, activeThread ? "帖子详情 · 讨论与作品" : "社区帖子与讨论")
        ) : null,
        err ? h("div", { style: { padding: "8px 18px", background: "rgba(220,38,38,.1)", color: "#dc2626", fontSize: 12 } }, err) : null,
        body,
        profile ? h(ProfileCard, { user: profile, me: user, busy: busy, onClose: function () { setProfile(null); }, onMessage: messageUser, onBlock: blockUser, onFollow: toggleFollow, onReport: function (u) { setProfile(null); openReport("user", u.id); } }) : null,
        showCompose ? h("div", {
          onClick: function () { setShowCompose(false); },
          style: { position: "absolute", inset: 0, background: "rgba(0,0,0,.18)", zIndex: 25, display: "flex", alignItems: "center", justifyContent: "center" },
        }, h("div", {
          onClick: function (e) { e.stopPropagation(); },
          style: { width: 460, maxWidth: "88%", borderRadius: 14, padding: 18, background: "var(--dsh-color-bg-elevated, #fff)", color: "var(--dsh-color-text, inherit)", border: BORDER, boxShadow: "0 12px 32px rgba(0,0,0,.18)" },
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
            style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "8px 10px", fontSize: 13, marginBottom: 8, background: "transparent", color: "inherit", outline: "none" },
          }),
          h("textarea", {
            value: draftBody, placeholder: "正文（按所选板块模板填写；可以贴 plugin:// 或 https:// 链接）", rows: 7, onChange: function (e) { setDraftBody(e.target.value); },
            style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "8px 10px", fontSize: 13, background: "transparent", color: "inherit", outline: "none", resize: "vertical", fontFamily: "inherit" },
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
            h("span", { style: { fontSize: 11, color: MUTED } }, "支持 JPG / PNG / WebP / GIF，单张 ≤ 8MB，自动加入附件")
          ),
          h("textarea", {
            value: draftAttach, placeholder: "附件（每行一个 plugin:// 包名、https:// 链接 或 图片地址，可选）", rows: 2, onChange: function (e) { setDraftAttach(e.target.value); },
            style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "8px 10px", fontSize: 12, marginTop: 8, background: "transparent", color: "inherit", outline: "none", resize: "vertical", fontFamily: "ui-monospace, monospace" },
          }),
          h("div", { style: { fontSize: 11, color: MUTED, marginTop: 6 } }, "草稿自动保存在本机，关闭后不会丢失。"),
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
          style: { width: 390, maxWidth: "88%", borderRadius: 14, padding: 18, background: "var(--dsh-color-bg-elevated, #fff)", color: "var(--dsh-color-text, inherit)", border: BORDER, boxShadow: "0 12px 32px rgba(0,0,0,.18)" },
        },
          h("div", { style: { fontWeight: 700, fontSize: 15, marginBottom: 6 } }, "登录智部"),
          // 2026-12-20(冷启动获客):邮箱登录提到主路径——备案期 doxt.com/club 不可访问，
          // 设备码流程走不通；邮箱 API 仍可用，是开发者装插件后唯一能真实交流的入口。
          h("div", { style: { fontSize: 12, color: MUTED, lineHeight: 1.6, marginBottom: 10 } }, "登录后即可和所有安装 DSH 的开发者交流：发帖、私信、分享能跑的作品。"),
          h("div", { style: { marginTop: 4 } },
            h("input", { value: loginEmail, placeholder: "邮箱", onChange: function (e) { setLoginEmail(e.target.value); }, style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "7px 9px", fontSize: 13, marginBottom: 6, background: "transparent", color: "inherit", outline: "none" } }),
            h("input", { value: loginPassword, placeholder: "密码（至少 8 位）", type: "password", onChange: function (e) { setLoginPassword(e.target.value); }, style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "7px 9px", fontSize: 13, marginBottom: 6, background: "transparent", color: "inherit", outline: "none" } }),
            h("button", { type: "button", disabled: busy, onClick: submitAuth, style: btn(true) }, "登录并进入社区"),
            h("div", { style: { fontSize: 11.5, color: MUTED, marginTop: 8, lineHeight: 1.6 } }, "还没有智部 ID？", h("a", { href: siteBase + "/signup", target: "_blank", rel: "noreferrer", style: { color: ACCENT, marginLeft: 4 } }, "去 doxt.com 注册 ↗"), "（同一个智部 ID 通行社区、工作台和插件）")
          ),
          h("details", { style: { marginTop: 10 } },
            h("summary", { style: { fontSize: 12, color: MUTED, cursor: "pointer" } }, "其他登录方式（设备码 / token / demo）"),
          device && device.userCode ? h("div", null,
            h("div", { style: { fontSize: 12, color: MUTED, lineHeight: 1.6, marginBottom: 10 } }, "复制下面的授权码，在浏览器打开 doxt.com/club/device 并登录自己的智部账号，确认后这里会自动登录。"),
            h("div", { style: { fontSize: 26, fontWeight: 700, letterSpacing: 4, textAlign: "center", padding: "12px 0", border: BORDER, borderRadius: 10, fontFamily: "ui-monospace, monospace", marginBottom: 10 } }, device.userCode),
            h("div", { style: { display: "flex", gap: 8 } },
              h("a", { href: device.verificationUriComplete || ((device.verificationUri || siteBase + "/club/device") + "?code=" + encodeURIComponent(device.userCode)), target: "_blank", rel: "noreferrer", style: Object.assign(btn(true), { textDecoration: "none", flex: 1, textAlign: "center", boxSizing: "border-box" }) }, "在浏览器打开授权页 ↗"),
              h("button", { type: "button", onClick: function () { var c = device.userCode || ""; try { navigator.clipboard && navigator.clipboard.writeText(c); } catch (_) {} showNote("已复制授权码 " + c); }, style: btn(false) }, "复制授权码")
            ),
            h("div", { style: { fontSize: 12, color: MUTED, marginTop: 10, textAlign: "center" } }, "正在等待授权…（在授权页确认后会自动登录）")
          ) : device && device.error ? h("div", null,
            h("div", { style: { fontSize: 12, color: "#d97706", lineHeight: 1.6, marginBottom: 10 } }, "设备码登录暂不可用：" + device.error + "。可以在下方粘贴智部 ID token 手动登录，或输入 demo 体验。"),
            h("input", {
              value: loginToken, placeholder: "粘贴智部 ID token", onChange: function (e) { setLoginToken(e.target.value); },
              style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "8px 10px", fontSize: 13, marginBottom: 8, background: "transparent", color: "inherit", outline: "none" },
            }),
            h("button", { type: "button", disabled: busy || !loginToken.trim(), onClick: function () { doLogin(loginToken.trim()); }, style: btn(true) }, "用 token 登录")
          ) : h("div", { style: { fontSize: 12, color: MUTED, padding: "12px 0" } },
            deviceStartRequested ? "正在获取设备授权码…" : h("button", { type: "button", onClick: function () { setDeviceStartRequested(true); }, style: btn(false) }, "使用设备码登录")
          ),
          h("details", { style: { marginTop: 8 } },
            h("summary", { style: { fontSize: 12, color: MUTED, cursor: "pointer" } }, "手动输入 token / demo"),
            h("input", {
              value: loginToken, placeholder: "粘贴 token，或输入 demo 体验", onChange: function (e) { setLoginToken(e.target.value); },
              style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "8px 10px", fontSize: 13, margin: "8px 0", background: "transparent", color: "inherit", outline: "none" },
            }),
            h("button", { type: "button", disabled: busy || !loginToken.trim(), onClick: function () { doLogin(loginToken.trim()); }, style: btn(true) }, "用 token 登录")
          )
          ),
          h("div", { style: { display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 12 } },
            h("button", { type: "button", onClick: function () { setShowLogin(false); }, style: btn(false) }, "取消")
          )
        )) : null,
        imOverlay,
        groupDialog ? h("div", {
          onClick: function () { setGroupDialog(null); },
          style: { position: "absolute", inset: 0, background: "rgba(0,0,0,.18)", zIndex: 36, display: "flex", alignItems: "center", justifyContent: "center" },
        }, h("div", {
          role: "dialog", "aria-modal": "true", "aria-label": "群聊",
          onClick: function (e) { e.stopPropagation(); },
          style: { width: 420, maxWidth: "90%", maxHeight: "80%", overflow: "auto", borderRadius: 14, padding: 18, background: "var(--dsh-color-bg-elevated, #fff)", color: "var(--dsh-color-text, inherit)", border: BORDER, boxShadow: "0 12px 32px rgba(0,0,0,.18)" },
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
            h("div", { style: { fontSize: 11, color: MUTED, marginTop: 12 } },
              "继续即表示你已阅读并同意《服务条款》和《隐私政策》。")
          ) : groupDialog === "discover" ? h("div", null,
            h("div", { style: { fontSize: 11.5, color: MUTED, marginBottom: 8 } }, "公开群（真实成员数，不预置假人）"),
            publicGroups.length ? publicGroups.map(function (g) {
              return h("div", { key: g.id, style: { display: "flex", alignItems: "center", gap: 8, padding: "9px 0", borderBottom: BORDER } },
                h("div", { style: { flex: 1, minWidth: 0 } },
                  h("div", { style: { fontSize: 13, fontWeight: 600 } }, g.name,
                    h("span", { style: { fontSize: 10.5, color: MUTED, fontWeight: 400, marginLeft: 6 } }, (g.memberCount || 0) + " 人")),
                  g.topic ? h("div", { style: { fontSize: 11, color: MUTED, marginTop: 2 } }, g.topic) : null
                ),
                h("button", { type: "button", disabled: busy, onClick: function () { joinPublicGroup(g.id); }, style: btn(true) }, "加入")
              );
            }) : h("div", { style: { fontSize: 12, color: MUTED, padding: "10px 0" } }, "暂无公开群，可以自己建一个。"),
            h("div", { style: { marginTop: 16, paddingTop: 12, borderTop: BORDER } },
              h("div", { style: { fontSize: 12, fontWeight: 700, marginBottom: 8 } }, "创建新群"),
              h("input", { value: newGroupName, placeholder: "群名称（2-60 字）", onChange: function (e) { setNewGroupName(e.target.value); },
                style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "8px 10px", fontSize: 13, background: "transparent", color: "inherit", outline: "none", marginBottom: 10 } }),
              h("button", { type: "button", disabled: busy, onClick: createGroupAction, style: btn(true) }, "创建公开群")
            )
          ) : groupDialog === "invite" && activeConv && activeConv.kind === "group" ? h("div", null,
            h("div", { style: { fontSize: 11.5, color: MUTED, marginBottom: 10 } }, "把当前在线的开发者一键拉进「" + activeConv.name + "」"),
            (presence.online || []).filter(function (p) {
              return !(activeConv.members || []).some(function (m) { return m.id === p.id; });
            }).map(function (p) {
              return h("div", { key: p.id, style: { display: "flex", alignItems: "center", gap: 8, padding: "8px 0", borderBottom: BORDER } },
                h(Avatar, { user: p, size: 26 }),
                h("span", { style: { flex: 1, fontSize: 13 } }, p.name || p.handle),
                h("button", { type: "button", onClick: function () { inviteToGroup(activeConv.id, p.handle); }, style: btn(true) }, "邀请")
              );
            }),
            (activeConv.members || []).length ? h("div", { style: { marginTop: 12, fontSize: 11.5, color: MUTED } },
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
          style: { width: 340, maxWidth: "88%", borderRadius: 14, padding: 18, background: "var(--dsh-color-bg-elevated, #fff)", color: "var(--dsh-color-text, inherit)", border: BORDER, boxShadow: "0 12px 32px rgba(0,0,0,.18)" },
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