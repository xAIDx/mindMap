// ПК: фото хранятся прямо в базе как data-URL. На сервер выгружаем байты,
// обратно скачиваем и снова превращаем в data-URL.
import type { SQLiteDatabase } from 'expo-sqlite';
import { MEDIA_BUCKET, supabase } from '../supabase';
import { isLocalMedia, isRemote, REMOTE_PREFIX } from './mediaRefs';

// data-URL длинный — ключом в таблице служит его отпечаток (SHA-1)
async function keyOf(uri: string) {
  const buf = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(uri));
  return 'h' + [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4' };

export async function toRemote(db: SQLiteDatabase, userId: string, uri: string): Promise<string> {
  if (!isLocalMedia(uri) || !uri.startsWith('data:')) return uri;
  const key = await keyOf(uri);
  const known = await db.getFirstAsync<{ remote: string }>('SELECT remote FROM sync_media WHERE local_key = ?', key);
  if (known) return known.remote;
  const sb = supabase();
  if (!sb) return uri;
  const blob = await (await fetch(uri)).blob();
  const path = `${userId}/${key.slice(1, 25)}.${EXT[blob.type] ?? 'bin'}`;
  const { error } = await sb.storage.from(MEDIA_BUCKET).upload(path, blob, { contentType: blob.type, upsert: true });
  if (error) throw error;
  const remote = REMOTE_PREFIX + path;
  await db.runAsync('INSERT OR REPLACE INTO sync_media (local_key, remote) VALUES (?, ?)', key, remote);
  return remote;
}

export async function toLocal(db: SQLiteDatabase, ref: string): Promise<string> {
  if (!isRemote(ref)) return ref;
  const sb = supabase();
  if (!sb) return ref;
  const { data, error } = await sb.storage.from(MEDIA_BUCKET).download(ref.slice(REMOTE_PREFIX.length));
  if (error || !data) throw error ?? new Error('файл не скачался');
  const uri = await new Promise<string>((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => fail(r.error);
    r.readAsDataURL(data);
  });
  await db.runAsync('INSERT OR REPLACE INTO sync_media (local_key, remote) VALUES (?, ?)', await keyOf(uri), ref);
  return uri;
}
