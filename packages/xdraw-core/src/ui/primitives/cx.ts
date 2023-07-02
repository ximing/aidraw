/** 类名拼装：过滤 falsy 后 join。等价 clsx 的最小子集（组件不收 className，无需 tailwind-merge）。 */
export const cx = (...parts: (string | false | undefined | null)[]): string =>
  parts.filter(Boolean).join(' ');
