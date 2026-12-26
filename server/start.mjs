import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getEnvConfig } from './env.mjs';
import {
  buildSecurityHeaders,
  createAppMiddleware,
  getResponseSecurityHeaders,
  matchProtectedPage,
} from './middleware.mjs';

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

// Weak validators describe the file version, not a cryptographic content hash.
// Private pages always bypass conditional caching.
function publicFileHeaders(stat) {
  return {
    ETag: `W/"${stat.size.toString(16)}-${Math.trunc(stat.mtimeMs).toString(16)}"`,
    'Last-Modified': stat.mtime.toUTCString(),
  };
}

function isNotModified(headers, validators) {
  const tags = headers['if-none-match'];
  if (typeof tags === 'string') {
    const tag = validators.ETag.replace(/^W\//, '');
    return tags.split(',').some(value => {
      const candidate = value.trim();
      return candidate === '*' || candidate.replace(/^W\//, '') === tag;
    });
  }
  const modifiedSince = headers['if-modified-since'];
  if (typeof modifiedSince !== 'string') return false;
  const since = Date.parse(modifiedSince);
  return Number.isFinite(since) && Date.parse(validators['Last-Modified']) <= since;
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
    Promise.resolve(
      middleware(req, res, async () => {
        const secHeaders = getResponseSecurityHeaders(res) || buildSecurityHeaders(req, config);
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

        const rawUrl = typeof req.url === 'string' && req.url.length > 0 ? req.url : '/';
        const decodedPathname = decodeURIComponent(
          new URL(rawUrl, 'http://localhost').pathname,
        );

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

        const isPrivatePagePath = Boolean(matchProtectedPage(decodedPathname));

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

          const validators = isPrivatePagePath ? {} : publicFileHeaders(stat);
          if (!isPrivatePagePath && isNotModified(req.headers, validators)) {
            res.writeHead(304, { ...secHeaders, ...cacheHeaders, ...validators });
            res.end();
            return;
          }

          res.writeHead(200, {
            ...secHeaders,
            ...cacheHeaders,
            ...validators,
            'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
            'Content-Length': stat.size,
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
      const secHeaders = getResponseSecurityHeaders(res) || buildSecurityHeaders(req, config);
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
