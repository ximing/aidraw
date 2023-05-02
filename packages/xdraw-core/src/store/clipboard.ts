import type { Edge, EditorState, ShapeNode } from '../core/model/types';
import { createId } from '../core/model/factories';
import { currentPage } from '../core/state/initial';
import type { Step } from '../core/state/transaction';

export interface ClipboardPayload {
  nodes: ShapeNode[];
  edges: Edge[];
}

// 模块级剪贴板（state 之外的可序列化字段）+ 连续粘贴偏移计数
let clipboardJson: string | null = null;
let pasteCount = 0;

export function writeClipboard(json: string): void {
  clipboardJson = json;
  pasteCount = 0;
}

export function readClipboard(): string | null {
  return clipboardJson;
}

/** 连续粘贴偏移：每次累加 16；writeClipboard 后重置 */
export function nextPasteOffset(): number {
  pasteCount += 1;
  return pasteCount * 16;
}

/** 测试与重启用：清空剪贴板与计数 */
export function resetClipboard(): void {
  clipboardJson = null;
  pasteCount = 0;
}

/** 序列化当前选区为 {nodes, edges} JSON；edges 仅含两端节点都在选中的内部边 */
export function serializeSelection(state: EditorState): string {
  const page = currentPage(state);
  const ids = new Set(state.selection.nodeIds);
  const nodes = page.nodeOrder.filter((id) => ids.has(id)).map((id) => page.nodes[id]!);
  const edges = page.edgeOrder
    .map((id) => page.edges[id]!)
    .filter((e) => ids.has(e.source.nodeId) && ids.has(e.target.nodeId));
  const payload: ClipboardPayload = { nodes, edges };
  return JSON.stringify(payload);
}

function isPayload(v: unknown): v is ClipboardPayload {
  if (typeof v !== 'object' || v === null) return false;
  const p = v as Record<string, unknown>;
  return Array.isArray(p.nodes) && Array.isArray(p.edges);
}

/**
 * 将剪贴板 JSON 实例化为 insert steps + setSelection：
 * 节点/边/组 id 全部重生成，节点坐标按 offset 偏移，边端点重映射到新节点。
 * 非法 JSON 返回空数组。
 */
export function instantiateClipboard(json: string, offset: number, pageId: string): Step[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return [];
  }
  if (!isPayload(parsed)) return [];

  const steps: Step[] = [];
  const nodeIdMap = new Map<string, string>();
  const groupIdMap = new Map<string, string>();
  const newNodeIds: string[] = [];
  const newEdgeIds: string[] = [];

  for (const node of parsed.nodes) {
    const newId = createId();
    nodeIdMap.set(node.id, newId);
    let groupId: string | null = null;
    if (node.groupId !== null) {
      groupId = groupIdMap.get(node.groupId) ?? createId();
      groupIdMap.set(node.groupId, groupId);
    }
    newNodeIds.push(newId);
    steps.push({
      kind: 'insertNode',
      pageId,
      node: { ...node, id: newId, x: node.x + offset, y: node.y + offset, groupId },
    });
  }

  for (const edge of parsed.edges) {
    const source = nodeIdMap.get(edge.source.nodeId);
    const target = nodeIdMap.get(edge.target.nodeId);
    if (!source || !target) continue; // 端点不在 payload 内（数据损坏）跳过
    const newId = createId();
    newEdgeIds.push(newId);
    steps.push({
      kind: 'insertEdge',
      pageId,
      edge: {
        ...edge,
        id: newId,
        source: { ...edge.source, nodeId: source },
        target: { ...edge.target, nodeId: target },
      },
    });
  }

  steps.push({ kind: 'setSelection', selection: { nodeIds: newNodeIds, edgeIds: newEdgeIds } });
  return steps;
}
