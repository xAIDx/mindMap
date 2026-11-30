import { useRef, useState } from 'react';
import type { SQLiteDatabase } from 'expo-sqlite';
import * as Clipboard from 'expo-clipboard';
import {
  Block,
  BlockData,
  deleteBlock,
  insertBlockAfter,
  mergeAdjacentText,
  moveBlock,
  parseBlock,
  restoreBlock,
} from '../db/blocks';
import { touchPage } from '../db/pages';
import { extractUrl, fetchLinkPreview } from '../lib/linkPreview';
import { pickMedia, removeMedia, type PickedMedia } from '../lib/media';
import { hapticTap, playSound } from '../lib/feedback';
import { showMenu } from '../lib/menu';
import { showToast } from '../lib/toast';
import type { AddKind } from '../components/AddBlockMenu';
import { NEW_TABLE } from '../lib/table';
import { splitAtCaret } from '../lib/blockSplit';

// Блоки, которые создаются сразу пустыми
type SimpleType = 'text' | 'heading' | 'sticker' | 'checklist' | 'code' | 'table';
const NEW_BLOCK: { [K in SimpleType]: BlockData[K] } = {
  text: { text: '' },
  heading: { text: '' },
  sticker: { text: '', color: '#FAC775' },
  checklist: { items: [{ text: '', done: false }] },
  code: { code: '', lang: 'js' },
  table: NEW_TABLE,
};

type Options = {
  db: SQLiteDatabase;
  pageId: number;
  onTextMerged: () => void; // после удаления блока тексты вокруг склеились
};

// Всё, что можно сделать с блоками записи: добавить, вставить ссылку/фото, удалить, переместить.
// Экран только вызывает эти функции — сама работа с базой здесь.
export function useBlockActions({ db, pageId, onTextMerged }: Options) {
  // блок, где сейчас курсор: новые блоки из «+» вставляются сразу после него
  const focusedId = useRef<number | null>(null);
  // только что созданный блок — в него ставим курсор
  const [newBlockId, setNewBlockId] = useState<number | null>(null);
  // идёт загрузка (превью ссылки, выбор фото) — показываем «Добавляю…»
  const [busy, setBusy] = useState(false);
  // какое окошко открыто: новая метка или ссылка
  const [dialog, setDialog] = useState<'tag' | 'link' | null>(null);
  const [linkInitial, setLinkInitial] = useState('');

  // Новый блок — туда, где курсор. Если курсор посреди абзаца, абзац режется:
  // текст до курсора, новый блок, текст после курсора.
  const insertHere = async <T extends Parameters<typeof insertBlockAfter>[3]>(
    type: T,
    data: Parameters<typeof insertBlockAfter<T>>[4]
  ) => {
    const at = focusedId.current;
    const rest = at != null ? splitAtCaret(at) : null;
    const id = await insertBlockAfter(db, pageId, at, type, data);
    if (rest) await insertBlockAfter(db, pageId, id, 'text', { text: rest });
    return id;
  };

  const add = async (type: SimpleType) => {
    playSound('pencil');
    hapticTap();
    const blockId = await insertHere(type, NEW_BLOCK[type]);
    focusedId.current = blockId;
    setNewBlockId(blockId);
    touchPage(db, pageId);
  };

  // Ссылка: если в буфере обмена уже есть ссылка — подставляем её
  const openLinkDialog = async () => {
    const clip = await Clipboard.getStringAsync().catch(() => '');
    setLinkInitial(extractUrl(clip ?? '') ?? '');
    setDialog('link');
  };

  // Ссылка, вставленная прямо в текст, — карточка сразу после этого текста
  const addLinkAfter = async (afterId: number | null, url: string) => {
    setBusy(true);
    playSound('pencil');
    try {
      const preview = await fetchLinkPreview(url);
      const id = await insertBlockAfter(db, pageId, afterId, 'link', preview);
      focusedId.current = id;
      touchPage(db, pageId);
    } finally {
      setBusy(false);
    }
  };

  // Ссылка из окошка «Ссылка»
  const addLink = async (text: string) => {
    setDialog(null);
    await addLinkAfter(focusedId.current, extractUrl(text) ?? text.trim());
  };

  const addMedia = async (kind: 'images' | 'videos') => {
    try {
      setBusy(true);
      const media = await pickMedia(kind);
      if (media) {
        playSound('attach');
        const mediaId = await insertHere(kind === 'images' ? 'image' : 'video', media);
        focusedId.current = mediaId;
        touchPage(db, pageId);
      }
    } catch (e) {
      showMenu({ title: 'Не получилось добавить файл', message: String(e), actions: [] });
    } finally {
      setBusy(false);
    }
  };

  // Уже готовое фото/видео (вставили через Ctrl+V или перетащили файл на ПК) — блок туда, где курсор
  const addMediaFile = async (kind: 'images' | 'videos', media: PickedMedia) => {
    playSound('attach');
    const mediaId = await insertHere(kind === 'images' ? 'image' : 'video', media);
    focusedId.current = mediaId;
    touchPage(db, pageId);
  };

  // Кнопка «+» внизу: решаем, что именно добавить
  const onAdd = (kind: AddKind) => {
    if (kind === 'link') openLinkDialog();
    else if (kind === 'image') addMedia('images');
    else if (kind === 'video') addMedia('videos');
    else add(kind);
  };

  const removeBlock = async (b: Block) => {
    playSound('rustle');
    await deleteBlock(db, b.id);
    // текст до и после удалённого блока снова становится одним
    // (с небольшой паузой, чтобы сначала сохранилось то, что ты только что напечатал)
    setTimeout(async () => {
      if (await mergeAdjacentText(db, pageId)) onTextMerged();
    }, 600);
    showToast({
      message: 'Блок удалён',
      actionLabel: 'Вернуть',
      onAction: () => restoreBlock(db, b).catch(() => {}),
      // файл фото/видео стираем, только когда «Вернуть» уже не нажать
      onExpire: () => {
        if (b.type === 'image' || b.type === 'video') removeMedia(parseBlock<'image'>(b).uri);
      },
    });
  };

  // Меню блока (долгое нажатие)
  const blockMenu = (b: Block) => {
    hapticTap();
    showMenu({
      title: 'Блок',
      actions: [
        { label: 'Выше', onPress: () => moveBlock(db, pageId, b.id, -1) },
        { label: 'Ниже', onPress: () => moveBlock(db, pageId, b.id, 1) },
        { label: 'Удалить', destructive: true, onPress: () => removeBlock(b) },
      ],
    });
  };

  return {
    focusedId,
    newBlockId,
    setNewBlockId,
    busy,
    dialog,
    setDialog,
    linkInitial,
    onAdd,
    addLink,
    addLinkAfter,
    addMediaFile,
    blockMenu,
  };
}
