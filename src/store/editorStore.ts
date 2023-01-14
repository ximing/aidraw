import { create } from 'zustand';
import type { Viewport } from './viewport';

export interface EditorStore {
  viewport: Viewport;
  setViewport: (vp: Viewport) => void;
}

export const useEditorStore = create<EditorStore>()((set) => ({
  viewport: { x: 0, y: 0, zoom: 1 },
  setViewport: (vp) => set({ viewport: vp }),
}));
