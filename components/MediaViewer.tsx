import { Modal, Pressable, Text, View } from 'react-native';
import { useState } from 'react';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import {
  GestureDetector,
  GestureHandlerRootView,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Mark } from '../lib/marks';
import { hand } from '../constants/palette';
import { MarksOverlay } from './MarksOverlay';

export type ViewerMedia = { kind: 'image' | 'video'; uri: string; ratio?: number; marks?: Mark[]; caption?: string };

type Props = { media: ViewerMedia | null; onClose: () => void; /** кнопка «Рисовать» для фото */ onDraw?: () => void };

// Просмотр фото и видео на весь экран
export function MediaViewer({ media, onClose, onDraw }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={media !== null}
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}>
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#000' }}>
        {media?.kind === 'image' ? <ZoomableImage uri={media.uri} ratio={media.ratio} marks={media.marks} /> : null}
        {media?.kind === 'video' ? <FullVideo uri={media.uri} /> : null}
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Закрыть"
          hitSlop={10}
          style={{
            position: 'absolute',
            top: insets.top + 10,
            right: 14,
            width: 40,
            height: 40,
            borderRadius: 20,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'rgba(255,255,255,0.18)',
          }}>
          <Text style={{ color: '#fff', fontSize: 24, lineHeight: 26 }}>×</Text>
        </Pressable>
        {media?.caption ? (
          <Text
            style={{
              position: 'absolute',
              left: 24,
              right: 24,
              bottom: insets.bottom + (onDraw ? 76 : 24),
              color: '#fff',
              textAlign: 'center',
              ...hand(26),
            }}>
            {media.caption}
          </Text>
        ) : null}
        {media?.kind === 'image' && onDraw ? (
          <Pressable
            onPress={onDraw}
            hitSlop={10}
            style={{
              position: 'absolute',
              bottom: insets.bottom + 20,
              alignSelf: 'center',
              paddingHorizontal: 18,
              paddingVertical: 10,
              borderRadius: 20,
              backgroundColor: 'rgba(255,255,255,0.18)',
            }}>
            <Text style={{ color: '#fff', fontSize: 15 }}>✎ Рисовать</Text>
          </Pressable>
        ) : null}
      </GestureHandlerRootView>
    </Modal>
  );
}

// Фото: щипок — увеличить, перетаскивание — двигать, двойной тап — 2.5x / обратно
function ZoomableImage({ uri, ratio, marks }: { uri: string; ratio?: number; marks?: Mark[] }) {
  // где на экране оказалось фото при contentFit=contain — туда же кладём отметки
  const [box, setBox] = useState({ w: 0, h: 0 });
  let fw = box.w;
  let fh = ratio ? fw / ratio : 0;
  if (fh > box.h) {
    fh = box.h;
    fw = fh * (ratio ?? 1);
  }
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);

  const reset = () => {
    'worklet';
    scale.value = withTiming(1);
    savedScale.value = 1;
    tx.value = withTiming(0);
    ty.value = withTiming(0);
    startX.value = 0;
    startY.value = 0;
  };

  const pinch = usePinchGesture({
    onUpdate: (e) => {
      'worklet';
      scale.value = Math.max(1, Math.min(5, savedScale.value * e.scale));
    },
    onDeactivate: () => {
      'worklet';
      savedScale.value = scale.value;
      if (scale.value <= 1.02) reset();
    },
  });

  const pan = usePanGesture({
    onUpdate: (e) => {
      'worklet';
      if (scale.value > 1) {
        tx.value = startX.value + e.translationX;
        ty.value = startY.value + e.translationY;
      }
    },
    onDeactivate: () => {
      'worklet';
      startX.value = tx.value;
      startY.value = ty.value;
    },
  });

  const doubleTap = useTapGesture({
    numberOfTaps: 2,
    onActivate: () => {
      'worklet';
      if (scale.value > 1) {
        reset();
      } else {
        scale.value = withTiming(2.5);
        savedScale.value = 2.5;
      }
    },
  });

  const gesture = useSimultaneousGestures(pinch, pan, doubleTap);

  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: scale.value }],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        style={[{ flex: 1 }, style]}
        onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        <Image source={{ uri }} style={{ flex: 1 }} contentFit="contain" />
        {ratio && marks?.length ? (
          <View
            pointerEvents="none"
            style={{ position: 'absolute', left: (box.w - fw) / 2, top: (box.h - fh) / 2, width: fw, height: fh }}>
            <MarksOverlay marks={marks} width={fw} height={fh} />
          </View>
        ) : null}
      </Animated.View>
    </GestureDetector>
  );
}

function FullVideo({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
    p.play();
  });
  return <VideoView player={player} style={{ flex: 1 }} nativeControls contentFit="contain" />;
}
