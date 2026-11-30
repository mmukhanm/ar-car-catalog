import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  define: { __BUILD__: JSON.stringify(Date.now().toString(36)) },
  build: { target: 'es2020', chunkSizeWarningLimit: 800 },
  worker: { format: 'es' },
  server: { host: true },
});
