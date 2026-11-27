// Слежка за изменениями для синхронизации.
//
// Идея: у каждой строки (папка, запись, блок, метка) есть uid — длинный случайный номер,
// одинаковый на телефоне и на ПК. Обычный id у каждого устройства свой, а uid общий.
// Триггеры SQLite сами записывают в sync_outbox «эта строка поменялась» —
// поэтому остальной код приложения про синхронизацию вообще не знает.
import type { SQLiteDatabase } from 'expo-sqlite';

// таблицы, у которых есть uid (порядок важен: сначала родители, потом дети)
export const SYNC_TABLES = ['folders', 'tags', 'pages', 'blocks'] as const;
export type SyncTable = (typeof SYNC_TABLES)[number] | 'page_tags';

// uid новой строки: случайный. У метки — из названия: тогда #js, созданная
// на телефоне и на ПК независимо, всё равно окажется одной и той же меткой
const uidExpr = (t: string) => (t === 'tags' ? "'t' || lower(hex(name))" : 'lower(hex(randomblob(16)))');
// пока применяем изменения с сервера, в «исходящие» ничего не пишем (иначе эхо)
const LIVE = '(SELECT applying FROM sync_flag) = 0';

export async function setupSyncTracking(db: SQLiteDatabase) {
  for (const t of SYNC_TABLES) {
    const cols = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${t})`);
    if (!cols.some((c) => c.name === 'uid')) await db.execAsync(`ALTER TABLE ${t} ADD COLUMN uid TEXT`);
  }

  let sql = `
    CREATE TABLE IF NOT EXISTS sync_outbox (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tbl TEXT NOT NULL,
      uid TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sync_flag (applying INTEGER NOT NULL);
    INSERT INTO sync_flag (applying) SELECT 0 WHERE NOT EXISTS (SELECT 1 FROM sync_flag);
    -- строки, которые пришли раньше «родителя» (блок раньше своей записи) — ждут здесь
    CREATE TABLE IF NOT EXISTS sync_pending (
      tbl TEXT NOT NULL,
      uid TEXT NOT NULL,
      data TEXT NOT NULL,
      PRIMARY KEY (tbl, uid)
    );
    -- какое фото на этом устройстве соответствует какому файлу на сервере
    CREATE TABLE IF NOT EXISTS sync_media (
      local_key TEXT PRIMARY KEY,
      remote TEXT NOT NULL
    );
  `;

  for (const t of SYNC_TABLES) {
    sql += `
      UPDATE ${t} SET uid = ${uidExpr(t)} WHERE uid IS NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS idx_${t}_uid ON ${t}(uid);

      -- новая строка: даём uid (если его ещё нет) и записываем в исходящие
      CREATE TRIGGER IF NOT EXISTS sync_${t}_uid AFTER INSERT ON ${t} WHEN NEW.uid IS NULL
      BEGIN
        UPDATE ${t} SET uid = ${uidExpr(t)} WHERE id = NEW.id;
      END;
      CREATE TRIGGER IF NOT EXISTS sync_${t}_ins AFTER INSERT ON ${t} WHEN ${LIVE}
      BEGIN
        INSERT INTO sync_outbox (tbl, uid) SELECT '${t}', uid FROM ${t} WHERE id = NEW.id AND uid IS NOT NULL;
      END;
      CREATE TRIGGER IF NOT EXISTS sync_${t}_upd AFTER UPDATE ON ${t} WHEN ${LIVE} AND NEW.uid IS NOT NULL
      BEGIN
        INSERT INTO sync_outbox (tbl, uid) VALUES ('${t}', NEW.uid);
      END;
      CREATE TRIGGER IF NOT EXISTS sync_${t}_del AFTER DELETE ON ${t} WHEN ${LIVE} AND OLD.uid IS NOT NULL
      BEGIN
        INSERT INTO sync_outbox (tbl, uid) VALUES ('${t}', OLD.uid);
      END;
    `;
  }

  // связь «запись — метка»: своего uid нет, ключ = uid записи + ':' + uid метки
  const ptKey = (row: 'NEW' | 'OLD') =>
    `(SELECT uid FROM pages WHERE id = ${row}.page_id) || ':' || (SELECT uid FROM tags WHERE id = ${row}.tag_id)`;
  sql += `
    CREATE TRIGGER IF NOT EXISTS sync_page_tags_ins AFTER INSERT ON page_tags WHEN ${LIVE}
    BEGIN
      INSERT INTO sync_outbox (tbl, uid) SELECT 'page_tags', ${ptKey('NEW')} WHERE ${ptKey('NEW')} IS NOT NULL;
    END;
    CREATE TRIGGER IF NOT EXISTS sync_page_tags_del AFTER DELETE ON page_tags WHEN ${LIVE}
    BEGIN
      INSERT INTO sync_outbox (tbl, uid) SELECT 'page_tags', ${ptKey('OLD')} WHERE ${ptKey('OLD')} IS NOT NULL;
    END;
  `;
  await db.execAsync(sql);
}

/** положить в исходящие ВСЁ, что есть на устройстве (при первом входе в аккаунт) */
export async function enqueueEverything(db: SQLiteDatabase) {
  let sql = '';
  for (const t of SYNC_TABLES) sql += `INSERT INTO sync_outbox (tbl, uid) SELECT '${t}', uid FROM ${t} WHERE uid IS NOT NULL;`;
  sql += `INSERT INTO sync_outbox (tbl, uid)
    SELECT 'page_tags', p.uid || ':' || t.uid FROM page_tags pt
    JOIN pages p ON p.id = pt.page_id JOIN tags t ON t.id = pt.tag_id;`;
  await db.execAsync(sql);
}
