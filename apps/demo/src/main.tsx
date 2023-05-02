import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'

// 启动恢复/自动保存/bridge/主题均由 App 以受控方式接线（Task 6）：
// theme 经 getStoredTheme 同步入 state，initialDoc ready 后才挂载编辑器，首帧无闪烁
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
