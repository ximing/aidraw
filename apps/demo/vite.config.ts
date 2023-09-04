/// <reference types="vitest/config" />
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ command }) => ({
  // GitHub Pages 部署在 /<repo>/ 子路径下；开发态保持根路径
  base: command === 'build' ? '/aidraw/' : '/',
  plugins: [react(), tailwindcss()],
  // demo 消费库构建产物 dist（Task 10）：验证打包产物真实可用。
  // 开发热更新可切回 src 路径（见 Task 1-8 历史：styles.css→src/index.css、/core→src/core/index.ts、barrel→src/index.ts）。
  // 更长键须列在前：rollup alias 字符串键按顺序首个命中（前缀 + '/' 也命中）：
  // styles.css（库化后样式显式导入）→ /core 纯逻辑子路径 → barrel
  resolve: {
    alias: {
      '@gmi/xdraw-core/styles.css': path.resolve(import.meta.dirname, '../../packages/xdraw-core/dist/style.css'),
      '@gmi/xdraw-core/core': path.resolve(import.meta.dirname, '../../packages/xdraw-core/dist/core.js'),
      '@gmi/xdraw-core': path.resolve(import.meta.dirname, '../../packages/xdraw-core/dist/index.js'),
    },
  },
  test: { environment: 'node', include: ['src/**/*.test.{ts,tsx}'] },
}));
