// Serves a docs folder the way GitHub Pages serves this repo: under /arun/, a folder answers with its
// index.html, a folder asked for without its slash is redirected to the slash, and a missing path gets 404.html.
// node tools/serve-site.mjs [docs dir] [port]      import { serveSite } from './serve-site.mjs' in tests
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const BASE = '/arun/';
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json',
};

export function serveSite(docs, port = 0) {
  const root = resolve(docs);
  const log = [];
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    let p = decodeURIComponent(url.pathname);
    const send = (code, body, type, extra = {}) => {
      log.push({ path: p, code });
      res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', ...extra });
      res.end(body);
    };
    if (p === '/' || p === BASE.slice(0, -1)) return send(301, '', 'text/plain', { location: BASE });
    if (!p.startsWith(BASE)) return send(404, 'outside ' + BASE, 'text/plain');
    const rel = p.slice(BASE.length);
    const file = join(root, rel);
    if (!file.startsWith(root)) return send(403, 'no', 'text/plain');
    try {
      const s = await stat(file).catch(() => null);
      if (s && s.isDirectory()) {
        if (!p.endsWith('/')) return send(301, '', 'text/plain', { location: p + '/' + url.search });
        return send(200, await readFile(join(file, 'index.html')), TYPES['.html']);
      }
      if (s) return send(200, await readFile(file), TYPES[extname(file).toLowerCase()] || 'application/octet-stream');
      const nf = await readFile(join(root, '404.html')).catch(() => null);
      return send(404, nf || 'Not found', nf ? TYPES['.html'] : 'text/plain');
    } catch (e) {
      return send(404, 'Not found', 'text/plain');
    }
  });
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => ok({ server, log, port: server.address().port, origin: `http://127.0.0.1:${server.address().port}`, url: `http://127.0.0.1:${server.address().port}${BASE}`, close: () => new Promise((r) => server.close(r)) })));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const docs = process.argv[2] || join(dirname(fileURLToPath(import.meta.url)), '..', 'docs');
  const s = await serveSite(docs, Number(process.argv[3]) || 8790);
  console.log(`serving ${resolve(docs)} at ${s.url}`);
}
