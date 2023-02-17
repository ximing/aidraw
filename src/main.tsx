import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { installBridge } from './dev/bridge'
import { loadDocument, startAutosave } from './persistence/autosave'
import { applyTheme, getStoredTheme } from './ui/theme'

installBridge()
// 首帧前应用主题偏好，避免明暗闪烁
applyTheme(getStoredTheme())

// 先从 IndexedDB 恢复文档，再渲染并启动自动保存
loadDocument().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
  startAutosave()
})
