import { useEffect } from 'react';
import { Modal, Pressable, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { FOLDER_COLORS, PAPER, PAPER_SHADOW } from '../constants/palette';

export type Anchor = { x: number; y: number; w: number; h: number };

type Props = {
  anchor: Anchor | null;
  value: string;
  onPick: (color: string) => void;
  onClose: () => void;
};

// Палитра, которая «выпадает» прямо из кружка: растёт из его угла
export function ColorPopover({ anchor, value, onPick, onClose }: Props) {
  return (
    <Modal visible={anchor !== null} transparent statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      {anchor ? <PopoverBody anchor={anchor} value={value} onPick={onPick} onClose={onClose} /> : null}
    </Modal>
  );
}

function PopoverBody({ anchor, value, onPick, onClose }: Props & { anchor: Anchor }) {
  const { width: screenW, height: screenH } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.set(withTiming(1, { duration: 140, easing: Easing.out(Easing.quad) }));
  }, [progress]);

  const close = (then?: () => void) => {
    progress.set(
      withTiming(0, { duration: 100 }, (finished) => {
        if (finished) {
          scheduleOnRN(onClose);
          if (then) scheduleOnRN(then);
        }
      })
    );
  };

  const style = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ scale: 0.92 + 0.08 * progress.value }],
  }));

  const right = Math.max(8, screenW - (anchor.x + anchor.w) - 4);
  // высота палитры: 3 ряда по 40 + отступы
  const rows = Math.ceil(FOLDER_COLORS.length / 4);
  const popH = rows * 40 + (rows - 1) * 8 + 24 + 2;
  // если снизу не помещается — открываем вверх от кружка
  const fitsBelow = anchor.y + anchor.h + 6 + popH < screenH - insets.bottom - 12;
  const top = fitsBelow ? anchor.y + anchor.h + 6 : Math.max(insets.top + 8, anchor.y - popH - 6);

  return (
    <Pressable style={{ flex: 1 }} onPress={() => close()}>
      <Animated.View
        style={[
          {
            position: 'absolute',
            top,
            right,
            width: 4 * 40 + 3 * 8 + 24,
            padding: 12,
            borderRadius: 18,
            backgroundColor: PAPER.bg,
            borderWidth: 1,
            borderColor: PAPER.line,
            transformOrigin: fitsBelow ? 'top right' : 'bottom right',
            ...PAPER_SHADOW,
            elevation: 8,
          },
          style,
        ]}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {FOLDER_COLORS.map((c) => (
            <Pressable
              key={c.bg}
              onPress={() => close(() => onPick(c.bg))}
              hitSlop={4}
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                backgroundColor: c.bg,
                borderWidth: value === c.bg ? 3 : 1,
                borderColor: value === c.bg ? PAPER.ink : PAPER.line,
              }}
            />
          ))}
        </View>
      </Animated.View>
    </Pressable>
  );
}
