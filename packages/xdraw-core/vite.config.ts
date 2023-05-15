/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    // 注意：lib build 按 package.json sideEffects 树摇副作用模块；basic/flow 形状注册（factories.ts 副作用导入）
    // 已在 package.json sideEffects 白名单中，删除会导致 dist 运行时 unregistered shape type（Task 10 复验发现）
    lib: {
      // styles 入口仅用于把 src/index.css 拉入构建图以产出 dist/style.css（barrel 不注入样式）；
      // 其 JS 产物是 0B 空 stub，build 脚本末尾 rm 掉（exports 无映射，不随包发布）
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
