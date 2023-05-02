/** demo 侧主题偏好持久化（localStorage）；编辑器主题本身由 AidrawEditor 受控 prop 承载（Task 6 接线） */

export type Theme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'aidraw-theme';

export function getStoredTheme(): Theme {
  const v = localStorage.getItem(THEME_STORAGE_KEY);
  return v === 'dark' ? 'dark' : 'light';
}

export function setStoredTheme(theme: Theme): void {
  localStorage.setItem(THEME_STORAGE_KEY, theme);
}
