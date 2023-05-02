import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App, applyTheme, getStoredTheme, ErrorBoundary } from '@gmi/xdraw-core'
import { installBridge } from './dev/bridge'
import { loadDocument, startAutosave } from './persistence/autosave'
// DocDrawer 已随持久化迁出库（M1）：作为 App 的兄弟节点渲染（fixed 定位，与库内布局解耦）
import { DocDrawer } from './ui/DocDrawer'

installBridge()
// 首帧前应用主题偏好，避免明暗闪烁
applyTheme(getStoredTheme())

// 先从 IndexedDB 恢复文档，再渲染并启动自动保存
loadDocument().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
      {/* 原库内 App.tsx 中 DocDrawer 位于 ErrorBoundary 内；迁出后单独包一层保持崩溃横幅兜底 */}
      <ErrorBoundary>
        <DocDrawer />
      </ErrorBoundary>
    </StrictMode>,
  )
  startAutosave()
})
