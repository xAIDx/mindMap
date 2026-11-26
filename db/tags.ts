import type { SQLiteDatabase } from 'expo-sqlite';

export type Tag = { id: number; name: string };

export function getPageTags(db: SQLiteDatabase, pageId: number) {
  return db.getAllAsync<Tag>(
    `SELECT t.* FROM tags t
     JOIN page_tags pt ON pt.tag_id = t.id
     WHERE pt.page_id = ?
     ORDER BY t.name`,
    pageId
  );
}

// Все метки, которые используются в записях этой папки (для фильтра)
export async function getFolderTags(db: SQLiteDatabase, folderId: number) {
  const rows = await db.getAllAsync<{ name: string }>(
    `SELECT DISTINCT t.name FROM tags t
     JOIN page_tags pt ON pt.tag_id = t.id
     JOIN pages p ON p.id = pt.page_id
     WHERE p.folder_id = ? AND p.deleted_at IS NULL
     ORDER BY t.name`,
    folderId
  );
  return rows.map((r) => r.name);
}

export function normalizeTag(raw: string) {
  return raw.trim().replace(/^#+/, '').replace(/,/g, '').toLowerCase();
}

export async function addTagToPage(db: SQLiteDatabase, pageId: number, raw: string) {
  const name = normalizeTag(raw);
  if (!name) return;
  await db.runAsync('INSERT OR IGNORE INTO tags (name) VALUES (?)', name);
  const tag = await db.getFirstAsync<Tag>('SELECT * FROM tags WHERE name = ?', name);
  if (tag) {
    await db.runAsync(
      'INSERT OR IGNORE INTO page_tags (page_id, tag_id) VALUES (?, ?)',
      pageId,
      tag.id
    );
  }
}

export function removeTagFromPage(db: SQLiteDatabase, pageId: number, tagId: number) {
  return db.runAsync('DELETE FROM page_tags WHERE page_id = ? AND tag_id = ?', pageId, tagId);
}

// Все метки, которые где-то используются, и сколько у каждой записей
export function getAllTags(db: SQLiteDatabase) {
  return db.getAllAsync<{ name: string; count: number }>(
    `SELECT t.name, COUNT(*) AS count FROM tags t
     JOIN page_tags pt ON pt.tag_id = t.id
     JOIN pages p ON p.id = pt.page_id
     WHERE p.deleted_at IS NULL
     GROUP BY t.id
     ORDER BY count DESC, t.name`
  );
}
