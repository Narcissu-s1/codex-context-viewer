import { createServer } from 'node:http'
import { getData, page } from './service.mjs'

const host = '127.0.0.1:8769'
createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src data:")
  if (req.method !== 'GET' || req.headers.host !== host || (req.headers.origin && req.headers.origin !== 'http://' + host)) {
    res.writeHead(403).end()
    return
  }
  try {
    const url = new URL(req.url, 'http://' + host)
    if (url.pathname === '/') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      res.end(page())
    } else if (url.pathname === '/api') {
      if (req.headers['sec-fetch-site'] && !['same-origin','none'].includes(req.headers['sec-fetch-site'])) {
        res.writeHead(403).end()
        return
      }
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      const controller = new AbortController()
      res.once('close', () => controller.abort())
      const data = await getData(Object.fromEntries(url.searchParams), controller.signal)
      res.end(JSON.stringify(data))
    } else if (url.pathname === '/health') {
      res.end('context-lens')
    } else res.writeHead(404).end()
  } catch (error) {
    res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ error: error.message }))
  }
}).listen(8769, '127.0.0.1', () => console.log('Codex Context viewer  http://' + host))
