import { useEditorStore } from '../../editor/context';
import type { Edge, LineStyle } from '../../core/model/types';
import { SectionTitle } from '../primitives/Panel';
import { Checkbox, ColorField, NumberInput, Row, SelectRow } from '../primitives/controls';

type EdgeAttrs = Partial<Omit<Edge, 'id'>>;

const LINE_STYLE_OPTIONS: { value: LineStyle; label: string }[] = [
  { value: 'orthogonal', label: '正交' },
  { value: 'straight', label: '直线' },
  { value: 'curved', label: '曲线' },
];

/** 单条边属性编辑器（v0.6 M3：裸 checkbox 换 Checkbox primitive） */
export function EdgeSection({ edge, pageId }: { edge: Edge; pageId: string }) {
  const dispatch = useEditorStore((s) => s.dispatch);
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
        <Checkbox testid="edge-dash" checked={edge.dash} onChange={(c) => update({ dash: c })} />
      </Row>
      <Row label="箭头">
        <Checkbox
          testid="edge-arrow-start"
          label="起点"
          checked={edge.arrowStart}
          onChange={(c) => update({ arrowStart: c })}
        />
        <Checkbox
          testid="edge-arrow-end"
          label="终点"
          checked={edge.arrowEnd}
          onChange={(c) => update({ arrowEnd: c })}
        />
      </Row>
      <Row label="颜色">
        <ColorField value={edge.stroke} onValue={(v) => update({ stroke: v })} />
      </Row>
      <Row label="粗细">
        <NumberInput ariaLabel="边粗细" value={edge.strokeWidth} onValue={(n) => update({ strokeWidth: n })} />
      </Row>
    </>
  );
}
