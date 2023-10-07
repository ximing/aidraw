/// <reference types="vitest/config" />
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ command }) => {
  // 开发态直接吃库源码，改界面不用先 build；生产构建仍消费 dist，验证包产物。
  const libRoot = path.resolve(import.meta.dirname, '../../packages/xdraw-core');
  const useSource = command === 'serve';
  return {
  // GitHub Pages 部署在 /<repo>/ 子路径下；开发态保持根路径
  base: command === 'build' ? '/aidraw/' : '/',
  plugins: [react(), tailwindcss()],
  // 更长键须列在前：rollup alias 字符串键按顺序首个命中（前缀 + '/' 也命中）：
  // styles.css（库化后样式显式导入）→ /core 纯逻辑子路径 → barrel
  resolve: {
    alias: {
      '@gmi/xdraw-core/styles.css': path.resolve(libRoot, useSource ? 'src/index.css' : 'dist/style.css'),
      '@gmi/xdraw-core/core': path.resolve(libRoot, useSource ? 'src/core/index.ts' : 'dist/core.js'),
      '@gmi/xdraw-core': path.resolve(libRoot, useSource ? 'src/index.ts' : 'dist/index.js'),
    },
  },
  test: { environment: 'node', include: ['src/**/*.test.{ts,tsx}'] },
  };
});
