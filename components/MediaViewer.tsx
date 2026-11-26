import { Modal, Pressable, Text } from 'react-native';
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

export type ViewerMedia = { kind: 'image' | 'video'; uri: string };

type Props = { media: ViewerMedia | null; onClose: () => void };

// Просмотр фото и видео на весь экран
export function MediaViewer({ media, onClose }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={media !== null}
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}>
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#000' }}>
        {media?.kind === 'image' ? <ZoomableImage uri={media.uri} /> : null}
        {media?.kind === 'video' ? <FullVideo uri={media.uri} /> : null}
        <Pressable
          onPress={onClose}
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
      </GestureHandlerRootView>
    </Modal>
  );
}

// Фото: щипок — увеличить, перетаскивание — двигать, двойной тап — 2.5x / обратно
function ZoomableImage({ uri }: { uri: string }) {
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
      <Animated.View style={[{ flex: 1 }, style]}>
        <Image source={{ uri }} style={{ flex: 1 }} contentFit="contain" />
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
