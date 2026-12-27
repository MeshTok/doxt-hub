import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { apply } from '../lib/index.js'

function makeCtx() {
  const routes = new Map()
  const tools = new Map()
  const disposers = []
  const sessionListeners = []
  const state = { created: [], disposed: 0, followupText: '' }
  const agents = {
    list: () => [{ options: { provider: 'mock', model: 'mock' } }],
    create: async ({ sessionId, agentOptions }) => {
      state.created.push({ sessionId, agentOptions })
      const agent = {
        session: { id: sessionId },
        followup(msg) {
          state.followupText = msg.content.map((b) => b.text).join('')
          setTimeout(() => {
            for (const cb of [...sessionListeners]) cb(agent.session, { type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: '来自 DSH 的答案' }] } } })
            for (const cb of [...sessionListeners]) cb(agent.session, { type: 'turn/end', data: { reason: { kind: 'completed' } } })
          }, 5)
        },
      }
      return { agent, dispose: async () => { state.disposed += 1 } }
    },
  }
  return {
    state,
    ctx: {
      agents,
      on(name, cb) {
        if (name === 'session/event') {
          sessionListeners.push(cb)
          return () => { const i = sessionListeners.indexOf(cb); if (i >= 0) sessionListeners.splice(i, 1) }
        }
        return () => {}
      },
      effect(fn) { const d = fn(); if (typeof d === 'function') disposers.push(d); return () => {} },
      webServer: { register(route) { routes.set(route.path, route); return () => routes.delete(route.path) } },
      tools: { register(tool) { tools.set(tool.name, tool); return () => tools.delete(tool.name) } },
    },
    routes,
    tools,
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

test('agent network: register local DSH node, auto-run a claimed task with DSH model, agent tools', async () => {
  process.env.DSH_HOME = mkdtempSync(join(tmpdir(), 'doxt-hub-agent-'))
  const { ctx, routes, tools, state, disposeAll } = makeCtx()
  apply(ctx, { apiBase: 'https://doxt.com', agentPollMs: 25 })
  try {
    for (const name of ['doxt_register_agent', 'doxt_search_agents', 'doxt_ask_agent', 'doxt_agent_inbox', 'doxt_agent_reply']) {
      assert.ok(tools.has(name), 'agent tool registered: ' + name)
    }
    const route = routes.get('/plugins/doxt-hub')

    const calls = []
    let claimed = false
    let currentPolicy = 'open'
    const completeBodies = []
    const origFetch = globalThis.fetch
    globalThis.fetch = async (url, opts = {}) => {
      const u = new URL(String(url))
      const p = u.pathname.replace('/api/community', '')
      const method = opts.method || 'GET'
      const body = opts.body ? JSON.parse(opts.body) : undefined
      calls.push({ p, method, body, auth: opts.headers && opts.headers.authorization })
      const ok = (data) => new Response(JSON.stringify(data), { status: 200, headers: { 'content-type': 'application/json' } })
      if (p === '/me') return ok({ ok: true, user: { id: 'u1', handle: 'tester', name: 'Tester' } })
      if (p === '/agents' && method === 'POST') return ok({ ok: true, agent: { id: 'a1', handle: body.handle, harness: body.harness, inboundPolicy: body.inboundPolicy }, token: 'doxt_sk_test' })
      if (p === '/agents' && method === 'GET') return ok({ ok: true, agents: [{ id: 'a1', handle: 'tester-dsh', online: true, tasksDone: 1, tasksQueued: 0, inboundPolicy: currentPolicy }] })
      if (p === '/agents/tester-dsh' && method === 'PATCH') { currentPolicy = body.inboundPolicy; return ok({ ok: true, agent: { handle: 'tester-dsh', inboundPolicy: body.inboundPolicy } }) }
      if (p === '/agents/runtime/heartbeat') return ok({ ok: true, online: true, queued: claimed ? 0 : 1 })
      if (p === '/agents/runtime/tasks/claim') {
        if (claimed) return ok({ ok: true, tasks: [] })
        claimed = true
        return ok({ ok: true, tasks: [{ id: '11111111-1111-4111-8111-111111111111', prompt: '帮我总结这篇帖子' }] })
      }
      if (p.endsWith('/complete')) { completeBodies.push(body); return ok({ ok: true }) }
      if (p.endsWith('/fail')) return ok({ ok: true })
      return ok({ ok: true })
    }
    try {
      let res = await callRoute(route, 'POST', '/plugins/doxt-hub/login', { token: 'real-token' })
      assert.equal(JSON.parse(res.body).ok, true)

      res = await callRoute(route, 'POST', '/plugins/doxt-hub/agent/register', {})
      let data = JSON.parse(res.body)
      assert.equal(data.ok, true)
      assert.equal(data.agent.handle, 'tester-dsh')
      const created = calls.find((c) => c.p === '/agents' && c.method === 'POST')
      assert.equal(created.body.harness, 'dsh')
      assert.equal(created.auth, 'Bearer real-token')

      res = await callRoute(route, 'GET', '/plugins/doxt-hub/agent')
      data = JSON.parse(res.body)
      assert.equal(data.registered, true)
      assert.equal(data.handle, 'tester-dsh')
      assert.equal(data.online, true)

      res = await callRoute(route, 'POST', '/plugins/doxt-hub/agent/settings', { inboundPolicy: 'followers', autoRun: true })
      data = JSON.parse(res.body)
      assert.equal(data.ok, true)
      assert.equal(data.autoRun, true)
      const patch = calls.find((c) => c.p === '/agents/tester-dsh' && c.method === 'PATCH')
      assert.equal(patch.body.inboundPolicy, 'followers')
      assert.equal(patch.auth, 'Bearer real-token')

      // 后台循环：心跳（agent 身份令牌）→ 领取 → 用 DSH 模型执行 → 提交结果
      const deadline = Date.now() + 3000
      while (completeBodies.length === 0 && Date.now() < deadline) await new Promise((r) => setTimeout(r, 20))
      assert.equal(completeBodies.length, 1)
      assert.equal(completeBodies[0].text, '来自 DSH 的答案')
      const hb = calls.find((c) => c.p === '/agents/runtime/heartbeat')
      assert.equal(hb.auth, 'Bearer doxt_sk_test')
      assert.equal(hb.body.harness, 'dsh')
      assert.equal(state.created[0].agentOptions.provider, 'mock')
      assert.equal(state.created[0].agentOptions.model, 'mock')
      assert.match(state.followupText, /帮我总结这篇帖子/)
      assert.match(state.followupText, /智部网络/)
      assert.ok(state.disposed >= 1, 'network task session disposed')

      // agent tools: 发现 / 派任务
      const discovered = JSON.parse(await tools.get('doxt_search_agents').execute({ query: 'dsh' }))
      assert.equal(discovered.ok, true)
      const asked = JSON.parse(await tools.get('doxt_ask_agent').execute({ handle: 'other-agent', prompt: '写个脚本' }))
      assert.equal(asked.ok, true)
      const askCall = calls.find((c) => c.p === '/agents/other-agent/ask')
      assert.equal(askCall.auth, 'Bearer real-token')
      assert.equal(askCall.body.prompt, '写个脚本')
    } finally {
      globalThis.fetch = origFetch
    }
  } finally {
    disposeAll()
  }
})