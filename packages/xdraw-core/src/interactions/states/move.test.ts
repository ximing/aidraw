import { describe, it, expect } from 'vitest';
import { otherBBoxes } from './move';
import { createNode, createPage } from '../../core/model/factories';
import { nodeBBox } from '../../core/geometry/bbox';
import type { Page } from '../../core/model/types';

function pageWith(...nodes: ReturnType<typeof createNode>[]): Page {
  const page = createPage('P1', 'p1');
  for (const n of nodes) {
    page.nodes[n.id] = n;
    page.nodeOrder.push(n.id);
  }
  return page;
}

describe('otherBBoxes（移动/缩放的吸附参照）', () => {
  it('排除 moving 集合内的节点，保留其余', () => {
    const n1 = createNode('rect', 0, 0, 'n1');
    const n2 = createNode('rect', 200, 0, 'n2');
    const page = pageWith(n1, n2);
    expect(otherBBoxes(page, { n1: true })).toEqual([nodeBBox(n2)]);
  });

  it('hidden 节点不作吸附参照（v4；resize 复用同一函数自动生效）', () => {
    const n1 = createNode('rect', 0, 0, 'n1');
    const n2 = { ...createNode('rect', 200, 0, 'n2'), hidden: true };
    const n3 = createNode('rect', 400, 0, 'n3');
    const page = pageWith(n1, n2, n3);
    // 移动 n3：参照只剩 n1（hidden 的 n2 被排除）
    expect(otherBBoxes(page, { n3: true })).toEqual([nodeBBox(n1)]);
  });
});
