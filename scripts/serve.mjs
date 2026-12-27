import { readFile } from 'node:fs/promises';
import http from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

function locate(root, url) {
  try {
    const path = decodeURIComponent(url.split('?')[0]);
    const file = resolve(root, `.${path.endsWith('/') ? `${path}index.html` : path}`);
    return file.startsWith(resolve(root) + sep) ? file : null;
  } catch {
    return null;
  }
}

export function createServer(rootDir) {
  return http.createServer(async (req, res) => {
    const file = locate(rootDir, req.url);
    try {
      if (!file) throw new Error('outside the site');
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(body);
    } catch {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Not found');
    }
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const port = Number(process.env.PORT) || 8080;
  createServer(fileURLToPath(new URL('../site/', import.meta.url)))
    .listen(port, 'localhost', () => console.log(`http://localhost:${port}`));
}
