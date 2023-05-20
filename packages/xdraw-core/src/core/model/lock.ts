// 锁定语义（v3）：可选中不可改——移动/缩放/旋转/文字编辑/删除由各交互路径经 unlockedOnly
// 过滤；本模块只提供纯查询与 step 构造，不做任何分发。
// 组锁定 = 批量锁定全组成员（无独立组锁标记，ungroup 后各成员保留自身 locked，有意为之）。
import type { Page } from './types';
import type { Step } from '../state/transaction';

/** 过滤掉锁定（或不存在）的节点 id，保持输入顺序 */
export function unlockedOnly(page: Page, ids: string[]): string[] {
  return ids.filter((id) => {
    const n = page.nodes[id];
    return n !== undefined && !n.locked;
  });
}

/**
 * 锁定/解锁 steps：ids 中任一节点有 groupId 时扩到全组成员（去重，按 nodeOrder 顺序）。
 * 返回空数组表示无可作用目标（调用方应跳过 dispatch）。
 */
export function lockSteps(page: Page, ids: string[], locked: boolean): Step[] {
  const groupIds = new Set<string>();
  for (const id of ids) {
    const g = page.nodes[id]?.groupId;
    if (g != null) groupIds.add(g);
  }
  const targets = page.nodeOrder.filter((id) => {
    const n = page.nodes[id];
    if (!n) return false;
    return ids.includes(id) || (n.groupId != null && groupIds.has(n.groupId));
  });
  return targets.map((id) => ({ kind: 'updateNode', pageId: page.id, id, attrs: { locked } }));
}
