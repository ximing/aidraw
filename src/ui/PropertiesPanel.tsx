import { useState, type ChangeEvent, type FocusEvent, type PointerEvent, type ReactNode } from 'react';
import { useEditorStore } from '../store/editorStore';
import type { Edge, LineStyle, ShapeNode } from '../core/model/types';
import { alignNodes, distributeNodes, type AlignMode, type NodeUpdate } from '../core/geometry/align';
import { normalizeAngle } from '../core/model/factories';

type NodeAttrs = Partial<Omit<ShapeNode, 'id'>>;
type EdgeAttrs = Partial<Omit<Edge, 'id'>>;

const begin = () => useEditorStore.getState().beginTransient('修改属性');
const end = () => useEditorStore.getState().endTransient();

const transientProps = {
  onFocus: (_e: FocusEvent) => begin(),
  onPointerDown: (_e: PointerEvent) => begin(),
  onBlur: (_e: FocusEvent) => end(),
};

const inputClass = 'w-full min-w-0 rounded-lg px-1 py-0.5 text-xs outline-none';
const inputStyle = { background: 'transparent', color: 'var(--text)' };

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2 px-3 py-1">
      <span className="w-8 shrink-0 text-xs opacity-70">{label}</span>
      <div className="flex flex-1 items-center gap-1">{children}</div>
    </div>
  );
}

function NumberInput({ value, onValue }: { value: number; onValue: (n: number) => void }) {
  // 本地草稿态：编辑期间回显草稿，避免受控回弹吞掉小数点/负号/清空
  const [draft, setDraft] = useState<string | null>(null);

  const parse = (s: string): number | null => {
    if (s.trim() === '') return null;
    const n = Number(s);
    // 拒绝 NaN 与 ±Infinity（如 'Infinity'/'1e999'）：非有限值入档后 importJSON 会拒绝整个文档
    return Number.isFinite(n) ? n : null;
  };

  const commit = () => {
    if (draft !== null) {
      const n = parse(draft);
      if (n !== null && n !== value) onValue(n); // 非法草稿回滚为 store 值
      setDraft(null);
    }
    end();
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      value={draft ?? String(value)}
      onPointerDown={() => begin()}
      onFocus={() => {
        begin();
        setDraft(String(value));
      }}
      onChange={(e: ChangeEvent<HTMLInputElement>) => {
        const s = e.target.value;
        setDraft(s);
        const n = parse(s);
        if (n !== null) onValue(n); // 草稿合法时乐观 dispatch，回显始终用草稿
      }}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          commit();
          e.currentTarget.blur();
        }
      }}
      className={inputClass}
      style={inputStyle}
    />
  );
}

