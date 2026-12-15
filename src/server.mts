import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { readFileSync, realpathSync } from 'node:fs'
import { basename } from 'node:path'
import type { AddressInfo } from 'node:net'
import { servePrototype } from '../scripts/lib/serve-prototype.mjs'
import { discover, dirFor } from './catalog.mjs'
import { saveFeedback } from './feedback.mjs'

const asset = (name: string) => readFileSync(new URL('../viewer/' + name, import.meta.url))
const stage = asset('stage.js')
const page = asset('index.html').toString()
const wrap = (key: string, origin: string) => (request: IncomingMessage, response: ServerResponse) => {
  const url = new URL(request.url ?? '/', 'http://localhost')
  if (!url.pathname.startsWith('/__review/')) return false
  if (url.pathname === '/__review/stage.js') {
    response.writeHead(200, { 'Content-Type': 'text/javascript' }).end(stage)
    return true
  }
  const path = url.pathname.slice('/__review/'.length)
  if (!['stage.html', 'after/frame.html', 'before/frame.html'].includes(path)) return false
  const base = '/.state-prototype/' + key.split('/').map(encodeURIComponent).join('/') + '/'
  const side = path === 'stage.html' ? 'stage' : path.split('/')[0]
  response.writeHead(200, {
    'Content-Type': 'text/html',
    'Content-Security-Policy':
      'frame-ancestors ' + origin + "; default-src 'self'; style-src 'unsafe-inline'",
  })
  response.end(
    `<!doctype html><meta name="viewport" content="width=device-width"><body data-parent="${origin}" data-base="${base}" data-side="${side}"><script type="module" src="/__review/stage.js"></script>`,
  )
  return true
}
const readBody = async (request: IncomingMessage): Promise<unknown> => {
  let body = ''
  request.setEncoding('utf8')
  for await (const chunk of request) {
    body += chunk
    if (body.length > 1000000) throw new Error('Feedback is too large.')
  }
  return JSON.parse(body)
}
interface Options {
  flow?: string
  state?: string
  json?: boolean
}
export const start = async (project: string, options: Options = {}) => {
  project = realpathSync(project)
  const params = new URLSearchParams()
  if (options.flow) {
    const flow = (await discover(project)).find((item) => item.key === options.flow)
    if (!flow) throw new Error('Unknown journey. Run state-prototyping list to see available keys.')
    if ('error' in flow) throw new Error(flow.error)
    if (options.state && !flow.states.some((item) => item.id === options.state))
      throw new Error('Unknown state. Choose ' + flow.states.map((item) => item.id).join(', '))
    params.set('flow', flow.key)
    if (options.state) params.set('state', options.state)
  }
  const files = new Map(['viewer.js', 'viewer.css'].map((name) => ['/' + name, asset(name)]))
  const active = new Map<string, ReturnType<typeof servePrototype>>()
  let origin: string
  const server = createServer(async (request, response) => {
    const reply = (status: number, body: string | Buffer, type = 'text/plain') =>
      response
        .writeHead(status, {
          'Content-Type': type + '; charset=utf-8',
          'Cache-Control': 'no-store',
          'Cross-Origin-Resource-Policy': 'same-origin',
          'X-Content-Type-Options': 'nosniff',
        })
        .end(body)
    try {
      if (request.headers.host !== new URL(origin).host) return reply(403, 'Local requests only.')
      const url = new URL(request.url ?? '/', origin)
      if (files.has(url.pathname))
        return reply(
          200,
          files.get(url.pathname)!,
          url.pathname.endsWith('.css') ? 'text/css' : 'text/javascript',
        )
      if (!['/', '/feedback'].includes(url.pathname)) return reply(404, 'Not found')
      const catalog = await discover(project)
      const flow = catalog.find((item) => item.key === url.searchParams.get('flow'))
      if (url.pathname === '/feedback') {
        if (
          request.method !== 'POST' ||
          request.headers.origin !== origin ||
          request.headers['content-type'] !== 'application/json'
        )
          return reply(403, 'Invalid request.')
        if (!flow || 'error' in flow) return reply(404, 'Flow unavailable.')
        const directory = dirFor(project, flow.key)
        const revision = saveFeedback(directory, await readBody(request), flow.states)
        return reply(200, JSON.stringify({ revision }), 'application/json')
      }
      if (flow && !('error' in flow)) {
        const dir = dirFor(project, flow.key)
        if (!active.has(flow.key)) {
          const pending = servePrototype(project, dir, wrap(flow.key, origin))
          active.set(flow.key, pending)
          pending.catch(() => active.delete(flow.key))
        }
        try {
          const served = await active.get(flow.key)!
          flow.base = new URL('/__review/', served.origin).href
        } catch (error) {
          Object.assign(flow, { error: error instanceof Error ? error.message : String(error) })
        }
      }
      const data = JSON.stringify({ catalog, project: basename(project) }).replaceAll('<', '\\u003c')
      response.setHeader(
        'Content-Security-Policy',
        "default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-src http://127.0.0.1:*; frame-ancestors 'none'",
      )
      reply(
        200,
        page.replace(
          '<div id="root">',
          () => '<script type="application/json" id="catalog">' + data + '</script><div id="root">',
        ),
        'text/html',
      )
    } catch (error) {
      reply(400, error instanceof Error ? error.message : String(error))
    }
  })
  server.listen(0, '127.0.0.1', () => {
    origin = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
    const url = origin + '/' + (params.size ? '?' + params : '')
    console.log(
      options.json ? JSON.stringify({ event: 'ready', url, project }) : 'Prototype library   ' + url,
    )
  })
  const close = () => server.close()
  server.once('close', async () => {
    process.off('SIGINT', close)
    process.off('SIGTERM', close)
    await Promise.allSettled([...active.values()].map(async (pending) => (await pending).close()))
  })
  process.once('SIGINT', close)
  process.once('SIGTERM', close)
  return server
}
