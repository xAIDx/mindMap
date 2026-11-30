import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Image } from 'expo-image';
import { ArchiveRestore, PenLine, Pin, Search, X } from 'lucide-react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import {
  createFolder,
  getFolder,
  getSectionsWithStats,
  type FolderWithSection,
  type SectionStats,
} from '../db/folders';
import { createPage, getRecentPages, pageSummary, type PageWithFolder } from '../db/pages';
import { getAllTags } from '../db/tags';
import { getSetting, setSetting } from '../db/settings';
import { searchAll, type SearchResults as Found } from '../db/search';
import { useScreenQuery } from '../db/useLiveQuery';
import { hand, PAPER, PAPER_SHADOW, textOn } from '../constants/palette';
import { foldersLabel, recordsLabel } from '../lib/plural';
import { hapticTap, playSound } from '../lib/feedback';
import { openPageMenu } from '../lib/pageActions';
import { PaperBackground } from '../components/PaperBackground';
import { FolderCard } from '../components/FolderCard';
import { PageCard } from '../components/PageCard';
import { PressableScale } from '../components/PressableScale';
import { NameDialog } from '../components/NameDialog';
import { FolderPicker } from '../components/FolderPicker';
import { showToast } from '../lib/toast';

// Главный экран: поиск, недавние записи, разделы
export default function Home() {
  const db = useSQLiteContext();
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [newSection, setNewSection] = useState(false);
  const [pickQuick, setPickQuick] = useState(false);
  const searching = debounced.trim().length > 0;

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query), 180);
    return () => clearTimeout(t);
  }, [query]);

  const sections = useScreenQuery(getSectionsWithStats, [], [] as SectionStats[], [
    'folders',
    'pages',
  ]);
  const recent = useScreenQuery((d) => getRecentPages(d, 10), [], [] as PageWithFolder[], [
    'pages',
    'blocks',
    'folders',
    'tags',
    'page_tags',
  ]);
  // поиск идёт в базе (FTS5) — только когда что-то ввели
  const results = useScreenQuery(
    (d) => (searching ? searchAll(d, debounced) : Promise.resolve(null)),
    [debounced, searching],
    null as Found | null,
    ['pages', 'blocks', 'folders', 'tags', 'page_tags']
  );
  const tags = useScreenQuery(getAllTags, [], [] as { name: string; count: number }[], [
    'tags',
    'page_tags',
    'pages',
  ]);

  // Напоминание о копии: если копии не было больше недели (и уже есть что терять)
  const reminder = useScreenQuery(
    async (d) => {
      const [last, snooze] = await Promise.all([
        getSetting(d, 'last_backup'),
        getSetting(d, 'backup_snooze'),
      ]);
      return { last: Number(last ?? 0), snooze: Number(snooze ?? 0) };
    },
    [],
    { last: 0, snooze: 0 },
    ['settings']
  );
  const totalPages = sections.reduce((n, s) => n + s.pages_count, 0);
  const [now] = useState(() => Date.now());
  const WEEK = 7 * 86400 * 1000;
  // напоминание о копии — только на телефоне: на ПК записи и так в облаке
  const showReminder =
    Platform.OS !== 'web' && totalPages >= 5 && now - reminder.last > WEEK && now > reminder.snooze;
  const snoozeReminder = () => {
    hapticTap();
    setSetting(db, 'backup_snooze', String(Date.now() + 3 * 86400 * 1000));
  };

  const openSection = (id: number) => {
    playSound('rustle');
    hapticTap();
    router.push({ pathname: '/section/[id]', params: { id: String(id) } });
  };
  const openFolder = (id: number) => {
    playSound('flip');
    hapticTap();
    router.push({ pathname: '/folder/[id]', params: { id: String(id) } });
  };
  const openPage = (id: number) => {
    playSound('flip');
    hapticTap();
    router.push({ pathname: '/page/[id]', params: { id: String(id) } });
  };
  const pageMenu = (p: PageWithFolder) => openPageMenu(db, p);

  // Быстрая заметка: сразу новая запись в выбранной заранее папке
  const createQuick = async (folderId: number) => {
    playSound('pencil');
    hapticTap();
    const id = await createPage(db, folderId);
    router.push({ pathname: '/page/[id]', params: { id: String(id), isNew: '1' } });
  };
  const quickNote = async () => {
    const saved = Number((await getSetting(db, 'quick_folder')) ?? 0);
    const folder = saved ? await getFolder(db, saved) : null;
    if (folder && folder.parent_id !== null) createQuick(folder.id);
    else setPickQuick(true);
  };
  // кнопка «+ заметка» на виджете открывает приложение с ?quick=1
  const { quick } = useLocalSearchParams<{ quick?: string }>();
  useEffect(() => {
    if (quick !== '1') return;
    router.setParams({ quick: undefined });
    const t = setTimeout(quickNote, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quick]);

  const chooseQuickFolder = async (f: FolderWithSection) => {
    setPickQuick(false);
    await setSetting(db, 'quick_folder', String(f.id));
    showToast({ message: `Быстрые заметки — в «${f.name}». Удерживай кнопку, чтобы поменять` });
    createQuick(f.id);
  };

  return (
    <PaperBackground dots>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingBottom: 110,
          width: '100%',
          maxWidth: 1100,
          alignSelf: 'center',
        }}>
        {/* Поиск */}
        <View
          style={{
            marginHorizontal: 16,
            marginTop: 4,
            marginBottom: 12,
            height: 48,
            borderRadius: 24,
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: 14,
            backgroundColor: PAPER.card,
            borderWidth: 1,
            borderColor: PAPER.line,
            ...PAPER_SHADOW,
          }}>
          <Search size={20} color={PAPER.inkSoft} strokeWidth={2} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Поиск"
            placeholderTextColor={PAPER.inkSoft}
            returnKeyType="search"
            style={{ flex: 1, marginLeft: 10, color: PAPER.ink, fontSize: 16, paddingVertical: 0 }}
          />
          {query ? (
            <Pressable
              hitSlop={10}
              onPress={() => setQuery('')}
              accessibilityRole="button"
              accessibilityLabel="Очистить поиск">
              <X size={20} color={PAPER.inkSoft} />
            </Pressable>
          ) : null}
        </View>

        {searching ? (
          <SearchResults
            results={results}
            onSection={openSection}
            onFolder={openFolder}
            onPage={openPage}
            onPageMenu={pageMenu}
          />
        ) : (
          <>
            {showReminder ? (
              <Animated.View
                entering={FadeIn.duration(250)}
                style={{
                  marginHorizontal: 16,
                  marginBottom: 14,
                  padding: 14,
                  borderRadius: 16,
                  backgroundColor: '#FAEEDA',
                  borderWidth: 1,
                  borderColor: '#FAC775',
                  flexDirection: 'row',
                  gap: 12,
                  alignItems: 'center',
                }}>
                <ArchiveRestore size={24} color="#854F0B" />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: '#633806', ...hand(22, true) }}>
                    {reminder.last ? 'Давно не сохранял копию' : 'Сохрани первую копию'}
                  </Text>
                  <Text style={{ color: '#854F0B', fontSize: 13 }}>
                    Чтобы записи не пропали вместе с телефоном.
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 16, marginTop: 8 }}>
                    <Pressable hitSlop={8} onPress={() => router.push('/backup')}>
                      <Text style={{ color: '#633806', fontWeight: '600' }}>Сохранить</Text>
                    </Pressable>
                    <Pressable hitSlop={8} onPress={snoozeReminder}>
                      <Text style={{ color: '#854F0B' }}>Позже</Text>
                    </Pressable>
                  </View>
                </View>
              </Animated.View>
            ) : null}

            {/* Недавние */}
            {recent.length > 0 ? (
              <>
                <Text style={{ marginHorizontal: 20, color: PAPER.ink, ...hand(28) }}>
                  Недавние
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{
                    paddingHorizontal: 16,
                    paddingTop: 10,
                    paddingBottom: 14,
                    gap: 12,
                  }}>
                  {recent.map((p, i) => (
                    <Animated.View key={p.id} entering={FadeIn.delay(i * 30).duration(200)}>
                      <RecentCard
                        page={p}
                        onPress={() => openPage(p.id)}
                        onLongPress={() => pageMenu(p)}
                      />
                    </Animated.View>
                  ))}
                </ScrollView>
              </>
            ) : null}

            {/* Разделы */}
            <Text style={{ marginHorizontal: 20, marginTop: 4, color: PAPER.ink, ...hand(28) }}>
              Разделы
            </Text>
            {sections.length === 0 ? (
              <View style={{ marginHorizontal: 20, marginTop: 8, marginBottom: 12 }}>
                <Text style={{ color: PAPER.inkSoft, fontSize: 15, lineHeight: 21 }}>
                  Раздел — это большая тема: «Лайнапы Совы», «JS-анимации», «Из TikTok». Внутри
                  раздела — папки, в папках — записи.
                </Text>
              </View>
            ) : null}
            <View
              style={{
                paddingHorizontal: 16,
                paddingTop: 8,
                flexDirection: 'row',
                flexWrap: 'wrap',
                gap: 12,
              }}>
              {sections.map((s) => (
                // без анимации появления: пока грузятся «Недавние» сверху, раздел сдвигается вниз,
                // а анимированные карточки застревали на старом месте и наезжали на «Недавние»
                <View key={s.id} style={{ width: '47.5%' }}>
                  <FolderCard
                    name={s.name}
                    color={s.color}
                    cover={s.cover}
                    subtitle={`${foldersLabel(s.folders_count)} · ${recordsLabel(s.pages_count)}`}
                    onPress={() => openSection(s.id)}
                  />
                </View>
              ))}
              <PressableScale
                onPress={() => setNewSection(true)}
                style={{
                  width: '47.5%',
                  height: 100,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderStyle: 'dashed',
                  borderColor: PAPER.inkSoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Text style={{ color: PAPER.inkSoft, ...hand(22, true) }}>+ Новый раздел</Text>
              </PressableScale>
            </View>

            {/* Метки */}
            {tags.length ? (
              <>
                <Text
                  style={{ marginHorizontal: 20, marginTop: 18, color: PAPER.ink, ...hand(28) }}>
                  Метки
                </Text>
                <View
                  style={{
                    paddingHorizontal: 16,
                    paddingTop: 6,
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    gap: 8,
                  }}>
                  {tags.map((t) => (
                    <PressableScale
                      key={t.name}
                      onPress={() => {
                        hapticTap();
                        router.push({ pathname: '/tag/[name]', params: { name: t.name } });
                      }}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        borderRadius: 14,
                        paddingHorizontal: 12,
                        paddingVertical: 6,
                        backgroundColor: PAPER.card,
                        borderWidth: 1,
                        borderColor: PAPER.line,
                      }}>
                      <Text style={{ color: PAPER.ink, fontSize: 14 }}>#{t.name}</Text>
                      <Text style={{ color: PAPER.inkSoft, fontSize: 12 }}>{t.count}</Text>
                    </PressableScale>
                  ))}
                </View>
              </>
            ) : null}
          </>
        )}
      </ScrollView>

      {/* Быстрая заметка */}
      {!searching && sections.length ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Быстрая заметка"
          accessibilityHint="Удерживай, чтобы выбрать папку"
          onPress={quickNote}
          onLongPress={() => {
            hapticTap();
            setPickQuick(true);
          }}
          delayLongPress={350}
          scaleTo={0.9}
          style={{
            position: 'absolute',
            right: 20,
            bottom: 28,
            width: 58,
            height: 58,
            borderRadius: 29,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: PAPER.ink,
            ...PAPER_SHADOW,
            elevation: 6,
          }}>
          <PenLine size={24} color={PAPER.bg} strokeWidth={2.2} />
        </PressableScale>
      ) : null}

      <FolderPicker
        visible={pickQuick}
        title="Куда класть быстрые заметки?"
        onClose={() => setPickQuick(false)}
        onPick={chooseQuickFolder}
      />

      <NameDialog
        visible={newSection}
        title="Новый раздел"
        placeholder="Название раздела"
        onCancel={() => setNewSection(false)}
        onSave={async (name, color, cover) => {
          const id = await createFolder(db, name, null, color, null, cover);
          playSound('pencil');
          setNewSection(false);
          openSection(id);
        }}
      />
    </PaperBackground>
  );
}

