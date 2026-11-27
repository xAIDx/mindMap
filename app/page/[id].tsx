import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Keyboard, Pressable, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { ScrollView as GHScrollView } from 'react-native-gesture-handler';
import { router, useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { deletePage, getPage, Page, restorePage, touchPage, trashPage, updatePageTitle } from '../../db/pages';
import {
  addBlock,
  insertBlockAfter,
  Block,
  BlockData,
  deleteBlock,
  restoreBlock,
  mergeAdjacentText,
  getBlocks,
  moveBlock,
  parseBlock,
  setBlockOrder,
  updateBlock,
} from '../../db/blocks';
import { extractUrl, fetchLinkPreview } from '../../lib/linkPreview';
import { pickMedia, removeMedia } from '../../lib/media';
import { addTagToPage, getPageTags, removeTagFromPage, Tag } from '../../db/tags';
import { Folder, getFolder } from '../../db/folders';
import { useScreenQuery } from '../../db/useLiveQuery';
import { useDebouncedCallback } from '../../hooks/useDebouncedCallback';
import Animated, {
  scrollTo,
  useAnimatedKeyboard,
  useAnimatedRef,
  useAnimatedStyle,
  useScrollOffset,
} from 'react-native-reanimated';
import { scheduleOnUI } from 'react-native-worklets';
import { BlockView, focusBlock } from '../../components/BlockView';
import { PromptDialog } from '../../components/PromptDialog';
import { hand, PAPER } from '../../constants/palette';
import { AddBlockMenu, type AddKind } from '../../components/AddBlockMenu';
import { Share2, Trash2, Undo2 } from 'lucide-react-native';
import { shareAsMarkdown } from '../../lib/exportMarkdown';
import { runUndo, setUndoListener } from '../../lib/undo';
import { PaperBackground } from '../../components/PaperBackground';
import { hapticSoft, hapticTap, playSound } from '../../lib/feedback';
import { SortableBlocks } from '../../components/SortableBlocks';
import { Backlinks } from '../../components/Backlinks';
import { showMenu } from '../../lib/menu';
import { showToast } from '../../lib/toast';

// прокрутка, которой можно управлять из анимаций (для автопрокрутки при перетаскивании)
const AnimatedScroll = Animated.createAnimatedComponent(GHScrollView);

// Блоки, которые создаются сразу пустыми
type SimpleType = 'text' | 'heading' | 'sticker' | 'checklist' | 'code';
const NEW_BLOCK: { [K in SimpleType]: BlockData[K] } = {
  text: { text: '' },
  heading: { text: '' },
  sticker: { text: '', color: '#FAC775' },
  checklist: { items: [{ text: '', done: false }] },
  code: { code: '', lang: 'js' },
};

// Страница-дневник: заголовок, метки и блоки друг под другом
export default function PageScreen() {
  const { id, isNew } = useLocalSearchParams<{ id: string; isNew?: string }>();
  const pageId = Number(id);
  const db = useSQLiteContext();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  // Высота клавиатуры прямо из системы (работает с edge-to-edge и анимируется вместе с ней)
  const keyboard = useAnimatedKeyboard();
  const bottomInset = insets.bottom;
  // На Android высота клавиатуры не включает полоску навигации под ней — добавляем её сами
  const screenStyle = useAnimatedStyle(() => ({
    paddingBottom: keyboard.height.value > 0 ? keyboard.height.value + bottomInset : 0,
  }));

  const page = useScreenQuery((d) => getPage(d, pageId), [pageId], null as Page | null, ['pages']);
  const loadedBlocks = useScreenQuery((d) => getBlocks(d, pageId), [pageId], null as Block[] | null, ['blocks']);
  const blocks = loadedBlocks ?? [];
  const tags = useScreenQuery((d) => getPageTags(d, pageId), [pageId], [] as Tag[], ['tags', 'page_tags']);
  const folder = useScreenQuery(
    (d) => (page ? getFolder(d, page.folder_id) : Promise.resolve(null)),
    [page?.folder_id],
    null as Folder | null,
    ['folders']
  );

  const [title, setTitle] = useState('');
  const [newBlockId, setNewBlockId] = useState<number | null>(null);
  // блок, где сейчас курсор: новые блоки из «+» вставляются сразу после него
  const focusedId = useRef<number | null>(null);
  const addingTail = useRef(false);
  // меняется, когда куски текста склеились — чтобы абзац перерисовался с новым текстом
  const [textRev, setTextRev] = useState(0);
  const [dialog, setDialog] = useState<'tag' | 'link' | null>(null);
  const [linkInitial, setLinkInitial] = useState('');
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const scrollRef = useAnimatedRef<any>();
  const scrollY = useScrollOffset(scrollRef);
  const { height: winH } = useWindowDimensions();

  // Прокрутка к курсору: чтобы строка, где пишешь, не пряталась под клавиатурой
  const kbH = useRef(0);
  const pendingCaret = useRef<number | null>(null);
  const ensureVisible = useCallback(
    (caretY: number) => {
      pendingCaret.current = caretY;
      if (!kbH.current) return; // клавиатура ещё выезжает — дождёмся её
      const bottom = winH - kbH.current - 16;
      const top = insets.top + 80;
      let delta = 0;
      if (caretY > bottom - 40) delta = caretY - (bottom - 120);
      else if (caretY < top) delta = caretY - top - 40;
      if (!delta) return;
      const y = Math.max(0, scrollY.value + delta);
      scheduleOnUI(() => {
        'worklet';
        scrollTo(scrollRef, 0, y, true);
      });
    },
    [winH, insets.top, scrollY, scrollRef]
  );

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (e) => {
      kbH.current = e.endCoordinates.height + insets.bottom;
      if (pendingCaret.current !== null) ensureVisible(pendingCaret.current);
      pendingCaret.current = null;
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => {
      kbH.current = 0;
      pendingCaret.current = null;
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, [ensureVisible, insets.bottom]);

  useEffect(() => {
    setUndoListener(setCanUndo);
    return () => setUndoListener(null);
  }, []);

  // Заголовок подгружаем один раз для каждой страницы, дальше он живёт в state
  const loadedFor = useRef<number | null>(null);
  useEffect(() => {
    if (page && loadedFor.current !== page.id) {
      loadedFor.current = page.id;
      setTitle(page.title);
      setNewBlockId(null);
    }
  }, [page]);

  const saveTitle = useDebouncedCallback((v: { id: number; title: string }) =>
    updatePageTitle(db, v.id, v.title)
  );

  // Пустую новую запись удаляем, когда уходим с экрана
  const titleRef = useRef(title);
  const contentCountRef = useRef(0);
  useEffect(() => {
    titleRef.current = title;
    contentCountRef.current = blocks.length + tags.length;
  });
  useFocusEffect(
    useCallback(() => {
      return () => {
        if (!titleRef.current.trim() && contentCountRef.current === 0) {
          deletePage(db, pageId);
        }
      };
    }, [db, pageId])
  );

  const confirmDeletePage = useCallback(() => {
    hapticTap();
    playSound('rustle');
    trashPage(db, pageId).then(() => {
      router.back();
      showToast({ message: 'Запись в корзине', actionLabel: 'Вернуть', onAction: () => restorePage(db, pageId) });
    });
  }, [db, pageId]);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: folder?.name ?? '',
      headerRight: () => (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          {canUndo ? (
            <Pressable onPress={runUndo} hitSlop={10} style={{ padding: 4 }} accessibilityRole="button" accessibilityLabel="Отменить">
              <Undo2 size={22} color={PAPER.ink} strokeWidth={2} />
            </Pressable>
          ) : null}
          {/* поделиться записью как Markdown-файлом (.md) */}
          <Pressable
            onPress={() => shareAsMarkdown(db, pageId)}
            hitSlop={10}
            style={{ padding: 4 }}
            accessibilityRole="button"
            accessibilityLabel="Поделиться как Markdown">
            <Share2 size={21} color={PAPER.inkSoft} strokeWidth={2} />
          </Pressable>
          <Pressable onPress={confirmDeletePage} hitSlop={10} style={{ padding: 4 }} accessibilityRole="button" accessibilityLabel="Удалить запись">
            <Trash2 size={22} color={PAPER.inkSoft} strokeWidth={2} />
          </Pressable>
        </View>
      ),
    });
  }, [navigation, folder?.name, confirmDeletePage, canUndo, db, pageId]);

  const add = async (type: SimpleType) => {
    playSound('pencil');
    hapticTap();
    const blockId = await insertBlockAfter(db, pageId, focusedId.current, type, NEW_BLOCK[type]);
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

  const addLink = async (text: string) => {
    const url = extractUrl(text) ?? text.trim();
    setDialog(null);
    setBusy(true);
    playSound('pencil');
    const preview = await fetchLinkPreview(url);
    const linkId = await insertBlockAfter(db, pageId, focusedId.current, 'link', preview);
    focusedId.current = linkId;
    touchPage(db, pageId);
    setBusy(false);
  };

  const addMedia = async (kind: 'images' | 'videos') => {
    try {
      setBusy(true);
      const media = await pickMedia(kind);
      if (media) {
        playSound('attach');
        const mediaId = await insertBlockAfter(db, pageId, focusedId.current, kind === 'images' ? 'image' : 'video', media);
        focusedId.current = mediaId;
        touchPage(db, pageId);
      }
    } catch (e) {
      showMenu({ title: 'Не получилось добавить файл', message: String(e), actions: [] });
    } finally {
      setBusy(false);
    }
  };

  const removeBlock = async (b: Block) => {
    playSound('rustle');
    await deleteBlock(db, b.id);
    // текст до и после удалённого блока снова становится одним
    // (с небольшой паузой, чтобы сначала сохранилось то, что ты только что напечатал)
    setTimeout(async () => {
      if (await mergeAdjacentText(db, pageId)) setTextRev((r) => r + 1);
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

  const isEmptyText = (b: Block) => b.type === 'text' && !(parseBlock<'text'>(b).text ?? '').trim();
  const lastBlock = blocks[blocks.length - 1];

  // В конце записи всегда есть пустой абзац, куда можно сразу писать
  // (в новой записи и после фото/видео/ссылки)
  useEffect(() => {
    if (!loadedBlocks || addingTail.current) return;
    const last = loadedBlocks[loadedBlocks.length - 1];
    if (last && last.type === 'text') return;
    addingTail.current = true;
    addBlock(db, pageId, 'text', { text: '' }).finally(() => {
      addingTail.current = false;
    });
  }, [loadedBlocks, db, pageId]);

  // При открытии записи убираем лишние пустые абзацы (кроме последнего)
  const cleaned = useRef<number | null>(null);
  useEffect(() => {
    if (!loadedBlocks || cleaned.current === pageId) return;
    cleaned.current = pageId;
    const extra = loadedBlocks.slice(0, -1).filter(isEmptyText);
    (async () => {
      for (const b of extra) await deleteBlock(db, b.id);
      if (await mergeAdjacentText(db, pageId)) setTextRev((r) => r + 1);
    })();
  }, [loadedBlocks, db, pageId]);

  const onAdd = (kind: AddKind) => {
    if (kind === 'link') openLinkDialog();
    else if (kind === 'image') addMedia('images');
    else if (kind === 'video') addMedia('videos');
    else add(kind);
  };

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


  return (
    <PaperBackground dots>
    <Animated.View style={[{ flex: 1 }, screenStyle]}>
      <View style={{ flex: 1 }}>
      <AnimatedScroll
        ref={scrollRef}
        style={{ flex: 1 }}
        scrollEnabled={!dragging}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 120 }}>
        <TextInput
          value={title}
          autoFocus={isNew === '1'}
          onChangeText={(t) => {
            setTitle(t);
            saveTitle({ id: pageId, title: t });
          }}
          placeholder="Название записи"
          placeholderTextColor={PAPER.line}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => lastBlock && focusBlock(lastBlock.id)}
          className="mb-2"
          style={{ color: PAPER.ink, paddingVertical: 2, ...hand(38) }}
        />

        <View className="mb-4 flex-row flex-wrap items-center gap-1.5">
          {tags.map((t) => (
            <Pressable
              key={t.id}
              onPress={() => {
                hapticTap();
                showMenu({
                  title: `#${t.name}`,
                  actions: [
                    {
                      label: 'Все записи с этой меткой',
                      onPress: () => router.push({ pathname: '/tag/[name]', params: { name: t.name } }),
                    },
                    { label: 'Убрать с записи', destructive: true, onPress: () => removeTagFromPage(db, pageId, t.id) },
                  ],
                });
              }}
              className="rounded-full px-2.5 py-0.5"
              style={{ backgroundColor: PAPER.panel, borderWidth: 1, borderColor: PAPER.line }}>
              <Text className="text-xs" style={{ color: PAPER.inkSoft }}>
                #{t.name}
              </Text>
            </Pressable>
          ))}
          <Pressable onPress={() => setDialog('tag')} className="rounded-full px-2.5 py-0.5">
            <Text className="text-xs" style={{ color: PAPER.inkSoft }}>
              + метка
            </Text>
          </Pressable>
        </View>

        <SortableBlocks
          items={blocks}
          canDrag={(b) => b.type !== 'text'}
          scrollRef={scrollRef}
          scrollY={scrollY}
          onDragChange={setDragging}
          onDragStart={() => {
            Keyboard.dismiss();
            hapticSoft();
          }}
          onReorder={(ids) => {
            playSound('tap');
            setBlockOrder(db, ids);
            touchPage(db, pageId);
          }}
          renderItem={(b) => (
            <BlockView
              key={b.type === 'text' ? `${b.id}-${textRev}` : b.id}
              block={b}
              autoFocus={b.id === newBlockId}
              onChange={(data) => {
                updateBlock(db, b.id, data);
                touchPage(db, pageId);
              }}
              onMenu={() => blockMenu(b)}
              onFocus={() => {
                focusedId.current = b.id;
              }}
              onPasteLink={(url) => addLinkAfter(b.id, url)}
              onCaret={ensureVisible}
              isLast={lastBlock?.id === b.id}
              onEmptyBlur={() => {
                // пустой абзац посреди записи не нужен — убираем (последний оставляем для письма)
                if (lastBlock && lastBlock.id !== b.id) deleteBlock(db, b.id);
              }}
            />
          )}
        />


        {/* записи, которые ссылаются сюда через [[Название]] */}
        {page?.title ? <Backlinks pageId={pageId} title={page.title} /> : null}

        {busy ? (
          <Text className="mb-3 text-center text-sm" style={{ color: PAPER.inkSoft }}>
            Добавляю…
          </Text>
        ) : null}

      </AnimatedScroll>

      <AddBlockMenu bottom={Math.max(insets.bottom, 8) + 16} disabled={busy} onPick={onAdd} />
      </View>

      <PromptDialog
        visible={dialog === 'tag'}
        title="Новая метка"
        placeholder="Название метки"
        onCancel={() => setDialog(null)}
        onSave={async (v) => {
          await addTagToPage(db, pageId, v);
          touchPage(db, pageId);
          setDialog(null);
        }}
      />

      <PromptDialog
        visible={dialog === 'link'}
        title="Ссылка"
        placeholder="Ссылка"
        initialValue={linkInitial}
        onCancel={() => setDialog(null)}
        onSave={addLink}
      />
    </Animated.View>
    </PaperBackground>
  );
}

// экран упал — показываем ScreenError вместо вылета приложения
export { ScreenError as ErrorBoundary } from '../../components/ScreenError';
