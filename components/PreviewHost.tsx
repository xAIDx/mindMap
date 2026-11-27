import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GripHorizontal, Maximize2, Minimize2, RotateCcw, X } from 'lucide-react-native';
import { closePreview, getPreview, openPreview, setPreviewFull, subscribePreview } from '../lib/preview';
import { hapticTap } from '../lib/feedback';
import { LivePreview } from './LivePreview';

const HEADER = 40;

// Плавающее окно предпросмотра: маленькое в углу (можно таскать за шапку)
// или на весь экран. Одно на всё приложение, рисуется поверх экранов
export function PreviewHost() {
  const p = useSyncExternalStore(subscribePreview, getPreview);
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();

  // сдвиг маленького окна от центра экрана
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);

  const w = Math.round(win.width * 0.8);
  const h = Math.round(w * 0.75) + HEADER;
  // окно стоит по центру; таскать можно в пределах экрана (не заезжая под шапку и системные кнопки)
  const top = insets.top + 56;
  const areaH = win.height - top - insets.bottom - 16;
  const left = (win.width - w) / 2;
  const startTop = top + (areaH - h) / 2;
  const maxX = left - 12;
  const maxY = Math.max(0, (areaH - h) / 2);

  const pan = usePanGesture({
    onBegin: () => {
      startX.set(tx.get());
      startY.set(ty.get());
    },
    onUpdate: (e) => {
      tx.set(Math.min(maxX, Math.max(-maxX, startX.get() + e.translationX)));
      ty.set(Math.min(maxY, Math.max(-maxY, startY.get() + e.translationY)));
    },
    onDeactivate: () => {
      // рядом с центром — мягко возвращается точно в центр
      if (Math.abs(tx.get()) < 40 && Math.abs(ty.get()) < 40) {
        tx.set(withSpring(0, { damping: 18 }));
        ty.set(withSpring(0, { damping: 18 }));
      }
    },
  });

  const miniStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.get() }, { translateY: ty.get() }],
  }));

  // «Назад» на телефоне сворачивает полноэкранное окно
  useEffect(() => {
    if (!p?.full) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setPreviewFull(false);
      return true;
    });
    return () => sub.remove();
  }, [p?.full]);

  if (!p) return null;

  const header = (
    <View style={styles.header}>
      {!p.full ? <GripHorizontal size={16} color="#5C6370" /> : null}
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#98C379' }} />
      <Text style={styles.title}>ПРЕДПРОСМОТР</Text>
      <View style={{ flex: 1 }} />
      <HeaderBtn label="Запустить заново" onPress={() => openPreview(p.code, p.lang, p.owner)}>
        <RotateCcw size={15} color="#ABB2BF" />
      </HeaderBtn>
      <HeaderBtn label={p.full ? 'Свернуть' : 'На весь экран'} onPress={() => setPreviewFull(!p.full)}>
        {p.full ? <Minimize2 size={15} color="#ABB2BF" /> : <Maximize2 size={15} color="#ABB2BF" />}
      </HeaderBtn>
      <HeaderBtn label="Закрыть" onPress={() => closePreview()}>
        <X size={16} color="#ABB2BF" />
      </HeaderBtn>
    </View>
  );

  // при смене размера анимация перезапускается, чтобы холст подстроился под новое окно
  const body = <LivePreview key={`${p.runId}-${p.full}`} code={p.code} lang={p.lang} fill />;

  if (p.full) {
    return (
      <View style={[StyleSheet.absoluteFill, styles.full, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        {header}
        {body}
      </View>
    );
  }

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Animated.View style={[styles.mini, { width: w, height: h, left, top: startTop }, miniStyle]}>
        {/* таскать можно только за шапку — внутри окна касания достаются анимации */}
        <GestureDetector gesture={pan}>{header}</GestureDetector>
        {body}
      </Animated.View>
    </View>
  );
}

function HeaderBtn({ label, onPress, children }: { label: string; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable
      onPress={() => {
        hapticTap();
        onPress();
      }}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={styles.btn}>
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  mini: {
    position: 'absolute',
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#282C34',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    elevation: 14,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  full: {
    backgroundColor: '#21252B',
  },
  header: {
    height: HEADER,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    backgroundColor: '#21252B',
  },
  title: {
    color: '#7F848E',
    fontSize: 11,
    letterSpacing: 0.5,
  },
  btn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
});
