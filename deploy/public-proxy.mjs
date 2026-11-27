import http from 'node:http'
const backend = Number(process.env.LINK_BACKEND_PORT || 18088)
const server = http.createServer((request, response) => {
  const host = request.headers.host || ''
  const origin = request.headers.origin
  if (origin && origin !== 'https://' + host && origin !== 'http://' + host) {
    response.writeHead(403).end('Origin rejected')
    return
  }
  const headers = {...request.headers, host:'127.0.0.1:' + backend}
  if (origin) headers.origin = 'http://127.0.0.1:' + backend
  delete headers['forwarded']
  delete headers['x-forwarded-host']
  delete headers['x-forwarded-proto']
  const upstream = http.request({
    hostname:'127.0.0.1',port:backend,path:request.url,method:request.method,headers
  }, result => {
    response.writeHead(result.statusCode, result.headers)
    result.pipe(response)
  })
  upstream.on('error', () => response.writeHead(502).end('Demo service unavailable'))
  request.pipe(upstream)
})
server.listen(19088,'127.0.0.1')
