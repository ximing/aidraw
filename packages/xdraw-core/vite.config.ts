/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    lib: {
      // styles 入口仅用于把 src/index.css 拉入构建图以产出 dist/style.css（barrel 不注入样式）
      entry: { index: 'src/index.ts', core: 'src/core/index.ts', styles: 'src/styles.ts' },
      formats: ['es'],
      cssFileName: 'style',
    },
    rollupOptions: {
      // peerDeps(react/react-dom) 与 dependencies(zustand/immer/lucide-react) 全部 external：
      // 由宿主安装，避免库内打包出重复的 zustand/react 实例；含子路径（zustand/vanilla、react/jsx-runtime 等）
      external: [/^react($|\/)/, /^react-dom($|\/)/, /^zustand($|\/)/, 'immer', /^lucide-react($|\/)/],
    },
    cssCodeSplit: false,
  },
  test: { environment: 'node', include: ['src/**/*.test.{ts,tsx}'] },
});
