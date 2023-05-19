// 多实例「活动实例」注册表：键盘/图片粘贴等 window 级输入只作用于最后交互的编辑器实例。
// 模块级内存状态（无宿主环境副作用，与剪贴板 payload 单例同类）；实例以 store api 对象为键。
// 激活时机：编辑器根 div 的 pointerdown/focus 捕获；永不因 pointerleave/blur 反激活——
// 焦点在编辑器外（如宿主文档抽屉）时，快捷键仍作用于最后交互的实例。
import type { EditorStoreApi } from '../store/editorStore';

interface InstanceEntry {
  root: HTMLElement | null;
}

const instances = new Map<EditorStoreApi, InstanceEntry>();
let activeApi: EditorStoreApi | null = null;
let everActivated = false;

/** 注册实例，返回注销函数（卸载时调用）；注销活动实例后回落「从未激活」态 */
export function registerInstance(api: EditorStoreApi): () => void {
  instances.set(api, { root: null });
  return () => {
    instances.delete(api);
    if (activeApi === api) {
      activeApi = null;
      everActivated = false;
    }
  };
}

/** 根 div ref 就绪/变化时回写（首帧 null → 元素） */
export function updateInstanceRoot(api: EditorStoreApi, root: HTMLElement | null): void {
  const entry = instances.get(api);
  if (entry) entry.root = root;
}

/** 本实例根元素：画布尺寸查询等 DOM 查找的实例边界（替代 document.querySelector 兜底） */
export function getInstanceRoot(api: EditorStoreApi): HTMLElement | null {
  return instances.get(api)?.root ?? null;
}

export function activateInstance(api: EditorStoreApi): void {
  if (!instances.has(api)) return;
  activeApi = api;
  everActivated = true;
}

/**
 * 是否当前活动实例。兜底：从未有任何实例被激活且仅注册一个实例时，该实例视为活动——
 * 保全部单实例宿主与既有测试（未发生 pointerdown 就触发键盘事件）的行为不变。
 */
export function isActiveInstance(api: EditorStoreApi): boolean {
  if (!instances.has(api)) return false;
  if (everActivated) return activeApi === api;
  return instances.size === 1;
}

/** 测试用：清空注册表 */
export function resetInstances(): void {
  instances.clear();
  activeApi = null;
  everActivated = false;
}
