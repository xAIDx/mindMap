import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { Image as RNImage, Pressable, ScrollView, Text, View } from 'react-native';
import { router, useNavigation } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useIncomingShare } from 'expo-sharing';
import { Image } from 'expo-image';
import { Folder, FolderWithCount, getChildren, getSections } from '../db/folders';
import { createPage } from '../db/pages';
import { addBlock } from '../db/blocks';
import { useLiveQuery } from '../db/useLiveQuery';
import { extractUrl, fetchLinkPreview, LinkPreview } from '../lib/linkPreview';
import { saveToApp } from '../lib/media';
import { PAPER, textOn } from '../constants/palette';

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

// Экран «Куда сохранить?» — открывается после «Поделиться» из другого приложения
export default function ShareScreen() {
  const db = useSQLiteContext();
  const navigation = useNavigation();
  const { sharedPayloads, resolvedSharedPayloads, isResolving, clearSharedPayloads } =
    useIncomingShare();

  const sections = useLiveQuery(getSections, [], [] as Folder[]);
  const [openSection, setOpenSection] = useState<number | null>(null);
  const folders = useLiveQuery(
    (d) => (openSection ? getChildren(d, openSection) : Promise.resolve([])),
    [openSection],
    [] as FolderWithCount[]
  );
  const [preview, setPreview] = useState<LinkPreview | null>(null);
  const [saving, setSaving] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({ title: 'Куда сохранить?' });
  }, [navigation]);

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

  const saveTo = async (folder: Folder) => {
    if (!incoming || saving) return;
    setSaving(true);
    try {
      let title = 'Из «Поделиться»';
      if (incoming.kind === 'link') {
        const p = preview ?? (await fetchLinkPreview(incoming.url));
        title = p.title?.slice(0, 80) || p.site || title;
        const pageId = await createPage(db, folder.id, title);
        await addBlock(db, pageId, 'link', p);
        return done(pageId);
      }
      if (incoming.kind === 'text') {
        const pageId = await createPage(db, folder.id, incoming.text.slice(0, 40));
        await addBlock(db, pageId, 'text', { text: incoming.text });
        return done(pageId);
      }
      let uri = incoming.uri;
      try {
        uri = saveToApp(incoming.uri);
      } catch {
        // если скопировать не вышло, храним исходный путь
      }
      const size = incoming.kind === 'image' ? await getSize(uri) : { width: 16, height: 9 };
      const pageId = await createPage(db, folder.id, incoming.kind === 'image' ? 'Фото' : 'Видео');
      await addBlock(db, pageId, incoming.kind, { uri, ...size });
      return done(pageId);
    } finally {
      setSaving(false);
    }
  };

  const done = (pageId: number) => {
    clearSharedPayloads();
    router.replace({ pathname: '/page/[id]', params: { id: String(pageId) } });
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
      {/* Что сохраняем */}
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

      <Text className="mb-2 text-base" style={{ color: PAPER.ink }}>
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
                  disabled={saving || !incoming}
                  onPress={() => saveTo(f)}
                  className="h-10 flex-row items-center rounded-lg px-3 active:opacity-70"
                  style={{ backgroundColor: PAPER.card, borderWidth: 1, borderColor: PAPER.line }}>
                  <View className="mr-2 h-3 w-3 rounded-full" style={{ backgroundColor: f.color }} />
                  <Text style={{ color: PAPER.ink }}>{f.name}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      ))}

      <Pressable onPress={close} className="mt-6 self-center px-4 py-2">
        <Text style={{ color: PAPER.inkSoft }}>{saving ? 'Сохраняю…' : 'Отмена'}</Text>
      </Pressable>
    </ScrollView>
  );
}
