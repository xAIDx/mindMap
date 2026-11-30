import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import {
  Clapperboard,
  Code,
  Heading1,
  Image as ImageIcon,
  Link,
  ListChecks,
  Plus,
  StickyNote,
  Table2,
  type LucideIcon,
} from 'lucide-react-native';
import { hand, PAPER, PAPER_SHADOW } from '../constants/palette';
import { hapticTap } from '../lib/feedback';
import { PressableScale } from './PressableScale';

export type AddKind = 'text' | 'heading' | 'sticker' | 'checklist' | 'link' | 'image' | 'video' | 'code' | 'table';

const ITEMS: { kind: AddKind; label: string; Icon: LucideIcon; bg: string; fg: string }[] = [
  { kind: 'heading', label: 'Заголовок', Icon: Heading1, bg: '#E6E3D9', fg: '#2C2C2A' },
  { kind: 'sticker', label: 'Стикер', Icon: StickyNote, bg: '#FAEEDA', fg: '#854F0B' },
  { kind: 'checklist', label: 'Список', Icon: ListChecks, bg: '#E1F5EE', fg: '#0F6E56' },
  { kind: 'table', label: 'Таблица', Icon: Table2, bg: '#F1EFE8', fg: '#5F5E5A' },
  { kind: 'link', label: 'Ссылка', Icon: Link, bg: '#E6F1FB', fg: '#185FA5' },
  { kind: 'image', label: 'Фото', Icon: ImageIcon, bg: '#FAECE7', fg: '#993C1D' },
  { kind: 'video', label: 'Видео', Icon: Clapperboard, bg: '#FBEAF0', fg: '#993556' },
  { kind: 'code', label: 'Код', Icon: Code, bg: '#EEEDFE', fg: '#534AB7' },
];

const T = { duration: 150, easing: Easing.out(Easing.quad) };

type Props = { bottom: number; disabled?: boolean; onPick: (kind: AddKind) => void };

// Круглая кнопка «+» и меню блоков, которое плавно появляется над ней
export function AddBlockMenu({ bottom, disabled, onPick }: Props) {
  const [open, setOpen] = useState(false);
  const progress = useSharedValue(0);

  useEffect(() => {
    if (open) progress.set(withTiming(1, T));
  }, [open, progress]);

  const close = (then?: () => void) => {
    progress.set(
      withTiming(0, { duration: 110 }, (finished) => {
        if (!finished) return;
        scheduleOnRN(setOpen, false);
        if (then) scheduleOnRN(then);
      })
    );
  };

  const sheet = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * 10 }, { scale: 0.94 + 0.06 * progress.value }],
  }));
  const backdrop = useAnimatedStyle(() => ({ opacity: progress.value }));
  const plus = useAnimatedStyle(() => ({ transform: [{ rotate: `${progress.value * 45}deg` }] }));

  return (
    <>
      {open ? (
        <>
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: PAPER.veil }, backdrop]}>
            <Pressable style={{ flex: 1 }} onPress={() => close()} />
          </Animated.View>
          <Animated.View
            style={[
              {
                position: 'absolute',
                right: 16,
                left: 16,
                bottom: bottom + 72,
                padding: 14,
                borderRadius: 22,
                backgroundColor: PAPER.bg,
                borderWidth: 1,
                borderColor: PAPER.line,
                transformOrigin: 'bottom right',
                ...PAPER_SHADOW,
                elevation: 8,
              },
              sheet,
            ]}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 }}>
              {ITEMS.map(({ kind, label, Icon, bg, fg }) => (
                <PressableScale
                  key={kind}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  scaleTo={0.9}
                  onPress={() => {
                    hapticTap();
                    close(() => onPick(kind));
                  }}
                  style={{ width: '25%', alignItems: 'center' }}>
                  <View
                    style={{
                      width: 52,
                      height: 52,
                      borderRadius: 16,
                      backgroundColor: bg,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Icon size={24} color={fg} strokeWidth={2} />
                  </View>
                  <Text style={{ color: PAPER.ink, marginTop: 2, ...hand(18, true) }} numberOfLines={1}>
                    {label}
                  </Text>
                </PressableScale>
              ))}
            </View>
          </Animated.View>
        </>
      ) : null}

      <PressableScale
        accessibilityRole="button"
        accessibilityLabel="Добавить в запись"
        disabled={disabled}
        scaleTo={0.9}
        onPress={() => {
          hapticTap();
          if (open) close();
          else setOpen(true);
        }}
        style={{
          position: 'absolute',
          right: 20,
          bottom,
          width: 58,
          height: 58,
          borderRadius: 29,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: PAPER.ink,
          ...PAPER_SHADOW,
          elevation: 6,
        }}>
        <Animated.View style={plus}>
          <Plus size={28} color={PAPER.bg} strokeWidth={2.4} />
        </Animated.View>
      </PressableScale>
    </>
  );
}
