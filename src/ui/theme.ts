/** 主题（明暗）切换：作用于 <html> 的 .dark 类，偏好存 localStorage（UI 偏好，不进 EditorState） */

export type Theme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'aidraw-theme';

export function getStoredTheme(): Theme {
  const v = localStorage.getItem(THEME_STORAGE_KEY);
  return v === 'dark' ? 'dark' : 'light';
}

export function applyTheme(theme: Theme): void {
  document.documentElement.classList.toggle('dark', theme === 'dark');
}

export function setTheme(theme: Theme): void {
  applyTheme(theme);
  localStorage.setItem(THEME_STORAGE_KEY, theme);
}

/** 按当前 <html> 状态翻转主题，返回新主题 */
export function toggleTheme(): Theme {
  const next: Theme = document.documentElement.classList.contains('dark') ? 'light' : 'dark';
  setTheme(next);
  return next;
}
