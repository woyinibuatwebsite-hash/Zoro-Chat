import http from 'node:http'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { randomBytes, createHash } from 'node:crypto'
process.env.ZORO_LOCAL = '1'
await mkdir('.local', { recursive: true })
try {
  process.env.ZORO_SECRET = await readFile('.local/key', 'utf8')
} catch {
  process.env.ZORO_SECRET = randomBytes(32).toString('hex')
  await writeFile('.local/key', process.env.ZORO_SECRET, { mode: 0o600 })
}
process.env.ZORO_OWNER_HASH = createHash('sha256')
  .update(process.env.ZORO_DEV_CODE || randomBytes(32).toString('hex'))
  .digest('hex')
const { default: handler } = await import('./api/zoro.js')
const types = {
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.html': 'text/html',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.webmanifest': 'application/manifest+json',
}
http
  .createServer(async (req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname
    if (path === '/api/zoro') return handler(req, res)
    try {
      const name = path === '/' ? '/index.html' : path
      if (!/^\/[a-z0-9_.-]+$/i.test(name)) throw Error()
      const content = await readFile('./dist' + name)
      res.setHeader(
        'Content-Type',
        types[extname(name)] || 'application/octet-stream',
      )
      res.end(content)
    } catch {
      res.writeHead(404)
      res.end()
    }
  })
  .listen(process.env.PORT || 4400, '127.0.0.1', () =>
    console.log('ZORO ready on localhost'),
  )