// Маленькая карточка недавней записи: листок с полоской скотча
function RecentCard({
  page,
  onPress,
  onLongPress,
}: {
  page: PageWithFolder;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const { preview, thumb } = pageSummary(page);
  return (
    <PressableScale
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={300}
      scaleTo={0.96}
      style={{
        width: 168,
        height: 132,
        borderRadius: 14,
        padding: 12,
        paddingTop: 14,
        backgroundColor: PAPER.card,
        ...PAPER_SHADOW,
      }}>
      <View
        style={{
          position: 'absolute',
          top: -6,
          left: 16,
          width: 44,
          height: 14,
          borderRadius: 2,
          backgroundColor: page.folder_color,
          opacity: 0.85,
          transform: [{ rotate: '-5deg' }],
        }}
      />
      {thumb ? (
        <Image
          source={{ uri: thumb }}
          contentFit="cover"
          style={{
            position: 'absolute',
            right: 10,
            top: 10,
            width: 40,
            height: 40,
            borderRadius: 4,
            borderWidth: 2,
            borderColor: PAPER.card,
            transform: [{ rotate: '4deg' }],
          }}
        />
      ) : null}
      <Text
        style={{ color: PAPER.ink, ...hand(21, true), paddingRight: thumb ? 44 : 4 }}
        numberOfLines={2}>
        {page.pinned ? <Pin size={14} color={PAPER.ink} fill={page.folder_color} /> : null}
        {page.pinned ? ' ' : ''}
        {page.title || 'Без названия'}
      </Text>
      {preview ? (
        <Text style={{ color: PAPER.inkSoft, fontSize: 12, lineHeight: 16 }} numberOfLines={2}>
          {preview}
        </Text>
      ) : null}
      <Text
        style={{ position: 'absolute', left: 12, bottom: 10, color: PAPER.inkSoft, fontSize: 11 }}
        numberOfLines={1}>
        {page.folder_name}
      </Text>
    </PressableScale>
  );
}

function SearchResults({
  results,
  onSection,
  onFolder,
  onPage,
  onPageMenu,
}: {
  results: Found | null;
  onSection: (id: number) => void;
  onFolder: (id: number) => void;
  onPage: (id: number) => void;
  onPageMenu: (p: PageWithFolder) => void;
}) {
  if (!results) {
    return <Text style={{ textAlign: 'center', color: PAPER.inkSoft, marginTop: 20 }}>Ищу…</Text>;
  }
  const empty = !results.pages.length && !results.folders.length && !results.sections.length;
  if (empty) {
    return (
      <Text style={{ textAlign: 'center', color: PAPER.inkSoft, marginTop: 30, ...hand(24, true) }}>
        Ничего не нашлось
      </Text>
    );
  }
  const chips = [
    ...results.sections.map((s) => ({
      key: `s${s.id}`,
      name: s.name,
      sub: 'раздел',
      color: s.color,
      go: () => onSection(s.id),
    })),
    ...results.folders.map((f) => ({
      key: `f${f.id}`,
      name: f.name,
      sub: f.section_name,
      color: f.color,
      go: () => onFolder(f.id),
    })),
  ];
  return (
    <View style={{ paddingHorizontal: 16, gap: 14 }}>
      {chips.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {chips.map((c) => (
            <PressableScale
              key={c.key}
              onPress={c.go}
              style={{
                borderRadius: 14,
                paddingHorizontal: 14,
                paddingVertical: 6,
                backgroundColor: c.color,
              }}>
              <Text style={{ color: textOn(c.color), ...hand(20, true) }}>{c.name}</Text>
              <Text style={{ color: textOn(c.color), fontSize: 11, opacity: 0.8, marginTop: -4 }}>
                {c.sub}
              </Text>
            </PressableScale>
          ))}
        </View>
      ) : null}
      {results.pages.length ? (
        <Text style={{ color: PAPER.inkSoft, fontSize: 13 }}>
          {recordsLabel(results.pages.length)}
        </Text>
      ) : null}
      {results.pages.map((p, i) => (
        <PageCard
          key={p.id}
          page={p}
          index={i}
          color={p.folder_color}
          folderName={p.folder_name}
          onPress={() => onPage(p.id)}
          onLongPress={() => onPageMenu(p)}
        />
      ))}
    </View>
  );
}

// экран упал — показываем ScreenError вместо вылета приложения
export { ScreenError as ErrorBoundary } from '../components/ScreenError';
