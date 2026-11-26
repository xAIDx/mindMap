import type { SQLiteDatabase } from 'expo-sqlite';

export type Page = {
  id: number;
  folder_id: number;
  title: string;
  created_at: number;
  updated_at: number;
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

const TAGS_SUBQUERY = `(SELECT GROUP_CONCAT(t.name, ',')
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
      thumb = p.thumb_type === 'image' ? (d.uri ?? null) : (d.thumb ?? null);
    }
  } catch {}
  return { preview: preview.replace(/\s+/g, ' ').trim(), thumb };
}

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
