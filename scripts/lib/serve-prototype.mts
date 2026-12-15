import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createRequire } from 'node:module'
import { extname, join, relative } from 'node:path'
import { pathToFileURL } from 'node:url'
import { isInside, toPosix } from './prototype-files.mjs'

export type PrototypeMiddleware = (request: IncomingMessage, response: ServerResponse) => boolean | void

interface ServedProject {
  origin: string
  close: () => void | Promise<void>
  kind: 'static' | 'vite'
}

export interface ServedPrototype extends ServedProject {
  url: string
}

type ConnectMiddleware = (request: IncomingMessage, response: ServerResponse, next: () => void) => void

interface ViteServer {
  middlewares: { use: (middleware: ConnectMiddleware) => void }
  resolvedUrls: { local: string[] } | null
  listen: () => Promise<unknown>
  close: () => Promise<void>
}

interface VitePlugin {
  name: string
  enforce: 'pre'
  configureServer: (server: ViteServer) => void
}

interface ViteOptions {
  configFile: string
  plugins: VitePlugin[]
  esbuild?: { jsx: 'automatic' }
  base: string
  logLevel: 'error'
  server: { host: string; port: number; strictPort: boolean; open: boolean; https: false }
}

interface ViteModule {
  createServer: (options: ViteOptions) => Promise<ViteServer>
}

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
}

const serveStatic = (projectRoot: string, middleware?: PrototypeMiddleware): Promise<ServedProject> =>
  new Promise((ready, reject) => {
    const root = realpathSync(projectRoot)
    const server = createServer((request, response) => {
      try {
        if (middleware?.(request, response)) return
        const path = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname)
        const file = realpathSync(join(root, path))
        const type = CONTENT_TYPES[extname(file)]
        const hidden = toPosix(relative(root, file))
          .split('/')
          .some((name) => name.startsWith('.') && name !== '.state-prototype')
        if (type && !hidden && isInside(root, file) && statSync(file).isFile()) {
          response.writeHead(200, { 'content-type': type }).end(readFileSync(file))
          return
        }
      } catch {
        /* Missing files and invalid paths return the same response. */
      }
      response.writeHead(404).end()
    })
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      if (!address || typeof address === 'string') {
        server.close()
        reject(new Error('Prototype server did not open a TCP port.'))
        return
      }
      ready({
        origin: `http://127.0.0.1:${address.port}/`,
        close: () => {
          server.close()
        },
        kind: 'static',
      })
    })
  })

const serveVite = async (
  projectRoot: string,
  configFile: string,
  middleware?: PrototypeMiddleware,
): Promise<ServedProject> => {
  const projectRequire = createRequire(join(projectRoot, 'package.json'))
  const vite = (await import(pathToFileURL(projectRequire.resolve('vite')).href)) as ViteModule
  const plugins: VitePlugin[] = middleware
    ? [
        {
          name: 'prototype-bridge',
          enforce: 'pre',
          configureServer(server) {
            server.middlewares.use((request, response, next) => {
              if (!middleware(request, response)) next()
            })
          },
        },
      ]
    : []
  const hasReactFrame = ['after', 'before'].some((side) =>
    existsSync(join(configFile, '..', side, 'frame.tsx')),
  )
  const server = await vite.createServer({
    configFile,
    plugins,
    ...(hasReactFrame ? { esbuild: { jsx: 'automatic' as const } } : {}),
    base: '/',
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 0, strictPort: false, open: false, https: false },
  })
  await server.listen()
  const origin = server.resolvedUrls?.local[0]
  if (!origin) {
    await server.close()
    throw new Error('Vite did not provide a local prototype URL.')
  }
  return { origin, close: () => server.close(), kind: 'vite' }
}

// Emitted code lives in dist/scripts/lib; shared core files stay in package-root assets.
const coreDirectory = new URL('../../../assets/review-shell/core/', import.meta.url)
const assets = new Map<string, Buffer>()
for (const name of readdirSync(coreDirectory)) {
  if (name === 'constants.js' || extname(name) !== '.js') continue
  assets.set(`core/${name}`, readFileSync(new URL(name, coreDirectory)))
}

export const servePrototype = async (
  projectRoot: string,
  prototypeDirectory: string,
  wrapper?: PrototypeMiddleware,
): Promise<ServedPrototype> => {
  const path =
    toPosix(relative(projectRoot, prototypeDirectory)).split('/').map(encodeURIComponent).join('/') + '/'
  const middleware: PrototypeMiddleware = (request, response) => {
    if (wrapper?.(request, response)) return true
    const url = new URL(request.url ?? '/', 'http://localhost').pathname
    if (!url.startsWith('/' + path)) return false
    const asset = url.slice(path.length + 1)
    const body = asset === 'measure.html' ? readFileSync(join(prototypeDirectory, asset)) : assets.get(asset)
    if (!body) return false
    response.writeHead(200, { 'Content-Type': CONTENT_TYPES[extname(asset)] }).end(body)
    return true
  }
  const configFile = join(prototypeDirectory, 'vite.config.mjs')
  const served = existsSync(configFile)
    ? await serveVite(projectRoot, configFile, middleware)
    : await serveStatic(projectRoot, middleware)
  return { ...served, url: new URL(path + 'measure.html', served.origin).href }
}
