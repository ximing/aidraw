import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { useEditorStore } from '../editor/context';
import { worldToScreen, type Viewport } from '../store/viewport';
import { currentPage } from '../core/state/initial';
import { endpointFloat, nodeBBox } from '../core/geometry/bbox';
import { pathMidpoint, routeWithWaypoints } from '../core/geometry/waypoints';
import { applyTextStyle, shiftTextStyles, styleOfRange, type TextStylePatch } from '../core/model/textstyle';
import { StyleToolbar } from './StyleToolbar';
import type { Edge, Point, ShapeNode } from '../core/model/types';

/** 双击节点/边后的文本编辑浮层：绝对定位于画布容器之上，跟随 worldToScreen 坐标 */
export function TextEditOverlay() {
  const editingNodeId = useEditorStore((s) => s.editingNodeId);
  const editingEdgeId = useEditorStore((s) => s.editingEdgeId);
  const state = useEditorStore((s) => s.state);
  const viewport = useEditorStore((s) => s.viewport);
  const page = currentPage(state);
  if (editingNodeId) {
    const node = page.nodes[editingNodeId];
    if (!node) return null;
    // key=node.id：每次进入编辑重挂载，draft 重置为节点当前文本
    return <NodeTextEditor key={node.id} node={node} viewport={viewport} />;
  }
  if (editingEdgeId) {
    const edge = page.edges[editingEdgeId];
    if (!edge) return null;
    const source = page.nodes[edge.source.nodeId];
    const target = page.nodes[edge.target.nodeId];
    if (!source || !target) return null;
    const mid = pathMidpoint(
      routeWithWaypoints(
        { bbox: nodeBBox(source), anchor: edge.source.anchor, float: endpointFloat(edge.source) },
        { bbox: nodeBBox(target), anchor: edge.target.anchor, float: endpointFloat(edge.target) },
        edge.waypoints,
      ),
    );
    return <EdgeLabelEditor key={edge.id} edge={edge} mid={mid} viewport={viewport} />;
  }
  return null;
}

/**
 * 浮层编辑共享逻辑：draft 状态、挂载聚焦全选、外部 pointerdown 捕获提交、
 * Enter/Escape（跳过 IME 组合）处理。布局排版由调用方负责。
 */
function useTextOverlay(initial: string, onCommit: (draft: string) => void, onClose: () => void) {
  const [draft, setDraft] = useState(initial);
  const ref = useRef<HTMLTextAreaElement>(null);
  // done：已提交或已取消，防止 Enter/Escape、外部 pointerdown、blur 多路径重复触发
  const doneRef = useRef(false);

  const commit = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    // 未修改时不 dispatch，避免产生空的编辑历史
    if (draft !== initial) onCommit(draft);
    onClose();
  };
  const cancel = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    onClose();
  };

  // commit 每渲染更新，供只注册一次的监听器拿到最新 draft
  const commitRef = useRef(commit);
  useEffect(() => {
    commitRef.current = commit;
  });

  useEffect(() => {
    const el = ref.current;
    if (el) {
      el.focus();
      el.select();
      // 程序化 select() 不触发 React onSelect 依赖的 selectionchange。
      // keyup 是工具条同步选区的既有路径（测试同样用它补 selectionchange）。
      el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
    }
    // 捕获阶段监听外部 pointerdown：先于画布 React onPointerDown（其会同步清除
    // 编辑态使本组件在 blur 前卸载）执行，显式提交，保证点击画布不丢文本。
    // cleanup 只做移除监听，无任何 store 副作用 → StrictMode 双调用安全。
    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return; // 仅左键提交，右键留待上下文菜单
      if (e.target instanceof Node && ref.current?.contains(e.target)) return;
      // 点击样式工具条（B/I/字号/对齐）不提交，保持编辑态
      if (e.target instanceof HTMLElement && e.target.closest('[data-style-toolbar]')) return;
      commitRef.current();
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    return () => window.removeEventListener('pointerdown', onPointerDown, true);
  }, []);

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    e.stopPropagation(); // 避免触发全局快捷键（M6）
    // CJK IME 组合中 Enter/Escape 归属于输入法，不得提交/取消
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      commit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cancel();
    }
  };

  return { draft, setDraft, ref, commit, onKeyDown };
}

