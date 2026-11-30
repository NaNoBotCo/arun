// Serves the development harness in dev/scale/ on 127.0.0.1 so its module worker can load (a file:// page cannot).
// Reads only dev/scale/, src/kernels/ and src/core/. It is not part of the site: tools/site.mjs does not read dev/.
//   npm run dev:scale            http://127.0.0.1:8797/
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ALLOWED = ['dev/scale/', 'src/kernels/', 'src/core/'].map((p) => path.join(ROOT, p));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
const port = Number(process.argv[2]) || 8797;

http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://localhost');
    let p = decodeURIComponent(u.pathname);
    if (p === '/') { res.writeHead(302, { location: '/dev/scale/' }); return res.end(); }
    if (p.endsWith('/')) p += 'index.html';
    const f = path.resolve(ROOT, '.' + p);
    if (!ALLOWED.some((a) => f.startsWith(a))) throw new Error('path');
    const body = await readFile(f);
    res.setHeader('Content-Type', TYPES[path.extname(f)] || 'application/octet-stream');
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/`));
