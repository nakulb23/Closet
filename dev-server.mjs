// Local test server only (not used on Vercel): serves static files and runs the api/ handlers.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = process.cwd(); const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname.startsWith('/api/')) { try { const m = await import(path.join(root, u.pathname + '.js')); return m.default(req, res); } catch (e) { res.statusCode = 500; return res.end(String(e)); } }
  const f = path.join(root, u.pathname === '/' ? 'index.html' : u.pathname);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end('not found'); }
  res.setHeader('Content-Type', types[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(res);
}).listen(process.env.PORT || 3000, () => console.log('http://localhost:' + (process.env.PORT || 3000)));
