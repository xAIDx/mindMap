// Резервная копия: база + все фото/видео в одном .zip
import type { SQLiteDatabase } from 'expo-sqlite';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import { mediaDir } from './media';

const TABLES_IN_ORDER = ['folders', 'tags', 'pages', 'blocks', 'page_tags'] as const;

type Manifest = { app: 'mindMap'; version: 1; createdAt: number; mediaDir: string };

function stamp() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}`;
}

export async function createBackup(db: SQLiteDatabase) {
  const dbBytes = await db.serializeAsync();
  const dir = mediaDir();
  const manifest: Manifest = { app: 'mindMap', version: 1, createdAt: Date.now(), mediaDir: dir.uri };

  const files: Zippable = {
    'manifest.json': strToU8(JSON.stringify(manifest)),
    'mindmap.db': dbBytes,
  };
  let mediaCount = 0;
  for (const item of dir.list()) {
    if (item instanceof File) {
      // фото и видео уже сжаты — кладём как есть, так быстрее
      files[`media/${item.name}`] = [await item.bytes(), { level: 0 }];
      mediaCount++;
    }
  }

  const zipped = zipSync(files, { level: 6 });
  const out = new File(Paths.cache, `mindmap-${stamp()}.zip`);
  if (out.exists) out.delete();
  out.create();
  out.write(zipped);
  return { uri: out.uri, size: zipped.length, mediaCount };
}

export async function shareBackup(uri: string) {
  await Sharing.shareAsync(uri, { mimeType: 'application/zip', dialogTitle: 'Сохранить копию mindMap' });
}

// Выбор файла копии. Нужен модуль expo-document-picker в сборке.
export async function pickBackupFile(): Promise<string | null> {
  let DocumentPicker: typeof import('expo-document-picker');
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    DocumentPicker = require('expo-document-picker');
  } catch {
    throw new Error('Для восстановления нужна новая сборка приложения (expo-document-picker).');
  }
  const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (res.canceled || !res.assets?.length) return null;
  return res.assets[0].uri;
}

// Восстановление: заменяет все разделы, папки и записи содержимым копии
export async function restoreBackup(db: SQLiteDatabase, uri: string) {
  const entries = unzipSync(await new File(uri).bytes());
  const manifestRaw = entries['manifest.json'];
  const manifest = manifestRaw ? (JSON.parse(strFromU8(manifestRaw)) as Manifest) : null;
  if (!manifest || manifest.app !== 'mindMap' || !entries['mindmap.db']) {
    throw new Error('Это не резервная копия mindMap.');
  }

  // 1. фото и видео
  const dir = mediaDir();
  let mediaCount = 0;
  for (const [name, data] of Object.entries(entries)) {
    if (!name.startsWith('media/') || name.length <= 6) continue;
    const f = new File(dir, name.slice(6));
    if (f.exists) f.delete();
    f.create();
    f.write(data);
    mediaCount++;
  }

  // 2. база: кладём копию во временный файл и переносим таблицы
  const tmp = new File(Paths.cache, 'restore.db');
  if (tmp.exists) tmp.delete();
  tmp.create();
  tmp.write(entries['mindmap.db']);
  const path = decodeURIComponent(tmp.uri.replace(/^file:\/\//, ''));

  await db.execAsync(`ATTACH DATABASE '${path.replace(/'/g, "''")}' AS bk`);
  try {
    await db.execAsync('PRAGMA foreign_keys = OFF');
    await db.withTransactionAsync(async () => {
      for (const t of [...TABLES_IN_ORDER].reverse()) await db.execAsync(`DELETE FROM main.${t}`);
      for (const t of TABLES_IN_ORDER) {
        // переносим только общие колонки — копия могла быть сделана старой версией приложения
        const mainCols = (await db.getAllAsync<{ name: string }>(`PRAGMA main.table_info(${t})`)).map((c) => c.name);
        const bkCols = (await db.getAllAsync<{ name: string }>(`PRAGMA bk.table_info(${t})`)).map((c) => c.name);
        const cols = mainCols.filter((c) => bkCols.includes(c)).join(', ');
        if (cols) await db.execAsync(`INSERT INTO main.${t} (${cols}) SELECT ${cols} FROM bk.${t}`);
      }
      // пути к файлам могли поменяться (другой телефон) — переписываем
      if (manifest.mediaDir && manifest.mediaDir !== dir.uri) {
        await db.runAsync('UPDATE blocks SET content = replace(content, ?, ?)', manifest.mediaDir, dir.uri);
        await db.runAsync('UPDATE folders SET cover = replace(cover, ?, ?) WHERE cover IS NOT NULL', manifest.mediaDir, dir.uri);
      }
    });
  } finally {
    await db.execAsync('PRAGMA foreign_keys = ON');
    await db.execAsync('DETACH DATABASE bk');
    if (tmp.exists) tmp.delete();
  }

  const counts = await db.getFirstAsync<{ pages: number; folders: number }>(
    'SELECT (SELECT COUNT(*) FROM pages) AS pages, (SELECT COUNT(*) FROM folders) AS folders'
  );
  return { pages: counts?.pages ?? 0, folders: counts?.folders ?? 0, mediaCount };
}

export function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} КБ`;
  return `${(bytes / 1024 / 1024).toFixed(1)} МБ`;
}
