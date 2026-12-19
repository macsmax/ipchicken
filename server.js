const { readFileSync } = require('node:fs');
const { createServer } = require('node:http');
const { isIP } = require('node:net');
const { join } = require('node:path');

const page = readFileSync(join(__dirname, 'index.html'), 'utf8');
const trustedProxyHops = Number(process.env.TRUST_PROXY_HOPS ?? 0);
if (!Number.isSafeInteger(trustedProxyHops) || trustedProxyHops < 0) {
  throw new Error('TRUST_PROXY_HOPS must be a nonnegative integer');
}

function clientAddress(request) {
  let address = request.socket.remoteAddress;

  if (trustedProxyHops > 0) {
    // Set the hop count only behind a proxy chain that controls ingress and
    // appends or replaces X-Forwarded-For. Earlier entries can be supplied by a client.
    const forwarded = request.headers['x-forwarded-for']?.split(',');
    address = forwarded?.at(-trustedProxyHops)?.trim();
  }

  if (!address || !isIP(address) || address.includes('%')) return 'Unavailable';

  const mapped = address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  return mapped ? mapped[1] : address;
}

const server = createServer((request, response) => {
  if (request.url?.split('?', 1)[0] !== '/') {
    response.writeHead(404).end('Page not found');
    return;
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }

  response.writeHead(200, {
    'Cache-Control': 'private, no-store',
    'Content-Type': 'text/html; charset=utf-8',
  });
  response.end(request.method === 'HEAD' ? undefined : page.replace('{{IP_ADDRESS}}', clientAddress(request)));
});

server.listen(Number(process.env.PORT ?? 8080), process.env.BIND_HOST ?? '127.0.0.1');
