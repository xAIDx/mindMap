// Телефон: вставка картинок из буфера обмена в поле ввода не поддерживается — фото добавляются через «+»
import type { PickedMedia } from '../lib/media';

export function usePasteMedia(_onMedia: (kind: 'images' | 'videos', media: PickedMedia) => void) {}
