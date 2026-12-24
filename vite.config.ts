import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  server: { port: 5190, strictPort: true },
  build: {
    rollupOptions: { input: { main: resolve(import.meta.dirname, 'index.html'), replay: resolve(import.meta.dirname, 'replay.html') } },
  },
});
