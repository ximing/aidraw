import { useEditorStore } from '../editor/context';
import type { ShapeNode } from '../core/model/types';
import { Panel } from './primitives/Panel';
import { NodeSection } from './properties/NodeSection';
import { EdgeSection } from './properties/EdgeSection';
import { AlignSection } from './properties/AlignSection';

/**
 * 属性面板入口（v0.6 M3 拆分）：按选中态分发到
 * 单节点 NodeSection / 单边 EdgeSection / 多选 AlignSection / 空选占位。
 */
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

  // 空选不占一列：空白属性卡是界面里最大的一块废白
  if (!singleNode && !singleEdge && selectedNodes.length < 2) return null;

  return (
    <Panel testid="properties-panel">
      <div className="sticky top-0 z-10 flex h-12 shrink-0 items-center border-b border-line bg-panel px-3 text-body font-medium">
        属性
      </div>
      {singleNode ? (
        <NodeSection node={singleNode} pageId={pageId} />
      ) : singleEdge ? (
        <EdgeSection edge={singleEdge} pageId={pageId} />
      ) : (
        <AlignSection nodes={selectedNodes} pageId={pageId} />
      )}
    </Panel>
  );
}
