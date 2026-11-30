import type { SQLiteDatabase } from 'expo-sqlite';
import type { Mark } from '../lib/marks';

export type BlockType =
  | 'text'
  | 'heading'
  | 'sticker'
  | 'checklist'
  | 'link'
  | 'image'
  | 'video'
  | 'code'
  | 'table';

export type ChecklistItem = { text: string; done: boolean };

// Что лежит в поле content (JSON) для каждого типа блока
export type BlockData = {
  text: { text: string };
  heading: { text: string };
  sticker: { text: string; color: string };
  checklist: { items: ChecklistItem[] };
  link: { url: string; site: string; title?: string; thumb?: string; author?: string };
  /** marks — стрелки и линии, нарисованные поверх фото */
  image: { uri: string; width: number; height: number; marks?: Mark[]; /** уменьшенная копия для карточек */ thumb?: string; /** подпись под фото */ caption?: string };
  video: { uri: string; width: number; height: number };
  code: { code: string; lang: string };
  /** таблица: строки из ячеек, первая строка — заголовок */
  table: { rows: string[][] };
};

export type Block = {
  id: number;
  page_id: number;
  type: BlockType;
  content: string;
  sort: number;
};

export function parseBlock<T extends BlockType>(block: Block): BlockData[T] {
  try {
    return JSON.parse(block.content);
  } catch {
    return {} as BlockData[T];
  }
}

export function getBlocks(db: SQLiteDatabase, pageId: number) {
  return db.getAllAsync<Block>('SELECT * FROM blocks WHERE page_id = ? ORDER BY sort, id', pageId);
}

export async function addBlock<T extends BlockType>(
  db: SQLiteDatabase,
  pageId: number,
  type: T,
  data: BlockData[T]
) {
  const res = await db.runAsync(
    `INSERT INTO blocks (page_id, type, content, sort)
     VALUES (?, ?, ?, COALESCE((SELECT MAX(sort) FROM blocks WHERE page_id = ?), 0) + 1)`,
    pageId,
    type,
    JSON.stringify(data),
    pageId
  );
  return res.lastInsertRowId;
}

export function updateBlock(db: SQLiteDatabase, id: number, data: unknown) {
  return db.runAsync('UPDATE blocks SET content = ? WHERE id = ?', JSON.stringify(data), id);
}

export function deleteBlock(db: SQLiteDatabase, id: number) {
  return db.runAsync('DELETE FROM blocks WHERE id = ?', id);
}

// Поменять блок местами с соседом сверху (-1) или снизу (+1)
export async function moveBlock(db: SQLiteDatabase, pageId: number, id: number, dir: -1 | 1) {
  const list = await getBlocks(db, pageId);
  const i = list.findIndex((b) => b.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  const a = list[i];
  const b = list[j];
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE blocks SET sort = ? WHERE id = ?', b.sort, a.id);
    await db.runAsync('UPDATE blocks SET sort = ? WHERE id = ?', a.sort, b.id);
  });
}

// Сохранить новый порядок блоков после перетаскивания
export async function setBlockOrder(db: SQLiteDatabase, ids: number[]) {
  await db.withTransactionAsync(async () => {
    for (let i = 0; i < ids.length; i++) {
      await db.runAsync('UPDATE blocks SET sort = ? WHERE id = ?', i + 1, ids[i]);
    }
  });
}

// Вернуть удалённый блок (для кнопки «Вернуть»)
export function restoreBlock(db: SQLiteDatabase, b: Block) {
  return db.runAsync(
    'INSERT INTO blocks (id, page_id, type, content, sort) VALUES (?, ?, ?, ?, ?)',
    b.id,
    b.page_id,
    b.type,
    b.content,
    b.sort
  );
}

// Вставить блок сразу после указанного (там, где сейчас курсор). afterId = null — в конец.
export async function insertBlockAfter<T extends BlockType>(
  db: SQLiteDatabase,
  pageId: number,
  afterId: number | null,
  type: T,
  data: BlockData[T]
) {
  if (afterId == null) return addBlock(db, pageId, type, data);
  let id = 0;
  await db.withTransactionAsync(async () => {
    const after = await db.getFirstAsync<{ sort: number }>(
      'SELECT sort FROM blocks WHERE id = ? AND page_id = ?',
      afterId,
      pageId
    );
    if (!after) {
      id = await addBlock(db, pageId, type, data);
      return;
    }
    await db.runAsync('UPDATE blocks SET sort = sort + 1 WHERE page_id = ? AND sort > ?', pageId, after.sort);
    const res = await db.runAsync(
      'INSERT INTO blocks (page_id, type, content, sort) VALUES (?, ?, ?, ?)',
      pageId,
      type,
      JSON.stringify(data),
      after.sort + 1
    );
    id = res.lastInsertRowId;
  });
  return id;
}

// Склеить подряд идущие куски текста в один (например, после удаления картинки между ними)
export async function mergeAdjacentText(db: SQLiteDatabase, pageId: number) {
  const list = await getBlocks(db, pageId);
  let changed = false;
  await db.withTransactionAsync(async () => {
    let run: Block | null = null;
    let runText = '';
    let runMerged = false;
    const flush = async () => {
      if (run && runMerged) {
        await db.runAsync('UPDATE blocks SET content = ? WHERE id = ?', JSON.stringify({ text: runText }), run.id);
      }
      run = null;
      runMerged = false;
    };
    for (const b of list) {
      if (b.type !== 'text') {
        await flush();
        continue;
      }
      const t = (parseBlock<'text'>(b).text ?? '').replace(/\s+$/, '');
      if (!run) {
        run = b;
        runText = t;
        continue;
      }
      runText = [runText, t].filter(Boolean).join('\n');
      await db.runAsync('DELETE FROM blocks WHERE id = ?', b.id);
      runMerged = true;
      changed = true;
    }
    await flush();
  });
  return changed;
}
