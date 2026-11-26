// Автокопия: раз в неделю при открытии приложения тихо сохраняем копию в память телефона.
// Храним последние 3. Работает без интернета и без разрешений.
import type { SQLiteDatabase } from 'expo-sqlite';
import { Directory, File, Paths } from 'expo-file-system';
import { getSetting, setSetting } from '../db/settings';
import { createBackup } from './backup';

const WEEK_MS = 7 * 86400 * 1000;
const KEEP = 3;

export type AutoBackupFile = { uri: string; name: string; size: number; time: number };

function backupsDir() {
  const dir = new Directory(Paths.document, 'backups');
  if (!dir.exists) dir.create();
  return dir;
}

export function listAutoBackups(): AutoBackupFile[] {
  return backupsDir()
    .list()
    .filter((f): f is File => f instanceof File && f.name.endsWith('.zip'))
    .map((f) => ({ uri: f.uri, name: f.name, size: f.size ?? 0, time: f.modificationTime ?? 0 }))
    .sort((a, b) => b.time - a.time);
}

export async function isAutoBackupEnabled(db: SQLiteDatabase) {
  return (await getSetting(db, 'auto_backup')) !== 'off';
}

// Сделать автокопию прямо сейчас (и удалить лишние старые)
export async function runAutoBackup(db: SQLiteDatabase) {
  const { uri } = await createBackup(db);
  const tmp = new File(uri);
  const dest = new File(backupsDir(), tmp.name.replace(/^mindmap-/, 'auto-'));
  if (dest.exists) dest.delete();
  tmp.moveSync(dest);
  for (const old of listAutoBackups().slice(KEEP)) {
    try {
      new File(old.uri).delete();
    } catch {
      // не получилось удалить — не страшно
    }
  }
  await setSetting(db, 'last_auto_backup', String(Date.now()));
}

// Вызывается при запуске: если пора — делаем копию
export async function autoBackupIfDue(db: SQLiteDatabase) {
  if (!(await isAutoBackupEnabled(db))) return;
  const last = Number((await getSetting(db, 'last_auto_backup')) ?? 0);
  if (Date.now() - last < WEEK_MS) return;
  const row = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM pages WHERE deleted_at IS NULL');
  if (!row?.n) return; // нечего сохранять
  await runAutoBackup(db);
}
