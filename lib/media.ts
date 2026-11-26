import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { requireOptionalNativeModule } from 'expo';

export type PickedMedia = { uri: string; width: number; height: number; thumb?: string };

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
  const uri = saveToApp(a.uri);
  const thumb = kind === 'images' ? await makeThumb(uri, a.width) : undefined;
  return { uri, width: a.width || 1, height: a.height || 1, ...(thumb ? { thumb } : null) };
}

const THUMB_WIDTH = 480;

// Маленькая копия фото (~480 px) для карточек и списков: оригинал по 3–5 МБ
// листать тяжело, а миниатюра весит десятки КБ. Нет модуля в сборке — просто без миниатюры
export async function makeThumb(uri: string, width = 0): Promise<string | undefined> {
  // фото и так маленькое — миниатюра не нужна
  if (width && width <= THUMB_WIDTH * 1.5) return undefined;
  if (!requireOptionalNativeModule('ExpoImageManipulator')) return undefined;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { ImageManipulator, SaveFormat } = require('expo-image-manipulator') as typeof import('expo-image-manipulator');
    const ref = await ImageManipulator.manipulate(uri).resize({ width: THUMB_WIDTH }).renderAsync();
    const res = await ref.saveAsync({ compress: 0.7, format: SaveFormat.JPEG });
    return saveToApp(res.uri);
  } catch (e) {
    console.warn('Миниатюра не получилась', e);
    return undefined;
  }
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
      const d = JSON.parse(r.content);
      removeMedia(d.uri);
      removeMedia(d.thumb);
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
