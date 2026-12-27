import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { apply } from '../lib/index.js'

function mockCtx() {
  // 每个测试独立 DSH_HOME,避免 demo token 串到下一个测试
  process.env.DSH_HOME = mkdtempSync(join(tmpdir(), 'doxt-hub-test-'))
  const routes = new Map()
  const tools = new Map()
  const disposers = []
  return {
    routes,
    tools,
    ctx: {
      effect(fn) {
        const d = fn()
        if (typeof d === 'function') disposers.push(d)
        return () => {}
      },
      webServer: {
        register(route) {
          routes.set(route.path, route)
          return () => routes.delete(route.path)
        },
      },
      tools: {
        register(tool) {
          tools.set(tool.name, tool)
          return () => tools.delete(tool.name)
        },
      },
    },
  }
}

function callRoute(route, method, url, body) {
  return new Promise((resolve, reject) => {
    const req = {
      method,
      url,
      on(event, cb) {
        if (event === 'data') {
          if (body !== undefined) cb(Buffer.from(JSON.stringify(body)))
        }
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

test('host plugin serves demo feed, thread, reply, dm', async () => {
  const { ctx, routes, tools } = mockCtx()
  apply(ctx, { apiBase: 'https://doxt.com' })
  const route = routes.get('/plugins/doxt-hub')
  // 2026-12-21:默认不再 demo,显式进入演示态
  await callRoute(route, 'POST', '/plugins/doxt-hub/login', { token: 'demo' })
  assert.ok(route, 'prefix route registered')
  assert.ok(tools.has('doxt_hub_search'))

  let res = await callRoute(route, 'GET', '/plugins/doxt-hub/state')
  let data = JSON.parse(res.body)
  assert.equal(data.ok, true)
  assert.equal(data.demo, true)
  assert.ok(data.boards.length >= 5)

  res = await callRoute(route, 'GET', '/plugins/doxt-hub/feed?board=help&sort=new')
  data = JSON.parse(res.body)
  assert.equal(data.ok, true)
  assert.equal(data.threads.length, 1)

  res = await callRoute(route, 'POST', '/plugins/doxt-hub/threads', { title: 'hello', body: 'world', board: 'help' })
  data = JSON.parse(res.body)
  assert.equal(data.ok, true)
  const id = data.thread.id

  res = await callRoute(route, 'POST', '/plugins/doxt-hub/replies', { threadId: id, body: 'first reply' })
  data = JSON.parse(res.body)
  assert.equal(data.ok, true)
  const replyId = data.reply.id

  res = await callRoute(route, 'POST', '/plugins/doxt-hub/accept', { threadId: id, replyId })
  data = JSON.parse(res.body)
  assert.equal(data.ok, true)

  res = await callRoute(route, 'GET', '/plugins/doxt-hub/thread?id=' + id)
  data = JSON.parse(res.body)
  assert.equal(data.replies.length, 1)
  assert.equal(data.thread.acceptedReplyId, replyId)
  res = await callRoute(route, 'POST', '/plugins/doxt-hub/react', { threadId: id, kind: 'like' })
  data = JSON.parse(res.body)
  assert.equal(data.ok, true)
  assert.equal(data.active, true)
  res = await callRoute(route, 'GET', '/plugins/doxt-hub/thread?id=' + id)
  data = JSON.parse(res.body)
  assert.equal(data.thread.liked, true)
  assert.equal(data.thread.likeCount, 1)

  res = await callRoute(route, 'GET', '/plugins/doxt-hub/notifications')
  data = JSON.parse(res.body)
  assert.ok(data.notifications.length >= 3)
  res = await callRoute(route, 'POST', '/plugins/doxt-hub/notifications/read', {})
  assert.equal(JSON.parse(res.body).ok, true)

  res = await callRoute(route, 'GET', '/plugins/doxt-hub/dms')
  data = JSON.parse(res.body)
  assert.equal(data.conversations.length, 2)
  assert.equal(data.conversations.filter((c) => c.isStranger).length, 1)

  const stranger = data.conversations.find((c) => c.isStranger)
  // c_2 already has a reply from the peer, so no cap applies there.
  for (let i = 0; i < 4; i++) {
    res = await callRoute(route, 'POST', '/plugins/doxt-hub/dm/send', { conversationId: stranger.id, body: 'ping ' + i })
    assert.equal(JSON.parse(res.body).ok, true)
  }
  // New stranger (Kai) with no peer reply: cap of 3 outgoing messages.
  let kaiConvId
  for (let i = 0; i < 3; i++) {
    res = await callRoute(route, 'POST', '/plugins/doxt-hub/dm/send', { to: 'u_kai', body: 'hi kai ' + i })
    data = JSON.parse(res.body)
    assert.equal(data.ok, true)
    kaiConvId = data.conversationId
  }
  res = await callRoute(route, 'POST', '/plugins/doxt-hub/dm/send', { to: 'u_kai', body: 'hi kai 4' })
  data = JSON.parse(res.body)
  assert.equal(data.ok, false)
  assert.match(data.error, /3 条/)
  assert.ok(kaiConvId)

  res = await callRoute(route, 'GET', '/plugins/doxt-hub/search?q=' + encodeURIComponent('云端'))
  data = JSON.parse(res.body)
  assert.ok(data.threads.length >= 1)
  assert.equal(data.threads[0].title.includes('云端'), true)

  res = await callRoute(route, 'POST', '/plugins/doxt-hub/block', { userId: 'u_ann' })
  assert.equal(JSON.parse(res.body).ok, true)
  res = await callRoute(route, 'POST', '/plugins/doxt-hub/dm/send', { conversationId: stranger.id, body: 'blocked' })
  assert.equal(JSON.parse(res.body).ok, false)

  const search = tools.get('doxt_hub_search')
  const out = await search.execute({ query: '云端' })
  assert.match(out, /云端 DSH/)
})

test('host plugin v0.3.0: spaces, events, follows, artifacts, invites, reports and write tools', async () => {
  const { ctx, routes, tools } = mockCtx()
  apply(ctx, { apiBase: 'https://doxt.com' })
  const route = routes.get('/plugins/doxt-hub')
  // 2026-12-21:默认不再 demo,显式进入演示态
  await callRoute(route, 'POST', '/plugins/doxt-hub/login', { token: 'demo' })
  assert.ok(route)

  // spaces
  let res = await callRoute(route, 'GET', '/plugins/doxt-hub/spaces')
  let data = JSON.parse(res.body)
  assert.equal(data.ok, true)
  assert.ok(data.spaces.length >= 5)
  assert.equal(data.spaces.some((s) => s.id === 'all'), false)

  res = await callRoute(route, 'POST', '/plugins/doxt-hub/spaces/join', { spaceId: 'showcase' })
  assert.equal(JSON.parse(res.body).joined, true)
  res = await callRoute(route, 'GET', '/plugins/doxt-hub/spaces/members?spaceId=showcase')
  data = JSON.parse(res.body)
  assert.equal(data.ok, true)
  assert.equal(data.joined, true)
  assert.ok(data.members.some((m) => m.id === 'u_me'))

  res = await callRoute(route, 'POST', '/plugins/doxt-hub/spaces/messages/send', { spaceId: 'help', body: '大家好，来自 v0.3.0 测试' })
  data = JSON.parse(res.body)
  assert.equal(data.ok, true)
  res = await callRoute(route, 'GET', '/plugins/doxt-hub/spaces/messages?spaceId=help')
  data = JSON.parse(res.body)
  assert.ok(data.messages.some((m) => m.body.includes('v0.3.0')))

  res = await callRoute(route, 'POST', '/plugins/doxt-hub/spaces/leave', { spaceId: 'showcase' })
  assert.equal(JSON.parse(res.body).joined, false)

  // events
  res = await callRoute(route, 'GET', '/plugins/doxt-hub/spaces/events?spaceId=help')
  data = JSON.parse(res.body)
  assert.ok(data.events.length >= 1)
  res = await callRoute(route, 'POST', '/plugins/doxt-hub/events/join', { eventId: 'e_demo_1', attend: true })
  data = JSON.parse(res.body)
  assert.equal(data.event.joined, true)
  res = await callRoute(route, 'POST', '/plugins/doxt-hub/events/join', { eventId: 'e_demo_1', attend: false })
  assert.equal(JSON.parse(res.body).event.joined, false)

  res = await callRoute(route, 'POST', '/plugins/doxt-hub/spaces/events/create', { spaceId: 'help', title: '周五答疑', startsAt: '2026-12-26T12:00:00Z' })
  data = JSON.parse(res.body)
  assert.equal(data.ok, true)
  assert.equal(data.event.title, '周五答疑')

  // profile / follow
  res = await callRoute(route, 'GET', '/plugins/doxt-hub/profile?handle=linxm')
  data = JSON.parse(res.body)
  assert.equal(data.ok, true)
  assert.equal(data.user.handle, 'linxm')
  res = await callRoute(route, 'POST', '/plugins/doxt-hub/follow', { handle: 'linxm', follow: true })
  data = JSON.parse(res.body)
  assert.equal(data.following, true)

  // artifacts
  res = await callRoute(route, 'POST', '/plugins/doxt-hub/artifacts', { name: '智部助手', summary: '测试作品', kind: 'plugin', ministry: 'build', pluginPkg: 'doxt-hub' })
  data = JSON.parse(res.body)
  assert.equal(data.ok, true)
  const aid = data.artifact.id
  res = await callRoute(route, 'GET', '/plugins/doxt-hub/artifacts')
  data = JSON.parse(res.body)
  assert.ok(data.artifacts.some((a) => a.id === aid))
  res = await callRoute(route, 'POST', '/plugins/doxt-hub/artifacts/action', { id: aid, action: 'run' })
  assert.equal(JSON.parse(res.body).runCount, 1)
  res = await callRoute(route, 'POST', '/plugins/doxt-hub/artifacts/action', { id: aid, action: 'install' })
  assert.equal(JSON.parse(res.body).installCount, 1)

  // reports
  res = await callRoute(route, 'POST', '/plugins/doxt-hub/reports', { targetType: 'thread', targetId: 't_1', reason: '垃圾广告' })
  assert.equal(JSON.parse(res.body).ok, true)

  // invites
  res = await callRoute(route, 'GET', '/plugins/doxt-hub/invites')
  data = JSON.parse(res.body)
  assert.equal(data.ok, true)
  res = await callRoute(route, 'POST', '/plugins/doxt-hub/invites/create', { maxUses: 3, days: 7 })
  data = JSON.parse(res.body)
  assert.equal(data.ok, true)
  const code = data.invite.code
  res = await callRoute(route, 'POST', '/plugins/doxt-hub/invites/disable', { code })
  assert.equal(JSON.parse(res.body).ok, true)

  // register / password-login in demo mode
  res = await callRoute(route, 'POST', '/plugins/doxt-hub/register', { email: 'a@b.com', password: '12345678', handle: 'tester', agree: true })
  assert.equal(JSON.parse(res.body).demo, true)
  res = await callRoute(route, 'POST', '/plugins/doxt-hub/password-login', { email: 'a@b.com', password: '12345678' })
  assert.equal(JSON.parse(res.body).demo, true)

  // upload route rejects non-image content type
  res = await callRoute(route, 'POST', '/plugins/doxt-hub/uploads', { junk: true })
  assert.equal(res.statusCode, 400)

  // agent tools: count & a couple of write tools
  for (const name of ['doxt_hub_whoami', 'doxt_hub_create_thread', 'doxt_hub_reply', 'doxt_hub_list_spaces', 'doxt_hub_space_messages', 'doxt_hub_send_space_message', 'doxt_hub_list_events', 'doxt_hub_join_event', 'doxt_hub_list_artifacts', 'doxt_hub_publish_artifact', 'doxt_hub_get_profile', 'doxt_hub_follow', 'doxt_hub_list_dms', 'doxt_hub_send_dm', 'doxt_hub_notifications', 'doxt_hub_report', 'doxt_hub_upload_image', 'doxt_hub_list_invites']) {
    assert.ok(tools.has(name), 'tool registered: ' + name)
  }
  const who = JSON.parse(await tools.get('doxt_hub_whoami').execute({}))
  assert.equal(who.ok, true)
  const created = JSON.parse(await tools.get('doxt_hub_create_thread').execute({ title: '来自 Agent 的帖子', body: 'hello from tool', board: 'showcase' }))
  assert.equal(created.ok, true)
  const replied = JSON.parse(await tools.get('doxt_hub_reply').execute({ threadId: created.thread.id, body: 'agent reply' }))
  assert.equal(replied.ok, true)
  const space = JSON.parse(await tools.get('doxt_hub_list_spaces').execute({}))
  assert.ok(space.spaces.length >= 5)
  const art = JSON.parse(await tools.get('doxt_hub_publish_artifact').execute({ name: 'Agent 作品', kind: 'agent' }))
  assert.equal(art.ok, true)
  const rep = JSON.parse(await tools.get('doxt_hub_report').execute({ targetType: 'thread', targetId: created.thread.id, reason: '测试' }))
  assert.equal(rep.ok, true)
})
// 2026-12-21:取消默认 demo——未登录用户看到真实空态,不再自动进入假数据演示。
test('host plugin: fresh user is NOT demo by default; explicit demo still works', async () => {
  const { ctx, routes } = mockCtx()
  apply(ctx, { apiBase: 'https://doxt.com' })
  const route = routes.get('/plugins/doxt-hub')
  let res = await callRoute(route, 'GET', '/plugins/doxt-hub/state')
  let data = JSON.parse(res.body)
  assert.equal(data.ok, true)
  assert.equal(data.demo, false, 'fresh user must not be in demo mode')
  assert.equal(data.signedIn, false)
  assert.ok(data.boards.length >= 5, 'real board list still available when logged out')
  // 显式输入 demo 仍可进入
  res = await callRoute(route, 'POST', '/plugins/doxt-hub/login', { token: 'demo' })
  data = JSON.parse(res.body)
  assert.equal(data.demo, true)
})

test('host proxy: presence heartbeat does not force visible=true and dm before query forwards', async () => {
  const { ctx, routes } = mockCtx()
  apply(ctx, { apiBase: 'https://doxt.com' })
  const route = routes.get('/plugins/doxt-hub')
  const origFetch = globalThis.fetch
  const calls = []
  globalThis.fetch = async (url, opts = {}) => {
    calls.push({ url: String(url), method: opts.method || 'GET', body: opts.body ? JSON.parse(opts.body) : undefined })
    return new Response(JSON.stringify({ ok: true, user: { id: 'u1', handle: 'tester' } }), {
      status: 200, headers: { 'content-type': 'application/json' },
    })
  }
  try {
    const loginRes = await callRoute(route, 'POST', '/plugins/doxt-hub/login', { token: 'real-test-token' })
    assert.equal(JSON.parse(loginRes.body).ok, true)
    await callRoute(route, 'POST', '/plugins/doxt-hub/presence', {})
    const hb = calls.findLast((c) => c.url.endsWith('/presence') && c.method === 'POST')
    assert.ok(hb, 'presence POST proxied')
    assert.equal('visible' in hb.body, false, 'heartbeat {} must omit visible')

    await callRoute(route, 'POST', '/plugins/doxt-hub/presence', { visible: false })
    const invis = calls.findLast((c) => c.url.endsWith('/presence') && c.method === 'POST')
    assert.equal(invis.body.visible, false)

    await callRoute(route, 'GET', '/plugins/doxt-hub/dm?id=abc-123&before=' + encodeURIComponent('2026-12-25T10:00:00.000Z'))
    const dm = calls.findLast((c) => c.url.includes('/dm/conversations/abc-123/messages'))
    assert.ok(dm.url.includes('before=2026-12-25T10%3A00%3A00.000Z'))
  } finally {
    globalThis.fetch = origFetch
  }
})
