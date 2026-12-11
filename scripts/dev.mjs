// Serve the generated pages and the same contact function used by Vercel.
import {createServer} from 'node:http';
import {readFile, stat} from 'node:fs/promises';
import {extname, resolve, sep} from 'node:path';
import {parseArgs} from 'node:util';
import {fileURLToPath} from 'node:url';
import './build.mjs';

// Accept the preview runner's host/port flags while keeping local use dependency-free.
const {values} = parseArgs({options: {
  host: {type: 'string', default: '127.0.0.1'},
  port: {type: 'string', default: '3000'},
  strictPort: {type: 'boolean', default: false}
}});
const root = fileURLToPath(new URL('../', import.meta.url)).replace(/\/$/, '');
const types = {'.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.json':'application/json', '.svg':'image/svg+xml', '.webp':'image/webp', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.woff2':'font/woff2', '.xml':'application/xml', '.txt':'text/plain; charset=utf-8'};
const server = createServer(async (request, response) => {
  response.setHeader('Cache-Control', 'no-store, max-age=0');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (pathname === '/api/contact') {
      const {default:contact} = await import('../api/contact.mjs');
      return await contact(request, response);
    }
    if (pathname === '/api/docs-check') {
      const {default:docsCheck} = await import('../api/docs-check.mjs');
      return await docsCheck(request, response);
    }
    if (!['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(405, {Allow:'GET, HEAD'}).end();
      return;
    }
    let file = resolve(root, '.' + pathname);
    if ((file !== root && !file.startsWith(root + sep)) || pathname.split('/').some(part => part.startsWith('.')) || /^\/(api|content|scripts|tests)(\/|$)/.test(pathname)) {
      response.writeHead(404).end('Not found');
      return;
    }
    if ((await stat(file)).isDirectory()) {
      if (!pathname.endsWith('/')) {
        response.writeHead(308, {Location:pathname + '/'}).end();
        return;
      }
      file = resolve(file, 'index.html');
    }
    const data = await readFile(file);
    response.writeHead(200, {'Content-Type':types[extname(file)] || 'application/octet-stream'});
    response.end(request.method === 'HEAD' ? undefined : data);
  } catch (error) {
    response.writeHead(error.code === 'ENOENT' || error.code === 'ENOTDIR' ? 404 : 500).end('Page unavailable');
  }
});
server.on('error', error => {console.error(error.message); process.exitCode = 1;});
server.listen(Number(values.port), values.host, () => console.log(`Preview ready on ${values.host}:${values.port} (caching disabled)`));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit()));
