import { useCallback, useEffect, useRef } from 'react';
import { Keyboard, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  scrollTo,
  useAnimatedKeyboard,
  useAnimatedRef,
  useAnimatedStyle,
  useScrollOffset,
} from 'react-native-reanimated';
import { scheduleOnUI } from 'react-native-worklets';

// Всё про клавиатуру на экране записи:
// - screenStyle: экран поднимается вместе с клавиатурой;
// - ensureVisible(y): прокрутить так, чтобы строка с курсором не пряталась под клавиатурой;
// - scrollRef / scrollY: сама прокрутка (её же использует перетаскивание блоков).
export function useKeyboardScroll() {
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();

  // Высота клавиатуры прямо из системы (работает с edge-to-edge и анимируется вместе с ней)
  const keyboard = useAnimatedKeyboard();
  const bottomInset = insets.bottom;
  // На Android высота клавиатуры не включает полоску навигации под ней — добавляем её сами
  const screenStyle = useAnimatedStyle(() => ({
    paddingBottom: keyboard.height.value > 0 ? keyboard.height.value + bottomInset : 0,
  }));

  const scrollRef = useAnimatedRef<any>();
  const scrollY = useScrollOffset(scrollRef);

  const kbH = useRef(0); // высота клавиатуры, когда она полностью открыта
  const pendingCaret = useRef<number | null>(null); // курсор, к которому прокрутим, когда клавиатура доедет

  const ensureVisible = useCallback(
    (caretY: number) => {
      pendingCaret.current = caretY;
      if (!kbH.current) return; // клавиатура ещё выезжает — дождёмся её
      const bottom = winH - kbH.current - 16;
      const top = insets.top + 80;
      let delta = 0;
      if (caretY > bottom - 40) delta = caretY - (bottom - 120);
      else if (caretY < top) delta = caretY - top - 40;
      if (!delta) return;
      const y = Math.max(0, scrollY.value + delta);
      scheduleOnUI(() => {
        'worklet';
        scrollTo(scrollRef, 0, y, true);
      });
    },
    [winH, insets.top, scrollY, scrollRef]
  );

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (e) => {
      kbH.current = e.endCoordinates.height + insets.bottom;
      if (pendingCaret.current !== null) ensureVisible(pendingCaret.current);
      pendingCaret.current = null;
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => {
      kbH.current = 0;
      pendingCaret.current = null;
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, [ensureVisible, insets.bottom]);

  return { screenStyle, scrollRef, scrollY, ensureVisible };
}
