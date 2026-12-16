import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { createAppMiddleware } from './server/middleware.mjs';

function pfstudioBackendPlugin() {
  let middleware = null;
  const lazyMiddleware = (req, res, next) => {
    if (!middleware) {
      middleware = createAppMiddleware();
    }
    return middleware(req, res, next);
  };
  return {
    name: 'pfstudio-backend-api-and-guards',
    configureServer(server) {
      server.middlewares.use(lazyMiddleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(lazyMiddleware);
    },
  };
}

export default defineConfig({
  output: 'static',
  server: {
    host: '127.0.0.1',
  },
  integrations: [react()],
  vite: {
    server: {
      host: '127.0.0.1',
      fs: {
        strict: true,
        deny: ['.env', '.env.*', '*.sqlite', '*.sqlite-wal', '*.sqlite-shm', '.git'],
      },
    },
    plugins: [tailwindcss(), pfstudioBackendPlugin()],
  },
});
