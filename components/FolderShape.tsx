import { useState, type ReactNode } from 'react';
import { View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

// Контур папки одной фигурой: слева «ушко» повыше, потом плавная ступенька вниз.
// w, h — размеры; t — высота ступеньки; tw — где начинается ступенька; r — скругление; s — ширина изгиба
export function folderPath(w: number, h: number, t: number, tw: number, r: number, s: number) {
  const R = Math.min(r, (h - t) / 2);
  return [
    `M0 ${r}`,
    `Q0 0 ${r} 0`,
    `H${tw}`,
    `C${tw + s / 2} 0 ${tw + s / 2} ${t} ${tw + s} ${t}`,
    `H${w - R}`,
    `Q${w} ${t} ${w} ${t + R}`,
    `V${h - R}`,
    `Q${w} ${h} ${w - R} ${h}`,
    `H${R}`,
    `Q0 ${h} 0 ${h - R}`,
    'Z',
  ].join(' ');
}

type Props = {
  color: string;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** высота ступеньки */
  tab?: number;
  /** доля ширины, где заканчивается «ушко» (0..1) */
  tabRatio?: number;
  radius?: number;
  shadow?: boolean;
};

export function FolderShape({
  color,
  children,
  style,
  tab = 10,
  tabRatio = 0.5,
  radius = 14,
  shadow = true,
}: Props) {
  const [size, setSize] = useState({ w: 0, h: 0 });

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (Math.abs(width - size.w) > 0.5 || Math.abs(height - size.h) > 0.5) {
      setSize({ w: width, h: height });
    }
  };

  const { w, h } = size;
  const s = 22;
  const tw = Math.max(radius + 4, Math.min(w * tabRatio, w - s - radius - 4));
  const d = w > 0 ? folderPath(w, h, tab, tw, radius, s) : '';

  return (
    <View style={style} onLayout={onLayout}>
      {w > 0 ? (
        <Svg
          width={w}
          height={h + 3}
          style={{ position: 'absolute', left: 0, top: 0 }}
          pointerEvents="none">
          {shadow ? <Path d={d} fill="rgba(68,68,65,0.16)" transform="translate(0, 2)" /> : null}
          <Path d={d} fill={color} />
        </Svg>
      ) : null}
      <View style={{ paddingTop: tab }}>{children}</View>
    </View>
  );
}
