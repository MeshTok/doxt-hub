import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { apply as applyHost } from '../lib/index.js';

// ---------------------------------------------------------------------------
// React 语义迷你沙箱：useState / useEffect / useCallback 共享 hook 槽位，
// setState 采用 Object.is bailout + microtask 批量刷新（effect 内同步 setState 不嵌套重入），
// 连续 30 轮不收敛判定为死循环并熔断。用于真实验证首屏渲染与用户点击交互。
// ---------------------------------------------------------------------------
const activeCleanups = [];
afterEach(() => { while (activeCleanups.length) activeCleanups.pop()(); });

function mountPanel() {
  const vals = [];
  let hi = 0;
  let effectsQueue = [];
  let last = null;
  let dirty = false;
  let scheduled = false;
  let running = false;

  const timers = new Set();
  const intervals = new Set();

  function scheduleRender() {
    dirty = true;
    if (scheduled || running) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      if (dirty) flushSync();
    });
  }

  const mini = {
    createElement(type, props, ...children) {
      const flat = [];
      for (const c of children.flat(Infinity)) {
        if (c === null || c === undefined || c === false || c === true) continue;
        flat.push(c);
      }
      return { __vnode: true, type, props: Object.assign({}, props || {}, { children: flat }) };
    },
    useState(init) {
      const i = hi++;
      if (vals.length <= i) vals[i] = typeof init === 'function' ? init() : init;
      return [vals[i], (v) => {
        const next = typeof v === 'function' ? v(vals[i]) : v;
        if (Object.is(next, vals[i])) return;
        vals[i] = next;
        scheduleRender();
      }];
    },
    useCallback(fn, deps) {
      const i = hi++;
      const prev = vals[i];
      const same = prev && deps && prev.deps && deps.length === prev.deps.length && deps.every((d, k) => Object.is(d, prev.deps[k]));
      if (same) return prev.fn;
      vals[i] = { deps: deps ? deps.slice() : undefined, fn };
      return fn;
    },
    useEffect(fn, deps) {
      const i = hi++;
      const prev = vals[i];
      const ch = !prev || !deps || !prev.deps || deps.length !== prev.deps.length || deps.some((d, k) => !Object.is(d, prev.deps[k]));
      vals[i] = { deps: Array.isArray(deps) ? deps : undefined, cleanup: prev && prev.cleanup };
      if (ch) effectsQueue.push({ i, fn });
    },
  };

  const code = fs.readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8');
  let factory = null;
  const sandbox = {
    window: { __ModuleLoader__: { load: (m) => { factory = m.factory; } } },
    document: undefined,
    navigator: { userAgent: 'test', clipboard: { writeText: async () => {} } },
    location: { hostname: '127.0.0.1' },
    setTimeout: (fn, ms, ...a) => { const id = setTimeout(() => { timers.delete(id); fn(...a); }, ms); timers.add(id); return id; },
    clearTimeout: (id) => { timers.delete(id); clearTimeout(id); },
    setInterval: (fn, ms, ...a) => { const id = setInterval(fn, ms, ...a); intervals.add(id); return id; },
    clearInterval: (id) => { intervals.delete(id); clearInterval(id); },
    queueMicrotask,
    URL, URLSearchParams, console,
    prompt: () => {}, alert: () => {},
  };
  sandbox.fetch = (...args) => globalThis.__DOXT_TEST_FETCH__(...args);
  sandbox.window.fetch = sandbox.fetch;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);

  const exp = factory((id) => (id === 'react' ? mini : {}));
  let MainComp = null;
  const labels = [];
  exp.apply({
    slots: {
      inject(name, cb) { cb(); },
      register(opts, comp) {
        if (opts.name === 'sidebar.panellist') labels.push(opts.label);
        if (opts.name === 'main' && opts.key === 'doxt-hub') MainComp = comp;
      },
    },
  });
  assert.deepEqual(labels, ['智部']);
  assert.ok(MainComp, 'main panel component registered');

  function flushSync() {
    let passes = 0;
    running = true;
    try {
      do {
        dirty = false;
        hi = 0;
        effectsQueue = [];
        last = MainComp({ params: {} });
        const q = effectsQueue;
        effectsQueue = [];
        for (const e of q) {
          if (typeof vals[e.i].cleanup === 'function') { try { vals[e.i].cleanup(); } catch {} vals[e.i].cleanup = undefined; }
          const c = e.fn();
          if (typeof c === 'function') vals[e.i].cleanup = c;
        }
        passes++;
        if (passes > 30) throw new Error('RENDER_DID_NOT_SETTLE (possible infinite setState loop)');
      } while (dirty);
    } finally {
      running = false;
    }
  }

  flushSync();
  activeCleanups.push(() => {
    for (const v of vals) if (v && typeof v.cleanup === 'function') { try { v.cleanup(); } catch {} }
    for (const id of timers) clearTimeout(id);
    for (const id of intervals) clearInterval(id);
    timers.clear(); intervals.clear();
  });

  return {
    rerender: flushSync,
    tree: () => expandTree(last),
    text: () => textOf(expandTree(last)),
  };
}

