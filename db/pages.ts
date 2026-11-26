import type { SQLiteDatabase } from 'expo-sqlite';
import { duplicateMedia, removeMediaOfBlocks } from '../lib/media';

export type Page = {
  id: number;
  folder_id: number;
  title: string;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
  pinned: number;
};

// Строка списка: запись + метки + первая строка текста + первая картинка/обложка
export type PageRow = Page & {
  tags: string | null;
  preview_json: string | null;
  thumb_type: string | null;
  thumb_json: string | null;
  media_count: number;
  link_count: number;
};

export const PAGE_EXTRAS = `(SELECT GROUP_CONCAT(t.name, ',')
  FROM page_tags pt JOIN tags t ON t.id = pt.tag_id
  WHERE pt.page_id = p.id) AS tags,
  (SELECT b.content FROM blocks b WHERE b.page_id = p.id AND b.type IN ('text', 'sticker', 'heading')
    ORDER BY b.sort, b.id LIMIT 1) AS preview_json,
  (SELECT b.type FROM blocks b WHERE b.page_id = p.id AND b.type IN ('image', 'link')
    ORDER BY b.sort, b.id LIMIT 1) AS thumb_type,
  (SELECT b.content FROM blocks b WHERE b.page_id = p.id AND b.type IN ('image', 'link')
    ORDER BY b.sort, b.id LIMIT 1) AS thumb_json,
  (SELECT COUNT(*) FROM blocks b WHERE b.page_id = p.id AND b.type IN ('image', 'video')) AS media_count,
  (SELECT COUNT(*) FROM blocks b WHERE b.page_id = p.id AND b.type = 'link') AS link_count`;

// Достаём из строки списка текст превью и картинку
export function pageSummary(p: PageRow) {
  let preview = '';
  let thumb: string | null = null;
  try {
    preview = p.preview_json ? (JSON.parse(p.preview_json).text ?? '') : '';
  } catch {}
  try {
    if (p.thumb_json) {
      const d = JSON.parse(p.thumb_json);
      // у фото есть маленькая копия — в карточке показываем её
      thumb = p.thumb_type === 'image' ? (d.thumb ?? d.uri ?? null) : (d.thumb ?? null);
    }
  } catch {}
  return { preview: preview.replace(/\s+/g, ' ').trim(), thumb };
}

export type PageSort = 'updated' | 'created' | 'title';

const SORT_SQL: Record<PageSort, string> = {
  updated: 'p.updated_at DESC, p.id DESC',
  created: 'p.created_at DESC, p.id DESC',
  title: "CASE WHEN p.title = '' THEN 1 ELSE 0 END, p.title COLLATE NOCASE, p.id",
};

export function getPages(db: SQLiteDatabase, folderId: number, tag: string | null, sort: PageSort = 'updated') {
  const order = SORT_SQL[sort] ?? SORT_SQL.updated;
  if (tag) {
    return db.getAllAsync<PageRow>(
      `SELECT p.*, ${PAGE_EXTRAS}
       FROM pages p
       WHERE p.folder_id = ? AND p.deleted_at IS NULL
         AND EXISTS (SELECT 1 FROM page_tags pt JOIN tags t ON t.id = pt.tag_id
                     WHERE pt.page_id = p.id AND t.name = ?)
       ORDER BY p.pinned DESC, ${order}`,
      folderId,
      tag
    );
  }
  return db.getAllAsync<PageRow>(
    `SELECT p.*, ${PAGE_EXTRAS}
     FROM pages p
     WHERE p.folder_id = ? AND p.deleted_at IS NULL
     ORDER BY p.pinned DESC, ${order}`,
    folderId
  );
}

export function getPage(db: SQLiteDatabase, id: number) {
  return db.getFirstAsync<Page>('SELECT * FROM pages WHERE id = ?', id);
}

export async function createPage(db: SQLiteDatabase, folderId: number, title = '') {
  const res = await db.runAsync('INSERT INTO pages (folder_id, title) VALUES (?, ?)', folderId, title);
  return res.lastInsertRowId;
}

export function updatePageTitle(db: SQLiteDatabase, id: number, title: string) {
  return db.runAsync(
    "UPDATE pages SET title = ?, updated_at = strftime('%s','now') WHERE id = ?",
    title,
    id
  );
}

export function touchPage(db: SQLiteDatabase, id: number) {
  return db.runAsync("UPDATE pages SET updated_at = strftime('%s','now') WHERE id = ?", id);
}

// Удалить насовсем (вместе с файлами фото/видео)
export async function deletePage(db: SQLiteDatabase, id: number) {
  const media = await db.getAllAsync<{ type: string; content: string }>(
    "SELECT type, content FROM blocks WHERE page_id = ? AND type IN ('image', 'video')",
    id
  );
  await db.runAsync('DELETE FROM pages WHERE id = ?', id);
  removeMediaOfBlocks(media);
}

// ---------- корзина ----------
export const TRASH_DAYS = 30;

