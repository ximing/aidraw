import Dexie, { type Table } from 'dexie';
import type { DiagramDoc } from '@gmi/xdraw-core/core/model/types';

export interface StoredDocRow {
  id: string;
  doc: DiagramDoc;
  updatedAt: number;
}

export interface DocMeta {
  id: string;
  name: string;
  updatedAt: number;
}

class AidrawDB extends Dexie {
  docs!: Table<StoredDocRow, string>;
  meta!: Table<DocMeta, string>;
  constructor() {
    super('aidraw');
    this.version(1).stores({ docs: 'id' });
    // v2：新增 meta 表（文档清单），docs 表结构不变，旧数据无损保留
    this.version(2).stores({ docs: 'id', meta: 'id' });
  }
}

export const db = new AidrawDB();
