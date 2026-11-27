// ПК: программа сама понимает, что ты вставляешь.
//  • Ctrl+V со скопированной картинкой (скриншот, картинка из браузера) → фото в запись;
//  • перетащил мышью файл фото/видео на страницу → тоже в запись;
//  • текст и ссылки вставляются как обычно (ссылку текстовый блок сам превращает в карточку).
import { useEffect, useRef } from 'react';
// .web явно: в телефонной media.ts такой функции нет
import { mediaFromFile, type PickedMedia } from '../lib/media.web';
import { showMenu } from '../lib/menu';

const isMedia = (f: File) => f.type.startsWith('image/') || f.type.startsWith('video/');

export function usePasteMedia(onMedia: (kind: 'images' | 'videos', media: PickedMedia) => void) {
  const cb = useRef(onMedia);
  useEffect(() => {
    cb.current = onMedia;
  });

  useEffect(() => {
    const add = async (files: File[]) => {
      for (const f of files) {
        try {
          const res = await mediaFromFile(f);
          if (res) cb.current(res.kind, res.media);
        } catch (e) {
          showMenu({ title: 'Не получилось добавить файл', message: e instanceof Error ? e.message : String(e), actions: [] });
        }
      }
    };

    const onPaste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])].filter(isMedia);
      if (!files.length) return; // обычный текст — пусть вставляется как всегда
      e.preventDefault();
      add(files);
    };
    // без этого браузер при перетаскивании просто откроет файл вместо программы
    const onDragOver = (e: DragEvent) => {
      if ([...(e.dataTransfer?.items ?? [])].some((i) => i.kind === 'file')) e.preventDefault();
    };
    const onDrop = (e: DragEvent) => {
      const files = [...(e.dataTransfer?.files ?? [])].filter(isMedia);
      if (!files.length) return;
      e.preventDefault();
      add(files);
    };

    document.addEventListener('paste', onPaste);
    document.addEventListener('dragover', onDragOver);
    document.addEventListener('drop', onDrop);
    return () => {
      document.removeEventListener('paste', onPaste);
      document.removeEventListener('dragover', onDragOver);
      document.removeEventListener('drop', onDrop);
    };
  }, []);
}
