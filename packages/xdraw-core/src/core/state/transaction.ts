import { produceWithPatches, enablePatches, type Patch } from 'immer';
import type { DiagramDoc, Edge, EditorState, Page, Selection, ShapeNode } from '../model/types';

enablePatches();

export type Step =
  | { kind: 'insertNode'; pageId: string; node: ShapeNode }
  | { kind: 'updateNode'; pageId: string; id: string; attrs: Partial<Omit<ShapeNode, 'id'>> }
  | { kind: 'deleteNodes'; pageId: string; ids: string[] }        // 级联删关联边+清 selection
  | { kind: 'insertEdge'; pageId: string; edge: Edge }
  | { kind: 'updateEdge'; pageId: string; id: string; attrs: Partial<Omit<Edge, 'id'>> }
  | { kind: 'deleteEdges'; pageId: string; ids: string[] }
  | { kind: 'setSelection'; selection: Selection }
  | { kind: 'addPage'; page: Page }
  | { kind: 'deletePage'; pageId: string }                        // 禁止删最后一页；删当前页时切首页+清 selection
  | { kind: 'renamePage'; pageId: string; name: string }
  | { kind: 'reorderPages'; pageId: string; toIndex: number }        // toIndex = 移除后数组的插入下标，自动钳位
  | { kind: 'setCurrentPage'; pageId: string }
  | { kind: 'reorderNodes'; pageId: string; ids: string[]; to: 'front' | 'back' | 'forward' | 'backward' }
  | { kind: 'moveNodes'; pageId: string; ids: string[]; toIndex: number }   // 任意 z 序移动（图层面板拖拽）：toIndex = 移除后数组的插入下标，自动钳位；未知 id 忽略；原位零 patches
  | { kind: 'renameDoc'; name: string }                               // 文档重命名（同步内存 doc.name）
  | { kind: 'loadDoc'; doc: DiagramDoc };                              // 整文档替换（JSON 导入），空 pages 拒绝

export interface Transaction { steps: Step[]; label?: string; addToHistory?: boolean }
export interface ApplyResult { state: EditorState; patches: Patch[]; inversePatches: Patch[] }

function pageOf(draft: EditorState, pageId: string): Page {
  const p = draft.doc.pages.find((p) => p.id === pageId);
  if (!p) throw new Error(`page not found: ${pageId}`);
  return p;
}