const colorValue = (v: string) => (/^#[0-9a-fA-F]{6}$/.test(v) ? v : '#ffffff');

function ColorInput({ value, onValue }: { value: string; onValue: (v: string) => void }) {
  return (
    <input
      type="color"
      value={colorValue(value)}
      {...transientProps}
      onChange={(e: ChangeEvent<HTMLInputElement>) => onValue(e.target.value)}
      className="h-6 w-10 cursor-pointer border-0 p-0"
      style={{ background: 'transparent' }}
    />
  );
}

const ALIGN_BUTTONS: { mode: AlignMode; label: string }[] = [
  { mode: 'left', label: '左对齐' },
  { mode: 'centerX', label: '居中' },
  { mode: 'right', label: '右对齐' },
  { mode: 'top', label: '顶对齐' },
  { mode: 'centerY', label: '垂直居中' },
  { mode: 'bottom', label: '底对齐' },
];
const DISTRIBUTE_BUTTONS: { axis: 'h' | 'v'; label: string }[] = [
  { axis: 'h', label: '水平分布' },
  { axis: 'v', label: '垂直分布' },
];

const alignBtnClass =
  'rounded-lg px-2 py-1 text-xs border cursor-pointer hover:bg-[var(--hover-bg)] active:opacity-60';
const alignBtnStyle = { borderColor: 'var(--panel-border)', color: 'var(--text)' };

function SingleNodeEditor({ node, pageId }: { node: ShapeNode; pageId: string }) {
  const dispatch = useEditorStore((s) => s.dispatch);
  const update = (attrs: NodeAttrs) =>
    dispatch({ steps: [{ kind: 'updateNode', pageId, id: node.id, attrs }], label: '修改属性' });

  return (
    <>
      <div className="px-3 pt-2 pb-1 text-xs font-medium opacity-70">属性</div>
      <Row label="位置">
        <NumberInput value={node.x} onValue={(n) => update({ x: n })} />
        <NumberInput value={node.y} onValue={(n) => update({ y: n })} />
      </Row>
      <Row label="尺寸">
        <NumberInput value={node.width} onValue={(n) => update({ width: n })} />
        <NumberInput value={node.height} onValue={(n) => update({ height: n })} />
      </Row>
      <Row label="角度">
        {/* 任意有限数均归一到 [0,360)；NaN/Infinity 由 NumberInput 拒绝 */}
        <NumberInput value={node.rotation} onValue={(n) => update({ rotation: normalizeAngle(n) })} />
      </Row>
      <Row label="填充">
        <ColorInput value={node.fill} onValue={(v) => update({ fill: v })} />
      </Row>
      <Row label="描边">
        <ColorInput value={node.stroke} onValue={(v) => update({ stroke: v })} />
        <NumberInput value={node.strokeWidth} onValue={(n) => update({ strokeWidth: n })} />
      </Row>
      <Row label="字号">
        <NumberInput value={node.fontSize} onValue={(n) => update({ fontSize: n })} />
      </Row>
      <div className="px-3 py-1">
        <div className="mb-0.5 text-xs opacity-70">文本</div>
        <textarea
          value={node.text}
          rows={3}
          {...transientProps}
          onChange={(e: ChangeEvent<HTMLTextAreaElement>) => update({ text: e.target.value })}
          className={`${inputClass} resize-none`}
          style={inputStyle}
        />
      </div>
    </>
  );
}

const LINE_STYLE_OPTIONS: { value: LineStyle; label: string }[] = [
  { value: 'orthogonal', label: '正交' },
  { value: 'straight', label: '直线' },
  { value: 'curved', label: '曲线' },
];

function SingleEdgeEditor({ edge, pageId }: { edge: Edge; pageId: string }) {
  const dispatch = useEditorStore((s) => s.dispatch);
  const update = (attrs: EdgeAttrs) =>
    dispatch({ steps: [{ kind: 'updateEdge', pageId, id: edge.id, attrs }], label: '修改边样式' });

  return (
    <>
      <div className="px-3 pt-2 pb-1 text-xs font-medium opacity-70">边样式</div>
      <Row label="线型">
        <select
          value={edge.lineStyle}
          {...transientProps}
          onChange={(e: ChangeEvent<HTMLSelectElement>) => update({ lineStyle: e.target.value as LineStyle })}
          className={inputClass}
          style={inputStyle}
        >
          {LINE_STYLE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </Row>
      <Row label="虚线">
        <input
          type="checkbox"
          data-edge-attr="dash"
          checked={edge.dash}
          {...transientProps}
          onChange={(e: ChangeEvent<HTMLInputElement>) => update({ dash: e.target.checked })}
        />
      </Row>
      <Row label="箭头">
        <label className="flex items-center gap-1 text-xs">
          <input
            type="checkbox"
            data-edge-attr="arrowStart"
            checked={edge.arrowStart}
            {...transientProps}
            onChange={(e: ChangeEvent<HTMLInputElement>) => update({ arrowStart: e.target.checked })}
          />
          起点
        </label>
        <label className="flex items-center gap-1 text-xs">
          <input
            type="checkbox"
            data-edge-attr="arrowEnd"
            checked={edge.arrowEnd}
            {...transientProps}
            onChange={(e: ChangeEvent<HTMLInputElement>) => update({ arrowEnd: e.target.checked })}
          />
          终点
        </label>
      </Row>
      <Row label="颜色">
        <ColorInput value={edge.stroke} onValue={(v) => update({ stroke: v })} />
      </Row>
      <Row label="粗细">
        <NumberInput value={edge.strokeWidth} onValue={(n) => update({ strokeWidth: n })} />
      </Row>
    </>
  );
}

function MultiSelection({ nodes, pageId }: { nodes: ShapeNode[]; pageId: string }) {
  const dispatch = useEditorStore((s) => s.dispatch);

  // 对齐/分布均为单条 Transaction（多个 updateNode），一次撤销即可还原
  const applyUpdates = (updates: NodeUpdate[], label: string) => {
    if (updates.length === 0) return;
    dispatch({
      steps: updates.map((u) => ({ kind: 'updateNode' as const, pageId, id: u.id, attrs: u.attrs })),
      label,
    });
  };

  return (
    <>
      <div className="px-3 pt-2 pb-1 text-xs font-medium opacity-70">已选中 {nodes.length} 个对象</div>
      <div className="flex flex-wrap gap-1 px-3 py-1">
        {ALIGN_BUTTONS.map(({ mode, label }) => (
          <button key={mode} type="button" data-align={mode} title={label}
            onClick={() => applyUpdates(alignNodes(nodes, mode), '对齐')}
            className={alignBtnClass} style={alignBtnStyle}>
            {label}
          </button>
        ))}
        {DISTRIBUTE_BUTTONS.map(({ axis, label }) => (
          // 分布至少需 3 个节点（两端固定、中间等距），<3 时禁用
          <button key={axis} type="button" data-distribute={axis} title={label}
            disabled={nodes.length < 3}
            onClick={() => applyUpdates(distributeNodes(nodes, axis), '分布')}
            className={`${alignBtnClass} disabled:cursor-default disabled:opacity-40`} style={alignBtnStyle}>
            {label}
          </button>
        ))}
      </div>
    </>
  );
}

export function PropertiesPanel() {
  const state = useEditorStore((s) => s.state);
  const pageId = state.meta.currentPageId;
  const page = state.doc.pages.find((p) => p.id === pageId);
  const { nodeIds, edgeIds } = state.selection;

  const singleNode =
    nodeIds.length === 1 && edgeIds.length === 0 ? page?.nodes[nodeIds[0]] : undefined;
  const singleEdge =
    edgeIds.length === 1 && nodeIds.length === 0 ? page?.edges[edgeIds[0]] : undefined;

  const selectedNodes = page
    ? nodeIds.map((id) => page.nodes[id]).filter((n): n is ShapeNode => n !== undefined)
    : [];

  return (
    <aside
      className="flex h-full w-[260px] flex-col border-l"
      style={{ background: 'var(--panel-bg)', borderColor: 'var(--panel-border)', color: 'var(--text)' }}
    >
      {singleNode ? (
        <SingleNodeEditor node={singleNode} pageId={pageId} />
      ) : singleEdge ? (
        <SingleEdgeEditor edge={singleEdge} pageId={pageId} />
      ) : selectedNodes.length > 1 ? (
        <MultiSelection nodes={selectedNodes} pageId={pageId} />
      ) : (
        <div className="px-3 pt-4 text-center text-xs opacity-50">未选中对象</div>
      )}
    </aside>
  );
}
