import { fileToImageNode, insertImageSteps } from '../core/model/image';
import { probeImageSize, readFileAsDataURL } from '../persistence/imageFile';
import type { EditorStoreApi } from '../store/editorStore';
import { screenToWorld, type Point } from '../store/viewport';

/** 默认插入点：指针在画布内的最近位置，否则视口左上内缩一段 */
function defaultInsertPoint(api: EditorStoreApi): Point {
  const { viewport, pointerScreen } = api.getState();
  if (pointerScreen) return screenToWorld(viewport, pointerScreen.x, pointerScreen.y);
  return { x: viewport.x + 120, y: viewport.y + 120 };
}

/**
 * 图片插入唯一入口（文件选择 / 粘贴 / 拖入 三条路径共用）。
 * 守卫失败（非图片、超 2MB、解码失败）→ alert 中文提示；成功 → Transaction 插入并选中。
 */
export async function insertImageFile(api: EditorStoreApi, file: File, at?: Point, center = false): Promise<void> {
  try {
    const p = at ?? defaultInsertPoint(api);
    const node = await fileToImageNode(file, () => readFileAsDataURL(file), p.x, p.y, undefined, probeImageSize);
    if (center) {
      node.x -= node.width / 2;
      node.y -= node.height / 2;
    }
    const store = api.getState();
    store.dispatch({ steps: insertImageSteps(store.state.meta.currentPageId, node), label: '插入图片' });
  } catch (err) {
    window.alert(err instanceof Error ? err.message : String(err));
  }
}
