import type { SQLiteDatabase } from 'expo-sqlite';
import { removeMediaOfBlocks } from '../lib/media';

export type Folder = {
  id: number;
  parent_id: number | null;
  name: string;
  color: string;
  icon: string | null;
  sort: number;
};

export type FolderWithCount = Folder & { pages_count: number };

// Разделы — папки верхнего уровня (parent_id = NULL)
export function getSections(db: SQLiteDatabase) {
  return db.getAllAsync<Folder>('SELECT * FROM folders WHERE parent_id IS NULL ORDER BY sort, id');
}

// Папки внутри раздела + сколько в каждой страниц
export function getChildren(db: SQLiteDatabase, parentId: number) {
  return db.getAllAsync<FolderWithCount>(
    `SELECT f.*, (SELECT COUNT(*) FROM pages p WHERE p.folder_id = f.id AND p.deleted_at IS NULL) AS pages_count
     FROM folders f
     WHERE f.parent_id = ?
     ORDER BY f.sort, f.id`,
    parentId
  );
}

export function getFolder(db: SQLiteDatabase, id: number) {
  return db.getFirstAsync<Folder>('SELECT * FROM folders WHERE id = ?', id);
}

export async function createFolder(
  db: SQLiteDatabase,
  name: string,
  parentId: number | null = null,
  color = '#FAC775',
  icon: string | null = null
) {
  const res = await db.runAsync(
    'INSERT INTO folders (parent_id, name, color, icon) VALUES (?, ?, ?, ?)',
    parentId,
    name,
    color,
    icon
  );
  return res.lastInsertRowId;
}

export function updateFolder(db: SQLiteDatabase, id: number, name: string, color: string) {
  return db.runAsync('UPDATE folders SET name = ?, color = ? WHERE id = ?', name, color, id);
}

// Удалить папку/раздел со всем содержимым — и убрать файлы фото/видео внутри
export async function deleteFolder(db: SQLiteDatabase, id: number) {
  const media = await db.getAllAsync<{ type: string; content: string }>(
    `WITH RECURSIVE tree(id) AS (
       SELECT ? UNION ALL SELECT f.id FROM folders f JOIN tree ON f.parent_id = tree.id
     )
     SELECT b.type, b.content FROM blocks b
     JOIN pages p ON p.id = b.page_id
     WHERE p.folder_id IN (SELECT id FROM tree) AND b.type IN ('image', 'video')`,
    id
  );
  await db.runAsync('DELETE FROM folders WHERE id = ?', id);
  removeMediaOfBlocks(media);
}

// Разделы для главного экрана: сколько в них папок и записей
export type SectionStats = Folder & { folders_count: number; pages_count: number };

export function getSectionsWithStats(db: SQLiteDatabase) {
  return db.getAllAsync<SectionStats>(
    `SELECT s.*,
       (SELECT COUNT(*) FROM folders f WHERE f.parent_id = s.id) AS folders_count,
       (SELECT COUNT(*) FROM pages p JOIN folders f ON f.id = p.folder_id
          WHERE f.parent_id = s.id AND p.deleted_at IS NULL) AS pages_count
     FROM folders s
     WHERE s.parent_id IS NULL
     ORDER BY s.sort, s.id`
  );
}

// Все папки с названием раздела — для переноса записи и поиска
export type FolderWithSection = Folder & { section_name: string; section_color: string };

export function getAllFolders(db: SQLiteDatabase) {
  return db.getAllAsync<FolderWithSection>(
    `SELECT f.*, s.name AS section_name, s.color AS section_color
     FROM folders f JOIN folders s ON s.id = f.parent_id
     ORDER BY s.sort, s.id, f.sort, f.id`
  );
}
