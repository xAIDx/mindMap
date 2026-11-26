import { useRef, useState, type ComponentRef } from 'react';
import { Linking, Pressable, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import * as Clipboard from 'expo-clipboard';
import { Block, BlockData, ChecklistItem, parseBlock } from '../db/blocks';
import { useDebouncedCallback } from '../hooks/useDebouncedCallback';
import { hand, PAPER, PAPER_SHADOW, textOn } from '../constants/palette';
import { hapticTap, playSound } from '../lib/feedback';
import { MediaViewer } from './MediaViewer';
import { extractUrl } from '../lib/linkPreview';
import { ColorPopover, type Anchor } from './ColorPopover';
import { PressableScale } from './PressableScale';

type Props = {
  block: Block;
  autoFocus?: boolean;
  onChange: (data: unknown) => void;
  onMenu: () => void;
  /** блок получил фокус — новые блоки из «+» вставятся после него */
  onFocus?: () => void;
  /** в текст вставили ссылку — превратить её в карточку */
  onPasteLink?: (url: string) => void;
};

// Один блок на странице: слева содержимое, справа ⋮ для меню
export function BlockView({ block, autoFocus, onChange, onMenu, onFocus, onPasteLink }: Props) {
  const p = { block, autoFocus, onChange, onFocus };
  return (
    <View className="flex-row items-start">
      <View className="flex-1">
        {block.type === 'text' && <TextBlock {...p} onPasteLink={onPasteLink} />}
        {block.type === 'heading' && <HeadingBlock {...p} />}
        {block.type === 'sticker' && <StickerBlock {...p} />}
        {block.type === 'checklist' && <ChecklistBlock {...p} />}
        {block.type === 'link' && <LinkBlock block={block} />}
        {block.type === 'image' && <ImageBlock block={block} />}
        {block.type === 'video' && <VideoBlock block={block} />}
        {block.type === 'code' && <CodeBlock {...p} />}
      </View>
      <Pressable onPress={onMenu} hitSlop={10} className="ml-1 px-1.5 py-2">
        <Text style={{ color: PAPER.inkSoft, fontSize: 18 }}>⋮</Text>
      </Pressable>
    </View>
  );
}

type InnerProps = {
  block: Block;
  autoFocus?: boolean;
  onChange: (data: unknown) => void;
  onFocus?: () => void;
};

function TextBlock({
  block,
  autoFocus,
  onChange,
  onFocus,
  onPasteLink,
}: InnerProps & { onPasteLink?: (url: string) => void }) {
  const [text, setText] = useState(parseBlock<'text'>(block).text ?? '');
  // при автофокусе ставим курсор в конец уже набранного текста
  const [sel, setSel] = useState<{ start: number; end: number } | undefined>(() =>
    autoFocus ? { start: text.length, end: text.length } : undefined
  );
  const save = useDebouncedCallback((t: string) => onChange({ text: t } satisfies BlockData['text']));
  return (
    <TextInput
      onFocus={onFocus}
      multiline
      autoFocus={autoFocus}
      value={text}
      onChangeText={(t) => {
        // вставили ссылку (добавилось сразу много символов) — убираем её из текста и делаем карточку
        if (onPasteLink && t.length - text.length > 6) {
          const url = extractUrl(t);
          if (url && !text.includes(url)) {
            const cleaned = t.replace(url, '').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trimEnd();
            setText(cleaned);
            save(cleaned);
            onPasteLink(url);
            return;
          }
        }
        setText(t);
        save(t);
      }}
      selection={sel}
      onSelectionChange={() => sel && setSel(undefined)}
      placeholder="Текст"
      placeholderTextColor={PAPER.line}
      style={{ color: PAPER.ink, fontSize: 17, lineHeight: 25, paddingVertical: 4 }}
    />
  );
}

function HeadingBlock({ block, autoFocus, onChange, onFocus }: InnerProps) {
  const [text, setText] = useState(parseBlock<'heading'>(block).text ?? '');
  const save = useDebouncedCallback((t: string) =>
    onChange({ text: t } satisfies BlockData['heading'])
  );
  return (
    <TextInput
      onFocus={onFocus}
      autoFocus={autoFocus}
      value={text}
      onChangeText={(t) => {
        setText(t);
        save(t);
      }}
      placeholder="Заголовок"
      placeholderTextColor={PAPER.line}
      className="rounded-md px-3 py-1.5 text-center text-sm"
      style={{
        color: PAPER.ink,
        letterSpacing: 2,
        borderWidth: 1,
        borderColor: PAPER.inkSoft,
        textTransform: 'uppercase',
      }}
    />
  );
}

function StickerBlock({ block, autoFocus, onChange, onFocus }: InnerProps) {
  const initial = parseBlock<'sticker'>(block);
  const [text, setText] = useState(initial.text ?? '');
  const [color, setColor] = useState(initial.color ?? '#FAC775');
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const dotRef = useRef<ComponentRef<typeof View>>(null);
  const save = useDebouncedCallback((d: BlockData['sticker']) => onChange(d));
  const ink = textOn(color);
  // лёгкий наклон, как у наклейки: у соседних блоков в разные стороны
  const rotate = block.id % 2 === 0 ? '-1.2deg' : '1deg';

  const openPalette = () => {
    hapticTap();
    dotRef.current?.measureInWindow((x: number, y: number, w: number, h: number) => setAnchor({ x, y, w, h }));
  };

  return (
    <View className="rounded-xl p-3" style={{ backgroundColor: color, transform: [{ rotate }], ...PAPER_SHADOW }}>
      <TextInput
        onFocus={onFocus}
        multiline
        autoFocus={autoFocus}
        value={text}
        onChangeText={(t) => {
          setText(t);
          save({ text: t, color });
        }}
        placeholder="Текст стикера"
        placeholderTextColor={ink}
        style={{
          color: ink,
          ...hand(24, true),
          paddingRight: 34,
        }}
      />
      <View ref={dotRef} collapsable={false} style={{ position: 'absolute', right: 10, top: 10 }}>
        <Pressable
          hitSlop={10}
          onPress={openPalette}
          className="h-6 w-6 items-center justify-center rounded-full"
          style={{ backgroundColor: 'rgba(255,255,255,0.35)', borderWidth: 1.5, borderColor: ink }}>
          <View className="h-3 w-3 rounded-full" style={{ backgroundColor: ink, opacity: 0.7 }} />
        </Pressable>
      </View>
      <ColorPopover
        anchor={anchor}
        value={color}
        onClose={() => setAnchor(null)}
        onPick={(c) => {
          playSound('tap');
          setColor(c);
          save({ text, color: c });
        }}
      />
    </View>
  );
}

function ChecklistBlock({ block, autoFocus, onChange, onFocus }: InnerProps) {
  const [items, setItems] = useState<ChecklistItem[]>(
    parseBlock<'checklist'>(block).items ?? [{ text: '', done: false }]
  );
  const save = useDebouncedCallback((list: ChecklistItem[]) =>
    onChange({ items: list } satisfies BlockData['checklist'])
  );

  const update = (list: ChecklistItem[]) => {
    setItems(list);
    save(list);
  };

  return (
    <View className="rounded-xl p-2" style={{ backgroundColor: PAPER.card, borderWidth: 1, borderColor: PAPER.line, ...PAPER_SHADOW }}>
      {items.map((item, i) => (
        <View key={i} className="flex-row items-center">
          <Pressable
            hitSlop={6}
            onPress={() => {
              if (!item.done) playSound('tap');
              hapticTap();
              update(items.map((it, k) => (k === i ? { ...it, done: !it.done } : it)));
            }}
            className="mr-2 h-5 w-5 items-center justify-center rounded"
            style={{ borderWidth: 1.5, borderColor: PAPER.inkSoft, backgroundColor: item.done ? PAPER.ink : 'transparent' }}>
            {item.done ? <Text style={{ color: PAPER.bg, fontSize: 12, lineHeight: 14 }}>✓</Text> : null}
          </Pressable>
          <TextInput
            onFocus={onFocus}
            autoFocus={autoFocus && i === 0}
            value={item.text}
            onChangeText={(t) => update(items.map((it, k) => (k === i ? { ...it, text: t } : it)))}
            placeholder="Пункт списка"
            placeholderTextColor={PAPER.line}
            className="flex-1 text-base"
            style={{
              color: item.done ? PAPER.inkSoft : PAPER.ink,
              textDecorationLine: item.done ? 'line-through' : 'none',
              paddingVertical: 4,
            }}
          />
          {items.length > 1 ? (
            <Pressable hitSlop={8} onPress={() => update(items.filter((_, k) => k !== i))} className="px-2">
              <Text style={{ color: PAPER.inkSoft }}>×</Text>
            </Pressable>
          ) : null}
        </View>
      ))}
      <Pressable onPress={() => update([...items, { text: '', done: false }])} className="mt-1 py-1">
        <Text className="text-sm" style={{ color: PAPER.inkSoft }}>
          + пункт
        </Text>
      </Pressable>
    </View>
  );
}

// Ссылка с превью: обложка, название, автор. Нажатие открывает TikTok / YouTube / браузер
function LinkBlock({ block }: { block: Block }) {
  const d = parseBlock<'link'>(block);
  const isTikTok = d.site?.endsWith('tiktok.com');
  return (
    <Pressable
      onPress={() => Linking.openURL(d.url)}
      className="flex-row overflow-hidden rounded-xl active:opacity-80"
      style={{ backgroundColor: PAPER.card, borderWidth: 1, borderColor: PAPER.line, ...PAPER_SHADOW }}>
      {d.thumb ? (
        <Image
          source={{ uri: d.thumb }}
          style={{ width: isTikTok ? 72 : 110, height: isTikTok ? 100 : 72 }}
          contentFit="cover"
        />
      ) : (
        <View
          className="items-center justify-center"
          style={{ width: 72, height: 72, backgroundColor: PAPER.panel }}>
          <Text style={{ color: PAPER.inkSoft, fontSize: 22 }}>↗</Text>
        </View>
      )}
      <View className="flex-1 justify-center p-2.5">
        <Text className="text-sm" style={{ color: PAPER.ink }} numberOfLines={2}>
          {d.title || d.url}
        </Text>
        <Text className="mt-1 text-xs" style={{ color: PAPER.inkSoft }} numberOfLines={1}>
          {[d.author, d.site].filter(Boolean).join(' · ')}
        </Text>
      </View>
    </Pressable>
  );
}

// Фото, приклеенное «скотчем». Нажатие — открыть на весь экран
function ImageBlock({ block }: { block: Block }) {
  const d = parseBlock<'image'>(block);
  const ratio = d.width && d.height ? d.width / d.height : 4 / 3;
  const [open, setOpen] = useState(false);
  return (
    <View className="items-center">
      <View
        className="absolute z-10 h-5 w-16 rounded-sm"
        style={{ top: -6, backgroundColor: '#FAC775', opacity: 0.7, transform: [{ rotate: '-4deg' }] }}
      />
      <PressableScale
        onPress={() => {
          hapticTap();
          setOpen(true);
        }}
        scaleTo={0.98}
        style={{
          width: '100%',
          borderRadius: 8,
          backgroundColor: '#fff',
          padding: 8,
          transform: [{ rotate: block.id % 2 ? '0.6deg' : '-0.6deg' }],
          ...PAPER_SHADOW,
        }}>
        <Image
          source={{ uri: d.uri }}
          style={{ width: '100%', aspectRatio: Math.max(ratio, 0.5), borderRadius: 4 }}
          contentFit="cover"
        />
      </PressableScale>
      <MediaViewer media={open ? { kind: 'image', uri: d.uri } : null} onClose={() => setOpen(false)} />
    </View>
  );
}

function VideoBlock({ block }: { block: Block }) {
  const d = parseBlock<'video'>(block);
  const ratio = d.width && d.height ? d.width / d.height : 16 / 9;
  const [open, setOpen] = useState(false);
  const player = useVideoPlayer(d.uri, (p) => {
    p.loop = false;
  });
  return (
    <View className="rounded-lg bg-white p-2" style={PAPER_SHADOW}>
      <VideoView
        player={player}
        style={{ width: '100%', aspectRatio: Math.max(ratio, 0.5), borderRadius: 4 }}
        nativeControls
        contentFit="contain"
      />
      <Pressable
        hitSlop={8}
        onPress={() => {
          hapticTap();
          player.pause();
          setOpen(true);
        }}
        className="absolute right-4 top-4 rounded-md px-2 py-1"
        style={{ backgroundColor: 'rgba(0,0,0,0.45)' }}>
        <Text style={{ color: '#fff', fontSize: 12 }}>⤢ На весь экран</Text>
      </Pressable>
      <MediaViewer media={open ? { kind: 'video', uri: d.uri } : null} onClose={() => setOpen(false)} />
    </View>
  );
}

// Блок кода: моноширинный шрифт, язык и кнопка «Копировать»
function CodeBlock({ block, autoFocus, onChange, onFocus }: InnerProps) {
  const initial = parseBlock<'code'>(block);
  const [code, setCode] = useState(initial.code ?? '');
  const [lang, setLang] = useState(initial.lang ?? 'js');
  const [copied, setCopied] = useState(false);
  const save = useDebouncedCallback((d: BlockData['code']) => onChange(d));

  return (
    <View className="overflow-hidden rounded-xl" style={{ backgroundColor: '#2C2C2A' }}>
      <View
        className="flex-row items-center justify-between px-3 py-1.5"
        style={{ backgroundColor: '#444441' }}>
        <TextInput
          onFocus={onFocus}
          value={lang}
          onChangeText={(t) => {
            setLang(t);
            save({ code, lang: t });
          }}
          autoCapitalize="none"
          autoCorrect={false}
          className="text-xs"
          style={{ color: '#D3D1C7', fontFamily: 'monospace', padding: 0, minWidth: 40 }}
        />
        <Pressable
          hitSlop={8}
          onPress={async () => {
            await Clipboard.setStringAsync(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}>
          <Text className="text-xs" style={{ color: copied ? '#9FE1CB' : '#D3D1C7' }}>
            {copied ? 'Скопировано' : 'Копировать'}
          </Text>
        </Pressable>
      </View>
      <TextInput
        onFocus={onFocus}
        multiline
        autoFocus={autoFocus}
        value={code}
        onChangeText={(t) => {
          setCode(t);
          save({ code: t, lang });
        }}
        placeholder="Код"
        placeholderTextColor="#888780"
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        textAlignVertical="top"
        style={{
          color: '#F1EFE8',
          fontFamily: 'monospace',
          fontSize: 13,
          lineHeight: 19,
          padding: 12,
          minHeight: 60,
        }}
      />
    </View>
  );
}
