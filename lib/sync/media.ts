// Телефон: выгрузка фото/видео на сервер и скачивание обратно в папку приложения.
import { File } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';
import { mediaDir } from '../media';
import { MEDIA_BUCKET, supabase } from '../supabase';
import { isLocalMedia, isRemote, REMOTE_PREFIX } from './mediaRefs';

const baseName = (uri: string) => decodeURIComponent(uri.split('?')[0].split('/').pop() ?? 'file');

const MIME: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', mp4: 'video/mp4', mov: 'video/quicktime' };
const mimeOf = (name: string) => MIME[name.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream';

/** локальный файл → «sb:…» (выгружаем один раз, дальше берём из sync_media) */
export async function toRemote(db: SQLiteDatabase, userId: string, uri: string): Promise<string> {
  if (!isLocalMedia(uri)) return uri;
  const key = baseName(uri);
  const known = await db.getFirstAsync<{ remote: string }>('SELECT remote FROM sync_media WHERE local_key = ?', key);
  if (known) return known.remote;
  const sb = supabase();
  const file = new File(uri);
  if (!sb || !file.exists) return uri; // файла уже нет — отправим как есть
  const path = `${userId}/${key}`;
  const { error } = await sb.storage
    .from(MEDIA_BUCKET)
    .upload(path, await file.arrayBuffer(), { contentType: mimeOf(key), upsert: true });
  if (error) throw error;
  const remote = REMOTE_PREFIX + path;
  await db.runAsync('INSERT OR REPLACE INTO sync_media (local_key, remote) VALUES (?, ?)', key, remote);
  return remote;
}

/** «sb:…» → файл в папке приложения (скачиваем, если его ещё нет) */
export async function toLocal(db: SQLiteDatabase, ref: string): Promise<string> {
  if (!isRemote(ref)) return ref;
  const path = ref.slice(REMOTE_PREFIX.length);
  const known = await db.getFirstAsync<{ local_key: string }>('SELECT local_key FROM sync_media WHERE remote = ?', ref);
  const name = known?.local_key ?? baseName(path);
  const dest = new File(mediaDir(), name);
  if (!dest.exists) {
    const sb = supabase();
    if (!sb) return ref;
    const { data, error } = await sb.storage.from(MEDIA_BUCKET).createSignedUrl(path, 600);
    if (error || !data) throw error ?? new Error('нет ссылки на файл');
    await File.downloadFileAsync(data.signedUrl, dest);
  }
  await db.runAsync('INSERT OR REPLACE INTO sync_media (local_key, remote) VALUES (?, ?)', name, ref);
  return dest.uri;
}
