import { createDoc } from '../model/factories';
import type { EditorState, Page } from '../model/types';

export function createInitialState(): EditorState {
  const doc = createDoc();
  return {
    doc,
    selection: { nodeIds: [], edgeIds: [] },
    meta: { currentPageId: doc.pages[0].id },
  };
}

export function currentPage(state: EditorState): Page {
  const p = state.doc.pages.find((p) => p.id === state.meta.currentPageId);
  if (!p) throw new Error(`current page not found: ${state.meta.currentPageId}`);
  return p;
}