export function trashPage(db: SQLiteDatabase, id: number) {
  return db.runAsync("UPDATE pages SET deleted_at = strftime('%s','now') WHERE id = ?", id);
}

export function restorePage(db: SQLiteDatabase, id: number) {
  return db.runAsync("UPDATE pages SET deleted_at = NULL, updated_at = strftime('%s','now') WHERE id = ?", id);
}

export type TrashRow = Page & { folder_name: string; folder_color: string };

export function getTrash(db: SQLiteDatabase) {
  return db.getAllAsync<TrashRow>(
    `SELECT p.*, f.name AS folder_name, f.color AS folder_color
     FROM pages p JOIN folders f ON f.id = p.folder_id
     WHERE p.deleted_at IS NOT NULL
     ORDER BY p.deleted_at DESC`
  );
}

export async function getTrashCount(db: SQLiteDatabase) {
  const row = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM pages WHERE deleted_at IS NOT NULL');
  return row?.n ?? 0;
}

// Очистить корзину: всё (olderThanDays = 0) или только старое
export async function purgeTrash(db: SQLiteDatabase, olderThanDays = 0) {
  const limit = Math.floor(Date.now() / 1000) - olderThanDays * 86400;
  const ids = await db.getAllAsync<{ id: number }>(
    'SELECT id FROM pages WHERE deleted_at IS NOT NULL AND deleted_at <= ?',
    limit
  );
  for (const { id } of ids) await deletePage(db, id);
  return ids.length;
}

// ---------- перенос и недавние ----------
export function movePage(db: SQLiteDatabase, id: number, folderId: number) {
  return db.runAsync(
    "UPDATE pages SET folder_id = ?, updated_at = strftime('%s','now') WHERE id = ?",
    folderId,
    id
  );
}

export type PageWithFolder = PageRow & { folder_name: string; folder_color: string };

export function getRecentPages(db: SQLiteDatabase, limit = 10) {
  return db.getAllAsync<PageWithFolder>(
    `SELECT p.*, f.name AS folder_name, f.color AS folder_color, ${PAGE_EXTRAS}
     FROM pages p JOIN folders f ON f.id = p.folder_id
     WHERE p.deleted_at IS NULL AND (p.title <> '' OR EXISTS (SELECT 1 FROM blocks b WHERE b.page_id = p.id))
     ORDER BY p.updated_at DESC, p.id DESC
     LIMIT ?`,
    limit
  );
}

// ---------- закрепление ----------
export function setPinned(db: SQLiteDatabase, id: number, pinned: boolean) {
  return db.runAsync('UPDATE pages SET pinned = ? WHERE id = ?', pinned ? 1 : 0, id);
}

// ---------- дублирование ----------
// Копия записи со всеми блоками и метками; фото/видео тоже копируются, чтобы записи не зависели друг от друга
export async function duplicatePage(db: SQLiteDatabase, id: number) {
  const page = await getPage(db, id);
  if (!page) return null;
  const blocks = await db.getAllAsync<{ type: string; content: string; sort: number }>(
    'SELECT type, content, sort FROM blocks WHERE page_id = ? ORDER BY sort, id',
    id
  );
  let newId = 0;
  await db.withTransactionAsync(async () => {
    const res = await db.runAsync(
      'INSERT INTO pages (folder_id, title) VALUES (?, ?)',
      page.folder_id,
      page.title ? `${page.title} (копия)` : 'Копия'
    );
    newId = res.lastInsertRowId;
    for (const b of blocks) {
      let content = b.content;
      if (b.type === 'image' || b.type === 'video') {
        try {
          const d = JSON.parse(content);
          d.uri = duplicateMedia(d.uri);
          if (d.thumb) d.thumb = duplicateMedia(d.thumb);
          content = JSON.stringify(d);
        } catch {
          // оставляем как есть
        }
      }
      await db.runAsync(
        'INSERT INTO blocks (page_id, type, content, sort) VALUES (?, ?, ?, ?)',
        newId,
        b.type,
        content,
        b.sort
      );
    }
    await db.runAsync('INSERT INTO page_tags (page_id, tag_id) SELECT ?, tag_id FROM page_tags WHERE page_id = ?', newId, id);
  });
  return newId;
}

// ---------- записи по метке из всех папок ----------
export function getPagesByTag(db: SQLiteDatabase, tag: string) {
  return db.getAllAsync<PageWithFolder>(
    `SELECT p.*, f.name AS folder_name, f.color AS folder_color, ${PAGE_EXTRAS}
     FROM pages p JOIN folders f ON f.id = p.folder_id
     WHERE p.deleted_at IS NULL
       AND EXISTS (SELECT 1 FROM page_tags pt JOIN tags t ON t.id = pt.tag_id
                   WHERE pt.page_id = p.id AND t.name = ?)
     ORDER BY p.pinned DESC, p.updated_at DESC`,
    tag
  );
}
