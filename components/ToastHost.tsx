import { useEffect, useRef, useState } from 'react';
import { Pressable, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { setToastListener, type ToastRequest } from '../lib/toast';
import { hapticTap } from '../lib/feedback';
import { PAPER } from '../constants/palette';

const SHOW_MS = 4500;

// Плашка снизу: «Запись в корзине · Вернуть»
export function ToastHost() {
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<ToastRequest | null>(null);
  const current = useRef<ToastRequest | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const progress = useSharedValue(0);

  useEffect(() => {
    const finish = (t: ToastRequest | null, acted: boolean) => {
      if (t && !acted) t.onExpire?.();
    };

    setToastListener((t) => {
      // новое сообщение вытесняет старое — старое считается «истёкшим»
      if (timer.current) clearTimeout(timer.current);
      finish(current.current, false);
      current.current = t;
      setToast(t);
      progress.set(withTiming(1, { duration: 180, easing: Easing.out(Easing.quad) }));
      timer.current = setTimeout(() => {
        const was = current.current;
        current.current = null;
        progress.set(
          withTiming(0, { duration: 160 }, (done) => {
            if (done) scheduleOnRN(setToast, null);
          })
        );
        finish(was, false);
      }, SHOW_MS);
    });
    return () => setToastListener(null);
  }, [progress]);

  const act = () => {
    const t = current.current;
    if (!t) return;
    hapticTap();
    if (timer.current) clearTimeout(timer.current);
    current.current = null;
    progress.set(
      withTiming(0, { duration: 140 }, (done) => {
        if (done) scheduleOnRN(setToast, null);
      })
    );
    t.onAction?.();
  };

  const style = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * 20 }],
  }));

  if (!toast) return null;

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        {
          position: 'absolute',
          left: 16,
          right: 16,
          bottom: insets.bottom + 92,
          borderRadius: 16,
          backgroundColor: PAPER.toast,
          paddingLeft: 16,
          paddingRight: toast.actionLabel ? 6 : 16,
          paddingVertical: toast.actionLabel ? 6 : 14,
          flexDirection: 'row',
          alignItems: 'center',
          elevation: 10,
        },
        style,
      ]}>
      <Text style={{ flex: 1, color: PAPER.toastInk, fontSize: 15 }} numberOfLines={2}>
        {toast.message}
      </Text>
      {toast.actionLabel ? (
        <Pressable onPress={act} hitSlop={8} style={{ paddingHorizontal: 14, paddingVertical: 10 }}>
          <Text style={{ color: PAPER.toastAction, fontSize: 15, fontWeight: '600' }}>{toast.actionLabel}</Text>
        </Pressable>
      ) : null}
    </Animated.View>
  );
}
