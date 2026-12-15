import test from 'node:test'
import assert from 'node:assert/strict'
import { createBridge } from './bridge.mjs'

const env = { WARMYBIZ_MCP_URL: 'https://warmybiz.com/api/mcp', WARMYBIZ_API_KEY: 'mock-only' }
const rpc = (method, params = {}) => ({ jsonrpc: '2.0', id: 0, method, params })
const ok = result => Response.json({ jsonrpc: '2.0', id: 0, result })

test('rejects missing secrets and untrusted destinations', () => {
  assert.throws(() => createBridge({ ...env, WARMYBIZ_API_KEY: '' }))
  for (const url of ['http://warmybiz.com/api/mcp','https://warmybiz.com.example.org/api/mcp',
    'https://warmybiz.com/api/mcp?next=elsewhere','https://user@warmybiz.com/api/mcp']) {
    assert.throws(() => createBridge({ ...env, WARMYBIZ_MCP_URL: url }))
  }
})
test('blocks writes and unknown methods locally', async () => {
  let calls = 0
  const call = createBridge(env, () => { calls++ })
  assert.equal((await call(rpc('tools/call', { name: 'launch_campaign' }))).error.code, -32602)
  assert.equal((await call(rpc('custom'))).error.code, -32601)
  assert.equal(await call({ jsonrpc: '2.0', method: 'notifications/initialized' }), undefined)
  assert.equal(calls, 0)
})
test('negotiates, filters discovery and forwards a permitted read', async () => {
  const sent = []
  const call = createBridge(env, async (url, opts) => {
    sent.push([url, opts])
    const { method } = JSON.parse(opts.body)
    if (method === 'initialize') return ok({ protocolVersion: '2025-06-18' })
    if (method === 'tools/list') return ok({ tools: [{ name: 'list_campaigns' }, { name: 'add_task' }] })
    return ok({ structuredContent: { result: [] } })
  })
  assert.equal((await call(rpc('initialize'))).result.serverInfo.name, 'warmybiz-read-only')
  assert.deepEqual((await call(rpc('tools/list'))).result.tools, [{ name: 'list_campaigns' }])
  const msg = rpc('tools/call', { name: 'list_campaigns', arguments: {} })
  assert.deepEqual((await call(msg)).result.structuredContent.result, [])
  const [url, opts] = sent[2]
  assert.equal(url, env.WARMYBIZ_MCP_URL)
  assert.equal(opts.headers.Authorization, 'Bearer mock-only')
  assert.equal(opts.headers['MCP-Protocol-Version'], '2025-06-18')
  assert.equal(opts.redirect, 'error')
  assert.deepEqual(JSON.parse(opts.body), msg)
})
test('keeps network failures and upstream details out of client errors', async () => {
  for (const post of [async () => { throw Error('mock-only') }, async () => new Response('mock-only', { status: 401 }),
    async () => Response.json({ jsonrpc: '2.0', id: 2, result: 'mock-only' })]) {
    const result = await createBridge(env, post)(rpc('tools/list'))
    assert.equal(result.error.code, -32000)
    assert.ok(!JSON.stringify(result).includes('mock-only'))
  }
})
