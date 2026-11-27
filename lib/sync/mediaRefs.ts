// Фото и видео в синхронизации.
// На сервере файл называется «sb:<id пользователя>/<имя файла>».
// На каждом устройстве у файла свой локальный адрес (путь на телефоне / data-URL на ПК).
// Здесь — только перебор полей с файлами; сама загрузка/скачивание — в media.ts / media.web.ts.

export const REMOTE_PREFIX = 'sb:';
export const isRemote = (uri?: string | null) => !!uri && uri.startsWith(REMOTE_PREFIX);
/** локальный файл, который надо выгрузить (не узор обложки, не ссылка из интернета, не уже серверный) */
export const isLocalMedia = (uri?: string | null) =>
  !!uri && !isRemote(uri) && !uri.startsWith('pattern:') && !/^https?:/.test(uri);

/** пройтись по всем полям с файлами в блоке и заменить их через fn */
export async function mapBlockMedia(
  type: string,
  content: string,
  fn: (uri: string) => Promise<string>
): Promise<string> {
  if (type !== 'image' && type !== 'video') return content;
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(content);
  } catch {
    return content;
  }
  for (const key of ['uri', 'thumb']) {
    const v = data[key];
    if (typeof v === 'string' && v) data[key] = await fn(v);
  }
  return JSON.stringify(data);
}
