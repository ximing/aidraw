/// <reference types="vitest/config" />
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // demo 经公共 barrel 引用包源码（M4 切 dist）；精确文件映射，禁止深路径。
  // 更长键须列在前：rollup alias 字符串键按顺序首个命中（前缀 + '/' 也命中）：
  // styles.css（库化后样式显式导入，Task 10 切 dist 时指向 dist/style.css）→ /core 纯逻辑子路径 → barrel
  resolve: {
    alias: {
      '@gmi/xdraw-core/styles.css': path.resolve(__dirname, '../../packages/xdraw-core/src/index.css'),
      '@gmi/xdraw-core/core': path.resolve(__dirname, '../../packages/xdraw-core/src/core/index.ts'),
      '@gmi/xdraw-core': path.resolve(__dirname, '../../packages/xdraw-core/src/index.ts'),
    },
  },
  test: { environment: 'node', include: ['src/**/*.test.{ts,tsx}'] },
});
