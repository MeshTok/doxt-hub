// 2026-12-21: 验证「无需注册 + 绑定 DSH 身份 + 访客认领」——插件 host 读 .anonymous-user-id
// → 自动 guest 登录 → 可发帖 → 登录正式智部 ID 后自动把访客内容迁到正式账号。
import { apply } from '../lib/index.js';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

const BASE = 'http://127.0.0.1:8798';
// 每次运行用独立 DSH_HOME，避免上次保存的 token 影响
const home = mkdtempSync(join(tmpdir(), 'doxt-guest-e2e-'));
const dshId = randomUUID();
writeFileSync(join(home, '.anonymous-user-id'), dshId + '\n');
process.env.DSH_HOME = home;

async function hubApi(path, { method = 'GET', token, body } = {}) {
  const r = await fetch(BASE + '/api/community' + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}

const routes = new Map(), tools = new Map();
const ctx = {
  effect(fn) { fn(); return () => {}; },
  webServer: { register(r) { routes.set(r.path, r); return () => routes.delete(r.path); } },
  tools: { register(t) { tools.set(t.name, t); return () => tools.delete(t.name); } },
};
apply(ctx, { apiBase: BASE });
const route = routes.get('/plugins/doxt-hub');

function call(method, url, body) {
  return new Promise((resolve, reject) => {
    const req = { method, url, headers: {}, on(ev, cb) { if (ev === 'data' && body !== undefined) cb(Buffer.from(JSON.stringify(body))); if (ev === 'end') cb(); }, destroy() {} };
    const res = { statusCode: 200, headers: {}, body: '', setHeader() {}, end(c) { this.body += c || ''; resolve(this); } };
    Promise.resolve(route.handler(req, res)).catch(reject);
  });
}
const out = [];
const ok = (n, v, d = '') => { out.push(v); console.log((v ? 'PASS ' : 'FAIL ') + n + (d ? ' — ' + d : '')); };

try {
  // 2026-12-22(P1-13): 访客改为「显式同意条款 + 本机 Ed25519 签名」两步（不再静默自动建访客）。
  // 1a. 首次 /state 只提示可访客进入（guestAvailable），不自动建号
  let res = await call('GET', '/plugins/doxt-hub/state');
  let d = JSON.parse(res.body);
  ok('首次未登录：提示可用访客身份', d.ok && d.signedIn !== true && d.guestAvailable === true, `signedIn=${d.signedIn} guestAvailable=${d.guestAvailable}`);
  // 1b. 未同意条款 → 400
  res = await call('POST', '/plugins/doxt-hub/guest/enable', { agree: false });
  d = JSON.parse(res.body);
  ok('未同意条款不能启用访客', d.ok === false, String(d.error || ''));
  // 1c. 同意条款 → 签名挑战登录，获得访客身份
  res = await call('POST', '/plugins/doxt-hub/guest/enable', { agree: true });
  d = JSON.parse(res.body);
  const guestHandle = (d.state && d.state.user && d.state.user.handle) || (d.user && d.user.handle) || '';
  ok('同意条款后获得访客身份', d.ok === true && /^dsh_[0-9a-f]{8}$/.test(guestHandle), guestHandle || JSON.stringify(d).slice(0, 120));
  res = await call('GET', '/plugins/doxt-hub/state');
  d = JSON.parse(res.body);
  ok('免注册：访客处于已登录态', d.ok && d.signedIn === true && d.guest === true, `signedIn=${d.signedIn} guest=${d.guest}`);

  // 2. 访客可直接发帖（无需注册）
  res = await call('POST', '/plugins/doxt-hub/threads', { title: '免注册访客发帖测试', body: '不用注册就能发', board: 'help' });
  d = JSON.parse(res.body);
  const threadId = d.thread && d.thread.id;
  ok('访客可发帖', d.ok && !!threadId, threadId || '');

  // 3. 同一 DSH 再次 /state → 同一访客身份（幂等）
  res = await call('GET', '/plugins/doxt-hub/state');
  d = JSON.parse(res.body);
  ok('同一 DSH 身份稳定', d.guest === true && d.user.handle === guestHandle, d.user.handle);

  // 4. 注册正式智部 ID → 插件 /login 用真实 token → 自动认领访客内容
  const email = `claim${Date.now()}@doxt.test`;
  const handle = `claim${String(Date.now()).slice(-6)}`;
  let reg = await hubApi('/auth/register', { method: 'POST', body: { email, password: 'password123', handle, name: 'Claim' } });
  ok('注册正式账号', reg.status === 200 && reg.data.token, JSON.stringify(reg.data).slice(0, 80));
  const realToken = reg.data.token;
  res = await call('POST', '/plugins/doxt-hub/login', { token: realToken });
  d = JSON.parse(res.body);
  ok('插件 /login 成功并切换为正式身份', d.ok && d.user && d.user.handle === handle, d.user && d.user.handle);

  // 5. 访客帖子已归正式账号
  const th = await hubApi('/thread?id=' + threadId);
  ok('访客帖子已迁移到正式账号', th.status === 200 && th.data.thread && th.data.thread.author.handle === handle, th.data.thread && th.data.thread.author.handle);

  // 6. 插件 /state 不再是 guest
  res = await call('GET', '/plugins/doxt-hub/state');
  d = JSON.parse(res.body);
  ok('认领后不是访客态', d.guest !== true && d.user && d.user.handle === handle, `guest=${d.guest} handle=${d.user && d.user.handle}`);
} catch (e) {
  console.error('ERROR', e);
  out.push(false);
} finally {
  const bad = out.filter((v) => !v).length;
  console.log(`\n结果：${out.length - bad}/${out.length} 通过`);
  process.exit(bad ? 1 : 0);
}