const baseStyle: CSSProperties = {
  position: 'absolute',
  lineHeight: 1.2,
  textAlign: 'center',
  boxSizing: 'border-box',
  background: 'transparent',
  color: 'var(--text-primary)',
  border: '1px solid var(--accent)',
  borderRadius: 'var(--radius-s)',
  outline: 'none',
  resize: 'none',
  overflow: 'hidden',
  fontFamily: 'sans-serif',
  zIndex: 10,
};

function NodeTextEditor({ node, viewport }: { node: ShapeNode; viewport: Viewport }) {
  const dispatch = useEditorStore((s) => s.dispatch);
  const setEditing = useEditorStore((s) => s.setEditing);
  const pageId = useEditorStore((s) => s.state.meta.currentPageId);
  const { draft, setDraft, ref, commit, onKeyDown } = useTextOverlay(
    node.text,
    // 文本提交时同步修正 textStyles 偏移（插入/删除/替换的区间平移收缩）
    (text) =>
      dispatch({
        steps: [
          {
            kind: 'updateNode',
            pageId,
            id: node.id,
            attrs: { text, textStyles: shiftTextStyles(node.text, text, node.textStyles) },
          },
        ],
        label: '编辑文本',
      }),
    () => setEditing(null),
  );

  // 选区（draft 字符下标）；有选区时弹出 StyleToolbar。
  // 进入编辑会 select() 全选，初始选区与之对齐，避免等一次不会来的 selectionchange。
  const [sel, setSel] = useState<{ s: number; e: number } | null>(() =>
    node.text.length > 0 ? { s: 0, e: node.text.length } : null,
  );
  // select 为主（浏览器原生），keyup/mouseup 兜底键盘/鼠标选区变化
  const updateSel = (t: HTMLTextAreaElement) => {
    const next = t.selectionStart < t.selectionEnd ? { s: t.selectionStart, e: t.selectionEnd } : null;
    setSel((prev) => (prev?.s === next?.s && prev?.e === next?.e ? prev : next));
  };

  // textStyles 以已提交文本为坐标系；draft 未提交时先平移到 draft 坐标再应用样式
  const baseRanges =
    draft === node.text ? node.textStyles : shiftTextStyles(node.text, draft, node.textStyles);
  const uniform = sel ? styleOfRange(baseRanges, sel.s, sel.e) : null;

  const applyPatch = (patch: TextStylePatch) => {
    if (!sel) return;
    const attrs: Partial<Omit<ShapeNode, 'id'>> = {
      textStyles: applyTextStyle(baseRanges, sel.s, sel.e, patch),
    };
    // draft 未提交时随同事务提交文本，保证样式区间落在新文本坐标系
    if (draft !== node.text) attrs.text = draft;
    dispatch({
      steps: [{ kind: 'updateNode', pageId, id: node.id, attrs }],
      label: '文字样式',
    });
  };

  const applyAlign = (textAlign: ShapeNode['textAlign']) => {
    if (textAlign === node.textAlign) return;
    dispatch({
      steps: [{ kind: 'updateNode', pageId, id: node.id, attrs: { textAlign } }],
      label: '文字样式',
    });
  };

  // 字号 Escape 完整取消：input 聚焦时快照已提交的 text 与 textStyles；
  // Escape 恢复快照——乐观提交连带拖入的文本提交一并还原（textarea 草稿不受影响）
  const fsSnapshot = useRef<{ text: string; textStyles: ShapeNode['textStyles'] } | null>(null);
  const snapshotFontSize = () => {
    fsSnapshot.current = { text: node.text, textStyles: node.textStyles };
  };
  const rollbackFontSize = () => {
    const snap = fsSnapshot.current;
    fsSnapshot.current = null;
    // 聚焦期间无乐观提交（textStyles 引用未变）时不产生历史
    if (!snap || snap.textStyles === node.textStyles) return;
    dispatch({
      steps: [{ kind: 'updateNode', pageId, id: node.id, attrs: { text: snap.text, textStyles: snap.textStyles } }],
      label: '文字样式',
    });
  };

  const zoom = viewport.zoom;
  const pos = worldToScreen(viewport, node.x, node.y);
  const width = node.width * zoom;
  const height = node.height * zoom;
  const fontSize = node.fontSize * zoom;
  // 与 NodeView 的 tspan 排版一致（行高 node.lineHeight，整体垂直居中）；
  // 编辑态显示纯文本行（无列表前缀），行数与画布 1:1，居中计算不受影响
  const lineCount = draft.split('\n').length;
  const paddingTop = Math.max(0, (height - lineCount * fontSize * node.lineHeight) / 2);

  return (
    <>
      {sel && (
        <StyleToolbar
          // 选区变化即重挂载：字号草稿与已提交值守卫随选区重置（A 选区设 20 后，B 选区再设 20 仍生效）
          key={`${sel.s}:${sel.e}`}
          left={pos.x}
          top={pos.y}
          uniform={uniform}
          fallbackFontSize={node.fontSize}
          textAlign={node.textAlign}
          onPatch={applyPatch}
          onAlign={applyAlign}
          onFontSizeFocus={snapshotFontSize}
          onFontSizeCancel={rollbackFontSize}
        />
      )}
      <textarea
        ref={ref}
        data-testid="text-edit-overlay"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onSelect={(e) => updateSel(e.currentTarget)}
        onKeyUp={(e) => updateSel(e.currentTarget)}
        onMouseUp={(e) => updateSel(e.currentTarget)}
        onBlur={(e) => {
          // 焦点移入工具条（字号输入框）不提交
          const t = e.relatedTarget;
          if (t instanceof HTMLElement && t.closest('[data-style-toolbar]')) return;
          commit();
        }}
        onKeyDown={onKeyDown}
        onPointerDown={(e) => e.stopPropagation()}
        style={{
          ...baseStyle,
          left: pos.x,
          top: pos.y,
          width,
          height,
          fontSize,
          lineHeight: node.lineHeight,
          paddingTop,
          paddingRight: 2,
          paddingBottom: 0,
          paddingLeft: 2,
        }}
      />
    </>
  );
}

