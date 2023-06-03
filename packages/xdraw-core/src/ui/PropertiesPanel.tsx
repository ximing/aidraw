import { type ChangeEvent } from 'react';
import { useEditorStore } from '../editor/context';
import type { Edge, LineStyle, ShapeNode } from '../core/model/types';
import { alignNodes, distributeNodes, type AlignMode, type NodeUpdate } from '../core/geometry/align';
import { normalizeAngle } from '../core/model/factories';
import { Panel, SectionTitle } from './primitives/Panel';
import {
  ColorField,
  NumberInput,
  Row,
  SelectRow,
  inputSurfaceClass,
  useTransientProps,
} from './primitives/controls';

type NodeAttrs = Partial<Omit<ShapeNode, 'id'>>;
type EdgeAttrs = Partial<Omit<Edge, 'id'>>;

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
  const setTool = useEditorStore((s) => s.setTool);
  const transientProps = useTransientProps();
  const update = (attrs: NodeAttrs) =>
    dispatch({ steps: [{ kind: 'updateNode', pageId, id: node.id, attrs }], label: '修改属性' });

  const isImage = node.type === 'image';

  return (
    <>
      <SectionTitle>锁定</SectionTitle>
      <Row label="状态">
        <button
          type="button"
          data-testid="lock-toggle"
          aria-pressed={node.locked}
          onClick={() => update({ locked: !node.locked })}
          className={alignBtnClass}
          style={alignBtnStyle}
        >
          {node.locked ? '🔒 已锁定' : '未锁定'}
        </button>
      </Row>
      {/* 锁定 = 可选中不可改：其余属性控件整体禁用（fieldset disabled 原生禁用所有表单元素） */}
      <fieldset disabled={node.locked} className="contents" style={{ opacity: node.locked ? 0.5 : 1 }}>
      <SectionTitle>位置尺寸</SectionTitle>
      <Row label="位置">
        <NumberInput value={node.x} onValue={(n) => update({ x: n })} />
        <NumberInput value={node.y} onValue={(n) => update({ y: n })} />
      </Row>
      <Row label="尺寸">
        <NumberInput value={node.width} onValue={(n) => update({ width: n })} />
        <NumberInput value={node.height} onValue={(n) => update({ height: n })} />
      </Row>
      {/* image 节点：裁剪入口（进入裁剪模式，画布上拖 crop 手柄；锁定节点经 fieldset disabled 禁掉） */}
      {isImage && node.image && (
        <>
          <SectionTitle>裁剪</SectionTitle>
          <Row label="图片">
            <button
              type="button"
              data-testid="crop-enter"
              onClick={() => setTool({ name: 'cropping', nodeId: node.id })}
              className={alignBtnClass}
              style={alignBtnStyle}
            >
              {node.image.crop ? '继续裁剪' : '裁剪图片'}
            </button>
          </Row>
        </>
      )}
      {/* image 节点无填充/描边概念：整个外观 section 隐藏 */}
      {!isImage && (
        <>
          <SectionTitle>外观</SectionTitle>
          <Row label="填充">
            <ColorField value={node.fill} onValue={(v) => update({ fill: v })} />
          </Row>
          <Row label="描边">
            <ColorField value={node.stroke} onValue={(v) => update({ stroke: v })} />
            <NumberInput value={node.strokeWidth} onValue={(n) => update({ strokeWidth: n })} />
          </Row>
        </>
      )}
      <SectionTitle>文字</SectionTitle>
      <Row label="字号">
        <NumberInput value={node.fontSize} onValue={(n) => update({ fontSize: n })} />
      </Row>
      <Row label="行高">
        <NumberInput value={node.lineHeight} onValue={(n) => update({ lineHeight: Math.max(0.5, n) })} />
      </Row>
      <Row label="对齐">
        <SelectRow
          value={node.textAlign}
          options={TEXT_ALIGN_OPTIONS}
          onValue={(v) => update({ textAlign: v })}
        />
      </Row>
      <Row label="列表">
        <SelectRow
          value={node.listType}
          options={LIST_TYPE_OPTIONS}
          onValue={(v) => update({ listType: v })}
        />
      </Row>
      <div className="px-3 py-1">
        <div className="mb-0.5 text-xs opacity-70">文本</div>
        {/* 多行用 surface 样式（不带 --control-h 固定高），高度由 rows 决定 */}
        <textarea
          value={node.text}
          rows={3}
          {...transientProps}
          onChange={(e: ChangeEvent<HTMLTextAreaElement>) => update({ text: e.target.value })}
          className={`${inputSurfaceClass} resize-none py-1`}
        />
      </div>
      <SectionTitle>角度</SectionTitle>
      <Row label="角度">
        {/* 任意有限数均归一到 [0,360)；NaN/Infinity 由 NumberInput 拒绝 */}
        <NumberInput value={node.rotation} onValue={(n) => update({ rotation: normalizeAngle(n) })} />
      </Row>
      </fieldset>
    </>
  );
}

const LINE_STYLE_OPTIONS: { value: LineStyle; label: string }[] = [
  { value: 'orthogonal', label: '正交' },
  { value: 'straight', label: '直线' },
  { value: 'curved', label: '曲线' },
];

const TEXT_ALIGN_OPTIONS: { value: ShapeNode['textAlign']; label: string }[] = [
  { value: 'left', label: '左对齐' },
  { value: 'center', label: '居中' },
  { value: 'right', label: '右对齐' },
];

const LIST_TYPE_OPTIONS: { value: ShapeNode['listType']; label: string }[] = [
  { value: 'none', label: '无' },
  { value: 'bullet', label: '项目符号' },
  { value: 'number', label: '编号' },
];

function SingleEdgeEditor({ edge, pageId }: { edge: Edge; pageId: string }) {
  const dispatch = useEditorStore((s) => s.dispatch);
  const transientProps = useTransientProps();
  const update = (attrs: EdgeAttrs) =>
    dispatch({ steps: [{ kind: 'updateEdge', pageId, id: edge.id, attrs }], label: '修改边样式' });

  return (
    <>
      <SectionTitle>边样式</SectionTitle>
      <Row label="线型">
        <SelectRow
          value={edge.lineStyle}
          options={LINE_STYLE_OPTIONS}
          onValue={(v) => update({ lineStyle: v })}
        />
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
        <ColorField value={edge.stroke} onValue={(v) => update({ stroke: v })} />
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
      <SectionTitle>对齐分布</SectionTitle>
      <div className="px-3 py-1 text-xs opacity-70">已选中 {nodes.length} 个对象</div>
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
    <Panel>
      {singleNode ? (
        <SingleNodeEditor node={singleNode} pageId={pageId} />
      ) : singleEdge ? (
        <SingleEdgeEditor edge={singleEdge} pageId={pageId} />
      ) : selectedNodes.length > 1 ? (
        <MultiSelection nodes={selectedNodes} pageId={pageId} />
      ) : (
        <div className="px-3 pt-4 text-center text-xs opacity-50">未选中对象</div>
      )}
    </Panel>
  );
}
