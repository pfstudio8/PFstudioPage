import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getEnvConfig } from './env.mjs';
import { createAppMiddleware } from './middleware.mjs';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

export function createProductionServer({ distDir = path.resolve(process.cwd(), 'dist'), db = null, envOverrides = {} } = {}) {
  const middleware = createAppMiddleware({ db, envOverrides });

  return http.createServer((req, res) => {
    middleware(req, res, () => {
      const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      let decodedPathname;
      try {
        decodedPathname = decodeURIComponent(urlObj.pathname);
      } catch {
        res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Ruta inválida');
        return;
      }

      let relPath = decodedPathname.replace(/^\/+/, '');
      if (!relPath) relPath = 'index.html';

      const rootDir = path.resolve(distDir);
      const candidates = [
        path.join(rootDir, relPath),
        path.join(rootDir, relPath, 'index.html'),
        path.join(rootDir, `${relPath}.html`),
      ];

      for (const filePath of candidates) {
        const resolved = path.resolve(filePath);
        if (resolved !== rootDir && !resolved.startsWith(rootDir + path.sep)) continue;
        if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
          const ext = path.extname(resolved).toLowerCase();
          res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
          if ((req.method || 'GET').toUpperCase() === 'HEAD') {
            res.end();
          } else {
            fs.createReadStream(resolved).pipe(res);
          }
          return;
        }
      }

      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Página no encontrada');
    });
  });
}

// Start directly when invoked via `node server/start.mjs`
const currentFile = fileURLToPath(import.meta.url);
const isMain = Boolean(process.argv[1]) && path.resolve(process.argv[1]) === path.resolve(currentFile);
if (isMain) {
  const config = getEnvConfig();
  const server = createProductionServer();
  server.listen(config.port, () => {
    console.log(`PFstudio servidor activo en ${config.appUrl} (puerto ${config.port})`);
  });
}
