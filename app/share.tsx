import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { Image as RNImage, Pressable, ScrollView, Text, View } from 'react-native';
import { router, useNavigation } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useIncomingShare } from 'expo-sharing';
import { Image } from 'expo-image';
import { Folder, FolderWithCount, getChildren, getSections } from '../db/folders';
import { createPage, getPages, PageRow, touchPage } from '../db/pages';
import { addBlock } from '../db/blocks';
import { useScreenQuery } from '../db/useLiveQuery';
import { extractUrl, fetchLinkPreview, LinkPreview } from '../lib/linkPreview';
import { makeThumb, saveToApp } from '../lib/media';
import { hand, PAPER, textOn } from '../constants/palette';
import { PaperBackground } from '../components/PaperBackground';
import { hapticSoft, playSound } from '../lib/feedback';

type Incoming =
  | { kind: 'link'; url: string }
  | { kind: 'text'; text: string }
  | { kind: 'image' | 'video'; uri: string }
  | null;

function getSize(uri: string) {
  return new Promise<{ width: number; height: number }>((resolve) =>
    RNImage.getSize(
      uri,
      (width, height) => resolve({ width, height }),
      () => resolve({ width: 4, height: 3 })
    )
  );
}

function formatDate(sec: number) {
  return new Date(sec * 1000).toLocaleDateString('ru-RU');
}