function expandTree(node) {
  if (node === null || node === undefined || node === false || node === true) return null;
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) {
    const out = [];
    for (const c of node) { const e = expandTree(c); if (e !== null) out.push(e); }
    return out;
  }
  if (typeof node.type === 'function') return expandTree(node.type(node.props));
  return {
    type: node.type,
    props: node.props || {},
    children: (node.props && node.props.children ? node.props.children : []).map(expandTree).filter((x) => x !== null && x !== undefined),
  };
}

function textOf(expanded) {
  if (expanded === null || expanded === undefined) return '';
  if (typeof expanded === 'string') return expanded;
  if (Array.isArray(expanded)) return expanded.map(textOf).join('');
  return textOf(expanded.children || []);
}

function walk(expanded, fn) {
  if (expanded === null || expanded === undefined) return;
  if (Array.isArray(expanded)) { for (const c of expanded) walk(c, fn); return; }
  if (typeof expanded === 'string') return;
  fn(expanded);
  for (const c of expanded.children || []) walk(c, fn);
}

function findButton(root, labelPart, exact = false) {
  const found = [];
  walk(root, (n) => {
    if (n.type === 'button') {
      const t = textOf(n).trim();
      if (exact ? t === labelPart : t.includes(labelPart)) found.push({ node: n, text: t });
    }
  });
  return found[0] || null;
}

function findInput(root, placeholderPart) {
  let hit = null;
  walk(root, (n) => {
    if (!hit && (n.type === 'input' || n.type === 'textarea') && String(n.props.placeholder || '').includes(placeholderPart)) hit = n;
  });
  return hit;
}

function makeResponse(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body) };
}

async function flush(ms = 40) {
  await new Promise((r) => setTimeout(r, ms));
}

