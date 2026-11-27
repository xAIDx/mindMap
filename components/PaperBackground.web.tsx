import { createElement, type ReactNode } from 'react';
import { View, type ViewStyle } from 'react-native';
import { Asset } from 'expo-asset';
import { PAPER } from '../constants/palette';

const GRAIN = Asset.fromModule(require('../assets/paper/grain.png')).uri;
const DOTS = Asset.fromModule(require('../assets/paper/dots.png')).uri;

type Props = { children: ReactNode; dots?: boolean; style?: ViewStyle };

// ПК-версия фона «бумага»: текстура повторяется обычным CSS (на телефоне — через ImageBackground)
export function PaperBackground({ children, dots = false, style }: Props) {
  const layer = createElement('div', {
    'aria-hidden': true,
    style: {
      position: 'absolute',
      inset: 0,
      pointerEvents: 'none',
      backgroundImage: dots ? `url(${DOTS}), url(${GRAIN})` : `url(${GRAIN})`,
      backgroundRepeat: 'repeat',
      // ночью крапинки светлые, а не тёмные
      ...(PAPER.dark ? { filter: 'invert(1)', opacity: 0.35 } : null),
    },
  });
  return (
    <View style={[{ flex: 1, backgroundColor: PAPER.bg }, style]}>
      {layer}
      {children}
    </View>
  );
}
