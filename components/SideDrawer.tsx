import { useEffect, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { closeDrawer, setDrawerListener } from '../lib/drawer';
import { PAPER, PAPER_SHADOW } from '../constants/palette';
import { DRAWER_RADIUS, SectionsDrawer } from './SectionsDrawer';

const OPEN = { duration: 260, easing: Easing.out(Easing.cubic) };
const CLOSE = { duration: 200, easing: Easing.in(Easing.cubic) };

// Своя боковая панель: выезжает слева, закрывается тапом по фону, свайпом влево или кнопкой «назад»
export function SideDrawer() {
  const { width } = useWindowDimensions();
  const panelW = Math.min(310, width * 0.82);
  const [mounted, setMounted] = useState(false);
  const progress = useSharedValue(0);

  useEffect(() => {
    setDrawerListener((open) => {
      if (open) {
        setMounted(true);
        progress.set(withTiming(1, OPEN));
      } else {
        progress.set(
          withTiming(0, CLOSE, (finished) => {
            if (finished) scheduleOnRN(setMounted, false);
          })
        );
      }
    });
    return () => setDrawerListener(null);
  }, [progress]);

  useEffect(() => {
    if (!mounted) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeDrawer();
      return true;
    });
    return () => sub.remove();
  }, [mounted]);

  const pan = usePanGesture({
    activeOffsetX: [-12, 12],
    onUpdate: (e) => {
      'worklet';
      progress.set(Math.max(0, Math.min(1, 1 + e.translationX / panelW)));
    },
    onDeactivate: (e) => {
      'worklet';
      if (progress.value < 0.65 || e.velocityX < -600) {
        progress.set(
          withTiming(0, CLOSE, (finished) => {
            if (finished) scheduleOnRN(setMounted, false);
          })
        );
      } else {
        progress.set(withTiming(1, OPEN));
      }
    },
  });

  const backdrop = useAnimatedStyle(() => ({ opacity: progress.value * 0.3 }));
  const panel = useAnimatedStyle(() => ({
    transform: [{ translateX: (progress.value - 1) * (panelW + 24) }],
  }));

  if (!mounted) return null;

  return (
    <Animated.View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#2C2C2A' }, backdrop]}>
        <Pressable style={{ flex: 1 }} onPress={closeDrawer} />
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View
          style={[
            {
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: 0,
              width: panelW,
              borderTopRightRadius: DRAWER_RADIUS,
              borderBottomRightRadius: DRAWER_RADIUS,
              backgroundColor: PAPER.panel,
              ...PAPER_SHADOW,
              elevation: 12,
            },
            panel,
          ]}>
          <SectionsDrawer onClose={closeDrawer} />
        </Animated.View>
      </GestureDetector>
    </Animated.View>
  );
}
