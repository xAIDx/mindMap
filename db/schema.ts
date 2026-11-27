import type { SQLiteDatabase } from 'expo-sqlite';
import { setupFts } from './search';
import { setupSyncTracking } from './syncTracking';

export async function migrate(db: SQLiteDatabase) {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS folders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      parent_id INTEGER REFERENCES folders(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#FAC775',
      icon TEXT,
      sort INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL DEFAULT (strftime('%s','now'))
    );

    CREATE TABLE IF NOT EXISTS pages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      folder_id INTEGER NOT NULL REFERENCES folders(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      sort INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL DEFAULT (strftime('%s','now')),
      updated_at INTEGER NOT NULL DEFAULT (strftime('%s','now'))
    );

    CREATE TABLE IF NOT EXISTS blocks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      page_id INTEGER NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      content TEXT NOT NULL,
      sort INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS tags (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE
    );

    CREATE TABLE IF NOT EXISTS page_tags (
      page_id INTEGER NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
      tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
      PRIMARY KEY (page_id, tag_id)
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  // Изменения схемы по версиям — старые базы обновляются сами, данные не теряются
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const version = row?.user_version ?? 0;

  if (version < 1) {
    // корзина: удалённые записи помечаются временем удаления
    const cols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(pages)');
    if (!cols.some((c) => c.name === 'deleted_at')) {
      await db.execAsync('ALTER TABLE pages ADD COLUMN deleted_at INTEGER');
    }
    await db.execAsync(`
      CREATE INDEX IF NOT EXISTS idx_pages_folder ON pages(folder_id, deleted_at);
      CREATE INDEX IF NOT EXISTS idx_blocks_page ON blocks(page_id, sort);
      CREATE INDEX IF NOT EXISTS idx_folders_parent ON folders(parent_id);
      PRAGMA user_version = 1;
    `);
  }

  if (version < 2) {
    // закреплённые записи
    const cols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(pages)');
    if (!cols.some((c) => c.name === 'pinned')) {
      await db.execAsync('ALTER TABLE pages ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0');
    }
    await db.execAsync('PRAGMA user_version = 2;');
  }

  if (version < 3) {
    // обложка папки: узор ('pattern:grid') или путь к фото
    const cols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(folders)');
    if (!cols.some((c) => c.name === 'cover')) {
      await db.execAsync('ALTER TABLE folders ADD COLUMN cover TEXT');
    }
    await db.execAsync('PRAGMA user_version = 3;');
  }

  if (version < 4) {
    // быстрый полнотекстовый поиск. Если в сборке SQLite нет FTS5 — поиск сам вернётся к старому способу
    try {
      await setupFts(db);
    } catch (e) {
      console.warn('FTS5 не включился', e);
    }
    await db.execAsync('PRAGMA user_version = 4;');
  }

  if (version < 5) {
    // синхронизация телефон ↔ ПК: у каждой строки появляется общий для всех устройств uid,
    // а каждое изменение записывается в «исходящие» (sync_outbox)
    await setupSyncTracking(db);
    await db.execAsync('PRAGMA user_version = 5;');
  }
}
