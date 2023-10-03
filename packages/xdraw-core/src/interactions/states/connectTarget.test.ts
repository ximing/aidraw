import { describe, expect, it } from 'vitest';
import { createNode, createEdge } from '../../core/model/factories';
import { nodeBBox } from '../../core/geometry/bbox';
import { edgePath } from '../../core/geometry/waypoints';
import { previewRoutePoints, resolveDropEndpoint } from './connectTarget';

describe('resolveDropEndpoint', () => {
  const a = createNode('rect', 0, 0, 'a');
  const b = createNode('rect', 240, 0, 'b');
  const nodes = { a, b };

  it('锚点落点原样返回；源节点被拒绝', () => {
    expect(resolveDropEndpoint(nodes, { kind: 'anchor', nodeId: 'b', anchor: 'left' }, { x: 0, y: 0 })).toEqual({
      nodeId: 'b',
      anchor: 'left',
    });
    expect(
      resolveDropEndpoint(nodes, { kind: 'anchor', nodeId: 'a', anchor: 'right' }, { x: 0, y: 0 }, 'a'),
    ).toBeNull();
  });

  it('节点本体落点贴边，和松手生成的浮动端点一致', () => {
    const ep = resolveDropEndpoint(nodes, { kind: 'node', id: 'b' }, { x: 240, y: 40 });
    expect(ep?.nodeId).toBe('b');
    expect(ep?.anchor).toBe('left');
    expect(ep?.fx).toBe(0);
  });
});

describe('previewRoutePoints', () => {
  const a = createNode('rect', 0, 0, 'a');
  const b = createNode('rect', 240, 0, 'b');
  const nodes = { a, b };
  const source = { bbox: nodeBBox(a), anchor: 'right' as const };

  it('空画布上的预览是正交折线，终点在光标，外观路径不是斜直线', () => {
    const pts = previewRoutePoints(source, nodes, { kind: 'canvas' }, { x: 300, y: 160 }, [], false, 'a');
    expect(pts[0]).toEqual({ x: 120, y: 40 });
    expect(pts[pts.length - 1]).toEqual({ x: 300, y: 160 });
    for (let i = 0; i + 1 < pts.length; i++) {
      const axis = pts[i].x === pts[i + 1].x || pts[i].y === pts[i + 1].y;
      expect(axis).toBe(true);
    }
    const d = edgePath(pts, 'orthogonal');
    expect(d.startsWith('M')).toBe(true);
    expect(d).not.toBe('M120,40 L300,160');
  });

  it('悬在目标节点上时，路径终点等于落下后那条边的终点', () => {
    const hit = { kind: 'anchor' as const, nodeId: 'b', anchor: 'left' as const };
    const pts = previewRoutePoints(source, nodes, hit, { x: 240, y: 40 }, [], false, 'a');
    const edge = createEdge({ nodeId: 'a', anchor: 'right' }, { nodeId: 'b', anchor: 'left' });
    expect(pts[pts.length - 1]).toEqual({ x: b.x, y: b.y + b.height / 2 });
    expect(edge.stroke).toBe('#1e1e1e');
    expect(edge.strokeWidth).toBe(2);
    expect(edge.arrowEnd).toBe(true);
    expect(edge.lineStyle).toBe('orthogonal');
    expect(edge.dash).toBe(false);
  });
});
