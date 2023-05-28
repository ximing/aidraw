import { describe, it, expect } from 'vitest';
import {
  handlePointerDown,
  handlePointerMove,
  handlePointerUp,
  handleDoubleClick,
  type MachineContext,
  type PointerEvt,
  type ToolState,
} from '../machine';
import { createNode, createPage } from '../../core/model/factories';
import { DOC_VERSION } from '../../core/model/migrate';
import type { EditorState, Selection, ShapeNode } from '../../core/model/types';

const pid = 'p1';

function makeState(nodes: ShapeNode[], selection: Selection = { nodeIds: [], edgeIds: [] }): EditorState {
  const page = createPage('P1', pid);
  for (const n of nodes) {
    page.nodes[n.id] = n;
    page.nodeOrder.push(n.id);
  }
  return { doc: { version: DOC_VERSION, name: 'test', pages: [page] }, selection, meta: { currentPageId: pid } };
}

function ctxWith(state: EditorState, tool: ToolState): MachineContext {
  return { state, tool };
}

function evt(x: number, y: number, target: PointerEvt['target']): PointerEvt {
  return { world: { x, y }, shiftKey: false, target };
}

// 显示矩形 (0,0,200,100)，原图 400×200
function imageNode(): ShapeNode {
  return {
    ...createNode('image', 0, 0, 'img'),
    width: 200,
    height: 100,
    image: { dataUrl: 'data:image/png;base64,AAA', naturalWidth: 400, naturalHeight: 200 },
  };
}

const cropping: ToolState = { name: 'cropping', nodeId: 'img' };

describe('裁剪模式', () => {
  it('cropHandle down → cropDragging（startCrop 默认整图）+ beginTransient', () => {
    const r = handlePointerDown(ctxWith(makeState([imageNode()]), cropping), evt(200, 50, { kind: 'cropHandle', handle: 'e' }));
    expect(r.tool).toMatchObject({
      name: 'cropDragging',
      nodeId: 'img',
      handle: 'e',
      startCrop: { x: 0, y: 0, width: 1, height: 1 },
    });
    expect(r.beginTransient).toBe('裁剪');
  });

  it('拖 e 手柄向左 100px：crop.width 收缩为 0.5（分数换算 dWorld × crop/显示宽）', () => {
    const state = makeState([imageNode()]);
    const down = handlePointerDown(ctxWith(state, cropping), evt(200, 50, { kind: 'cropHandle', handle: 'e' }));
    const move = handlePointerMove(ctxWith(state, down.tool!), evt(100, 50, { kind: 'cropHandle', handle: 'e' }));
    const step = move.transactions![0].steps[0];
    expect(step.kind).toBe('updateNode');
    if (step.kind === 'updateNode') {
      expect(step.attrs.image?.crop).toEqual({ x: 0, y: 0, width: 0.5, height: 1 });
      // 整体替换 image 对象（浅合并安全）：原节点 image 引用未被改写
      expect(state.doc.pages[0].nodes['img']!.image?.crop).toBeUndefined();
    }
  });

  it('从已有 crop 继续拖：startCrop 取当前 crop', () => {
    const n = imageNode();
    n.image = { ...n.image!, crop: { x: 0.2, y: 0, width: 0.8, height: 1 } };
    const r = handlePointerDown(ctxWith(makeState([n]), cropping), evt(40, 50, { kind: 'cropHandle', handle: 'w' }));
    expect((r.tool as { startCrop: unknown }).startCrop).toEqual({ x: 0.2, y: 0, width: 0.8, height: 1 });
  });

  it('up：回 cropping 并 endTransient', () => {
    const state = makeState([imageNode()]);
    const down = handlePointerDown(ctxWith(state, cropping), evt(200, 50, { kind: 'cropHandle', handle: 'e' }));
    const up = handlePointerUp(ctxWith(state, down.tool!), evt(100, 50, { kind: 'cropHandle', handle: 'e' }));
    expect(up.tool).toEqual({ name: 'cropping', nodeId: 'img' });
    expect(up.endTransient).toBe(true);
  });

  it('点自身节点：保持 cropping；点画布/其他节点：退出 idle', () => {
    const state = makeState([imageNode(), createNode('rect', 400, 0, 'n2')]);
    const keep = handlePointerDown(ctxWith(state, cropping), evt(100, 50, { kind: 'node', id: 'img' }));
    expect(keep.tool).toBeUndefined();
    const exit = handlePointerDown(ctxWith(state, cropping), evt(500, 400, { kind: 'canvas' }));
    expect(exit.tool).toEqual({ name: 'idle' });
    const exitOther = handlePointerDown(ctxWith(state, cropping), evt(450, 40, { kind: 'node', id: 'n2' }));
    expect(exitOther.tool).toEqual({ name: 'idle' });
  });

  it('节点已被删：防御性退出 idle 不抛错', () => {
    const state = makeState([]);
    const r = handlePointerDown(ctxWith(state, cropping), evt(100, 50, { kind: 'cropHandle', handle: 'e' }));
    expect(r.tool).toEqual({ name: 'idle' });
  });

  it('双击提交退出 idle', () => {
    const r = handleDoubleClick(ctxWith(makeState([imageNode()]), cropping), evt(100, 50, { kind: 'node', id: 'img' }));
    expect(r.tool).toEqual({ name: 'idle' });
  });

  it('cropping 态 move/up 无手势时 no-op', () => {
    const state = makeState([imageNode()]);
    expect(handlePointerMove(ctxWith(state, cropping), evt(5, 5, { kind: 'canvas' }))).toEqual({});
    expect(handlePointerUp(ctxWith(state, cropping), evt(5, 5, { kind: 'canvas' }))).toEqual({});
  });
});
