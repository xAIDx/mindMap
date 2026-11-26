import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

export type PickedMedia = { uri: string; width: number; height: number };

export function mediaDir() {
  const dir = new Directory(Paths.document, 'media');
  if (!dir.exists) dir.create();
  return dir;
}

// Копируем файл в папку приложения, чтобы он не пропал, если удалить его из галереи
export function saveToApp(uri: string) {
  const ext = uri.match(/\.[a-z0-9]{2,5}(?=$|\?)/i)?.[0] ?? '';
  const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;
  const dest = new File(mediaDir(), name);
  new File(uri).copySync(dest);
  return dest.uri;
}

export async function pickMedia(kind: 'images' | 'videos'): Promise<PickedMedia | null> {
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: [kind],
    quality: 0.85,
  });
  if (res.canceled || !res.assets?.length) return null;
  const a = res.assets[0];
  return { uri: saveToApp(a.uri), width: a.width || 1, height: a.height || 1 };
}

export function removeMedia(uri?: string) {
  try {
    if (!uri) return;
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // файл уже удалён — ничего страшного
  }
}

// Удалить файлы фото/видео, которые лежат в блоках (по JSON из базы)
export function removeMediaOfBlocks(rows: { type: string; content: string }[]) {
  for (const r of rows) {
    if (r.type !== 'image' && r.type !== 'video') continue;
    try {
      removeMedia(JSON.parse(r.content).uri);
    } catch {
      // битый JSON — пропускаем
    }
  }
}

// Сделать копию файла фото/видео (для дублирования записи)
export function duplicateMedia(uri: string) {
  try {
    return saveToApp(uri);
  } catch {
    return uri;
  }
}
