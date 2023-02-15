import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { installBridge } from './dev/bridge'
import { loadDocument, startAutosave } from './persistence/autosave'

installBridge()

// 先从 IndexedDB 恢复文档，再渲染并启动自动保存
loadDocument().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
  startAutosave()
})
