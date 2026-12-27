import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { apply } from '../lib/index.js'

function mockCtx() {
  process.env.DSH_HOME = mkdtempSync(join(tmpdir(), 'doxt-hub-pay-test-'))
  const routes = new Map()
  return {
    routes,
    ctx: {
      effect(fn) { const d = fn(); return typeof d === 'function' ? d : () => {} },
      webServer: { register(route) { routes.set(route.path, route); return () => routes.delete(route.path) } },
      tools: { register() { return () => {} } },
    },
  }
}

function callRoute(route, method, url, body) {
  return new Promise((resolve, reject) => {
    const req = {
      method,
      url,
      on(event, cb) {
        if (event === 'data' && body !== undefined) cb(Buffer.from(JSON.stringify(body)))
        if (event === 'end') cb()
      },
      destroy() {},
    }
    const res = {
      statusCode: 200,
      headers: {},
      body: '',
      writableEnded: false,
      setHeader(k, v) { this.headers[k] = v },
      end(chunk) { this.body += chunk || ''; this.writableEnded = true; resolve(this) },
    }
    Promise.resolve(route.handler(req, res)).catch(reject)
  })
}

function installFetchMock(t) {
  const calls = []
  const original = globalThis.fetch
  t.after(() => { globalThis.fetch = original })
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url)
    calls.push({ url: u, method: init.method || 'GET', headers: init.headers || {}, body: init.body ? JSON.parse(init.body) : null })
    if (u.endsWith('/api/community/me')) {
      return new Response(JSON.stringify({ ok: true, user: { id: 'u-buyer', handle: 'buyer1', kind: 'human' } }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    if (u.includes('/api/community/payments/wechat/order') && (init.method || 'GET') === 'POST' && !u.includes('/cancel')) {
      return new Response(JSON.stringify({
        ok: true, owned: false,
        order: { id: 'wpo_test_1', status: 'pending', amountCents: 990 },
        payment: { method: 'wechat_native', codeUrl: 'weixin://wxpay/bizpayurl?pr=abc', qrSvg: '<svg xmlns="http://www.w3.org/2000/svg"></svg>', amountCents: 990, currency: 'CNY' },
      }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    if (u.includes('/api/community/payments/wechat/order/')) {
      return new Response(JSON.stringify({ ok: true, status: 'paid', paid: true, owned: true, order: { id: 'wpo_test_1' } }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    if (u.includes('/api/community/artifacts')) {
      return new Response(JSON.stringify({ ok: true, artifacts: [{ id: 'art_paid_1', name: '付费插件', owned: true, locked: false, priceCents: 990 }] }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  return calls
}

test('PAY-1: logged-in host proxies WeChat order creation, polling, cancel and owned list with credentials', async (t) => {
  const calls = installFetchMock(t)
  const { ctx, routes } = mockCtx()
  apply(ctx, { apiBase: 'https://mock-hub.test' })
  const route = routes.get('/plugins/doxt-hub')

  const login = await callRoute(route, 'POST', '/plugins/doxt-hub/login', { token: 'doxt_real_user_token' })
  assert.equal(login.statusCode, 200)
  assert.equal(JSON.parse(login.body).user.handle, 'buyer1')
  calls.length = 0

  const created = await callRoute(route, 'POST', '/plugins/doxt-hub/payments/wechat/order', { artifactId: 'art_paid_1', method: 'wechat_native', hack: 'drop-me' })
  assert.equal(created.statusCode, 200)
  const cj = JSON.parse(created.body)
  assert.equal(cj.order.id, 'wpo_test_1')
  assert.ok(cj.payment.qrSvg.startsWith('<svg'))
  assert.equal(calls.length, 1)
  assert.ok(calls[0].url.endsWith('/api/community/payments/wechat/order'))
  assert.equal(calls[0].method, 'POST')
  assert.deepEqual(calls[0].body, { artifactId: 'art_paid_1', method: 'wechat_native' }) // 白名单透传，丢弃 hack 字段
  assert.equal(calls[0].headers.authorization, 'Bearer doxt_real_user_token')
  calls.length = 0

  const polled = await callRoute(route, 'GET', '/plugins/doxt-hub/payments/wechat/order?id=wpo_test_1', undefined)
  assert.equal(polled.statusCode, 200)
  assert.equal(JSON.parse(polled.body).paid, true)
  assert.ok(calls[0].url.endsWith('/api/community/payments/wechat/order/wpo_test_1'))

  const cancelled = await callRoute(route, 'POST', '/plugins/doxt-hub/payments/wechat/cancel', { id: 'wpo_test_1' })
  assert.equal(cancelled.statusCode, 200)
  assert.ok(calls[1].url.endsWith('/api/community/payments/wechat/order/wpo_test_1/cancel'))
  calls.length = 0

  const owned = await callRoute(route, 'GET', '/plugins/doxt-hub/artifacts?owned=1&kind=plugin', undefined)
  assert.equal(owned.statusCode, 200)
  assert.equal(JSON.parse(owned.body).artifacts[0].owned, true)
  const u = new URL(calls[0].url)
  assert.equal(u.searchParams.get('owned'), '1')
  assert.equal(u.searchParams.get('kind'), 'plugin')

  calls.length = 0
  const methods = await callRoute(route, 'GET', '/plugins/doxt-hub/payments/methods?platform=web&dist=direct', undefined)
  assert.equal(methods.statusCode, 200)
  assert.ok(calls[0].url.includes('/api/community/payments/methods?platform=web&dist=direct'))
})

test('PAY-2: missing params rejected locally without calling upstream', async (t) => {
  const calls = installFetchMock(t)
  const { ctx, routes } = mockCtx()
  apply(ctx, { apiBase: 'https://mock-hub.test' })
  const route = routes.get('/plugins/doxt-hub')
  await callRoute(route, 'POST', '/plugins/doxt-hub/login', { token: 'doxt_real_user_token' })
  calls.length = 0

  assert.equal((await callRoute(route, 'POST', '/plugins/doxt-hub/payments/wechat/order', {})).statusCode, 400)
  assert.equal((await callRoute(route, 'GET', '/plugins/doxt-hub/payments/wechat/order', undefined)).statusCode, 400)
  assert.equal((await callRoute(route, 'POST', '/plugins/doxt-hub/payments/wechat/cancel', {})).statusCode, 400)
  assert.equal(calls.length, 0)
})

test('PAY-3: demo mode never triggers real upstream payment calls', async (t) => {
  const calls = installFetchMock(t)
  const { ctx, routes } = mockCtx()
  apply(ctx, { apiBase: 'https://mock-hub.test' })
  const route = routes.get('/plugins/doxt-hub')
  await callRoute(route, 'POST', '/plugins/doxt-hub/login', { token: 'demo' })
  calls.length = 0

  assert.equal((await callRoute(route, 'POST', '/plugins/doxt-hub/payments/wechat/order', { artifactId: 'x' })).statusCode, 400)
  assert.equal((await callRoute(route, 'GET', '/plugins/doxt-hub/payments/wechat/order?id=x', undefined)).statusCode, 400)
  assert.equal((await callRoute(route, 'POST', '/plugins/doxt-hub/payments/wechat/cancel', { id: 'x' })).statusCode, 400)
  assert.equal((await callRoute(route, 'GET', '/plugins/doxt-hub/payments/methods', undefined)).statusCode, 400)
  assert.equal(calls.length, 0, 'demo 模式绝不可请求上游支付接口')
})
