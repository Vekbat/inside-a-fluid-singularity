import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { networkInterfaces } from 'node:os'
const file = new URL('../index.html', import.meta.url)
// Opt in locally with npm run phone. Bind to one private IPv4 interface only.
export function localAddress(interfaces = networkInterfaces()){
  const local = /^(?:192\.168\.|10\.|172\.(?:1[6-9]|2[0-9]|3[01])\.)/
  return Object.entries(interfaces)
    .filter(([name])=>/^(?:en\d+|eth\d+|wlan\d+|wl\w+|en\w+|Wi-Fi|Ethernet)$/i.test(name))
    .flatMap(([,records])=>records || [])
    .find(addr=>!addr.internal && addr.family==='IPv4' && local.test(addr.address))?.address
}
export function serve(port = 4173, host='127.0.0.1') {
  const server = createServer(async (req, res) => {
    const path = (req.url || '').split('?')[0]
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' }).end()
      return
    }
    if (path !== '/' && path !== '/index.html') {
      res.writeHead(404).end()
      return
    }
    try {
      const html = await readFile(file)
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': html.length })
      res.end(html)
    } catch {
      res.writeHead(503,{'Content-Type':'text/plain'}).end('Run npm run build to generate the standalone visualization.')
    }
  })
  return server.listen(port, host, () => {
    console.log('Inside a Fluid Singularity   http://'+host+':' + server.address().port + '/')
    if(host !== '127.0.0.1') console.log('Open the address in Safari on the same network. Press Ctrl+C to stop sharing the page.')
  })
}
if (import.meta.main) {
  const host = process.argv.includes('--lan') ? localAddress() : '127.0.0.1'
  if (!host) {
    console.error('No private Wi-Fi or Ethernet address found. Connect to a local network and try again.')
    process.exitCode=1
  } else {
    serve(Number(process.env.PORT || 4173),host)
  }
}
