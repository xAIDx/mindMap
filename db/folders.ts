import type { SQLiteDatabase } from 'expo-sqlite';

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
    `SELECT f.*, (SELECT COUNT(*) FROM pages p WHERE p.folder_id = f.id) AS pages_count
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

export function deleteFolder(db: SQLiteDatabase, id: number) {
  return db.runAsync('DELETE FROM folders WHERE id = ?', id);
}
