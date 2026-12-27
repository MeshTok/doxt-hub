import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { verify as cryptoVerify } from 'node:crypto'
import { apply } from '../lib/index.js'

function makeCtx() {
  const routes = new Map()
  const disposers = []
  return {
    ctx: {
      agents: { list: () => [], create: async () => { throw new Error('not needed') } },
      on() { return () => {} },
      effect(fn) { const d = fn(); if (typeof d === 'function') disposers.push(d); return () => {} },
      webServer: { register(route) { routes.set(route.path, route); return () => {} } },
      tools: { register() { return () => {} } },
    },
    routes,
    disposeAll() { for (const d of disposers.splice(0)) { try { d() } catch {} } },
  }
}

function callRoute(route, method, url, body) {
  return new Promise((resolve, reject) => {
    const req = {
      method,
      url,
      headers: {},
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

test('fresh environment without .anonymous-user-id: no silent id creation, explicit consent creates valid guest session and survives reload', async () => {
  const prevHome = process.env.DSH_HOME
  const home = mkdtempSync(join(tmpdir(), 'doxt-guest-fresh-'))
  process.env.DSH_HOME = home
  const origFetch = globalThis.fetch
  const anonFile = join(home, '.anonymous-user-id')
  const calls = []

  globalThis.fetch = async (url, opts = {}) => {
    const u = new URL(String(url))
    const p = u.pathname.replace('/api/community', '')
    const method = opts.method || 'GET'
    const body = opts.body ? JSON.parse(opts.body) : undefined
    calls.push({ p, method, body })
    const ok = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } })
    if (p === '/guest/challenge' && method === 'POST') {
      assert.match(body.dshId, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)
      assert.ok(body.publicKey)
      const nonce = 'nonce_' + Math.random().toString(36).slice(2, 30)
      return ok({ ok: true, nonce, message: `doxt-guest-v1:${body.dshId}:${nonce}` })
    }
    if (p === '/guest' && method === 'POST') {
      assert.equal(body.agree, true)
      const chMsg = calls.filter((c) => c.p === '/guest/challenge').slice(-1)[0].body
      const lastCh = calls.filter((c) => c.p === '/guest/challenge').length
      assert.ok(lastCh >= 1)
      assert.ok(body.signature)
      return ok({ ok: true, token: 'guest-token-1', guest: true, user: { id: 'g1', handle: 'dsh_testguest', name: 'DSH 访客 est' } })
    }
    if (p === '/boards') return ok({ ok: true, boards: [] })
    if (p === '/me') {
      const auth = (opts.headers && (opts.headers.authorization || opts.headers.Authorization)) || ''
      if (String(auth).includes('guest-token')) return ok({ ok: true, user: { id: 'g1', handle: 'dsh_testguest', name: 'DSH 访客 est' } })
      return ok({ ok: false, error: 'sign in required' }, 401)
    }
    return ok({ ok: true })
  }

  try {
    const { ctx, routes, disposeAll } = makeCtx()
    apply(ctx, { apiBase: 'https://doxt.com' })
    try {
      await new Promise((r) => setTimeout(r, 150))
      const route = routes.get('/plugins/doxt-hub')
      assert.ok(route)

      // 1) 未点击同意前：guestAvailable=true，但绝不静默生成 .anonymous-user-id 或调用 /guest 建号
      assert.equal(existsSync(anonFile), false)
      let res = await callRoute(route, 'GET', '/plugins/doxt-hub/state')
      let data = JSON.parse(res.body)
      assert.equal(data.guestAvailable, true)
      assert.equal(data.user, null)
      assert.equal(existsSync(anonFile), false, 'state query must not create anonymous id')
      assert.equal(calls.some((c) => c.p === '/guest'), false, 'must not call guest login before consent')

      // 2) 未同意条款（agree: false）→ 400，仍不生成文件
      res = await callRoute(route, 'POST', '/plugins/doxt-hub/guest/enable', { agree: false })
      assert.equal(res.statusCode, 400)
      assert.equal(existsSync(anonFile), false)

      // 3) 显式同意 agree: true → 当场生成合法匿名 ID 并完成 Ed25519 挑战登录
      res = await callRoute(route, 'POST', '/plugins/doxt-hub/guest/enable', { agree: true })
      data = JSON.parse(res.body)
      assert.equal(res.statusCode, 200, res.body)
      assert.equal(data.guest, true)
      assert.ok(existsSync(anonFile))
      const writtenId = readFileSync(anonFile, 'utf8').trim()
      assert.match(writtenId, /^[0-9a-f-]{36}$/i)
      assert.equal(data.user.handle, 'dsh_testguest')

      res = await callRoute(route, 'GET', '/plugins/doxt-hub/state')
      data = JSON.parse(res.body)
      assert.equal(data.guest, true)
      assert.equal(data.guestAvailable, false)
    } finally {
      disposeAll()
    }

    // 4) 模拟插件重载：已同意过的访客会话可在无 token 恢复时凭本机匿名 ID 自动登录回来
    const second = makeCtx()
    apply(second.ctx, { apiBase: 'https://doxt.com' })
    try {
      const route2 = second.routes.get('/plugins/doxt-hub')
      let restored = null
      for (let i = 0; i < 30; i++) {
        await new Promise((r) => setTimeout(r, 100))
        const res = await callRoute(route2, 'GET', '/plugins/doxt-hub/state')
        const d = JSON.parse(res.body)
        if (d.user && d.user.handle === 'dsh_testguest') { restored = d; break }
      }
      assert.ok(restored, 'guest session should restore automatically after reload for an already-consented device')
      assert.equal(restored.guest, true)
    } finally {
      second.disposeAll()
    }
  } finally {
    globalThis.fetch = origFetch
    if (prevHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevHome
  }
})