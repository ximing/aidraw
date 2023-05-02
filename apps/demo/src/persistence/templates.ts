import type { DiagramDoc, Edge, Page, ShapeNode } from '@gmi/xdraw-core/core/model/types';
import { createDoc, createEdge, createNode } from '@gmi/xdraw-core/core/model/factories';

/** 新建文档模板：make() 产出能过 importJSON 校验的 v2 文档（每次调用返回全新对象）。 */
export interface Template {
  id: 'blank' | 'flowchart' | 'swimlane';
  name: string;
  make(): DiagramDoc;
}

function addNode(page: Page, node: ShapeNode): ShapeNode {
  page.nodes[node.id] = node;
  page.nodeOrder.push(node.id);
  return node;
}

function addEdge(page: Page, edge: Edge): void {
  page.edges[edge.id] = edge;
  page.edgeOrder.push(edge.id);
}

function makeBlank(): DiagramDoc {
  return createDoc('空白文档');
}

/** 流程图：开始(椭圆) → 处理(矩形) → 判断(菱形) → 结束(椭圆)，三条正交连线带箭头 */
function makeFlowchart(): DiagramDoc {
  const doc = createDoc('流程图');
  const page = doc.pages[0];
  const nodes = ['开始', '处理', '判断', '结束'].map((text, i) => {
    const type = i === 1 ? 'rect' : i === 2 ? 'diamond' : 'ellipse';
    const n = addNode(page, createNode(type, 160, 40 + i * 130));
    n.text = text;
    return n;
  });
  for (let i = 0; i < 3; i++) {
    addEdge(
      page,
      createEdge({ nodeId: nodes[i].id, anchor: 'bottom' }, { nodeId: nodes[i + 1].id, anchor: 'top' }),
    );
  }
  return doc;
}

const LANE_WIDTH = 640;
const LANE_HEIGHT = 120;
const LANE_X = 40;
const LANE_GAP = 10;

/** 泳道图：三个横向泳道（无 fill 大矩形 + 标题文本节点）+ 两个任务矩形；静态布局，无容器语义 */
function makeSwimlane(): DiagramDoc {
  const doc = createDoc('泳道图');
  const page = doc.pages[0];
  const laneY = (i: number) => 40 + i * (LANE_HEIGHT + LANE_GAP);
  // 泳道矩形先入场（z 序垫底），任务矩形在其上
  for (let i = 0; i < 3; i++) {
    const lane = addNode(page, createNode('rect', LANE_X, laneY(i)));
    lane.width = LANE_WIDTH;
    lane.height = LANE_HEIGHT;
    lane.fill = 'none';
  }
  for (let i = 0; i < 3; i++) {
    const title = addNode(page, createNode('text', LANE_X + 12, laneY(i) + 8));
    title.width = 80;
    title.height = 24;
    title.text = `泳道 ${i + 1}`;
    title.textAlign = 'left';
  }
  const taskA = addNode(page, createNode('rect', 240, laneY(0) + 20));
  taskA.text = '任务 A';
  const taskB = addNode(page, createNode('rect', 360, laneY(1) + 20));
  taskB.text = '任务 B';
  return doc;
}

export const TEMPLATES: Template[] = [
  { id: 'blank', name: '空白文档', make: makeBlank },
  { id: 'flowchart', name: '流程图', make: makeFlowchart },
  { id: 'swimlane', name: '泳道图', make: makeSwimlane },
];
