import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getEnvConfig } from './env.mjs';
import { buildSecurityHeaders, createAppMiddleware } from './middleware.mjs';

const MAX_REQUEST_URL_LENGTH = 2048;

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
  const config = getEnvConfig(envOverrides);
  const middleware = createAppMiddleware({ db, envOverrides });
  const rootDir = fs.existsSync(distDir) ? fs.realpathSync(distDir) : path.resolve(distDir);

  const server = http.createServer((req, res) => {
    const secHeaders = buildSecurityHeaders(req, config);

    Promise.resolve(
      middleware(req, res, async () => {
        const method = (req.method || 'GET').toUpperCase();
        if (method !== 'GET' && method !== 'HEAD') {
          res.writeHead(405, {
            ...secHeaders,
            'Content-Type': 'text/plain; charset=utf-8',
            Allow: 'GET, HEAD',
          });
          res.end('Método no permitido');
          return;
        }

        if (typeof req.url === 'string' && req.url.length > MAX_REQUEST_URL_LENGTH) {
          res.writeHead(414, {
            ...secHeaders,
            'Content-Type': 'text/plain; charset=utf-8',
          });
          res.end('URL demasiado extensa');
          return;
        }

        const urlObj = parseRequestUrlSafe(req);
        if (!urlObj) {
          res.writeHead(400, {
            ...secHeaders,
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
            ...secHeaders,
            'Content-Type': 'text/plain; charset=utf-8',
          });
          res.end('Ruta inválida');
          return;
        }

        if (/[\u0000-\u001f\u007f\\]/.test(decodedPathname)) {
          res.writeHead(400, {
            ...secHeaders,
            'Content-Type': 'text/plain; charset=utf-8',
          });
          res.end('Ruta inválida');
          return;
        }

        let relPath = decodedPathname.replace(/^\/+/, '');
        if (!relPath) relPath = 'index.html';

        // Never serve dotfiles or hidden segments from dist/
        if (relPath.split('/').some((seg) => seg.startsWith('.'))) {
          res.writeHead(404, {
            ...secHeaders,
            'Content-Type': 'text/plain; charset=utf-8',
          });
          res.end('Página no encontrada');
          return;
        }

        const lowerPath = decodedPathname.toLowerCase();
        const isPrivatePagePath =
          lowerPath === '/panel' ||
          lowerPath.startsWith('/panel/') ||
          lowerPath === '/mi-perfil' ||
          lowerPath.startsWith('/mi-perfil/') ||
          lowerPath === '/mis-pedidos' ||
          lowerPath.startsWith('/mis-pedidos/');

        const candidates = [
          path.join(rootDir, relPath),
          path.join(rootDir, relPath, 'index.html'),
          path.join(rootDir, `${relPath}.html`),
        ];

        for (const filePath of candidates) {
          const resolved = path.resolve(filePath);
          if (resolved !== rootDir && !resolved.startsWith(rootDir + path.sep)) continue;
          let realFile;
          try {
            realFile = await fs.promises.realpath(resolved);
          } catch {
            continue;
          }
          if (realFile !== rootDir && !realFile.startsWith(rootDir + path.sep)) continue;

          let stat;
          try {
            stat = await fs.promises.stat(realFile);
          } catch {
            continue;
          }
          if (!stat.isFile()) continue;

          const ext = path.extname(realFile).toLowerCase();
          const cacheHeaders = isPrivatePagePath
            ? { 'Cache-Control': 'no-store, private', Pragma: 'no-cache' }
            : decodedPathname.startsWith('/_astro/')
              ? { 'Cache-Control': 'public, max-age=31536000, immutable' }
              : ext === '.html'
                ? { 'Cache-Control': 'no-cache' }
                : { 'Cache-Control': 'public, max-age=3600' };

          res.writeHead(200, {
            ...secHeaders,
            ...cacheHeaders,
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
                  ...secHeaders,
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
          ...secHeaders,
          'Content-Type': 'text/plain; charset=utf-8',
        });
        res.end('Página no encontrada');
      }),
    ).catch((err) => {
      console.error('[Server Unhandled Error]', err);
      if (!res.headersSent) {
        res.writeHead(500, {
          ...secHeaders,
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
  server.maxHeadersCount = 64;
  server.maxRequestsPerSocket = 100;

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
