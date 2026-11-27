import { useRef, useState, type ComponentRef } from 'react';
import { Linking, Pressable, Text, TextInput, View } from 'react-native';
import { GrowingTextInput } from '../GrowingTextInput';
import { Image } from 'expo-image';
import { Block, BlockData, ChecklistItem, parseBlock } from '../../db/blocks';
import { useDebouncedCallback } from '../../hooks/useDebouncedCallback';
import { hand, PAPER, PAPER_SHADOW, textOn } from '../../constants/palette';
import { hapticTap, playSound } from '../../lib/feedback';
import { ColorPopover, type Anchor } from '../ColorPopover';

import type { InnerProps } from './types';

export function HeadingBlock({ block, autoFocus, onChange, onFocus }: InnerProps) {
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

export function StickerBlock({ block, autoFocus, onChange, onFocus }: InnerProps) {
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
      <GrowingTextInput
        onFocus={onFocus}
        multiline
        scrollEnabled={false}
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

export function ChecklistBlock({ block, autoFocus, onChange, onFocus }: InnerProps) {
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
export function LinkBlock({ block }: { block: Block }) {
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
