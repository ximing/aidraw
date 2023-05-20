import { describe, it, expect } from 'vitest';
import { unlockedOnly, lockSteps } from './lock';
import { createNode, createPage } from './factories';

function buildPage() {
  const page = createPage('P1', 'p1');
  // n1/n2 同组 g；n3 独立；n4 已锁定
  page.nodes = {
    n1: { ...createNode('rect', 0, 0, 'n1'), groupId: 'g' },
    n2: { ...createNode('rect', 50, 0, 'n2'), groupId: 'g' },
    n3: createNode('rect', 100, 0, 'n3'),
    n4: { ...createNode('rect', 150, 0, 'n4'), locked: true },
  };
  page.nodeOrder = ['n1', 'n2', 'n3', 'n4'];
  return page;
}

describe('unlockedOnly', () => {
  it('过滤掉锁定节点，保持顺序', () => {
    const page = buildPage();
    expect(unlockedOnly(page, ['n1', 'n4', 'n3'])).toEqual(['n1', 'n3']);
  });

  it('全部锁定 → 空数组；空输入 → 空数组', () => {
    const page = buildPage();
    expect(unlockedOnly(page, ['n4'])).toEqual([]);
    expect(unlockedOnly(page, [])).toEqual([]);
  });

  it('不存在的 id 直接跳过', () => {
    const page = buildPage();
    expect(unlockedOnly(page, ['ghost', 'n3'])).toEqual(['n3']);
  });
});

describe('lockSteps', () => {
  it('锁定/解锁生成 updateNode steps，单事务可撤销', () => {
    const page = buildPage();
    const steps = lockSteps(page, ['n3'], true);
    expect(steps).toEqual([{ kind: 'updateNode', pageId: 'p1', id: 'n3', attrs: { locked: true } }]);
  });

  it('组锁定：选中任一组成员 → 全组成员一起锁（无独立组锁标记，ungroup 后各自保留）', () => {
    const page = buildPage();
    const steps = lockSteps(page, ['n1'], true);
    const ids = steps.map((s) => (s.kind === 'updateNode' ? s.id : '')).sort();
    expect(ids).toEqual(['n1', 'n2']);
  });

  it('多选混合：组成员 + 独立节点，去重', () => {
    const page = buildPage();
    const steps = lockSteps(page, ['n2', 'n3'], false);
    const ids = steps.map((s) => (s.kind === 'updateNode' ? s.id : '')).sort();
    expect(ids).toEqual(['n1', 'n2', 'n3']);
  });

  it('不存在的 id 跳过；空结果返回空数组', () => {
    const page = buildPage();
    expect(lockSteps(page, ['ghost'], true)).toEqual([]);
  });
});
