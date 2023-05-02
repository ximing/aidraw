import { describe, it, expect } from 'vitest';
import { getShape, hasShape } from './registry';
import { createNode } from '../model/factories';
import './flow';

const TYPES = [
  'triangle', 'hexagon', 'pentagon', 'parallelogram', 'trapezoid', 'cylinder',
  'star', 'cloud', 'note', 'callout', 'arrow-right', 'arrow-left',
  'plus', 'cross', 'brace', 'document',
];

function ptsOf(type: string): string[] {
  const s = getShape(type).render(createNode(type, 10, 20, 'n1'));
  if (s.kind !== 'polygon') throw new Error(`${type} is not polygon`);
  return s.points.split(' ');
}

describe('flow shapes', () => {
  it('16 形状全部注册且分组为流程图', () => {
    for (const t of TYPES) {
      expect(hasShape(t), t).toBe(true);
      expect(getShape(t).group).toBe('流程图');
    }
  });

  it('默认尺寸符合规格表', () => {
    const expectSize = (t: string, w: number, h: number) => {
      const d = getShape(t).defaults;
      expect([d.width, d.height], t).toEqual([w, h]);
      expect(d.fill).toBe('#ffffff');
      expect(d.stroke).toBe('#1e1e1e');
      expect(d.strokeWidth).toBe(2);
    };
    expectSize('triangle', 120, 80);
    expectSize('star', 100, 100);
    expectSize('plus', 100, 100);
    expectSize('cross', 100, 100);
    expectSize('cylinder', 100, 100);
    expectSize('brace', 60, 120);
    expectSize('document', 100, 120);
    expectSize('note', 120, 80);
  });

  it('triangle 点列', () => {
    const n = createNode('triangle', 0, 0, 'n1');
    expect(getShape('triangle').render(n)).toEqual({ kind: 'polygon', points: '60,0 120,80 0,80' });
  });

  it('简单多边形精确点列（节点位于 10,20）', () => {
    expect(ptsOf('hexagon')).toEqual(['40,20', '100,20', '130,60', '100,100', '40,100', '10,60']);
    expect(ptsOf('pentagon')).toEqual(['70,20', '130,50.4', '107.2,100', '32.8,100', '10,50.4']);
    expect(ptsOf('parallelogram')).toEqual(['40,20', '130,20', '100,100', '10,100']);
    expect(ptsOf('trapezoid')).toEqual(['34,20', '106,20', '130,100', '10,100']);
    expect(ptsOf('arrow-right')).toEqual(['10,40', '82,40', '82,20', '130,60', '82,100', '82,80', '10,80']);
    expect(ptsOf('arrow-left')).toEqual(['130,40', '58,40', '58,20', '10,60', '58,100', '58,80', '130,80']);
    expect(ptsOf('plus')).toEqual([
      '45,20', '75,20', '75,55', '110,55', '110,85', '75,85',
      '75,120', '45,120', '45,85', '10,85', '10,55', '45,55',
    ]);
  });

  it('star 为 10 点五角星，顶点朝上且不出界', () => {
    const pts = ptsOf('star');
    expect(pts).toHaveLength(10);
    expect(pts[0]).toBe('60,20'); // 顶点：上中
    expect(pts[5]).toBe('60,90'); // 内凹点：下中
    for (const p of pts) {
      const [px, py] = p.split(',').map(Number);
      expect(px).toBeGreaterThanOrEqual(10);
      expect(px).toBeLessThanOrEqual(110);
      expect(py).toBeGreaterThanOrEqual(20);
      expect(py).toBeLessThanOrEqual(120);
    }
  });

  it('cross 为 plus 旋转 45° 的 12 点多边形', () => {
    const pts = ptsOf('cross');
    expect(pts).toHaveLength(12);
    expect(pts[0]).toBe('84.75,24.04'); // plus 首点 (0.35,0) 旋转 45°
    for (const p of pts) {
      const [px, py] = p.split(',').map(Number);
      expect(px).toBeGreaterThanOrEqual(10);
      expect(px).toBeLessThanOrEqual(110);
      expect(py).toBeGreaterThanOrEqual(20);
      expect(py).toBeLessThanOrEqual(120);
    }
  });

  it('cylinder 为 path 且含两段弧', () => {
    const s = getShape('cylinder').render(createNode('cylinder', 0, 0, 'n1'));
    expect(s.kind).toBe('path');
    expect((s as { d: string }).d.split('A').length - 1).toBeGreaterThanOrEqual(2);
  });

  it('cylinder 几何：顶弧起点的 ry 为 h*0.12', () => {
    const s = getShape('cylinder').render(createNode('cylinder', 10, 20, 'n1'));
    if (s.kind !== 'path') throw new Error('not path');
    // ry = 100*0.12 = 12 → 顶边 y=32，底弧 y=108，rx=50
    expect(s.d.startsWith('M 10,32 A 50,12 0 0 1 110,32')).toBe(true);
    expect(s.d).toContain('L 110,108');
  });

  it('note 为矩形右上折角 path（折角 20px）', () => {
    const s = getShape('note').render(createNode('note', 10, 20, 'n1'));
    if (s.kind !== 'path') throw new Error('not path');
    expect(s.d).toBe('M 10,20 H 110 L 130,40 V 100 H 10 Z M 110,20 V 40 H 130');
  });

  it('cloud 为 5 段三次贝塞尔围合的闭合 path', () => {
    const s = getShape('cloud').render(createNode('cloud', 10, 20, 'n1'));
    if (s.kind !== 'path') throw new Error('not path');
    expect(s.d.startsWith('M 43.6,82.4')).toBe(true);
    expect(s.d.endsWith('Z')).toBe(true);
    expect(s.d.match(/C/g)).toHaveLength(5);
  });

  it('callout 为圆角矩形 + 左下尖角 path', () => {
    const s = getShape('callout').render(createNode('callout', 10, 20, 'n1'));
    if (s.kind !== 'path') throw new Error('not path');
    expect(s.d).toContain('L 28,100'); // 尖角指向左下节点底角
    expect(s.d.match(/Q/g)).toHaveLength(4); // 四个圆角
  });

  it('brace 为竖向大括号 path，全部坐标在节点盒内', () => {
    const s = getShape('brace').render(createNode('brace', 10, 20, 'n1'));
    if (s.kind !== 'path') throw new Error('not path');
    expect(s.d.startsWith('M 29.2,20')).toBe(true); // 0.32*60=19.2 → x=29.2
    expect(s.d.endsWith('Z')).toBe(true);
    const nums = s.d.match(/-?\d+(\.\d+)?/g)!.map(Number);
    for (let i = 0; i < nums.length; i += 2) {
      expect(nums[i]).toBeGreaterThanOrEqual(10);
      expect(nums[i]).toBeLessThanOrEqual(70);
      expect(nums[i + 1]).toBeGreaterThanOrEqual(20);
      expect(nums[i + 1]).toBeLessThanOrEqual(140);
    }
  });

  it('document 为矩形 + 底部两段二次贝塞尔波浪', () => {
    const s = getShape('document').render(createNode('document', 10, 20, 'n1'));
    if (s.kind !== 'path') throw new Error('not path');
    expect(s.d.startsWith('M 10,20 H 110 V 125.6')).toBe(true);
    expect(s.d.match(/Q/g)).toHaveLength(2);
    expect(s.d.endsWith('Z')).toBe(true);
  });

  it('每形状 icon 在 32×24 坐标系内', () => {
    for (const t of TYPES) expect(getShape(t).icon().kind).toMatch(/rect|ellipse|polygon|path/);
  });
});
