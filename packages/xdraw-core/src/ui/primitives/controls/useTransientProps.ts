import type { FocusEvent, PointerEvent } from 'react';
import { useEditorStoreApi } from '../../../editor/context';

// 自 PropertiesPanel.tsx 逐字收编（行为零变更）
// transient 段开关：focus/pointerdown 开段、blur 提交；api 取自所在 EditorProvider
export function useTransientProps() {
  const api = useEditorStoreApi();
  return {
    onFocus: (_e: FocusEvent) => api.getState().beginTransient('修改属性'),
    onPointerDown: (_e: PointerEvent) => api.getState().beginTransient('修改属性'),
    onBlur: (_e: FocusEvent) => api.getState().endTransient(),
  };
}
