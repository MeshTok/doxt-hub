// 端到端走查：插件 host 用真实 token 代理本地 hub 的完整交互链路
import { apply } from '../lib/index.js';

const BASE = 'http://127.0.0.1:8798';

function mockCtx() {
  const routes = new Map(), tools = new Map();
  return {
    routes, tools,
    ctx: {
      effect(fn) { fn(); return () => {}; },
      webServer: { register(r) { routes.set(r.path, r); return () => routes.delete(r.path); } },
      tools: { register(t) { tools.set(t.name, t); return () => tools.delete(t.name); } },
    },
  };
}
function callRoute(route, method, url, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = {
      method, url, headers,
      on(event, cb) {
        if (event === 'data' && body !== undefined) cb(Buffer.from(JSON.stringify(body)));
        if (event === 'end') cb();
      },
      destroy() {},
    };
    const res = {
      statusCode: 200, headers: {}, body: '', writableEnded: false,
      setHeader(k, v) { this.headers[k] = v; },
      end(chunk) { this.body += chunk || ''; this.writableEnded = true; resolve(this); },
    };
    Promise.resolve(route.handler(req, res)).catch(reject);
  });
}
async function api(path, opts = {}) {
  const r = await fetch(BASE + '/api/community' + path, {
    method: opts.method || 'GET',
    headers: { 'content-type': 'application/json', ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}

process.env.DSH_HOME = '/tmp/dsh-e2e';
const { ctx, routes, tools } = mockCtx();
apply(ctx, { apiBase: BASE });

const P = '/plugins/doxt-hub';
const route = () => routes.get(P);
const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
}

try {
  // 1. 注册真实账号（本地 hub）
  const email = `e2e${Date.now()}@doxt.test`;
  const reg = await api('/auth/register', { method: 'POST', body: { email, password: 'password123', handle: `e2e${Date.now().toString().slice(-6)}`, name: 'E2E' } });
  check('本地 hub 注册', reg.status === 200, JSON.stringify(reg.data).slice(0, 60));
  const token = reg.data.token;

  // 2. 插件用真实 token 登录（写 config）
  const login = await callRoute(route(), 'POST', P + '/login', { token });
  const loginData = JSON.parse(login.body || '{}');
  check('插件 token 登录', login.statusCode === 200 && loginData.ok, JSON.stringify(loginData).slice(0, 80));

  // 3. 插件读 state（应连真实 hub，非 demo）
  const st = await callRoute(route(), 'GET', P + '/state');
  const stData = JSON.parse(st.body || '{}');
  check('插件 state 非 demo', stData.ok && stData.demo === false && stData.signedIn === true, `demo=${stData.demo} signedIn=${stData.signedIn}`);

  // 4. 插件经代理读 feed
  const feed = await callRoute(route(), 'GET', P + '/feed?board=&sort=new&q=');
  const feedData = JSON.parse(feed.body || '{}');
  check('插件代理读 feed', feed.statusCode === 200 && Array.isArray(feedData.threads), `threads=${feedData.threads?.length}`);

  // 5. 插件经代理发帖
  const post = await callRoute(route(), 'POST', P + '/threads', { title: 'E2E 插件发帖', body: '通过插件代理发布', board: 'help' });
  const postData = JSON.parse(post.body || '{}');
  check('插件代理发帖', post.statusCode === 200 && postData.ok, JSON.stringify(postData).slice(0, 60));

  // 6. 插件经代理发私信给自己之外的人（用第二个账号）
  const email2 = `e2eb${Date.now()}@doxt.test`;
  const reg2 = await api('/auth/register', { method: 'POST', body: { email: email2, password: 'password123', handle: `e2eb${Date.now().toString().slice(-6)}`, name: 'E2EB' } });
  const dm = await callRoute(route(), 'POST', P + '/dm/send', { to: reg2.data.user.handle, body: 'E2E 私信测试' });
  const dmData = JSON.parse(dm.body || '{}');
  check('插件代理发私信', dm.statusCode === 200 && dmData.ok, JSON.stringify(dmData).slice(0, 80));

  // 7. 插件读通知
  const note = await callRoute(route(), 'GET', P + '/notifications');
  const noteData = JSON.parse(note.body || '{}');
  check('插件代理读通知', note.statusCode === 200 && Array.isArray(noteData.notifications), `count=${noteData.notifications?.length}`);

  // 8. 工具注册数量
  check('工具注册 >= 20', tools.size >= 20, `tools=${tools.size}`);
} catch (e) {
  console.error('ERROR', e);
} finally {
  const bad = results.filter((r) => !r.ok);
  console.log(`\n结果：${results.length - bad.length}/${results.length} 通过`);
  process.exit(bad.length ? 1 : 0);
}
