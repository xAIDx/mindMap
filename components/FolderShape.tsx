import { useId, useState, type ReactNode } from 'react';
import { View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, ClipPath, Defs, G, Line, Path } from 'react-native-svg';
import type { CoverPattern } from '../lib/cover';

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
  /** узор-обложка поверх цвета папки */
  pattern?: CoverPattern | null;
  /** цвет линий узора (обычно цвет текста на папке) */
  patternColor?: string;
};

// Линии узора на всю папку; лишнее обрезается по контуру папки
function patternShapes(kind: CoverPattern, w: number, h: number, top: number, color: string) {
  const out: ReactNode[] = [];
  const step = 12;
  if (kind === 'grid' || kind === 'lines') {
    for (let y = top + step; y < h; y += step) {
      out.push(<Line key={`h${y}`} x1={0} y1={y} x2={w} y2={y} stroke={color} strokeWidth={1} strokeOpacity={0.16} />);
    }
    if (kind === 'grid') {
      for (let x = step; x < w; x += step) {
        out.push(<Line key={`v${x}`} x1={x} y1={0} x2={x} y2={h} stroke={color} strokeWidth={1} strokeOpacity={0.16} />);
      }
    } else {
      // поле тетради — одна вертикальная линия слева
      out.push(<Line key="margin" x1={16} y1={0} x2={16} y2={h} stroke="#D85A30" strokeWidth={1} strokeOpacity={0.45} />);
    }
  } else if (kind === 'dots') {
    for (let y = top + step / 2; y < h; y += step) {
      for (let x = step / 2; x < w; x += step) {
        out.push(<Circle key={`${x}-${y}`} cx={x} cy={y} r={1.3} fill={color} fillOpacity={0.22} />);
      }
    }
  } else {
    for (let x = -h; x < w; x += 14) {
      out.push(<Line key={`s${x}`} x1={x} y1={h} x2={x + h} y2={0} stroke={color} strokeWidth={5} strokeOpacity={0.1} />);
    }
  }
  return out;
}

export function FolderShape({
  color,
  children,
  style,
  tab = 10,
  tabRatio = 0.5,
  radius = 14,
  shadow = true,
  pattern = null,
  patternColor = '#2C2C2A',
}: Props) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  // id для обрезки узора по контуру — свой у каждой папки
  const clipId = 'fc' + useId().replace(/[^a-zA-Z0-9]/g, '');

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
          {pattern ? (
            <>
              <Defs>
                <ClipPath id={clipId}>
                  <Path d={d} />
                </ClipPath>
              </Defs>
              <G clipPath={`url(#${clipId})`}>{patternShapes(pattern, w, h, tab, patternColor)}</G>
            </>
          ) : null}
        </Svg>
      ) : null}
      <View style={{ paddingTop: tab }}>{children}</View>
    </View>
  );
}
