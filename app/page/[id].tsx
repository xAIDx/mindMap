import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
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
import { PAPER } from '../../constants/palette';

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
  const toolbarStyle = useAnimatedStyle(() => ({
    paddingBottom: keyboard.height.value > 0 ? 10 : Math.max(bottomInset, 10),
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
  titleRef.current = title;
  const contentCountRef = useRef(0);
  contentCountRef.current = blocks.length + tags.length;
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
    Alert.alert('Удалить запись?', 'Это нельзя отменить.', [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Удалить',
        style: 'destructive',
        onPress: async () => {
          await deletePage(db, pageId);
          router.back();
        },
      },
    ]);
  }, [db, pageId]);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: folder?.name ?? '',
      headerLeft: () => (
        <Pressable onPress={() => router.back()} className="px-4 py-2">
          <Text className="text-2xl" style={{ color: PAPER.ink }}>
            ←
          </Text>
        </Pressable>
      ),
      headerRight: () => (
        <Pressable onPress={confirmDeletePage} className="px-4 py-2">
          <Text className="text-sm" style={{ color: PAPER.inkSoft }}>
            Удалить
          </Text>
        </Pressable>
      ),
    });
  }, [navigation, folder?.name, confirmDeletePage]);

  const add = async (type: SimpleType) => {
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
        await addBlock(db, pageId, kind === 'images' ? 'image' : 'video', media);
        touchPage(db, pageId);
      }
    } catch (e) {
      Alert.alert('Не получилось добавить файл', String(e));
    } finally {
      setBusy(false);
    }
  };

  const removeBlock = (b: Block) => {
    if (b.type === 'image' || b.type === 'video') {
      removeMedia(parseBlock<'image'>(b).uri);
    }
    deleteBlock(db, b.id);
  };

  const toolbar: { key: string; label: string; onPress: () => void }[] = [
    { key: 'text', label: 'Текст', onPress: () => add('text') },
    { key: 'heading', label: 'Заголовок', onPress: () => add('heading') },
    { key: 'sticker', label: 'Стикер', onPress: () => add('sticker') },
    { key: 'checklist', label: 'Список', onPress: () => add('checklist') },
    { key: 'link', label: 'Ссылка', onPress: openLinkDialog },
    { key: 'image', label: 'Фото', onPress: () => addMedia('images') },
    { key: 'video', label: 'Видео', onPress: () => addMedia('videos') },
    { key: 'code', label: 'Код', onPress: () => add('code') },
  ];

  const blockMenu = (b: Block) => {
    Alert.alert(
      'Блок',
      undefined,
      [
        { text: 'Вверх', onPress: () => moveBlock(db, pageId, b.id, -1) },
        { text: 'Вниз', onPress: () => moveBlock(db, pageId, b.id, 1) },
        { text: 'Удалить', style: 'destructive', onPress: () => removeBlock(b) },
      ],
      { cancelable: true }
    );
  };

  return (
    <Animated.View style={[{ flex: 1 }, screenStyle]}>
      <ScrollView
        className="flex-1"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        <TextInput
          value={title}
          autoFocus={isNew === '1'}
          onChangeText={(t) => {
            setTitle(t);
            saveTitle({ id: pageId, title: t });
          }}
          placeholder="Название записи"
          placeholderTextColor={PAPER.line}
          className="mb-2 text-2xl"
          style={{ color: PAPER.ink, paddingVertical: 4 }}
        />

        <View className="mb-4 flex-row flex-wrap items-center gap-1.5">
          {tags.map((t) => (
            <Pressable
              key={t.id}
              onPress={() =>
                Alert.alert(`#${t.name}`, 'Убрать метку с записи?', [
                  { text: 'Отмена', style: 'cancel' },
                  { text: 'Убрать', onPress: () => removeTagFromPage(db, pageId, t.id) },
                ])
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

        {blocks.map((b) => (
          <BlockView
            key={b.id}
            block={b}
            autoFocus={b.id === newBlockId}
            onChange={(data) => {
              updateBlock(db, b.id, data);
              touchPage(db, pageId);
            }}
            onMenu={() => blockMenu(b)}
          />
        ))}

        {busy ? (
          <Text className="mb-3 text-center text-sm" style={{ color: PAPER.inkSoft }}>
            Добавляю…
          </Text>
        ) : null}

        {blocks.length === 0 && !busy ? (
          <Text className="mt-6 text-center text-sm" style={{ color: PAPER.line }}>
            Добавь первый блок снизу
          </Text>
        ) : null}
      </ScrollView>

      <Animated.View
        style={[
          {
            borderTopWidth: 1,
            paddingTop: 10,
            borderColor: PAPER.line,
            backgroundColor: PAPER.panel,
          },
          toolbarStyle,
        ]}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="always"
          contentContainerStyle={{ paddingHorizontal: 8, gap: 4 }}>
          {toolbar.map((t) => (
            <Pressable
              key={t.key}
              onPress={t.onPress}
              disabled={busy}
              className="rounded-lg px-3 py-1.5 active:opacity-60">
              <Text className="text-sm" style={{ color: PAPER.ink }}>
                + {t.label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </Animated.View>

      <PromptDialog
        visible={dialog === 'tag'}
        title="Новая метка"
        placeholder="атака"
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
        placeholder="https://www.tiktok.com/…"
        initialValue={linkInitial}
        onCancel={() => setDialog(null)}
        onSave={addLink}
      />
    </Animated.View>
  );
}
