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

function wantsPlainText(request) {
  const agent = request.headers['user-agent'] ?? '';
  if (/^(curl|wget|httpie|xh)\b/i.test(agent)) return true;
  return !agent.startsWith('Mozilla/') && !/text\/html/i.test(request.headers.accept ?? '');
}

function headerLines(request) {
  const lines = [];
  for (let i = 0; i < request.rawHeaders.length; i += 2) {
    lines.push(`${request.rawHeaders[i]}: ${request.rawHeaders[i + 1]}`.replace(/[^\x20-\x7e]/g, '?'));
  }
  return lines.join('\n');
}

function escapeHtml(text) {
  return text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
}

function plainBody(address, headers, debug) {
  if (!debug) return `${address}\n`;
  return `IP address: ${address}\n\nRequest headers\n---------------\n${headers}\n`;
}

function htmlBody(address, headers, debug) {
  const values = {
    IP_ADDRESS: address,
    HEADERS: escapeHtml(headers),
    HEADERS_OPEN: debug ? ' open' : '',
  };
  // One pass with a function, so header values are never treated as placeholders or "$" patterns.
  return page.replace(/{{(\w+)}}/g, (_, name) => values[name]);
}

const server = createServer((request, response) => {
  const [path, query = ''] = (request.url ?? '').split(/\?(.*)/s);
  if (path !== '/') {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Page not found\n');
    return;
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }

  const plain = wantsPlainText(request);
  const debug = new URLSearchParams(query).has('debug');
  const body = (plain ? plainBody : htmlBody)(clientAddress(request), headerLines(request), debug);

  response.writeHead(200, {
    'Cache-Control': 'private, no-store',
    'Content-Type': `text/${plain ? 'plain' : 'html'}; charset=utf-8`,
    'Vary': 'User-Agent, Accept',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(request.method === 'HEAD' ? undefined : body);
});

server.listen(Number(process.env.PORT ?? 8080), process.env.BIND_HOST ?? '127.0.0.1');
