import type { SQLiteDatabase } from 'expo-sqlite';

export type Page = {
  id: number;
  folder_id: number;
  title: string;
  created_at: number;
  updated_at: number;
};

// Строка списка: запись + её метки через запятую
export type PageRow = Page & { tags: string | null };

const TAGS_SUBQUERY = `(SELECT GROUP_CONCAT(t.name, ',')
  FROM page_tags pt JOIN tags t ON t.id = pt.tag_id
  WHERE pt.page_id = p.id) AS tags`;

export function getPages(db: SQLiteDatabase, folderId: number, tag: string | null) {
  if (tag) {
    return db.getAllAsync<PageRow>(
      `SELECT p.*, ${TAGS_SUBQUERY}
       FROM pages p
       WHERE p.folder_id = ?
         AND EXISTS (SELECT 1 FROM page_tags pt JOIN tags t ON t.id = pt.tag_id
                     WHERE pt.page_id = p.id AND t.name = ?)
       ORDER BY p.updated_at DESC, p.id DESC`,
      folderId,
      tag
    );
  }
  return db.getAllAsync<PageRow>(
    `SELECT p.*, ${TAGS_SUBQUERY}
     FROM pages p
     WHERE p.folder_id = ?
     ORDER BY p.updated_at DESC, p.id DESC`,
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

export function deletePage(db: SQLiteDatabase, id: number) {
  return db.runAsync('DELETE FROM pages WHERE id = ?', id);
}
