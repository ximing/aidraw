import { create } from 'zustand';
import { applyPatches, type Patch } from 'immer';
import type { EditorState } from '../core/model/types';
import { applyTransaction, type Transaction } from '../core/state/transaction';
import { createInitialState } from '../core/state/initial';
import type { Viewport } from './viewport';
import type { MachineResult, ToolState } from '../interactions/machine';

export type { ToolState };

export interface HistoryEntry { patches: Patch[]; inversePatches: Patch[]; label: string }

export interface EditorStore {
  state: EditorState;
  viewport: Viewport;
  past: HistoryEntry[];
  future: HistoryEntry[];
  transient: HistoryEntry | null;
  tool: ToolState;
  editingNodeId: string | null;
  dispatch: (tr: Transaction) => void;
  beginTransient: (label: string) => void;
  endTransient: () => void;
  undo: () => void;
  redo: () => void;
  setViewport: (vp: Viewport) => void;
  setTool: (t: ToolState) => void;
  setEditing: (id: string | null) => void;
  applyMachineResult: (r: MachineResult) => void;
}

export const useEditorStore = create<EditorStore>()((set, get) => ({
  state: createInitialState(),
  viewport: { x: 0, y: 0, zoom: 1 },
  past: [],
  future: [],
  transient: null,
  tool: { name: 'idle' },
  editingNodeId: null,

  dispatch: (tr) => {
    const { state, past, transient } = get();
    const r = applyTransaction(state, tr);
    if (r.patches.length === 0) return;
    if (import.meta.env.DEV) {
      console.debug('[tr]', tr.label, tr.steps.map((s) => s.kind), r.patches.length);
    }
    const record = tr.addToHistory !== false;
    if (transient) {
      set({
        state: r.state,
        transient: {
          label: transient.label,
          patches: [...transient.patches, ...r.patches],
          inversePatches: [...r.inversePatches, ...transient.inversePatches],
        },
        future: [],
      });
      return;
    }
    set({
      state: r.state,
      past: record ? [...past, { patches: r.patches, inversePatches: r.inversePatches, label: tr.label ?? '' }] : past,
      future: record ? [] : get().future,
    });
  },

  beginTransient: (label) => {
    const { transient, past } = get();
    // 已有未提交 transient（如跨字段直接点击）：先提交再开新段，避免静默丢历史
    if (transient && transient.patches.length > 0) {
      set({ past: [...past, transient], future: [], transient: { label, patches: [], inversePatches: [] } });
    } else {
      set({ transient: { label, patches: [], inversePatches: [] } });
    }
  },

  endTransient: () => {
    const { transient, past } = get();
    if (transient && transient.patches.length > 0) set({ past: [...past, transient], transient: null, future: [] });
    else set({ transient: null });
  },

  undo: () => {
    const { state, past, future } = get();
    const entry = past[past.length - 1];
    if (!entry) return;
    set({ state: applyPatches(state, entry.inversePatches), past: past.slice(0, -1), future: [...future, entry] });
  },

  redo: () => {
    const { state, past, future } = get();
    const entry = future[future.length - 1];
    if (!entry) return;
    set({ state: applyPatches(state, entry.patches), past: [...past, entry], future: future.slice(0, -1) });
  },

  setViewport: (vp) => set({ viewport: vp }),
  setTool: (t) => set({ tool: t }),
  setEditing: (id) => set({ editingNodeId: id }),

  applyMachineResult: (r) => {
    if (r.beginTransient) get().beginTransient(r.beginTransient);
    r.transactions?.forEach((tr) => get().dispatch(tr));
    if (r.endTransient) get().endTransient();
    if (r.tool !== undefined) get().setTool(r.tool);
    if (r.setEditing !== undefined) get().setEditing(r.setEditing);
  },
}));
