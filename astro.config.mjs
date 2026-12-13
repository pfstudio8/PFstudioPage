import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { createAppMiddleware } from './server/middleware.mjs';

function pfstudioBackendPlugin() {
  const middleware = createAppMiddleware();
  return {
    name: 'pfstudio-backend-api-and-guards',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

export default defineConfig({
  output: 'static',
  integrations: [react()],
  vite: {
    plugins: [tailwindcss(), pfstudioBackendPlugin()],
  },
});
