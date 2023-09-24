import { type ChangeEvent } from 'react';
import { AlignCenter, AlignLeft, AlignRight, Lock, RotateCw, Unlock } from 'lucide-react';
import { useEditorStore } from '../../editor/context';
import type { ShapeNode } from '../../core/model/types';
import { normalizeAngle } from '../../core/model/factories';
import { IconButton } from '../primitives/IconButton';
import { Button } from '../primitives/Button';
import { SectionDivider, SectionTitle } from '../primitives/Panel';
import {
  ColorField,
  NumberInput,
  Row,
  SegmentedControl,
  SelectRow,
  inputSurfaceClass,
  useTransientProps,
} from '../primitives/controls';

type NodeAttrs = Partial<Omit<ShapeNode, 'id'>>;

const TEXT_ALIGN_OPTIONS = [
  { value: 'left', icon: <AlignLeft className="h-3.5 w-3.5" />, label: '左对齐' },
  { value: 'center', icon: <AlignCenter className="h-3.5 w-3.5" />, label: '居中' },
  { value: 'right', icon: <AlignRight className="h-3.5 w-3.5" />, label: '右对齐' },
] as const;

const LIST_TYPE_OPTIONS: { value: ShapeNode['listType']; label: string }[] = [
  { value: 'none', label: '无' },
  { value: 'bullet', label: '项目符号' },
  { value: 'number', label: '编号' },
];

/**
 * 单节点属性编辑器（v0.6 M3 分组重组）：
 * 位置尺寸（X/Y/W/H 2×2 网格 + 角度）→ 外观（非 image）→ 图片（image 裁剪入口）→ 文字 → 状态（锁定）。
 * 锁定 = 可选中不可改：其余属性控件整体经 fieldset disabled 禁用。
 */
export function NodeSection({ node, pageId }: { node: ShapeNode; pageId: string }) {
  const dispatch = useEditorStore((s) => s.dispatch);
  const setTool = useEditorStore((s) => s.setTool);
  const transientProps = useTransientProps();
  const update = (attrs: NodeAttrs) =>
    dispatch({ steps: [{ kind: 'updateNode', pageId, id: node.id, attrs }], label: '修改属性' });

  const isImage = node.type === 'image';

  return (
    <>
      {/* 锁定 = 可选中不可改：其余属性控件整体禁用（fieldset disabled 原生禁用所有表单元素） */}
      <fieldset disabled={node.locked} className="contents" style={{ opacity: node.locked ? 0.5 : 1 }}>
        <SectionTitle>位置尺寸</SectionTitle>
        <div className="grid grid-cols-2 gap-1 px-3 py-1">
          <NumberInput prefix="X" ariaLabel="X" value={node.x} onValue={(n) => update({ x: n })} />
          <NumberInput prefix="Y" ariaLabel="Y" value={node.y} onValue={(n) => update({ y: n })} />
          <NumberInput prefix="W" ariaLabel="宽度" value={node.width} onValue={(n) => update({ width: n })} />
          <NumberInput prefix="H" ariaLabel="高度" value={node.height} onValue={(n) => update({ height: n })} />
          {/* 任意有限数均归一到 [0,360)；NaN/Infinity 由 NumberInput 拒绝 */}
          <NumberInput
            prefix={<RotateCw className="h-2.5 w-2.5" />}
            ariaLabel="角度"
            value={node.rotation}
            onValue={(n) => update({ rotation: normalizeAngle(n) })}
          />
        </div>
        {/* image 节点无填充/描边概念：整个外观 section 隐藏 */}
        {!isImage && (
          <>
            <SectionDivider />
            <SectionTitle>外观</SectionTitle>
            <Row label="填充">
              <ColorField value={node.fill} onValue={(v) => update({ fill: v })} />
            </Row>
            <Row label="描边">
              <ColorField value={node.stroke} onValue={(v) => update({ stroke: v })} />
              {/* 宽度单独占一格：裸 NumberInput 是 w-full，和色块并排时会把 hex 挤没 */}
              <div className="w-16 shrink-0">
                <NumberInput ariaLabel="描边宽度" value={node.strokeWidth} onValue={(n) => update({ strokeWidth: n })} />
              </div>
            </Row>
          </>
        )}
        {/* image 节点：裁剪入口（进入裁剪模式，画布上拖 crop 手柄；锁定节点经 fieldset disabled 禁掉） */}
        {isImage && node.image && (
          <>
            <SectionDivider />
            <SectionTitle>图片</SectionTitle>
            <div className="px-3 py-1">
              <Button
                variant="secondary"
                size="m"
                full
                testid="crop-enter"
                onClick={() => setTool({ name: 'cropping', nodeId: node.id })}
              >
                {node.image.crop ? '继续裁剪' : '裁剪图片'}
              </Button>
            </div>
          </>
        )}
        <SectionDivider />
        <SectionTitle>文字</SectionTitle>
        <Row label="字号">
          <NumberInput ariaLabel="字号" value={node.fontSize} onValue={(n) => update({ fontSize: n })} />
        </Row>
        <Row label="行高">
          <NumberInput
            ariaLabel="行高"
            value={node.lineHeight}
            onValue={(n) => update({ lineHeight: Math.max(0.5, n) })}
          />
        </Row>
        <Row label="对齐">
          <SegmentedControl
            testid="text-align"
            options={[...TEXT_ALIGN_OPTIONS]}
            value={node.textAlign}
            onChange={(v) => update({ textAlign: v })}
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
          <div className="mb-0.5 text-caption text-secondary">文本</div>
          {/* 多行用 surface 样式（不带 --control-h-m 固定高），高度由 rows 决定 */}
          <textarea
            value={node.text}
            rows={3}
            {...transientProps}
            onChange={(e: ChangeEvent<HTMLTextAreaElement>) => update({ text: e.target.value })}
            className={`${inputSurfaceClass} resize-none py-1`}
          />
        </div>
      </fieldset>
      <SectionDivider />
      <SectionTitle>状态</SectionTitle>
      <Row label="锁定">
        <IconButton
          testid="lock-toggle"
          icon={node.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
          label={node.locked ? '解锁' : '锁定'}
          active={node.locked}
          onClick={() => update({ locked: !node.locked })}
        />
      </Row>
    </>
  );
}
