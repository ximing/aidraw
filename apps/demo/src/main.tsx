import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { applyTheme, getStoredTheme } from '@gmi/xdraw-core'
import { App } from './App'

// 首帧前应用主题偏好，避免明暗闪烁
applyTheme(getStoredTheme())

// loadDocument/startAutosave/installBridge 已移入 App（onReady 拿到 api 后按原顺序执行）
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
