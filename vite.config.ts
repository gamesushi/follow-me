import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';

// FilesetResolver 按固定文件名请求加载器与 wasm，开发和构建使用同一份。
const source = resolve(import.meta.dirname, 'node_modules/@mediapipe/tasks-vision/wasm');
const target = resolve(import.meta.dirname, 'public/mediapipe/wasm');
mkdirSync(target, { recursive: true });
for (const name of readdirSync(source).filter(name => name.startsWith('vision_'))) {
  copyFileSync(resolve(source, name), resolve(target, name));
}

export default defineConfig({
  define: { __LOCAL_REFERENCE__: existsSync(resolve(import.meta.dirname, 'public/ref/doit.mp4')) },
  server: { port: 5190, strictPort: true },
  build: {
    rollupOptions: { input: { main: resolve(import.meta.dirname, 'index.html'), replay: resolve(import.meta.dirname, 'replay.html') } },
  },
});
