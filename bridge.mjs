import { createInterface } from 'node:readline'
import { pathToFileURL } from 'node:url'

const allowed = new Set(['search_businesses', 'get_business', 'list_campaigns',
  'campaign_progress', 'list_approvals', 'list_replies'])
const fail = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } })

export function createBridge(env, post = fetch) {
  const url = env.WARMYBIZ_MCP_URL
  const key = env.WARMYBIZ_API_KEY
  if (!/^https:\/\/(app\.)?warmybiz\.com\/api\/mcp$/.test(url) ||
      !key || /\s/.test(key)) throw new Error('Check WARMYBIZ_MCP_URL and WARMYBIZ_API_KEY.')
  let protocol = '2025-06-18'
  return async request => {
    const { id, method, params = {} } = request ?? {}
    if (request?.jsonrpc !== '2.0' || typeof method !== 'string') {
      return fail(null, -32600, 'Invalid request')
    }
    if (id === undefined) return // The remote endpoint is stateless.
    if (typeof id !== 'string' && typeof id !== 'number') return fail(null, -32600, 'Invalid ID')
    if (method === 'ping') return { jsonrpc: '2.0', id, result: {} }
    if (!['initialize', 'tools/list', 'tools/call'].includes(method)) {
      return fail(id, -32601, 'Unsupported method')
    }
    if (method === 'tools/call' && !allowed.has(params?.name)) {
      return fail(id, -32602, 'Tool outside the read-only allowlist')
    }
    try {
      const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream',
        Authorization: 'Bearer ' + key }
      if (method !== 'initialize') headers['MCP-Protocol-Version'] = protocol
      const response = await post(url, {
        method: 'POST', headers, redirect: 'error', signal: AbortSignal.timeout(30000),
        body: JSON.stringify({ jsonrpc: '2.0', id, method, params })
      })
      if (!response.ok) return fail(id, -32000, 'WarmyBiz HTTP ' + response.status)
      const message = await response.json()
      if (message.id !== id || message.jsonrpc !== '2.0') throw new Error()
      if (message.error) return fail(id, -32000, 'WarmyBiz rejected the request')
      const result = message.result
      if (method === 'initialize') {
        if (!['2025-06-18', '2025-03-26', '2024-11-05'].includes(result.protocolVersion)) throw new Error()
        protocol = result.protocolVersion
        return { jsonrpc: '2.0', id, result: { protocolVersion: protocol, capabilities: { tools: {} },
          serverInfo: { name: 'warmybiz-read-only', version: '1.0.0' } } }
      }
      if (method === 'tools/list') result.tools = result.tools.filter(tool => allowed.has(tool.name))
      if (!result || typeof result !== 'object') throw new Error()
      return { jsonrpc: '2.0', id, result }
    } catch {
      return fail(id, -32000, 'Check the network, MCP endpoint and workspace access')
    }
  }
}

async function main() {
  const call = createBridge(process.env)
  for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
    let output
    try { output = await call(JSON.parse(line)) }
    catch { output = fail(null, -32700, 'Invalid JSON') }
    if (output) process.stdout.write(JSON.stringify(output) + '\n')
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(() => { console.error('Check the WarmyBiz connection settings.'); process.exitCode = 1 })
}
