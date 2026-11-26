import type { ReactNode } from 'react';
import { ImageBackground, View, type ViewStyle } from 'react-native';
import { PAPER } from '../constants/palette';

const GRAIN = require('../assets/paper/grain.png');
const DOTS = require('../assets/paper/dots.png');

type Props = { children: ReactNode; dots?: boolean; style?: ViewStyle };

// Фон «бумага»: кремовый цвет + зерно, по желанию точечная сетка как в дневнике
export function PaperBackground({ children, dots = false, style }: Props) {
  // текстуры — тёмные крапинки; на ночной бумаге красим их в светлый, иначе их не видно
  const texture = PAPER.dark ? { tintColor: PAPER.ink, opacity: 0.35 } : undefined;
  return (
    <View style={[{ flex: 1, backgroundColor: PAPER.bg }, style]}>
      <ImageBackground source={GRAIN} resizeMode="repeat" style={{ flex: 1 }} imageStyle={texture}>
        {dots ? (
          <ImageBackground source={DOTS} resizeMode="repeat" style={{ flex: 1 }} imageStyle={texture}>
            {children}
          </ImageBackground>
        ) : (
          children
        )}
      </ImageBackground>
    </View>
  );
}
