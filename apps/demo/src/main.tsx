import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'

// 首帧主题恢复已随 lib theme.ts 移除（过渡期接受一闪；Task 6 由受控 theme prop 恢复）

// loadDocument/startAutosave/installBridge 已移入 App（onReady 拿到 api 后按原顺序执行）
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