function EdgeLabelEditor({ edge, mid, viewport }: { edge: Edge; mid: Point; viewport: Viewport }) {
  const dispatch = useEditorStore((s) => s.dispatch);
  const setEditingEdge = useEditorStore((s) => s.setEditingEdge);
  const pageId = useEditorStore((s) => s.state.meta.currentPageId);
  const { draft, setDraft, ref, commit, onKeyDown } = useTextOverlay(
    edge.label,
    (text) =>
      dispatch({
        steps: [{ kind: 'updateEdge', pageId, id: edge.id, attrs: { label: text } }],
        label: '编辑标签',
      }),
    () => setEditingEdge(null),
  );

  // 浮层居中于边路径中点，固定宽 160（屏幕像素）；白底保证压线可读
  const pos = worldToScreen(viewport, mid.x, mid.y);
  const fontSize = 12;
  const lineCount = draft.split('\n').length;

  return (
    <textarea
      ref={ref}
      data-testid="text-edit-overlay"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={onKeyDown}
      onPointerDown={(e) => e.stopPropagation()}
      style={{
        ...baseStyle,
        left: pos.x,
        top: pos.y,
        width: 160,
        height: lineCount * fontSize * 1.2 + 8,
        fontSize,
        padding: 4,
        transform: 'translate(-50%, -50%)',
        background: 'var(--bg-panel)',
        borderRadius: 'var(--radius-m)',
        boxShadow: 'var(--shadow-2)',
      }}
    />
  );
}
