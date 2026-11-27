// ПК-версия: фото и видео хранятся прямо в базе как data-URL (у браузера нет «папки приложения»).
// Фото уменьшаем до 2000 px — иначе база быстро распухнет. Названия функций те же, что в media.ts.
export type PickedMedia = { uri: string; width: number; height: number; thumb?: string };

const MAX_SIDE = 2000;
const THUMB_WIDTH = 480;
const MAX_VIDEO_MB = 25;

export function mediaDir(): never {
  throw new Error('На ПК нет папки для файлов');
}

export function saveToApp(uri: string) {
  return uri;
}

function chooseFile(accept: string) {
  return new Promise<File | null>((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => resolve(input.files?.[0] ?? null);
    // закрыли окно выбора, ничего не выбрав
    window.addEventListener('focus', () => setTimeout(() => !input.files?.length && resolve(null), 800), { once: true });
    input.click();
  });
}

const readAsDataUrl = (blob: Blob) =>
  new Promise<string>((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => fail(r.error);
    r.readAsDataURL(blob);
  });

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((ok, fail) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => fail(new Error('Не получилось открыть картинку'));
    img.src = src;
  });
}

// картинку → JPEG нужной ширины (через невидимый canvas)
function resize(img: HTMLImageElement, maxW: number, maxH = maxW, quality = 0.85) {
  const k = Math.min(1, maxW / img.naturalWidth, maxH / img.naturalHeight);
  const w = Math.round(img.naturalWidth * k);
  const h = Math.round(img.naturalHeight * k);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d')!.drawImage(img, 0, 0, w, h);
  return { uri: canvas.toDataURL('image/jpeg', quality), width: w, height: h };
}

export async function pickMedia(kind: 'images' | 'videos'): Promise<PickedMedia | null> {
  const file = await chooseFile(kind === 'images' ? 'image/*' : 'video/*');
  return file ? (await mediaFromFile(file))?.media ?? null : null;
}

/** файл (выбранный, вставленный через Ctrl+V или перетащенный мышью) → фото или видео для записи */
export async function mediaFromFile(file: File): Promise<{ kind: 'images' | 'videos'; media: PickedMedia } | null> {
  if (file.type.startsWith('video/')) {
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) throw new Error(`Видео больше ${MAX_VIDEO_MB} МБ — на ПК пока так нельзя`);
    const uri = await readAsDataUrl(file);
    const size = await new Promise<{ w: number; h: number }>((ok) => {
      const v = document.createElement('video');
      v.onloadedmetadata = () => ok({ w: v.videoWidth || 1, h: v.videoHeight || 1 });
      v.onerror = () => ok({ w: 16, h: 9 });
      v.src = uri;
    });
    return { kind: 'videos', media: { uri, width: size.w, height: size.h } };
  }
  if (!file.type.startsWith('image/')) return null;
  const img = await loadImage(await readAsDataUrl(file));
  const big = resize(img, MAX_SIDE);
  const thumb = img.naturalWidth > THUMB_WIDTH * 1.5 ? resize(img, THUMB_WIDTH, 10000, 0.7).uri : undefined;
  return { kind: 'images', media: { uri: big.uri, width: big.width, height: big.height, ...(thumb ? { thumb } : null) } };
}

export async function makeThumb(uri: string, width = 0): Promise<string | undefined> {
  if (width && width <= THUMB_WIDTH * 1.5) return undefined;
  try {
    return resize(await loadImage(uri), THUMB_WIDTH, 10000, 0.7).uri;
  } catch {
    return undefined;
  }
}

// файлов на диске нет — удалять нечего
export function removeMedia(_uri?: string) {}
export function removeMediaOfBlocks(_rows: { type: string; content: string }[]) {}
export function duplicateMedia(uri: string) {
  return uri;
}
