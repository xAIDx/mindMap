import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Platform, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { ScrollView as GHScrollView } from 'react-native-gesture-handler';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated from 'react-native-reanimated';
import { getPage, Page, restorePage, touchPage, trashPage, updatePageTitle } from '../../db/pages';
import { Block, deleteBlock, getBlocks, setBlockOrder, updateBlock } from '../../db/blocks';
import { addTagToPage, getPageTags, Tag } from '../../db/tags';
import { Folder, getFolder } from '../../db/folders';
import { useScreenQuery } from '../../db/useLiveQuery';
import { useDebouncedCallback } from '../../hooks/useDebouncedCallback';
import { useKeyboardScroll } from '../../hooks/useKeyboardScroll';
import { usePageHousekeeping } from '../../hooks/usePageHousekeeping';
import { useBlockActions } from '../../hooks/useBlockActions';
import { usePasteMedia } from '../../hooks/usePasteMedia';
import { BlockView, focusBlock } from '../../components/BlockView';
import { PromptDialog } from '../../components/PromptDialog';
import { AddBlockMenu } from '../../components/AddBlockMenu';
import { PaperBackground } from '../../components/PaperBackground';
import { SortableBlocks } from '../../components/SortableBlocks';
import { Backlinks } from '../../components/Backlinks';
import { PageHeaderActions } from '../../components/page/PageHeaderActions';
import { TagRow } from '../../components/page/TagRow';
import { hand, PAPER } from '../../constants/palette';
import { shareAsMarkdown } from '../../lib/exportMarkdown';
import { runUndo, setUndoListener } from '../../lib/undo';
import { hapticSoft, hapticTap, playSound } from '../../lib/feedback';
import { showToast } from '../../lib/toast';
import { expandRows, groupPhotoRows } from '../../lib/photoRows';

// прокрутка, которой можно управлять из анимаций (для автопрокрутки при перетаскивании)
const AnimatedScroll = Animated.createAnimatedComponent(GHScrollView);

