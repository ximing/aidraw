import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AidrawEditor,
  ErrorBoundary,
  type AidrawHandle,
  type DiagramDoc,
} from '@gmi/xdraw-core';
import { createDoc } from '@gmi/xdraw-core/core';
import { installBridge } from './dev/bridge';
import { flushSave, loadCurrentDocument, scheduleSave } from './persistence/autosave';
import { createDocument, loadDocumentById, setCurrentDocId } from './persistence/documents';
import { getStoredTheme, setStoredTheme, type Theme } from './theme';
import { DocDrawer } from './ui/DocDrawer';

/**
 * demo 壳（M3 受控形态）：持久化（IndexedDB 自动保存/多文档）正式归宿主。
 * - 启动：loadCurrentDocument 恢复 → initialDoc + key={docId} 受控挂载；库空则新建并落库
 * - 保存：onChange 直挂 scheduleSave（防抖 800ms 写当前 docId）
 * - 切换/新建/删除回落：onSwitch 内 flushSave → 读新 doc → 换 key 重挂载
 * - 首帧无闪烁：initialDoc 与 theme 同步 ready 前不渲染编辑器（替代旧 visibility 门控——
 *   门控让编辑器先挂空 store 再 replaceDoc，受控形态下挂载即正确文档，门控已无谓）
 */
export function App() {
  const [docId, setDocId] = useState<string | null>(null);
  const [initialDoc, setInitialDoc] = useState<DiagramDoc | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [theme, setTheme] = useState<Theme>(getStoredTheme());
  const handleRef = useRef<AidrawHandle | null>(null);
  // StrictMode 双跑 effect 守卫：启动恢复/新建落库只执行一次（否则空库路径会重复建文档）
  const bootedRef = useRef(false);

  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;
    void (async () => {
      const restored = await loadCurrentDocument();
      if (restored) {
        setDocId(restored.id);
        setInitialDoc(restored.doc);
        return;
      }
      // 库为空（或全部损坏回落失败）：新建空文档并立即落库，后续防抖保存写入该 id
      const doc = createDoc();
      const id = await createDocument(doc.name, doc);
      setCurrentDocId(id);
      setDocId(id);
      setInitialDoc(doc);
    })();
  }, []);

  // 回调全部 useCallback 稳定化：AidrawEditor 的 config memo/订阅闭包依赖引用稳定
  const handleThemeChange = useCallback((t: Theme) => {
    setTheme(t);
    setStoredTheme(t);
  }, []);

  const openDocuments = useCallback(() => setDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  const onReady = useCallback((h: AidrawHandle) => {
    handleRef.current = h;
    installBridge(h);
    // 防御性冲刷：正常切换路径（switchDocument/删除回落）在 setDocId 前已 flushSave，
    // 此处恒为 no-op；仅兜住未来「未 flush 即重挂载」的路径——新编辑器就绪时立即落盘
    // pending 写入，胜过放任 800ms 防抖定时器在重挂载后才触发
    void flushSave();
  }, []);

  // 切换文档：flush 旧文档防抖挂起写入 → 读新文档 → 换 key 重挂载；
  // 失败（损坏/不存在）保持抽屉打开 + console.warn（保留既有「switchTo 失败保持抽屉」语义）
  const switchDocument = useCallback(async (id: string) => {
    await flushSave();
    const doc = await loadDocumentById(id);
    if (!doc) {
      console.warn('[aidraw] 打开文档失败，抽屉保持打开:', id);
      return;
    }
    setDocId(id);
    setInitialDoc(doc);
    setDrawerOpen(false);
  }, []);

  // 重命名当前文档：内存 doc.name 走 Transaction（顶栏随之刷新，进历史可撤销）
  const renameCurrentDoc = useCallback((name: string) => {
    handleRef.current?.dispatch({ steps: [{ kind: 'renameDoc', name }], label: '重命名文档' });
  }, []);

  if (!initialDoc || !docId) return null;

  return (
    <div className={`xdraw-root${theme === 'dark' ? ' dark' : ''} flex h-screen w-screen overflow-hidden`}>
      <AidrawEditor
        key={docId}
        initialDoc={initialDoc}
        theme={theme}
        onThemeChange={handleThemeChange}
        onChange={scheduleSave}
        onOpenDocuments={openDocuments}
        onReady={onReady}
      />
      {/* DocDrawer 在编辑器外渲染（Task 7 的 xdraw-root CSS 作用域已前置到本 wrapper）；
          原库内 App.tsx 中 DocDrawer 位于 ErrorBoundary 内，迁出后单独包一层保持崩溃横幅兜底 */}
      {drawerOpen && (
        <ErrorBoundary>
          <DocDrawer
            currentId={docId}
            onSwitch={switchDocument}
            onClose={closeDrawer}
            onRenameCurrent={renameCurrentDoc}
          />
        </ErrorBoundary>
      )}
    </div>
  );
}