// Экран «Куда сохранить?»: шаг 1 — папка, шаг 2 — новая запись или существующая
export default function ShareScreen() {
  const db = useSQLiteContext();
  const navigation = useNavigation();
  const { sharedPayloads, resolvedSharedPayloads, isResolving, clearSharedPayloads } =
    useIncomingShare();

  const sections = useScreenQuery(getSections, [], [] as Folder[], ['folders']);
  const [openSection, setOpenSection] = useState<number | null>(null);
  const folders = useScreenQuery(
    (d) => (openSection ? getChildren(d, openSection) : Promise.resolve([])),
    [openSection],
    [] as FolderWithCount[],
    ['folders', 'pages']
  );
  const [folder, setFolder] = useState<Folder | null>(null);
  const pages = useScreenQuery(
    (d) => (folder ? getPages(d, folder.id, null) : Promise.resolve([])),
    [folder?.id],
    [] as PageRow[],
    ['pages', 'blocks', 'tags', 'page_tags']
  );
  const [preview, setPreview] = useState<LinkPreview | null>(null);
  const [saving, setSaving] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({ title: folder ? folder.name : 'Куда сохранить?' });
  }, [navigation, folder]);

  // Разбираем, что именно прислали
  const incoming: Incoming = useMemo(() => {
    const p = sharedPayloads[0];
    if (!p) return null;
    if (p.shareType === 'image' || p.shareType === 'video') {
      const r = resolvedSharedPayloads[0];
      const uri = r && 'contentUri' in r ? r.contentUri : String(p.value);
      return uri ? { kind: p.shareType, uri } : null;
    }
    const text = String(p.value ?? '');
    const url = extractUrl(text);
    return url ? { kind: 'link', url } : { kind: 'text', text };
  }, [sharedPayloads, resolvedSharedPayloads]);

  useEffect(() => {
    if (incoming?.kind === 'link') {
      fetchLinkPreview(incoming.url).then(setPreview);
    }
  }, [incoming]);

  const close = () => {
    clearSharedPayloads();
    router.replace('/');
  };

  // pageId = null → создать новую запись, иначе дописать блок в существующую
  const save = async (pageId: number | null) => {
    if (!incoming || !folder || saving) return;
    setSaving(true);
    try {
      const target = async (title: string) =>
        pageId ?? (await createPage(db, folder.id, title));

      let id: number;
      if (incoming.kind === 'link') {
        const p = preview ?? (await fetchLinkPreview(incoming.url));
        id = await target(p.title?.slice(0, 80) || p.site || 'Ссылка');
        await addBlock(db, id, 'link', p);
      } else if (incoming.kind === 'text') {
        id = await target(incoming.text.slice(0, 40));
        await addBlock(db, id, 'text', { text: incoming.text });
      } else {
        let uri = incoming.uri;
        try {
          uri = saveToApp(incoming.uri);
        } catch {
          // если скопировать не вышло, храним исходный путь
        }
        const size = incoming.kind === 'image' ? await getSize(uri) : { width: 16, height: 9 };
        id = await target(incoming.kind === 'image' ? 'Фото' : 'Видео');
        const thumb = incoming.kind === 'image' ? await makeThumb(uri, size.width) : undefined;
        await addBlock(db, id, incoming.kind, { uri, ...size, ...(thumb ? { thumb } : null) });
      }
      await touchPage(db, id);
      playSound('flip');
      hapticSoft();
      clearSharedPayloads();
      router.replace({ pathname: '/page/[id]', params: { id: String(id) } });
    } finally {
      setSaving(false);
    }
  };

  const previewCard = (
    <View
      className="mb-5 flex-row overflow-hidden rounded-xl"
      style={{ backgroundColor: PAPER.card, borderWidth: 1, borderColor: PAPER.line }}>
      {incoming?.kind === 'link' && preview?.thumb ? (
        <Image source={{ uri: preview.thumb }} style={{ width: 72, height: 96 }} contentFit="cover" />
      ) : null}
      {incoming?.kind === 'image' ? (
        <Image source={{ uri: incoming.uri }} style={{ width: 96, height: 96 }} contentFit="cover" />
      ) : null}
      <View className="flex-1 justify-center p-3">
        <Text className="text-sm" style={{ color: PAPER.ink }} numberOfLines={3}>
          {!incoming
            ? isResolving
              ? 'Загружаю…'
              : 'Ничего не прислали'
            : incoming.kind === 'link'
              ? preview?.title || incoming.url
              : incoming.kind === 'text'
                ? incoming.text
                : incoming.kind === 'image'
                  ? 'Фото'
                  : 'Видео'}
        </Text>
        {incoming?.kind === 'link' ? (
          <Text className="mt-1 text-xs" style={{ color: PAPER.inkSoft }} numberOfLines={1}>
            {[preview?.author, preview?.site].filter(Boolean).join(' · ')}
          </Text>
        ) : null}
      </View>
    </View>
  );

  // Шаг 2: выбрана папка — новая запись или одна из существующих
  if (folder) {
    return (
      <PaperBackground>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        {previewCard}

        <Pressable
          disabled={saving || !incoming}
          onPress={() => save(null)}
          className="mb-4 h-12 items-center justify-center rounded-xl active:opacity-80"
          style={{ backgroundColor: PAPER.ink }}>
          <Text style={{ color: PAPER.bg }}>+ Новая запись</Text>
        </Pressable>

        {pages.length > 0 ? (
          <Text className="mb-1" style={{ color: PAPER.ink, ...hand(26) }}>
            Или добавить в существующую:
          </Text>
        ) : null}

        <View className="gap-2">
          {pages.map((p) => (
            <Pressable
              key={p.id}
              disabled={saving || !incoming}
              onPress={() => save(p.id)}
              className="rounded-xl p-3 active:opacity-70"
              style={{
                backgroundColor: PAPER.card,
                borderWidth: 1,
                borderColor: PAPER.line,
                borderLeftWidth: 6,
                borderLeftColor: folder.color,
              }}>
              <Text style={{ color: PAPER.ink }} numberOfLines={1}>
                {p.title || 'Без названия'}
              </Text>
              <Text className="mt-0.5 text-xs" style={{ color: PAPER.inkSoft }}>
                {p.tags ? p.tags.split(',').map((t) => `#${t}`).join(' ') + ' · ' : ''}
                {formatDate(p.updated_at)}
              </Text>
            </Pressable>
          ))}
        </View>

        <View className="mt-6 flex-row justify-center gap-6">
          <Pressable onPress={() => setFolder(null)} className="px-4 py-2">
            <Text style={{ color: PAPER.inkSoft }}>← Другая папка</Text>
          </Pressable>
          <Pressable onPress={close} className="px-4 py-2">
            <Text style={{ color: PAPER.inkSoft }}>{saving ? 'Сохраняю…' : 'Отмена'}</Text>
          </Pressable>
        </View>
      </ScrollView>
      </PaperBackground>
    );
  }

  // Шаг 1: выбор раздела и папки
  return (
    <PaperBackground>
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
      {previewCard}

      <Text className="mb-1" style={{ color: PAPER.ink, ...hand(26) }}>
        Выбери папку:
      </Text>

      {sections.length === 0 ? (
        <Text className="text-sm" style={{ color: PAPER.inkSoft }}>
          Сначала создай раздел и папку в приложении.
        </Text>
      ) : null}

      {sections.map((s) => (
        <View key={s.id} className="mb-2">
          <Pressable
            onPress={() => setOpenSection(openSection === s.id ? null : s.id)}
            className="h-11 justify-center rounded-xl px-4"
            style={{ backgroundColor: s.color }}>
            <Text style={{ color: textOn(s.color) }}>
              {openSection === s.id ? '▾ ' : '▸ '}
              {s.name}
            </Text>
          </Pressable>

          {openSection === s.id ? (
            <View className="ml-4 mt-1.5 gap-1.5">
              {folders.length === 0 ? (
                <Text className="py-1 text-sm" style={{ color: PAPER.inkSoft }}>
                  В этом разделе нет папок
                </Text>
              ) : null}
              {folders.map((f) => (
                <Pressable
                  key={f.id}
                  onPress={() => setFolder(f)}
                  className="h-10 flex-row items-center rounded-lg px-3 active:opacity-70"
                  style={{ backgroundColor: PAPER.card, borderWidth: 1, borderColor: PAPER.line }}>
                  <View className="mr-2 h-3 w-3 rounded-full" style={{ backgroundColor: f.color }} />
                  <Text className="flex-1" style={{ color: PAPER.ink }}>
                    {f.name}
                  </Text>
                  <Text className="text-xs" style={{ color: PAPER.inkSoft }}>
                    {f.pages_count} ›
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      ))}

      <Pressable onPress={close} className="mt-6 self-center px-4 py-2">
        <Text style={{ color: PAPER.inkSoft }}>Отмена</Text>
      </Pressable>
    </ScrollView>
    </PaperBackground>
  );
}

// экран упал — показываем ScreenError вместо вылета приложения
export { ScreenError as ErrorBoundary } from '../components/ScreenError';
