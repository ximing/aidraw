import Dexie, { type Table } from 'dexie';
import type { DiagramDoc } from '../core/model/types';

export interface StoredDocRow {
  id: string;
  doc: DiagramDoc;
  updatedAt: number;
}

class AidrawDB extends Dexie {
  docs!: Table<StoredDocRow, string>;
  constructor() {
    super('aidraw');
    this.version(1).stores({ docs: 'id' });
  }
}

export const db = new AidrawDB();
