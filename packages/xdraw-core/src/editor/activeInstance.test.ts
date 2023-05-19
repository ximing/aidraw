// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest';
import {
  registerInstance,
  updateInstanceRoot,
  getInstanceRoot,
  activateInstance,
  isActiveInstance,
  resetInstances,
} from './activeInstance';
import { createEditorStore } from '../store/editorStore';

beforeEach(resetInstances);

describe('activeInstance 注册表', () => {
  it('单实例从未激活：默认视为活动（保既有单实例行为）', () => {
    const api = createEditorStore();
    registerInstance(api);
    expect(isActiveInstance(api)).toBe(true);
  });

  it('两实例从未激活：都不响应（安全默认）', () => {
    const a = createEditorStore();
    const b = createEditorStore();
    registerInstance(a);
    registerInstance(b);
    expect(isActiveInstance(a)).toBe(false);
    expect(isActiveInstance(b)).toBe(false);
  });

  it('activateInstance 后仅该实例活动；切换后跟随', () => {
    const a = createEditorStore();
    const b = createEditorStore();
    registerInstance(a);
    registerInstance(b);
    activateInstance(a);
    expect(isActiveInstance(a)).toBe(true);
    expect(isActiveInstance(b)).toBe(false);
    activateInstance(b);
    expect(isActiveInstance(a)).toBe(false);
    expect(isActiveInstance(b)).toBe(true);
  });

  it('未注册的实例不响应，也不能被激活', () => {
    const a = createEditorStore();
    const outsider = createEditorStore();
    registerInstance(a);
    expect(isActiveInstance(outsider)).toBe(false);
    activateInstance(outsider);
    expect(isActiveInstance(outsider)).toBe(false);
    expect(isActiveInstance(a)).toBe(true);
  });

  it('注销活动实例后回落「从未激活」：剩一个实例时默认活动', () => {
    const a = createEditorStore();
    const b = createEditorStore();
    const offA = registerInstance(a);
    registerInstance(b);
    activateInstance(a);
    offA();
    expect(isActiveInstance(b)).toBe(true);
  });

  it('root 回写与查询', () => {
    const a = createEditorStore();
    registerInstance(a);
    expect(getInstanceRoot(a)).toBeNull();
    const el = document.createElement('div');
    updateInstanceRoot(a, el);
    expect(getInstanceRoot(a)).toBe(el);
    updateInstanceRoot(a, null);
    expect(getInstanceRoot(a)).toBeNull();
  });
});
