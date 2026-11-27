import { useEffect, useRef, type ReactNode } from 'react';
import { Platform, Pressable, type GestureResponderEvent, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Props = Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  /** насколько «проседает» при нажатии */
  scaleTo?: number;
};

// Кнопка, которая мягко уменьшается при нажатии.
// Стили только обычные (не функцией) — так их не ломает NativeWind.
export function PressableScale({ style, children, scaleTo = 0.97, onPressIn, onPressOut, ...rest }: Props) {
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  // ПК: правая кнопка мыши открывает то же меню, что и долгое нажатие на телефоне
  const ref = useRef<HTMLElement | null>(null);
  const longPress = useRef(rest.onLongPress);
  useEffect(() => {
    longPress.current = rest.onLongPress;
  });
  useEffect(() => {
    const el = ref.current;
    if (Platform.OS !== 'web' || !el?.addEventListener) return;
    const onContext = (e: MouseEvent) => {
      if (!longPress.current) return; // меню нет — пусть будет обычное меню браузера
      e.preventDefault();
      e.stopPropagation();
      longPress.current(e as unknown as GestureResponderEvent);
    };
    el.addEventListener('contextmenu', onContext);
    return () => el.removeEventListener('contextmenu', onContext);
  }, []);

  return (
    <AnimatedPressable
      {...rest}
      ref={ref as never}
      onPressIn={(e) => {
        scale.set(withTiming(scaleTo, { duration: 90 }));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.set(withTiming(1, { duration: 140 }));
        onPressOut?.(e);
      }}
      style={[style, animated]}>
      {children}
    </AnimatedPressable>
  );
}
