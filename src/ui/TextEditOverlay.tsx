import { useEffect, useRef, useState } from 'react';
import { useEditorStore } from '../store/editorStore';
import { worldToScreen, type Viewport } from '../store/viewport';
import { currentPage } from '../core/state/initial';
import type { ShapeNode } from '../core/model/types';

/** 双击节点后的文本编辑浮层：绝对定位于画布容器之上，跟随 worldToScreen 坐标 */
export function TextEditOverlay() {
  const editingNodeId = useEditorStore((s) => s.editingNodeId);
  const state = useEditorStore((s) => s.state);
  const viewport = useEditorStore((s) => s.viewport);
  if (!editingNodeId) return null;
  const node = currentPage(state).nodes[editingNodeId];
  if (!node) return null;
  // key=node.id：每次进入编辑重挂载，draft 重置为节点当前文本
  return <OverlayEditor key={node.id} node={node} viewport={viewport} />;
}

function OverlayEditor({ node, viewport }: { node: ShapeNode; viewport: Viewport }) {
  const dispatch = useEditorStore((s) => s.dispatch);
  const setEditing = useEditorStore((s) => s.setEditing);
  const pageId = useEditorStore((s) => s.state.meta.currentPageId);
  const [draft, setDraft] = useState(node.text);
  const ref = useRef<HTMLTextAreaElement>(null);
  // done：已提交或已取消，防止 Enter/Escape 后 blur / 卸载清理二次触发
  const doneRef = useRef(false);

  const commit = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    dispatch({
      steps: [{ kind: 'updateNode', pageId, id: node.id, attrs: { text: draft } }],
      label: '编辑文本',
    });
    setEditing(null);
  };
  const cancel = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    setEditing(null);
  };

  // 画布 pointerdown 会同步清除 editingNodeId 导致直接卸载（blur 来不及触发），
  // 故在卸载清理里兜底提交，保证点击画布空白处不丢文本
  const commitRef = useRef(commit);
  useEffect(() => {
    commitRef.current = commit;
  });
  useEffect(() => {
    const el = ref.current;
    if (el) {
      el.focus();
      el.select();
    }
    return () => commitRef.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const zoom = viewport.zoom;
  const pos = worldToScreen(viewport, node.x, node.y);
  const width = node.width * zoom;
  const height = node.height * zoom;
  const fontSize = node.fontSize * zoom;
  // 与 NodeView 的 tspan 排版一致（行高 1.2，整体垂直居中）
  const lineCount = draft.split('\n').length;
  const paddingTop = Math.max(0, (height - lineCount * fontSize * 1.2) / 2);

  return (
    <textarea
      ref={ref}
      data-testid="text-edit-overlay"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        e.stopPropagation(); // 避免触发全局快捷键（M6）
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          commit();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          cancel();
        }
      }}
      onPointerDown={(e) => e.stopPropagation()}
      style={{
        position: 'absolute',
        left: pos.x,
        top: pos.y,
        width,
        height,
        fontSize,
        lineHeight: 1.2,
        textAlign: 'center',
        paddingTop,
        paddingRight: 2,
        paddingBottom: 0,
        paddingLeft: 2,
        boxSizing: 'border-box',
        background: 'transparent',
        color: 'var(--text)',
        border: '1px solid var(--accent)',
        outline: 'none',
        resize: 'none',
        overflow: 'hidden',
        fontFamily: 'sans-serif',
        zIndex: 10,
      }}
    />
  );
}