function applyStep(draft: EditorState, step: Step): void {
  switch (step.kind) {
    case 'insertNode': {
      const p = pageOf(draft, step.pageId);
      p.nodes[step.node.id] = step.node;
      p.nodeOrder.push(step.node.id);
      break;
    }
    case 'updateNode': {
      Object.assign(pageOf(draft, step.pageId).nodes[step.id]!, step.attrs);
      break;
    }
    case 'deleteNodes': {
      const p = pageOf(draft, step.pageId);
      const ids = new Set(step.ids);
      for (const id of ids) delete p.nodes[id];
      p.nodeOrder = p.nodeOrder.filter((id) => !ids.has(id));
      const deadEdges = Object.values(p.edges)
        .filter((e) => ids.has(e.source.nodeId) || ids.has(e.target.nodeId))
        .map((e) => e.id);
      for (const id of deadEdges) delete p.edges[id];
      p.edgeOrder = p.edgeOrder.filter((id) => !deadEdges.includes(id));
      draft.selection = {
        nodeIds: draft.selection.nodeIds.filter((id) => !ids.has(id)),
        edgeIds: draft.selection.edgeIds.filter((id) => !deadEdges.includes(id)),
      };
      break;
    }
    case 'insertEdge': {
      const p = pageOf(draft, step.pageId);
      p.edges[step.edge.id] = step.edge;
      p.edgeOrder.push(step.edge.id);
      break;
    }
    case 'updateEdge': {
      Object.assign(pageOf(draft, step.pageId).edges[step.id]!, step.attrs);
      break;
    }
    case 'deleteEdges': {
      const p = pageOf(draft, step.pageId);
      for (const id of step.ids) delete p.edges[id];
      p.edgeOrder = p.edgeOrder.filter((id) => !step.ids.includes(id));
      draft.selection.edgeIds = draft.selection.edgeIds.filter((id) => !step.ids.includes(id));
      break;
    }
    case 'setSelection': { draft.selection = step.selection; break; }
    case 'addPage': { draft.doc.pages.push(step.page); break; }
    case 'deletePage': {
      if (draft.doc.pages.length <= 1) break;
      draft.doc.pages = draft.doc.pages.filter((p) => p.id !== step.pageId);
      // 删除当前页：切到首页并清 selection（避免悬挂引用已删页的节点）
      if (draft.meta.currentPageId === step.pageId) {
        draft.meta.currentPageId = draft.doc.pages[0].id;
        draft.selection = { nodeIds: [], edgeIds: [] };
      }
      break;
    }
    case 'renamePage': { pageOf(draft, step.pageId).name = step.name; break; }
    case 'reorderPages': {
      const from = draft.doc.pages.findIndex((p) => p.id === step.pageId);
      if (from < 0) break; // 未知页：no-op（不抛错，与 deletePage 风格一致）
      const to = Math.max(0, Math.min(step.toIndex, draft.doc.pages.length - 1));
      if (to === from) break; // 原位移动：零 patches，不进历史
      const [page] = draft.doc.pages.splice(from, 1);
      draft.doc.pages.splice(to, 0, page!);
      break;
    }
    case 'setCurrentPage': {
      draft.meta.currentPageId = step.pageId;
      draft.selection = { nodeIds: [], edgeIds: [] };
      break;
    }
    case 'reorderNodes': {
      const p = pageOf(draft, step.pageId);
      const ids = new Set(step.ids);
      const rest = p.nodeOrder.filter((id) => !ids.has(id));
      const picked = p.nodeOrder.filter((id) => ids.has(id));
      if (step.to === 'front') p.nodeOrder = [...rest, ...picked];
      else if (step.to === 'back') p.nodeOrder = [...picked, ...rest];
      else {
        // forward/backward：与相邻元素交换
        const order = [...p.nodeOrder];
        const seq = step.to === 'forward' ? [...picked].reverse() : picked;
        for (const id of seq) {
          const i = order.indexOf(id);
          const j = step.to === 'forward' ? i + 1 : i - 1;
          if (j >= 0 && j < order.length && !ids.has(order[j])) [order[i], order[j]] = [order[j], order[i]];
        }
        p.nodeOrder = order;
      }
      break;
    }
    case 'moveNodes': {
      const p = pageOf(draft, step.pageId);
      const ids = new Set(step.ids);
      // picked 按当前 nodeOrder 相对顺序（与 reorderNodes 的 front/back 同规），而非 ids 入参顺序
      const picked = p.nodeOrder.filter((id) => ids.has(id));
      if (picked.length === 0) break; // 全部未知 id：no-op
      const rest = p.nodeOrder.filter((id) => !ids.has(id));
      const to = Math.max(0, Math.min(step.toIndex, rest.length));
      const next = [...rest.slice(0, to), ...picked, ...rest.slice(to)];
      if (next.every((id, i) => id === p.nodeOrder[i])) break; // 原位移动：零 patches，不进历史
      p.nodeOrder = next;
      break;
    }
    case 'renameDoc': { draft.doc.name = step.name; break; }
    case 'loadDoc': {
      if (step.doc.pages.length === 0) break;
      draft.doc = step.doc;
      draft.meta.currentPageId = step.doc.pages[0].id;
      draft.selection = { nodeIds: [], edgeIds: [] };
      break;
    }
  }
}

export function applyTransaction(state: EditorState, tr: Transaction): ApplyResult {
  const [next, patches, inversePatches] = produceWithPatches(state, (draft) => {
    for (const step of tr.steps) applyStep(draft, step);
  });
  return { state: next, patches, inversePatches };
}
