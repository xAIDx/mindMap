import { useState } from 'react';
import { Platform, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { GrowingTextInput } from '../GrowingTextInput';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Block, parseBlock } from '../../db/blocks';
import { hand, PAPER, PAPER_SHADOW } from '../../constants/palette';
import { useDebouncedCallback } from '../../hooks/useDebouncedCallback';
import { hapticTap } from '../../lib/feedback';
import { MediaViewer } from '../MediaViewer';
import { PressableScale } from '../PressableScale';
import { MarkupEditor } from '../MarkupEditor';
import { MarksOverlay } from '../MarksOverlay';
import type { Mark } from '../../lib/marks';

// Фото, приклеенное «скотчем». Нажатие — на весь экран, удержание — рисовать стрелки
export function ImageBlock({ block, onChange }: { block: Block; onChange: (data: unknown) => void }) {
  const d = parseBlock<'image'>(block);
  const ratio = d.width && d.height ? d.width / d.height : 4 / 3;
  const shownRatio = Math.max(ratio, 0.5);
  const [open, setOpen] = useState(false);
  const [drawing, setDrawing] = useState(false);
  // отметки держим локально, чтобы после «Готово» они появились сразу
  const [marks, setMarks] = useState<Mark[] | undefined>(d.marks);
  const [size, setSize] = useState({ w: 0, h: 0 });
  // подпись под фото — как от руки на полароиде
  const [caption, setCaption] = useState(d.caption ?? '');
  const saveCaption = useDebouncedCallback((c: string) => onChange({ ...parseBlock<'image'>(block), caption: c.trim() ? c : undefined }));

  const draw = () => {
    hapticTap();
    setOpen(false);
    setDrawing(true);
  };
  // ПК: фото не выше ~70% окна — вертикальный скриншот целиком помещается на экран
  const { height: winH } = useWindowDimensions();
  const maxW = Platform.OS === 'web' ? Math.round(winH * 0.7 * shownRatio) + 16 : undefined;
  return (
    <View className="items-center">
      <View
        className="absolute z-10 h-5 w-16 rounded-sm"
        style={{ top: -6, backgroundColor: '#FAC775', opacity: 0.7, transform: [{ rotate: '-4deg' }] }}
      />
      {/* рамка-полароид: нажимается только сама картинка (открыть / рисовать), подпись — обычное поле */}
      <View
        style={{
          width: '100%',
          maxWidth: maxW,
          borderRadius: 8,
          // ночью чуть приглушаем, чтобы не слепила
          backgroundColor: PAPER.dark ? '#DDD7C9' : '#fff',
          padding: 8,
          transform: [{ rotate: block.id % 2 ? '0.6deg' : '-0.6deg' }],
          ...PAPER_SHADOW,
        }}>
        <PressableScale
          onPress={() => {
            hapticTap();
            setOpen(true);
          }}
          // телефон: удержание — рисовать; ПК: правый клик открывает меню блока, рисовать — в открытом фото
          onLongPress={Platform.OS === 'web' ? undefined : draw}
          delayLongPress={350}
          scaleTo={0.98}
          style={{ width: '100%', aspectRatio: shownRatio, borderRadius: 4, overflow: 'hidden' }}
          onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
          <Image source={{ uri: d.uri }} style={{ flex: 1 }} contentFit="cover" />
          {/* у очень высоких фото карточка обрезана — тогда отметки показываем только на весь экран */}
          {shownRatio === ratio ? <MarksOverlay marks={marks} width={size.w} height={size.h} /> : null}
        </PressableScale>
        <GrowingTextInput
          value={caption}
          onChangeText={(t) => {
            setCaption(t);
            saveCaption(t);
          }}
          placeholder="Подпись"
          placeholderTextColor="rgba(44,44,42,0.3)"
          multiline
          scrollEnabled={false}
          style={{
            ...hand(22),
            color: '#2C2C2A',
            textAlign: 'center',
            paddingTop: 6,
            paddingBottom: 0,
          }}
        />
      </View>
      <MediaViewer
        media={open ? { kind: 'image', uri: d.uri, ratio, marks, caption } : null}
        onClose={() => setOpen(false)}
        onDraw={draw}
      />
      <MarkupEditor
        visible={drawing}
        uri={d.uri}
        ratio={ratio}
        marks={marks}
        onCancel={() => setDrawing(false)}
        onSave={(m) => {
          setDrawing(false);
          setMarks(m);
          onChange({ ...d, caption: caption.trim() ? caption : undefined, marks: m.length ? m : undefined });
        }}
      />
    </View>
  );
}

export function VideoBlock({ block }: { block: Block }) {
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
