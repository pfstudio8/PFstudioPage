import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getEnvConfig } from './env.mjs';
import { createAppMiddleware, SECURITY_HEADERS } from './middleware.mjs';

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

function parseRequestUrlSafe(req) {
  try {
    const host =
      typeof req.headers?.host === 'string' && req.headers.host.trim()
        ? req.headers.host.trim()
        : 'localhost';
    const rawUrl = typeof req.url === 'string' && req.url.length > 0 ? req.url : '/';
    if (rawUrl.startsWith('//')) {
      return null;
    }
    return new URL(rawUrl, `http://${host}`);
  } catch {
    return null;
  }
}

export function createProductionServer({
  distDir = path.resolve(process.cwd(), 'dist'),
  db = null,
  envOverrides = {},
} = {}) {
  const middleware = createAppMiddleware({ db, envOverrides });
  const rootDir = fs.existsSync(distDir) ? fs.realpathSync(distDir) : path.resolve(distDir);

  const server = http.createServer((req, res) => {
    Promise.resolve(
      middleware(req, res, () => {
        const method = (req.method || 'GET').toUpperCase();
        if (method !== 'GET' && method !== 'HEAD') {
          res.writeHead(405, {
            ...SECURITY_HEADERS,
            'Content-Type': 'text/plain; charset=utf-8',
            Allow: 'GET, HEAD',
          });
          res.end('Método no permitido');
          return;
        }

        const urlObj = parseRequestUrlSafe(req);
        if (!urlObj) {
          res.writeHead(400, {
            ...SECURITY_HEADERS,
            'Content-Type': 'text/plain; charset=utf-8',
          });
          res.end('Solicitud inválida');
          return;
        }

        let decodedPathname;
        try {
          decodedPathname = decodeURIComponent(urlObj.pathname);
        } catch {
          res.writeHead(400, {
            ...SECURITY_HEADERS,
            'Content-Type': 'text/plain; charset=utf-8',
          });
          res.end('Ruta inválida');
          return;
        }

        if (decodedPathname.includes('\0')) {
          res.writeHead(400, {
            ...SECURITY_HEADERS,
            'Content-Type': 'text/plain; charset=utf-8',
          });
          res.end('Ruta inválida');
          return;
        }

        let relPath = decodedPathname.replace(/^\/+/, '');
        if (!relPath) relPath = 'index.html';

        const candidates = [
          path.join(rootDir, relPath),
          path.join(rootDir, relPath, 'index.html'),
          path.join(rootDir, `${relPath}.html`),
        ];

        for (const filePath of candidates) {
          const resolved = path.resolve(filePath);
          if (resolved !== rootDir && !resolved.startsWith(rootDir + path.sep)) continue;
          if (!fs.existsSync(resolved)) continue;
          let realFile;
          try {
            realFile = fs.realpathSync(resolved);
          } catch {
            continue;
          }
          if (realFile !== rootDir && !realFile.startsWith(rootDir + path.sep)) continue;

          let stat;
          try {
            stat = fs.statSync(realFile);
          } catch {
            continue;
          }
          if (!stat.isFile()) continue;

          const ext = path.extname(realFile).toLowerCase();
          res.writeHead(200, {
            ...SECURITY_HEADERS,
            'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
          });
          if (method === 'HEAD') {
            res.end();
          } else {
            const stream = fs.createReadStream(realFile);
            stream.on('error', (err) => {
              console.error('[Static Stream Error]', err);
              if (!res.headersSent) {
                res.writeHead(500, {
                  ...SECURITY_HEADERS,
                  'Content-Type': 'text/plain; charset=utf-8',
                });
              }
              res.end();
            });
            res.on('close', () => {
              if (!stream.destroyed) stream.destroy();
            });
            stream.pipe(res);
          }
          return;
        }

        res.writeHead(404, {
          ...SECURITY_HEADERS,
          'Content-Type': 'text/plain; charset=utf-8',
        });
        res.end('Página no encontrada');
      }),
    ).catch((err) => {
      console.error('[Server Unhandled Error]', err);
      if (!res.headersSent) {
        res.writeHead(500, {
          ...SECURITY_HEADERS,
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        });
      }
      res.end(JSON.stringify({ error: 'Error interno del servidor.' }));
    });
  });

  server.headersTimeout = 15000;
  server.requestTimeout = 30000;
  server.keepAliveTimeout = 5000;

  return server;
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
