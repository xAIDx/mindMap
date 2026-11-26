import { Fragment } from 'react';
import Svg, { Path } from 'react-native-svg';
import { markPaths, strokeFor, type Mark } from '../lib/marks';

type Props = { marks: Mark[] | undefined; width: number; height: number };

// Слой с отметками поверх фото. Под каждой линией — тёмная «тень», чтобы её было видно на любом фоне
export function MarksOverlay({ marks, width, height }: Props) {
  if (!marks?.length || width <= 0 || height <= 0) return null;
  const sw = strokeFor(width, height);
  return (
    <Svg
      width={width}
      height={height}
      style={{ position: 'absolute', left: 0, top: 0 }}
      pointerEvents="none">
      {marks.map((m, i) => {
        const { stroke, fill } = markPaths(m, width, height);
        return (
          <Fragment key={i}>
            <Path d={stroke} stroke="rgba(0,0,0,0.35)" strokeWidth={sw + 2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            {fill ? <Path d={fill} fill="rgba(0,0,0,0.35)" stroke="rgba(0,0,0,0.35)" strokeWidth={2} strokeLinejoin="round" /> : null}
            <Path d={stroke} stroke={m.color} strokeWidth={sw} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            {fill ? <Path d={fill} fill={m.color} /> : null}
          </Fragment>
        );
      })}
    </Svg>
  );
}
