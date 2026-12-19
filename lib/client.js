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

    function apiUrl(path) {
      var logical = "plugins/doxt-hub/" + String(path).replace(/^\/+/, "");
      try {
        if (typeof document !== "undefined" && document.baseURI) {
          return new URL(logical, document.baseURI).toString();
        }
      } catch (_) {}
      return "/" + logical;
    }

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
        var err = new Error((data && data.error) || "request failed (" + res.status + ")");
        err.status = res.status;
        throw err;
      }
      return data;
    }

    var BORDER = "1px solid var(--dsh-border-color, rgba(127,127,127,.25))";
    var MUTED = "var(--dsh-color-text-secondary, rgba(127,127,127,.9))";
    var ACCENT = "#4f46e5";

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
          h("button", { type: "button", onClick: function () { props.onMessage(u); }, style: btn(true) }, "发私信")
        )
      ));
    }

    function btn(primary) {
      return {
        border: primary ? "none" : BORDER, borderRadius: 8, padding: "6px 14px", fontSize: 13, cursor: "pointer",
        background: primary ? ACCENT : "transparent", color: primary ? "#fff" : "inherit",
      };
    }

    function DoxtPanel() {
      var _s = useState(null), state = _s[0], setState = _s[1];
      var _t = useState("feed"), tab = _t[0], setTab = _t[1];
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
      var _lt = useState(""), loginToken = _lt[0], setLoginToken = _lt[1];
      var _ca = useState(""), draftAttach = _ca[0], setDraftAttach = _ca[1];
      var _sr = useState(null), searchResult = _sr[0], setSearchResult = _sr[1];
      var _dv = useState(null), device = _dv[0], setDevice = _dv[1];
      var _un = useState(0), unread = _un[0], setUnread = _un[1];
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
      var _lgm = useState(""), loginEmail = _lgm[0], setLoginEmail = _lgm[1];
      var _lgp = useState(""), loginPassword = _lgp[0], setLoginPassword = _lgp[1];
      var _lgh = useState(""), loginHandle = _lgh[0], setLoginHandle = _lgh[1];
      var _lgi = useState(""), loginInvite = _lgi[0], setLoginInvite = _lgi[1];
      var _lgm2 = useState("login"), authMode = _lgm2[0], setAuthMode = _lgm2[1];
      var _rpt = useState(null), reportDialog = _rpt[0], setReportDialog = _rpt[1];
      var _rpr = useState("垃圾广告或骚扰"), reportReason = _rpr[0], setReportReason = _rpr[1];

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
      }, []);

      useEffect(function () {
        try {
          if (window.localStorage) {
            window.localStorage.setItem(DRAFT_KEY, JSON.stringify({
              board: draftBoard, title: draftTitle, body: draftBody,
              attachments: String(draftAttach || "").split("\n").map(function (x) { return x.trim(); }).filter(Boolean),
            }));
          }
        } catch (_) {}
      }, [draftBoard, draftTitle, draftBody, draftAttach]);

      var showNote = function (text) {
        setNote(text);
        setTimeout(function () { setNote(""); }, 2200);
      };

      var openCompose = function () {
        if (!user && !(state && state.demo)) { setShowLogin(true); return; }
        var tpl = TEMPLATES[draftBoard];
        if (tpl && !String(draftTitle).trim() && !String(draftBody).trim()) { setDraftTitle(tpl.title); setDraftBody(tpl.body); }
        setShowCompose(true);
      };

      var loadState = useCallback(async function () {
        try { var s = await request("state"); setState(s); } catch (e) { setErr(String(e.message || e)); }
      }, []);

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

      var loadNotifications = useCallback(async function () {
        try {
          var r = await request("notifications");
          setNotifications(r.notifications || []);
          setUnread(typeof r.unread === "number" ? r.unread : 0);
        } catch (e) { setErr(String(e.message || e)); }
      }, []);

      var loadSearch = useCallback(async function () {
        var term = String(q || "").trim();
        if (!term) { setSearchResult(null); return; }
        try { var r = await request("search?q=" + encodeURIComponent(term)); setSearchResult(r); }
        catch (e) { setSearchResult(null); }
      }, [q]);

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
      }, []);

      var refreshSpace = useCallback(async function () {
        if (!activeSpace) return;
        await loadSpaceData(activeSpace, spaceTab);
      }, [activeSpace && activeSpace.id, spaceTab, loadSpaceData]);

      useEffect(function () { loadState(); loadNotifications(); loadSpaces(); }, [loadState, loadNotifications, loadSpaces]);
      useEffect(function () { loadFeed(); }, [loadFeed]);
      useEffect(function () { loadSearch(); }, [loadSearch]);
      useEffect(function () { if (tab === "dms") loadDms(); }, [tab, loadDms]);
      useEffect(function () { if (tab === "notifications") loadNotifications(); }, [tab, loadNotifications]);
      useEffect(function () { if (tab === "spaces") loadSpaces(); }, [tab, loadSpaces]);
      useEffect(function () { if (tab === "spaces" && activeSpace) loadSpaceData(activeSpace, spaceTab); }, [tab, activeSpace && activeSpace.id, spaceTab, loadSpaceData]);
      useEffect(function () { if (tab === "me" && state && state.user) loadMeExtras(state.user); }, [tab, state && state.user && state.user.id, loadMeExtras]);

      // Space chat polling while a space chat is open.
      useEffect(function () {
        if (tab !== "spaces" || !activeSpace || spaceTab !== "chat") return;
        var timer = setInterval(function () { loadSpaceData(activeSpace, "chat"); }, 4000);
        return function () { clearInterval(timer); };
      }, [tab, activeSpace && activeSpace.id, spaceTab, loadSpaceData]);

      // Lightweight realtime: refresh notifications + DM list while signed in.
      useEffect(function () {
        var signed = state && (state.demo || state.user);
        if (!signed) return;
        var timer = setInterval(function () {
          loadNotifications();
          request("dms").then(function (r) { setDms(r.conversations || []); }).catch(function () {});
        }, 20000);
        return function () { clearInterval(timer); };
      }, [state && state.user && state.user.id, state && state.demo, loadNotifications]);

      // Device code one-click login: fetch a code when login modal opens, then poll until approved.
      useEffect(function () {
        if (!showLogin) { setDevice(null); return; }
        var cancelled = false;
        var timer = null;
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
        return function () { cancelled = true; clearInterval(timer); };
      }, [showLogin]);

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
        try { var r = await request("thread?id=" + encodeURIComponent(id)); setActiveThread(r); }
        catch (e) { setErr(String(e.message || e)); }
      };

      var openConv = async function (conv) {
        setErr("");
        try {
          if (conv.id) {
            var r = await request("dm?id=" + encodeURIComponent(conv.id));
            setActiveConv(r.conversation);
          } else {
            setActiveConv({ id: null, peer: conv.peer, messages: [] });
          }
          setTab("dms");
        } catch (e) { setErr(String(e.message || e)); }
      };

      var messageUser = function (user) {
        setProfile(null);
        openConv({ peer: user });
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
        if (!draftTitle.trim() || !draftBody.trim()) return;
        setBusy(true);
        try {
          var att = String(draftAttach || "").split("\n").map(function (x) { return x.trim(); }).filter(Boolean);
          var r = await request("threads", { method: "POST", body: { title: draftTitle, body: draftBody, board: draftBoard, attachments: att } });
          setDraftTitle(""); setDraftBody(""); setDraftAttach("");
          try { if (window.localStorage) window.localStorage.removeItem(DRAFT_KEY); } catch (_) {}
          setShowCompose(false);
          await loadFeed();
          if (r && r.thread) openThread(r.thread.id);
        } catch (e) { setErr(String(e.message || e)); } finally { setBusy(false); }
      };

      var submitDm = async function () {
        if (!dmText.trim() || !activeConv) return;
        setBusy(true);
        try {
          var r = await request("dm/send", {
            method: "POST",
            body: { conversationId: activeConv.id || undefined, to: activeConv.peer && activeConv.peer.id, body: dmText },
          });
          setDmText("");
          var convId = r.conversationId || activeConv.id;
          if (convId) {
            var rr = await request("dm?id=" + encodeURIComponent(convId));
            setActiveConv(rr.conversation);
          }
          loadDms();
        } catch (e) { setErr(String(e.message || e)); } finally { setBusy(false); }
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
          var r = await request("reports", { method: "POST", body: { targetType: reportDialog.targetType, targetId: reportDialog.targetId, reason: reportReason, note: "" } });
          if (r && r.ok === false) throw new Error(r.error || "举报失败");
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
        setBusy(true);
        try {
          var r = await request("invites/disable", { method: "POST", body: { code: code } });
          if (r && r.ok === false) throw new Error(r.error || "作废失败");
          showNote("已作废");
          if (user) loadMeExtras(user);
        } catch (e) { setErr(String(e.message || e)); } finally { setBusy(false); }
      };

      var submitAuth = async function () {
        if (!loginEmail.trim() || !loginPassword) { setErr("请填写邮箱和密码"); return; }
        if (authMode === "register" && !loginHandle.trim()) { setErr("请填写 handle（3-24 位小写字母/数字/-/_）"); return; }
        setBusy(true); setErr("");
        try {
          var body = authMode === "register"
            ? { email: loginEmail, password: loginPassword, handle: loginHandle, name: loginHandle, inviteCode: loginInvite, agree: true }
            : { email: loginEmail, password: loginPassword };
          var r = await request(authMode === "register" ? "register" : "password-login", { method: "POST", body: body });
          if (r && r.ok === false) throw new Error(r.error || (authMode === "register" ? "注册失败" : "登录失败"));
          setShowLogin(false); setLoginPassword("");
          await loadState(); loadNotifications();
          showNote(authMode === "register" ? "注册成功，已登录" : "登录成功");
        } catch (e) { setErr(String(e.message || e)); } finally { setBusy(false); }
      };

      var markAllRead = async function () {
        try { await request("notifications/read", { method: "POST", body: {} }); loadNotifications(); } catch (e) { setErr(String(e.message || e)); }
      };

      var doLogout = async function () {
        try { await request("logout", { method: "POST" }); await loadState(); setTab("feed"); setUnread(0); } catch (e) { setErr(String(e.message || e)); }
      };

      var user = (state && state.user) || null;
      var boards = (state && state.boards) || [{ id: "all", name: "全部" }];

      var header = h("div", { style: { display: "flex", alignItems: "center", flexWrap: "wrap", rowGap: 8, columnGap: 14, padding: "12px 18px 10px", borderBottom: BORDER, flexShrink: 0 } },
        h("div", { style: { display: "flex", alignItems: "baseline", gap: 8, flexShrink: 0 } },
          h("span", { style: { fontSize: 18, fontWeight: 700, letterSpacing: "-.2px" } }, "智部"),
          h("span", { style: { fontSize: 12, color: MUTED } }, "Doxt · 我的 AI 内阁")
        ),
        h("div", { style: { display: "flex", gap: 4, marginLeft: 8 } },
          [["feed", "帖子"], ["spaces", "空间"], ["dms", "消息"], ["notifications", "通知"], ["me", "我的智部"]].map(function (item) {
            var active = tab === item[0];
            return h("button", {
              key: item[0], type: "button", onClick: function () { setTab(item[0]); setActiveThread(null); setActiveConv(null); if (item[0] === "spaces") setActiveSpace(null); if (item[0] === "me" && state && state.user) loadMeExtras(state.user); },
              style: { position: "relative", border: "none", background: active ? "rgba(79,70,229,.12)" : "transparent", color: active ? ACCENT : "inherit",
                borderRadius: 8, padding: "5px 12px", fontWeight: active ? 600 : 400, cursor: "pointer", fontSize: 13 },
            }, item[1], item[0] === "notifications" && unread > 0
              ? h("span", { style: { position: "absolute", top: 1, right: 2, minWidth: 14, height: 14, lineHeight: "14px", borderRadius: 999, background: "#dc2626", color: "#fff", fontSize: 9, padding: "0 3px", textAlign: "center", boxSizing: "border-box" } }, unread > 9 ? "9+" : String(unread))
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

      var body;
      if (tab === "feed") {
        if (activeThread) {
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
                    onClick: function () {
                      var cmd = "dsh plugin --profile desktop add " + pkg;
                      try { navigator.clipboard && navigator.clipboard.writeText(cmd); } catch (_) {}
                      showNote("已复制安装命令：" + cmd);
                    },
                    title: "点击复制 dsh plugin add " + pkg,
                    style: { fontSize: 12, border: BORDER, borderRadius: 6, padding: "2px 8px", background: "rgba(79,70,229,.08)", color: ACCENT, cursor: "pointer", fontFamily: "inherit" },
                  }, "🧩 " + s + " · 点击复制安装命令");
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
              h("a", { href: "https://doxt.com/club/t/" + encodeURIComponent(th.id), target: "_blank", rel: "noreferrer", style: { color: ACCENT, textDecoration: "none" } }, "在 doxt.com 打开 ↗"),
              h("button", { type: "button", onClick: function () { openReport("thread", th.id); }, style: { border: "none", background: "transparent", color: MUTED, cursor: "pointer", fontSize: 12, padding: 0 } }, "举报")
            ),
            h("div", { style: { height: 1, background: "var(--dsh-border-color, rgba(127,127,127,.25))", margin: "16px 0" } }),
            h("div", { style: { fontSize: 13, fontWeight: 600, marginBottom: 10 } }, "回复 " + replies.length),
            replies.map(function (r) {
              var accepted = th.acceptedReplyId && th.acceptedReplyId === r.id;
              var canAccept = th.board === "plugin-help" && user && th.author && user.id === th.author.id && !th.acceptedReplyId;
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
                onKeyDown: function (e) { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submitReply(); },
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
                style: { display: "flex", alignItems: "flex-start", gap: 10, flexWrap: "wrap", margin: "6px 0 12px", padding: "10px 12px", borderRadius: 10, border: "1px solid rgba(79,70,229,.35)", background: "rgba(79,70,229,.07)" },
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
                    onClick: function () {
                      var cmd = "dsh plugin --profile desktop add " + incomingArtifact.pluginPkg;
                      try { navigator.clipboard && navigator.clipboard.writeText(cmd); } catch (_) {}
                      showNote("已复制安装命令：" + cmd);
                    },
                    style: btn(true),
                  }, "复制安装命令") : null,
                  h("a", { href: "https://doxt.com/club/a/" + encodeURIComponent(incomingArtifact.id), target: "_blank", rel: "noreferrer", style: Object.assign(btn(false), { textDecoration: "none", display: "inline-block" }) }, "作品页 ↗"),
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
              threads.length === 0 ? h("div", { style: { color: MUTED, fontSize: 13, padding: "28px 0", textAlign: "center" } }, "这个板块还没有帖子，来发第一条吧。") :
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
            h("div", { style: { fontSize: 13, fontWeight: 600, marginBottom: 10 } }, "空间广场"),
            spaces.length === 0 ? h("div", { style: { color: MUTED, fontSize: 13, padding: "28px 0", textAlign: "center" } }, "还没有空间。") :
            spaces.map(function (sp) {
              return h("div", {
                key: sp.id, onClick: function () { openSpace(sp); },
                style: { display: "flex", gap: 10, alignItems: "center", padding: "12px 4px", borderBottom: BORDER, cursor: "pointer" },
              },
                h("div", { style: { width: 36, height: 36, borderRadius: 10, background: "rgba(79,70,229,.12)", color: ACCENT, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, flexShrink: 0 } }, String(sp.name || "空").slice(0, 1)),
                h("div", { style: { flex: 1, minWidth: 0 } },
                  h("div", { style: { fontSize: 14, fontWeight: 600, display: "flex", alignItems: "center", gap: 6 } }, sp.name,
                    sp.joined ? h("span", { style: { fontSize: 11, color: "#059669", border: "1px solid rgba(5,150,105,.4)", borderRadius: 999, padding: "0 6px" } }, "已加入") : null),
                  sp.description ? h("div", { style: { fontSize: 12, color: MUTED, marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, sp.description) : null,
                  h("div", { style: { fontSize: 11, color: MUTED, marginTop: 3 } }, (sp.memberCount || 0) + " 成员" + (sp.onlineCount ? " · " + sp.onlineCount + " 在线" : ""))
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
                        user && m.author && user.id === m.author.id ? h("button", { type: "button", onClick: function () { openReport("space_message", m.id); }, style: { border: "none", background: "transparent", color: MUTED, fontSize: 11, cursor: "pointer", padding: 0 } }, "举报") : null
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
                  onKeyDown: function (e) { if (e.key === "Enter") sendSpaceMsg(); },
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
        body = activeConv
          ? h("div", { style: { flex: 1, display: "flex", flexDirection: "column", minHeight: 0 } },
              h("div", { style: { display: "flex", alignItems: "center", gap: 8, padding: "10px 18px", borderBottom: BORDER } },
                h("button", { type: "button", onClick: function () { setActiveConv(null); loadDms(); },
                  style: { border: "none", background: "transparent", color: MUTED, cursor: "pointer", fontSize: 13, padding: 0 } }, "← 消息"),
                h(Avatar, { user: activeConv.peer, size: 26, onClick: openProfile }),
                h("span", { style: { fontWeight: 600, fontSize: 14 } }, activeConv.peer && activeConv.peer.name),
                activeConv.isStranger ? h("span", { style: { fontSize: 11, color: "#d97706", border: "1px solid rgba(217,119,6,.4)", borderRadius: 999, padding: "1px 8px" } }, "陌生人消息") : null
              ),
              activeConv.isStranger ? h("div", { style: { padding: "6px 18px", fontSize: 12, color: MUTED, borderBottom: BORDER } }, "对方回复前，陌生人消息最多连发 3 条；注意保护隐私，谨防诈骗。") : null,
              h("div", { style: { flex: 1, overflow: "auto", padding: "14px 18px" } },
                (activeConv.messages || []).map(function (m) {
                  var mine = m.from === "u_me" || (user && m.from === user.id);
                  return h("div", { key: m.id, style: { display: "flex", justifyContent: mine ? "flex-end" : "flex-start", marginBottom: 8 } },
                    h("div", { style: { maxWidth: "72%", padding: "7px 11px", borderRadius: 12, fontSize: 13, lineHeight: 1.55,
                      background: mine ? ACCENT : "rgba(127,127,127,.12)", color: mine ? "#fff" : "inherit" } }, m.body)
                  );
                })
              ),
              h("div", { style: { display: "flex", gap: 8, padding: "10px 18px", borderTop: BORDER } },
                h("input", {
                  value: dmText, placeholder: "发消息…", onChange: function (e) { setDmText(e.target.value); },
                  onKeyDown: function (e) { if (e.key === "Enter") submitDm(); },
                  style: { flex: 1, border: BORDER, borderRadius: 8, padding: "8px 10px", fontSize: 13, background: "transparent", color: "inherit", outline: "none" },
                }),
                h("button", { type: "button", disabled: busy, onClick: submitDm, style: btn(true) }, "发送")
              )
            )
          : h("div", { style: { flex: 1, overflow: "auto", padding: "10px 18px" } },
              dms.length === 0 ? h("div", { style: { color: MUTED, fontSize: 13, padding: "28px 0", textAlign: "center" } }, "还没有私信。点头像 → 资料卡 → 发私信开始聊。") :
              h("div", null,
                dms.filter(function (c) { return !c.isStranger; }).map(renderDmRow),
                dms.some(function (c) { return c.isStranger; }) ? h("div", null,
                  h("div", { style: { fontSize: 12, color: MUTED, margin: "14px 0 4px", fontWeight: 600 } }, "陌生人消息"),
                  dms.filter(function (c) { return c.isStranger; }).map(renderDmRow)
                ) : null
              )
            );
      } else if (tab === "notifications") {
        body = h("div", { style: { flex: 1, overflow: "auto", padding: "14px 18px", minHeight: 0 } },
          h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 } },
            h("span", { style: { fontSize: 13, fontWeight: 600 } }, "通知"),
            h("button", { type: "button", onClick: markAllRead, style: btn(false) }, "全部已读")
          ),
          notifications.length === 0 ? h("div", { style: { color: MUTED, fontSize: 13, padding: "28px 0", textAlign: "center" } }, "还没有通知。") :
          notifications.map(function (n) {
            var icon = n.type === "reply" ? "💬" : n.type === "like" ? "👍" : "📢";
            return h("div", {
              key: n.id, onClick: function () { if (n.threadId) { setTab("feed"); openThread(n.threadId); } },
              style: { display: "flex", gap: 10, padding: "10px 4px", borderBottom: BORDER, cursor: n.threadId ? "pointer" : "default", opacity: n.read ? 0.6 : 1 },
            },
              h("span", { style: { fontSize: 18 } }, icon),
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
                h("div", { style: { fontWeight: 700, fontSize: 16 } }, user ? user.name : "未登录"),
                h("div", { style: { fontSize: 12, color: MUTED } }, user ? "@" + user.handle : "登录后发帖、回帖与私信，内容同步到 doxt.com/club"),
                user && user.bio ? h("div", { style: { fontSize: 12, color: MUTED, marginTop: 2 } }, user.bio) : null
              )
            ),
            h("div", { style: { border: BORDER, borderRadius: 10, padding: 14, fontSize: 13, lineHeight: 1.7 } },
              h("div", null, "当前模式：" + (state && state.demo ? "演示数据（未接 doxt.com）" : "已连接 doxt.com")),
              h("div", null, "API：" + ((state && state.apiBase) || "-")),
              h("div", null, "身份：智部 ID（跨 DSH / 云端 DSH / 网站通用）"),
              state && state.demo ? h("div", { style: { color: MUTED, marginTop: 6 } }, "提示：在登录框输入 demo 可以体验发帖、回帖、私信；配置真实 token 后自动切换为 doxt.com 同步模式。") : null
            ),
            h("div", { style: { display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" } },
              user ? h("button", { type: "button", onClick: doLogout, style: btn(false) }, "退出登录")
                : h("button", { type: "button", onClick: function () { setShowLogin(true); }, style: btn(true) }, "登录智部"),
              h("a", { href: "https://doxt.com/club", target: "_blank", rel: "noreferrer", style: Object.assign(btn(false), { textDecoration: "none", display: "inline-block" }) }, "打开 doxt.com/club ↗")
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
                    h("a", { href: "https://doxt.com/club/a/" + encodeURIComponent(a.id), target: "_blank", rel: "noreferrer", style: { color: ACCENT, textDecoration: "none" } }, "查看 ↗")
                  );
                })
              ) : null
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
                  h("button", { type: "button", onClick: function () { try { navigator.clipboard && navigator.clipboard.writeText("https://doxt.com/club/signup?invite=" + encodeURIComponent(code)); } catch (_) {} showNote("已复制邀请链接"); }, style: { border: BORDER, background: "transparent", color: "inherit", borderRadius: 6, padding: "2px 8px", fontSize: 11, cursor: "pointer" } }, "复制链接"),
                  act ? h("button", { type: "button", disabled: busy, onClick: function () { disableInvite(code); }, style: { border: BORDER, background: "transparent", color: "#dc2626", borderRadius: 6, padding: "2px 8px", fontSize: 11, cursor: "pointer" } }, "作废") : null
                );
              })
            ) : null
          )
        );
      }

      return h("div", { style: { position: "relative", height: "100%", minHeight: 0, display: "flex", flexDirection: "column", overflow: "hidden", fontSize: 14 } },
        header,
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
            }, uploading ? "上传中…" : "🖼 上传图片"),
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
          device && device.userCode ? h("div", null,
            h("div", { style: { fontSize: 12, color: MUTED, lineHeight: 1.6, marginBottom: 10 } }, "复制下面的授权码，在浏览器打开 doxt.com/club/device 并登录自己的智部账号，确认后这里会自动登录。"),
            h("div", { style: { fontSize: 26, fontWeight: 700, letterSpacing: 4, textAlign: "center", padding: "12px 0", border: BORDER, borderRadius: 10, fontFamily: "ui-monospace, monospace", marginBottom: 10 } }, device.userCode),
            h("div", { style: { display: "flex", gap: 8 } },
              h("a", { href: device.verificationUriComplete || ((device.verificationUri || "https://doxt.com/club/device") + "?code=" + encodeURIComponent(device.userCode)), target: "_blank", rel: "noreferrer", style: Object.assign(btn(true), { textDecoration: "none", flex: 1, textAlign: "center", boxSizing: "border-box" }) }, "在浏览器打开授权页 ↗"),
              h("button", { type: "button", onClick: function () { var c = device.userCode || ""; try { navigator.clipboard && navigator.clipboard.writeText(c); } catch (_) {} showNote("已复制授权码 " + c); }, style: btn(false) }, "复制授权码")
            ),
            h("div", { style: { fontSize: 12, color: MUTED, marginTop: 10, textAlign: "center" } }, "⏳ 等待授权…（已打开授权页并确认后会自动登录）")
          ) : device && device.error ? h("div", null,
            h("div", { style: { fontSize: 12, color: "#d97706", lineHeight: 1.6, marginBottom: 10 } }, "设备码登录暂不可用：" + device.error + "。可以在下方粘贴智部 ID token 手动登录，或输入 demo 体验。"),
            h("input", {
              value: loginToken, placeholder: "粘贴 token，或输入 demo 体验", onChange: function (e) { setLoginToken(e.target.value); },
              style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "8px 10px", fontSize: 13, marginBottom: 12, background: "transparent", color: "inherit", outline: "none" },
            })
          ) : h("div", { style: { fontSize: 12, color: MUTED, padding: "18px 0" } }, "正在获取设备授权码…"),
          h("details", { style: { marginTop: 8 } },
            h("summary", { style: { fontSize: 12, color: MUTED, cursor: "pointer" } }, "手动输入 token / demo"),
            h("input", {
              value: loginToken, placeholder: "粘贴 token，或输入 demo 体验", onChange: function (e) { setLoginToken(e.target.value); },
              style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "8px 10px", fontSize: 13, margin: "8px 0", background: "transparent", color: "inherit", outline: "none" },
            }),
            h("button", { type: "button", disabled: busy, onClick: function () { doLogin(loginToken || "demo"); }, style: btn(true) }, "用 token 登录")
          ),
          h("details", { style: { marginTop: 10 } },
            h("summary", { style: { fontSize: 12, color: MUTED, cursor: "pointer" } }, authMode === "register" ? "没有账号？邮箱注册智部 ID" : "用邮箱 + 密码登录 / 注册"),
            h("div", { style: { marginTop: 8 } },
              h("div", { style: { display: "flex", gap: 6, marginBottom: 8 } },
                h("button", { type: "button", onClick: function () { setAuthMode("login"); }, style: Object.assign(btn(authMode === "login"), { padding: "3px 10px", fontSize: 12 }) }, "登录"),
                h("button", { type: "button", onClick: function () { setAuthMode("register"); }, style: Object.assign(btn(authMode === "register"), { padding: "3px 10px", fontSize: 12 }) }, "注册")
              ),
              h("input", { value: loginEmail, placeholder: "邮箱", onChange: function (e) { setLoginEmail(e.target.value); }, style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "7px 9px", fontSize: 13, marginBottom: 6, background: "transparent", color: "inherit", outline: "none" } }),
              h("input", { value: loginPassword, placeholder: "密码（至少 8 位）", type: "password", onChange: function (e) { setLoginPassword(e.target.value); }, style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "7px 9px", fontSize: 13, marginBottom: 6, background: "transparent", color: "inherit", outline: "none" } }),
              authMode === "register" ? h("div", null,
                h("input", { value: loginHandle, placeholder: "handle（3-24 位小写字母/数字/-/_）", onChange: function (e) { setLoginHandle(e.target.value); }, style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "7px 9px", fontSize: 13, marginBottom: 6, background: "transparent", color: "inherit", outline: "none" } }),
                h("input", { value: loginInvite, placeholder: "邀请码（需要时填写）", onChange: function (e) { setLoginInvite(e.target.value); }, style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "7px 9px", fontSize: 13, marginBottom: 6, background: "transparent", color: "inherit", outline: "none" } }),
                h("div", { style: { fontSize: 11, color: MUTED, marginBottom: 6 } }, "点击即表示同意 doxt.com/club 的服务条款与隐私政策。")
              ) : null,
              h("button", { type: "button", disabled: busy, onClick: submitAuth, style: btn(true) }, authMode === "register" ? "注册并登录" : "登录")
            )
          ),
          h("div", { style: { display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 12 } },
            h("button", { type: "button", onClick: function () { setShowLogin(false); }, style: btn(false) }, "取消")
          )
        )) : null,
        reportDialog ? h("div", {
          onClick: function () { setReportDialog(null); },
          style: { position: "absolute", inset: 0, background: "rgba(0,0,0,.18)", zIndex: 35, display: "flex", alignItems: "center", justifyContent: "center" },
        }, h("div", {
          onClick: function (e) { e.stopPropagation(); },
          style: { width: 340, maxWidth: "88%", borderRadius: 14, padding: 18, background: "var(--dsh-color-bg-elevated, #fff)", color: "var(--dsh-color-text, inherit)", border: BORDER, boxShadow: "0 12px 32px rgba(0,0,0,.18)" },
        },
          h("div", { style: { fontWeight: 700, fontSize: 15, marginBottom: 10 } }, "举报这条内容"),
          h("select", {
            value: reportReason, onChange: function (e) { setReportReason(e.target.value); },
            style: { width: "100%", boxSizing: "border-box", border: BORDER, borderRadius: 8, padding: "7px 9px", fontSize: 13, marginBottom: 12, background: "transparent", color: "inherit" },
          }, ["垃圾广告或骚扰", "人身攻击 / 辱骂", "诈骗或隐私泄露", "色情低俗", "侵权或抄袭", "其他"].map(function (x) { return h("option", { key: x, value: x }, x); })),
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