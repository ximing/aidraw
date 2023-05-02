/// <reference types="vitest/config" />
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // M1 过渡：demo 直接引用包源码（M4 切 dist）
  resolve: { alias: { '@gmi/xdraw-core': path.resolve(__dirname, '../../packages/xdraw-core/src') } },
  test: { environment: 'node', include: ['src/**/*.test.{ts,tsx}'] },
});
