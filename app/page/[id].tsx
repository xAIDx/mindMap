import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Keyboard, Pressable, Text, TextInput, View } from 'react-native';
import { ScrollView as GHScrollView } from 'react-native-gesture-handler';
import { router, useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { deletePage, getPage, Page, touchPage, updatePageTitle } from '../../db/pages';
import {
  addBlock,
  Block,
  BlockData,
  deleteBlock,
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
import { useLiveQuery } from '../../db/useLiveQuery';
import { useDebouncedCallback } from '../../hooks/useDebouncedCallback';
import Animated, { useAnimatedKeyboard, useAnimatedStyle } from 'react-native-reanimated';
import { BlockView } from '../../components/BlockView';
import { PromptDialog } from '../../components/PromptDialog';
import { hand, PAPER } from '../../constants/palette';
import { AddBlockMenu, type AddKind } from '../../components/AddBlockMenu';
import { Trash2 } from 'lucide-react-native';
import { PaperBackground } from '../../components/PaperBackground';
import { hapticSoft, hapticTap, playSound } from '../../lib/feedback';
import { SortableBlocks } from '../../components/SortableBlocks';
import { confirmAction, showMenu } from '../../lib/menu';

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

  const page = useLiveQuery((d) => getPage(d, pageId), [pageId], null as Page | null);
  const blocks = useLiveQuery((d) => getBlocks(d, pageId), [pageId], [] as Block[]);
  const tags = useLiveQuery((d) => getPageTags(d, pageId), [pageId], [] as Tag[]);
  const folder = useLiveQuery(
    (d) => (page ? getFolder(d, page.folder_id) : Promise.resolve(null)),
    [page?.folder_id],
    null as Folder | null
  );

  const [title, setTitle] = useState('');
  const [newBlockId, setNewBlockId] = useState<number | null>(null);
  const [dialog, setDialog] = useState<'tag' | 'link' | null>(null);
  const [linkInitial, setLinkInitial] = useState('');
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);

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
    confirmAction('Удалить запись?', 'Это нельзя отменить.', async () => {
      playSound('rustle');
      await deletePage(db, pageId);
      router.back();
    });
  }, [db, pageId]);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: folder?.name ?? '',
      headerRight: () => (
        <Pressable onPress={confirmDeletePage} hitSlop={10} style={{ padding: 4 }}>
          <Trash2 size={22} color={PAPER.inkSoft} strokeWidth={2} />
        </Pressable>
      ),
    });
  }, [navigation, folder?.name, confirmDeletePage]);

  const add = async (type: SimpleType) => {
    playSound('pencil');
    hapticTap();
    const blockId = await addBlock(db, pageId, type, NEW_BLOCK[type]);
    setNewBlockId(blockId);
    touchPage(db, pageId);
  };

  // Ссылка: если в буфере обмена уже есть ссылка — подставляем её
  const openLinkDialog = async () => {
    const clip = await Clipboard.getStringAsync().catch(() => '');
    setLinkInitial(extractUrl(clip ?? '') ?? '');
    setDialog('link');
  };

  const addLink = async (text: string) => {
    const url = extractUrl(text) ?? text.trim();
    setDialog(null);
    setBusy(true);
    playSound('pencil');
    const preview = await fetchLinkPreview(url);
    await addBlock(db, pageId, 'link', preview);
    touchPage(db, pageId);
    setBusy(false);
  };

  const addMedia = async (kind: 'images' | 'videos') => {
    try {
      setBusy(true);
      const media = await pickMedia(kind);
      if (media) {
        playSound('attach');
        await addBlock(db, pageId, kind === 'images' ? 'image' : 'video', media);
        touchPage(db, pageId);
      }
    } catch (e) {
      showMenu({ title: 'Не получилось добавить файл', message: String(e), actions: [] });
    } finally {
      setBusy(false);
    }
  };

  const removeBlock = (b: Block) => {
    playSound('rustle');
    if (b.type === 'image' || b.type === 'video') {
      removeMedia(parseBlock<'image'>(b).uri);
    }
    deleteBlock(db, b.id);
  };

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
      <GHScrollView
        style={{ flex: 1 }}
        scrollEnabled={!dragging}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, paddingBottom: 120 }}>
        <TextInput
          value={title}
          autoFocus={isNew === '1'}
          onChangeText={(t) => {
            setTitle(t);
            saveTitle({ id: pageId, title: t });
          }}
          placeholder="Название записи"
          placeholderTextColor={PAPER.line}
          className="mb-2"
          style={{ color: PAPER.ink, paddingVertical: 2, ...hand(38) }}
        />

        <View className="mb-4 flex-row flex-wrap items-center gap-1.5">
          {tags.map((t) => (
            <Pressable
              key={t.id}
              onPress={() =>
                confirmAction(`#${t.name}`, 'Убрать метку с записи?', () =>
                  removeTagFromPage(db, pageId, t.id), 'Убрать')
              }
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
              block={b}
              autoFocus={b.id === newBlockId}
              onChange={(data) => {
                updateBlock(db, b.id, data);
                touchPage(db, pageId);
              }}
              onMenu={() => blockMenu(b)}
            />
          )}
        />

        {busy ? (
          <Text className="mb-3 text-center text-sm" style={{ color: PAPER.inkSoft }}>
            Добавляю…
          </Text>
        ) : null}

        {blocks.length === 0 && !busy ? (
          <Text className="mt-6 text-center text-sm" style={{ color: PAPER.line }}>
            Нажми «+» внизу, чтобы добавить текст, фото, ссылку…
          </Text>
        ) : null}
      </GHScrollView>

      <AddBlockMenu bottom={Math.max(insets.bottom, 8) + 16} disabled={busy} onPick={onAdd} />
      </View>

      <PromptDialog
        visible={dialog === 'tag'}
        title="Новая метка"
        placeholder="Например: атака"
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
        placeholder="Вставь ссылку из TikTok, YouTube или сайта"
        initialValue={linkInitial}
        onCancel={() => setDialog(null)}
        onSave={addLink}
      />
    </Animated.View>
    </PaperBackground>
  );
}
