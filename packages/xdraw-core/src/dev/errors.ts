/** dev 诊断错误收集：ErrorBoundary（库内）与 demo 的 __AIDRAW__ bridge 共用的单一错误槽 */
export const errors: string[] = [];

export function pushError(msg: string) {
  errors.push(msg);
}
