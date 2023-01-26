import { useState, type ChangeEvent, type FocusEvent, type PointerEvent, type ReactNode } from 'react';
import { useEditorStore } from '../store/editorStore';
import type { ShapeNode } from '../core/model/types';

type NodeAttrs = Partial<Omit<ShapeNode, 'id'>>;

const begin = () => useEditorStore.getState().beginTransient('修改属性');
const end = () => useEditorStore.getState().endTransient();

const transientProps = {
  onFocus: (_e: FocusEvent) => begin(),
  onPointerDown: (_e: PointerEvent) => begin(),
  onBlur: (_e: FocusEvent) => end(),
};

const inputClass = 'w-full min-w-0 rounded px-1 py-0.5 text-xs outline-none';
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
    return Number.isNaN(n) ? null : n;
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

const ALIGN_BUTTONS: { mode: string; label: string }[] = [
  { mode: 'left', label: '左对齐' },
  { mode: 'center', label: '居中' },
  { mode: 'right', label: '右对齐' },
  { mode: 'top', label: '顶对齐' },
  { mode: 'middle', label: '垂直居中' },
  { mode: 'bottom', label: '底对齐' },
];
const DISTRIBUTE_BUTTONS: { axis: string; label: string }[] = [
  { axis: 'horizontal', label: '水平分布' },
  { axis: 'vertical', label: '垂直分布' },
];

const placeholderBtnClass =
  'rounded px-2 py-1 text-xs opacity-50 cursor-not-allowed border';
const placeholderBtnStyle = { borderColor: 'var(--panel-border)', color: 'var(--text)' };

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

function MultiSelection({ count }: { count: number }) {
  return (
    <>
      <div className="px-3 pt-2 pb-1 text-xs font-medium opacity-70">已选中 {count} 个对象</div>
      <div className="flex flex-wrap gap-1 px-3 py-1">
        {ALIGN_BUTTONS.map(({ mode, label }) => (
          <button key={mode} type="button" data-align={mode} disabled title={label}
            className={placeholderBtnClass} style={placeholderBtnStyle}>
            {label}
          </button>
        ))}
        {DISTRIBUTE_BUTTONS.map(({ axis, label }) => (
          <button key={axis} type="button" data-distribute={axis} disabled title={label}
            className={placeholderBtnClass} style={placeholderBtnStyle}>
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

  return (
    <aside
      className="flex h-full w-[260px] flex-col border-l"
      style={{ background: 'var(--panel-bg)', borderColor: 'var(--panel-border)', color: 'var(--text)' }}
    >
      {singleNode ? (
        <SingleNodeEditor node={singleNode} pageId={pageId} />
      ) : nodeIds.length > 1 ? (
        <MultiSelection count={nodeIds.length} />
      ) : (
        <div className="px-3 pt-4 text-center text-xs opacity-50">未选中对象</div>
      )}
    </aside>
  );
}