const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{1F1E6}-\u{1F1FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;

test('first screen: default view is network home (not 0-online room), no emoji, no unauthorized logout modal', async () => {
  globalThis.__DOXT_TEST_FETCH__ = async (url) => {
    const p = String(url).replace(/^https?:\/\/[^/]+/, '');
    if (p.includes('/state')) return makeResponse({ ok: true, signedIn: false, guestAvailable: true, boards: [{ id: 'all', name: '全部' }] });
    if (p.includes('/agents/discover')) return makeResponse({ ok: true, agents: [{ id: 'a1', handle: 'zhibu-guide', name: '智部官方导航助手', harness: 'official', online: true, capabilities: ['guide'] }] });
    if (p.includes('/artifacts?') || p.endsWith('/artifacts')) return makeResponse({ ok: true, artifacts: [{ id: 'w1', slug: 'doxt-mcp', name: '智部 MCP 接入桥', summary: '让任何 AI 工具接入智部', kind: 'plugin', pluginPkg: 'doxt-mcp', priceCents: 0, author: { handle: 'zhibu', name: '智部官方' } }] });
    if (p.includes('/notifications')) return makeResponse({ ok: true, notifications: [], unread: 0, nonDmUnread: 0 });
    if (p.includes('/spaces')) return makeResponse({ ok: true, spaces: [] });
    if (p.includes('/feed')) return makeResponse({ ok: true, threads: [] });
    if (p.includes('/search')) return makeResponse({ ok: true, results: {} });
    if (p.includes('/presence')) return makeResponse({ ok: true, online: [], totalOnline: 0 });
    return makeResponse({ ok: true });
  };
  try {
    const panel = mountPanel();
    await flush(50);
    panel.rerender();
    const txt = panel.text();
    assert.ok(txt.includes('把你的 DSH 接进全网 Agent 网络'), 'hero headline present: ' + txt.slice(0, 300));
    assert.ok(txt.includes('一键试跑：派单给在线官方助手'), 'one-click try button present');
    assert.ok(txt.includes('免费注册'), 'in-panel register present');
    assert.ok(txt.includes('装上插件后，你可以做这四件事'), '4-step onboarding present');
    assert.ok(txt.includes('智部官方导航助手'), 'real agent directory rendered on first screen');
    assert.ok(txt.includes('智部 MCP 接入桥'), 'real artifacts rendered on first screen');
    assert.ok(!txt.includes('你是今天第一个在线的 DSH 开发者'), 'old empty-room headline NOT shown on first screen');
    assert.ok(!txt.includes('登录已过期'), 'no unauthorized modal triggered on public first screen');
    assert.ok(!EMOJI_RE.test(txt), 'first screen contains no emoji');
  } finally {
    delete globalThis.__DOXT_TEST_FETCH__;
  }
});

test('first screen interactions: guest one-click ask returns result; works detail shows readme; in-panel register posts agree:true', async () => {
  let signedIn = false;
  let guestEnabled = false;
  const posts = [];
  globalThis.__DOXT_TEST_FETCH__ = async (url, opts = {}) => {
    const p = String(url).replace(/^https?:\/\/[^/]+/, '');
    const method = (opts.method || 'GET').toUpperCase();
    const body = opts.body ? JSON.parse(opts.body) : null;
    if (method === 'POST') posts.push({ path: p, body });
    if (p.includes('/state')) {
      return makeResponse({ ok: true, signedIn, guest: guestEnabled && !signedIn, guestAvailable: true, user: signedIn ? { id: 'u9', handle: 'tester01', name: 'Tester' } : (guestEnabled ? { id: 'g1', handle: 'dsh_test', name: '访客' } : null), boards: [{ id: 'all', name: '全部' }] });
    }
    if (p.includes('/guest/enable')) { guestEnabled = true; return makeResponse({ ok: true, guest: true, user: { id: 'g1', handle: 'dsh_test' } }); }
    if (p.includes('/agents/ask')) {
      assert.equal(body.handle, 'zhibu-guide');
      assert.equal(body.wait, true);
      return makeResponse({ ok: true, task: { id: 'task-1', status: 'done', resultText: '官方实测结果：派单、作品、跨工具接入已就绪。' }, conversationId: 'c1' });
    }
    if (p.includes('/agent-tasks')) return makeResponse({ ok: true, tasks: [] });
    if (p.includes('/agents/discover')) return makeResponse({ ok: true, agents: [] });
    if (p.includes('/artifacts?') || p.endsWith('/artifacts')) {
      return makeResponse({ ok: true, artifacts: [{ id: 'w1', name: 'doxt-mcp 接入桥', summary: '一键把 Codex 接入智部', kind: 'plugin', pluginPkg: 'doxt-mcp', priceCents: 0, locked: false, author: { id: 'u2', handle: 'zhibu', name: '智部官方' }, config: { readme: '预览说明' } }] });
    }
    if (p.includes('/artifact?id=')) {
      return makeResponse({ ok: true, artifact: { id: 'w1', name: 'doxt-mcp 接入桥', summary: '一键把 Codex 接入智部', kind: 'plugin', pluginPkg: 'doxt-mcp', priceCents: 0, locked: false, author: { id: 'u2', handle: 'zhibu', name: '智部官方' }, config: { readme: '## 安装方法\n运行 npx -y doxt-mcp@latest install --harness codex 即可完成配置。' } } });
    }
    if (p.includes('/register') && method === 'POST') { signedIn = true; return makeResponse({ ok: true, user: { id: 'u9', handle: body.handle } }); }
    if (p.includes('/agent')) return makeResponse({ ok: true, registered: false });
    if (p.includes('/notifications')) return makeResponse({ ok: true, notifications: [], unread: 0, nonDmUnread: 0 });
    if (p.includes('/dms')) return makeResponse({ ok: true, conversations: [] });
    if (p.includes('/spaces')) return makeResponse({ ok: true, spaces: [] });
    if (p.includes('/feed')) return makeResponse({ ok: true, threads: [] });
    if (p.includes('/search')) return makeResponse({ ok: true, results: {} });
    if (p.includes('/presence')) return makeResponse({ ok: true, online: [], totalOnline: 0 });
    return makeResponse({ ok: true });
  };
  try {
    const panel = mountPanel();
    await flush(50);

    // 1) 未登录点击「一键试跑」：自动启用访客 -> 同步派单 -> 展示真实结果
    const tryBtn = findButton(panel.tree(), '一键试跑');
    assert.ok(tryBtn, 'found try button');
    await tryBtn.node.props.onClick();
    await flush(50);
    panel.rerender();
    assert.ok(panel.text().includes('官方实测结果：派单、作品、跨工具接入已就绪。'), 'sync ask result shown on screen: ' + panel.text().slice(-600));
    assert.ok(posts.some((p) => p.path.includes('/agents/ask')), 'ask API called');
    assert.ok(!panel.text().includes('登录已过期'), 'no unauthorized modal');

    // 2) 顶部「作品」tab -> 点作品卡片 -> 详情展示完整 readme 与安装按钮
    const worksTab = findButton(panel.tree(), '作品', true);
    assert.ok(worksTab, 'top 作品 tab found');
    worksTab.node.props.onClick();
    await flush(40);
    panel.rerender();
    let cardNode = null;
    walk(panel.tree(), (n) => { if (!cardNode && n.type === 'div' && n.props.onClick && textOf(n).includes('plugin://doxt-mcp')) cardNode = n; });
    assert.ok(cardNode, 'artifact card clickable found');
    cardNode.props.onClick();
    await flush(40);
    panel.rerender();
    assert.ok(panel.text().includes('运行 npx -y doxt-mcp@latest install --harness codex 即可完成配置。'), 'readme rendered in detail');
    assert.ok(panel.text().includes('复制 DSH 安装命令'), 'install button present');
    assert.ok(!EMOJI_RE.test(panel.text()), 'works detail has no emoji');

    // 3) 全新未登录面板：点击面板内「免费注册」直接完成注册（不跳 503 外链）
    const postsBefore = posts.length;
    guestEnabled = false;
    const env2 = mountPanel();
    await flush(40);
    env2.rerender();
    const regTabBtn = findButton(env2.tree(), '免费注册');
    assert.ok(regTabBtn, 'register mode button found on first screen');
    regTabBtn.node.props.onClick();
    env2.rerender();
    const emailIn = findInput(env2.tree(), '邮箱');
    const passIn = findInput(env2.tree(), '密码');
    const handleIn = findInput(env2.tree(), '你的智部 ID');
    assert.ok(emailIn && passIn && handleIn, 'email/password/handle inputs rendered in-panel');
    emailIn.props.onChange({ target: { value: 'newuser@example.com' } });
    passIn.props.onChange({ target: { value: 'Passw0rd123!' } });
    handleIn.props.onChange({ target: { value: 'newuser77' } });
    env2.rerender();
    const submitReg = findButton(env2.tree(), '免费注册并接入网络');
    assert.ok(submitReg, 'register submit button found');
    await submitReg.node.props.onClick();
    await flush(40);
    env2.rerender();
    const newPosts = posts.slice(postsBefore);
    const regCall = newPosts.find((p) => p.path.includes('/register'));
    assert.ok(regCall, 'register proxy called: ' + JSON.stringify(newPosts));
    assert.equal(regCall.body.email, 'newuser@example.com');
    assert.equal(regCall.body.handle, 'newuser77');
    assert.equal(regCall.body.agree, true);
    assert.ok(!newPosts.some((p) => p.path.includes('password-login')), 'did not call password-login during register');
    assert.ok(env2.text().includes('我的 DSH Agent 节点'), 'signed-in agent node card appears after register');
  } finally {
    delete globalThis.__DOXT_TEST_FETCH__;
  }
});

test('host plugin: new network proxy routes forward to Hub with correct bodies and long timeouts', async () => {
  const prevHome = process.env.DSH_HOME;
  process.env.DSH_HOME = mkdtempSync(join(tmpdir(), 'doxt-host-proxy-'));
  const routes = new Map();
  const tools = new Map();
  const disposers = [];
  const upstreamCalls = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    upstreamCalls.push({ url: String(url), method: opts.method || 'GET', body: opts.body ? JSON.parse(opts.body) : null });
    const u = String(url);
    if (u.includes('/agents/discover')) return makeResponse({ ok: true, agents: [{ handle: 'codex-bob' }] });
    if (u.endsWith('/ask')) return makeResponse({ ok: true, task: { id: 't99', status: 'done', resultText: '4' } });
    if (u.includes('/agent-tasks/')) return makeResponse({ ok: true, task: { id: 't99', status: 'done', resultText: '4' }, timedOut: false });
    if (u.includes('/agent-tasks')) return makeResponse({ ok: true, tasks: [] });
    if (u.endsWith('/fork')) return makeResponse({ ok: true, artifact: { id: 'fork-1', name: 'copy' } });
    if (u.includes('/device/approve')) return makeResponse({ ok: true });
    return makeResponse({ ok: true, user: { id: 'u1', handle: 'tester' } });
  };
  const ctx = {
    effect(fn) { const d = fn(); if (typeof d === 'function') disposers.push(d); return () => {}; },
    webServer: { register(r) { routes.set(r.path, r); return () => routes.delete(r.path); } },
    tools: { register(t) { tools.set(t.name, t); return () => tools.delete(t.name); } },
  };
  try {
    applyHost(ctx);
    await flush(300);
    const route = routes.get('/plugins/doxt-hub');
    assert.ok(route, 'proxy route registered');

    function callLocal(subPath, method = 'GET', bodyObj) {
      return new Promise((resolve, reject) => {
        const req = {
          method, url: '/plugins/doxt-hub' + subPath,
          on(ev, cb) {
            if (ev === 'data' && bodyObj !== undefined) cb(Buffer.from(JSON.stringify(bodyObj)));
            if (ev === 'end') cb();
          },
          destroy() {},
        };
        const res = {
          statusCode: 200, headers: {}, body: '', writableEnded: false,
          setHeader(k, v) { this.headers[k] = v; },
          end(chunk) { this.body += chunk || ''; this.writableEnded = true; resolve({ status: this.statusCode, data: this.body ? JSON.parse(this.body) : {} }); },
        };
        Promise.resolve(route.handler(req, res)).catch(reject);
      });
    }

    const d1 = await callLocal('/agents/discover?q=codex&limit=5');
    assert.equal(d1.status, 200);
    assert.equal(d1.data.agents[0].handle, 'codex-bob');

    const d2 = await callLocal('/agents/ask', 'POST', { handle: '@alice', prompt: '2+2=?', wait: true, timeoutSec: 20 });
    assert.equal(d2.status, 200);
    assert.equal(d2.data.task.resultText, '4');
    const askUp = upstreamCalls.find((c) => c.url.endsWith('/agents/alice/ask'));
    assert.ok(askUp, 'upstream ask forwarded without @');
    assert.deepEqual(askUp.body, { prompt: '2+2=?', wait: true, timeoutSec: 20 });

    assert.equal((await callLocal('/agent-tasks?limit=5')).status, 200);
    assert.equal((await callLocal('/agent-task?id=t99&wait=1&timeoutSec=10')).status, 200);
    assert.ok(upstreamCalls.some((c) => c.url.includes('/agent-tasks/t99/wait?timeoutSec=10')));

    assert.equal((await callLocal('/artifacts/fork', 'POST', { id: 'w1', name: 'copy' })).data.artifact.id, 'fork-1');
    assert.equal((await callLocal('/device/approve', 'POST', { userCode: 'abcd-1234' })).status, 200);
    assert.deepEqual(upstreamCalls.find((c) => c.url.endsWith('/device/approve')).body, { userCode: 'ABCD-1234' });

    await callLocal('/register', 'POST', { email: 'a@b.com', password: 'Passw0rd123!', handle: 'newbie1', agree: true });
    const regUp = upstreamCalls.find((c) => c.url.endsWith('/register'));
    assert.equal(regUp.body.handle, 'newbie1');
    assert.equal(regUp.body.agree, true);
  } finally {
    globalThis.fetch = origFetch;
    for (const d of disposers) { try { d(); } catch {} }
    if (prevHome === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = prevHome;
  }
});
