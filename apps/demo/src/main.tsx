import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
// demo 样式入口：index.css 内先引库预编译样式（dist/style.css），再由 demo 侧 Tailwind 扫描补 demo 自有 class
// （库 dist 只扫 lib src，h-screen/z-30 等 demo class 不在其中——Task 10 fix round 1）
import './index.css'

// 启动恢复/自动保存/bridge/主题均由 App 以受控方式接线（Task 6）：
// theme 经 getStoredTheme 同步入 state，initialDoc ready 后才挂载编辑器，首帧无闪烁
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
