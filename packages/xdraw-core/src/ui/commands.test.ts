// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest';
import { filterCommands, buildCommands } from './commands';
import { listShapes } from '../core/shapes/registry';
import { createEditorStore } from '../store/editorStore';

describe('commands', () => {
  it('filterCommands 子串匹配且 title 命中优先', () => {
    const cmds = [
      { id: '1', title: '导出 JSON', keywords: 'export json', run: () => {} },
      { id: '2', title: '插入三角形', keywords: 'triangle 导出占位', run: () => {} },
    ];
    expect(filterCommands(cmds, '导出').map((c) => c.id)).toEqual(['1', '2']);
    expect(filterCommands(cmds, '')).toHaveLength(2);
  });
  it('buildCommands 含全部注册形状插入命令', () => {
    const cmds = buildCommands(createEditorStore());
    expect(cmds.filter((c) => c.id.startsWith('insert:')).length).toBe(listShapes().length);
  });
  it('filterCommands 大小写不敏感且无匹配返回空', () => {
    const cmds = [{ id: '1', title: '导出 JSON', keywords: 'Export File', run: () => {} }];
    expect(filterCommands(cmds, 'export')).toHaveLength(1);
    expect(filterCommands(cmds, 'EXPORT')).toHaveLength(1);
    expect(filterCommands(cmds, 'zzz')).toHaveLength(0);
  });
  it('toggle-grid 命令翻转 gridVisible（默认开）', () => {
    const api = createEditorStore();
    const cmd = buildCommands(api).find((c) => c.id === 'toggle-grid');
    expect(cmd).toBeDefined();
    expect(api.getState().gridVisible).toBe(true);
    cmd!.run();
    expect(api.getState().gridVisible).toBe(false);
    cmd!.run();
    expect(api.getState().gridVisible).toBe(true);
  });
  it('toggle-guides 命令翻转 guidesEnabled（默认开）', () => {
    const api = createEditorStore();
    const cmd = buildCommands(api).find((c) => c.id === 'toggle-guides');
    expect(cmd).toBeDefined();
    expect(api.getState().guidesEnabled).toBe(true);
    cmd!.run();
    expect(api.getState().guidesEnabled).toBe(false);
    cmd!.run();
    expect(api.getState().guidesEnabled).toBe(true);
  });
  it('分布命令在选中 <3 节点时禁用，>=3 可用', () => {
    const api = createEditorStore(); // 每用例新 store 实例（替代原单例复位）
    // 默认空选区
    expect(buildCommands(api).find((c) => c.id === 'distribute-h')?.disabled).toBe(true);
    expect(buildCommands(api).find((c) => c.id === 'distribute-v')?.disabled).toBe(true);
    const s = api.getState();
    api.setState({
      state: { ...s.state, selection: { nodeIds: ['a', 'b', 'c'], edgeIds: [] } },
    });
    expect(buildCommands(api).find((c) => c.id === 'distribute-h')?.disabled).toBeFalsy();
  });
});