// Экран записи: заголовок, метки и блоки друг под другом.
// Сам экран только собирает части вместе:
//   hooks/useKeyboardScroll    — клавиатура и прокрутка к курсору
//   hooks/useBlockActions      — добавить / удалить / переместить блок
//   hooks/usePageHousekeeping  — автоуборка (пустая запись, пустые абзацы)
//   components/page/TagRow     — строка меток
//   components/page/PageHeaderActions — кнопки в шапке
export default function PageScreen() {
  const { id, isNew } = useLocalSearchParams<{ id: string; isNew?: string }>();
  const pageId = Number(id);
  const db = useSQLiteContext();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();

  // --- данные из базы (обновляются сами, когда таблица меняется) ---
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
  const lastBlock = blocks[blocks.length - 1];
  // ПК с широким окном: фото подряд — по два в ряд (на телефоне — как раньше, друг под другом)
  const { width: winW } = useWindowDimensions();
  const perRow = Platform.OS === 'web' && winW >= 760 ? 2 : 1;
  const rows = useMemo(() => groupPhotoRows(loadedBlocks ?? [], perRow), [loadedBlocks, perRow]);

  // --- состояние экрана ---
  const [title, setTitle] = useState('');
  const [dragging, setDragging] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  // меняется, когда куски текста склеились — чтобы абзац перерисовался с новым текстом
  const [textRev, setTextRev] = useState(0);
  const bumpText = useCallback(() => setTextRev((r) => r + 1), []);

  // --- части экрана, вынесенные в хуки ---
  const { screenStyle, scrollRef, scrollY, ensureVisible } = useKeyboardScroll();
  const actions = useBlockActions({ db, pageId, onTextMerged: bumpText });
  const { setNewBlockId } = actions;
  usePageHousekeeping({ db, pageId, title, blocks: loadedBlocks, tagCount: tags.length, onTextMerged: bumpText });
  // ПК: Ctrl+V с картинкой или перетащенный файл — сразу фото/видео в запись
  usePasteMedia(actions.addMediaFile);

  // кнопка «отменить» в шапке видна, только когда есть что отменять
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
  }, [page, setNewBlockId]);

  const saveTitle = useDebouncedCallback((v: { id: number; title: string }) => updatePageTitle(db, v.id, v.title));

  const deletePageToTrash = useCallback(() => {
    hapticTap();
    playSound('rustle');
    trashPage(db, pageId).then(() => {
      router.back();
      showToast({ message: 'Запись в корзине', actionLabel: 'Вернуть', onAction: () => restorePage(db, pageId) });
    });
  }, [db, pageId]);

  // шапка: название папки и кнопки справа
  useLayoutEffect(() => {
    navigation.setOptions({
      title: folder?.name ?? '',
      headerRight: () => (
        <PageHeaderActions
          canUndo={canUndo}
          onUndo={runUndo}
          onShare={() => shareAsMarkdown(db, pageId)}
          onDelete={deletePageToTrash}
        />
      ),
    });
  }, [navigation, folder?.name, deletePageToTrash, canUndo, db, pageId]);

  return (
    <PaperBackground dots>
      <Animated.View style={[{ flex: 1 }, screenStyle]}>
        <View style={{ flex: 1 }}>
          <AnimatedScroll
            ref={scrollRef}
            style={{ flex: 1 }}
            scrollEnabled={!dragging}
            // на ПК «прятать клавиатуру при прокрутке» снимает курсор с поля при любой прокрутке — там выключаем
            keyboardDismissMode={Platform.OS === 'web' ? 'none' : 'on-drag'}
            keyboardShouldPersistTaps="handled"
            // на ПК колонка текста не шире 860 — длинные строки читать тяжело
            contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 120, width: '100%', maxWidth: 860, alignSelf: 'center' }}>
            {/* заголовок записи */}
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

            <TagRow pageId={pageId} tags={tags} onAddTag={() => actions.setDialog('tag')} />

            {/* блоки записи; всё, кроме текста, можно перетаскивать */}
            <SortableBlocks
              items={rows}
              canDrag={(r) => r.blocks.length > 1 || r.blocks[0].type !== 'text'}
              scrollRef={scrollRef}
              scrollY={scrollY}
              onDragChange={setDragging}
              onDragStart={() => {
                Keyboard.dismiss();
                hapticSoft();
              }}
              onReorder={(rowIds) => {
                playSound('tap');
                setBlockOrder(db, expandRows(rowIds, rows));
                touchPage(db, pageId);
              }}
              renderItem={(row) => {
                const one = (b: Block) => (
                    <BlockView
                      key={b.type === 'text' ? `${b.id}-${textRev}` : b.id}
                      block={b}
                      autoFocus={b.id === actions.newBlockId}
                      onChange={(data) => {
                        updateBlock(db, b.id, data);
                        touchPage(db, pageId);
                      }}
                      onMenu={() => actions.blockMenu(b)}
                      onFocus={() => {
                        actions.focusedId.current = b.id;
                      }}
                      onPasteLink={(url) => actions.addLinkAfter(b.id, url)}
                      onCaret={ensureVisible}
                      isLast={lastBlock?.id === b.id}
                      onEmptyBlur={() => {
                        // пустой абзац посреди записи не нужен — убираем (последний оставляем для письма)
                        if (lastBlock && lastBlock.id !== b.id) deleteBlock(db, b.id);
                      }}
                    />
                );
                if (row.blocks.length === 1) return one(row.blocks[0]);
                // ряд фото: рядом, каждое своей ширины
                return (
                  <View key={row.id} style={{ flexDirection: 'row', gap: 16, alignItems: 'flex-start' }}>
                    {row.blocks.map((b) => (
                      <View key={b.id} style={{ flex: 1 }}>
                        {one(b)}
                      </View>
                    ))}
                  </View>
                );
              }}
            />

            {/* записи, которые ссылаются сюда через [[Название]] */}
            {page?.title ? <Backlinks pageId={pageId} title={page.title} /> : null}

            {actions.busy ? (
              <Text className="mb-3 text-center text-sm" style={{ color: PAPER.inkSoft }}>
                Добавляю…
              </Text>
            ) : null}
          </AnimatedScroll>

          {/* кнопка «+» внизу */}
          <AddBlockMenu bottom={Math.max(insets.bottom, 8) + 16} disabled={actions.busy} onPick={actions.onAdd} />
        </View>

        <PromptDialog
          visible={actions.dialog === 'tag'}
          title="Новая метка"
          placeholder="Название метки"
          onCancel={() => actions.setDialog(null)}
          onSave={async (v) => {
            await addTagToPage(db, pageId, v);
            touchPage(db, pageId);
            actions.setDialog(null);
          }}
        />

        <PromptDialog
          visible={actions.dialog === 'link'}
          title="Ссылка"
          placeholder="Ссылка"
          initialValue={actions.linkInitial}
          onCancel={() => actions.setDialog(null)}
          onSave={actions.addLink}
        />
      </Animated.View>
    </PaperBackground>
  );
}

// экран упал — показываем ScreenError вместо вылета приложения
export { ScreenError as ErrorBoundary } from '../../components/ScreenError';
