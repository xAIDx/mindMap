import { useMemo, useRef, type ReactNode } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import { hand, PAPER } from '../../constants/palette';
import { parseRich, type Inline, type RichLine } from '../../lib/richText';

type Props = {
  text: string;
  baseStyle: object;
  /** нажали на текст: позиция курсора в исходном тексте и где по высоте нажали */
  onTap: (pos: number, y: number) => void;
  /** нажали на [[ссылку]] */
  onLink?: (title: string) => void;
  /** ПК: строка с курсором — вместо неё рисуем поле ввода (редактирование «как в Obsidian») */
  active?: number | null;
  renderActive?: (index: number) => ReactNode;
};

type TextLayoutLine = { x: number; y: number; width: number; height: number; text: string };

// сдвиг строк внутри пункта: ширина кружка с номером + промежуток
const ITEM_INDENT = 36;

// Красивый показ текста записи (только чтение). По нажатию — курсор туда, куда нажали
export function RichText({ text, baseStyle, onTap, onLink, active, renderActive }: Props) {
  const lines = useMemo(() => parseRich(text), [text]);
  return (
    <View style={{ paddingVertical: 4 }}>
      {lines.map((line, i) =>
        i === active && renderActive ? (
          // строка с курсором: поле ввода с тем же отступом, что и у оформленной строки
          <View
            key={i}
            style={{
              marginLeft: 'indent' in line && line.indent ? ITEM_INDENT : 0,
              marginTop: (line.kind === 'numbered' || line.kind === 'heading') && i > 0 ? 12 : 0,
            }}>
            {renderActive(i)}
          </View>
        ) : (
          <RichRow key={i} line={line} first={i === 0} baseStyle={baseStyle} onTap={onTap} onLink={onLink} />
        )
      )}
    </View>
  );
}

function RichRow({
  line,
  first,
  baseStyle,
  onTap,
  onLink,
}: {
  line: RichLine;
  first: boolean;
  baseStyle: object;
  onTap: Props['onTap'];
  onLink?: Props['onLink'];
}) {
  // раскладка строк этого кусочка — чтобы понять, на какую букву нажали
  const layout = useRef<TextLayoutLine[]>([]);
  // для каждой нарисованной буквы — её место в исходном тексте
  // (у кода и сроков по бокам добавлены пробелы-отступы, их тоже учитываем)
  const map = useMemo(() => {
    const m: number[] = [];
    if (line.kind !== 'blank') {
      for (const seg of line.inl) {
        const padded = seg.kind === 'code' || seg.kind === 'meta';
        if (padded) m.push(seg.src);
        for (let k = 0; k < seg.text.length; k++) m.push(seg.src + k);
        if (padded) m.push(seg.src + seg.text.length);
      }
    }
    m.push(line.end);
    return m;
  }, [line]);
  const rowY = useRef(0);
  const bodyRef = useRef<HTMLElement | null>(null);

  // ПК: браузер сам знает, какая буква под мышью (caretRangeFromPoint) — это точнее, чем считать по строкам
  const webPos = (ev: { clientX?: number; clientY?: number; pageX?: number; pageY?: number }) => {
    const el = bodyRef.current;
    const x = ev.clientX ?? ev.pageX;
    const y = ev.clientY ?? ev.pageY;
    if (!el || x == null || y == null || !document.caretRangeFromPoint) return null;
    const r = document.caretRangeFromPoint(x, y);
    if (!r || !el.contains(r.startContainer)) return null;
    // номер буквы среди всего нарисованного текста строки
    let n = 0;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      if (t === r.startContainer) return n + r.startOffset;
      n += t.textContent?.length ?? 0;
    }
    return null;
  };

  // нажали на сам текст — ищем букву; нажали рядом (на кружок, на поле) — в конец строки
  const tapText = (x: number, y: number, native?: object) => {
    const fromWeb = Platform.OS === 'web' && native ? webPos(native) : null;
    const pos = fromWeb ?? offsetIn(layout.current, x, y, map.length - 1);
    onTap(map[Math.min(pos, map.length - 1)] ?? line.end, rowY.current + y);
  };
  const tapRow = () => onTap(line.end, rowY.current);

  const body =
    line.kind === 'blank' ? null : (
      <Text
        ref={bodyRef as never}
        onTextLayout={(e) => {
          layout.current = e.nativeEvent.lines;
        }}
        onPress={(e) => tapText(e.nativeEvent.locationX, e.nativeEvent.locationY, e.nativeEvent)}
        style={[
          baseStyle,
          { paddingVertical: 0, flex: 1 },
          // ПК: над текстом курсор-«палочка», как в редакторе, а не «рука»
          Platform.OS === 'web' && ({ cursor: 'text' } as object),
          line.kind === 'numbered' && { fontWeight: '700' },
          // # заголовок — рукописный, крупный
          line.kind === 'heading' && {
            ...hand(line.level === 1 ? 30 : line.level === 2 ? 25 : 21),
            color: PAPER.ink,
            paddingVertical: 0,
          },
          line.kind === 'quote' && { fontStyle: 'italic', color: PAPER.inkSoft },
        ]}>
        {line.inl.map((seg, k) => (
          <Seg key={k} seg={seg} onLink={onLink} />
        ))}
      </Text>
    );

  const indent = 'indent' in line && line.indent ? ITEM_INDENT : 0;

  return (
    <Pressable
      onPress={tapRow}
      onLayout={(e) => {
        rowY.current = e.nativeEvent.layout.y;
      }}
      style={[
        {
          marginLeft: indent,
          marginTop: (line.kind === 'numbered' || line.kind === 'heading') && !first ? 12 : 0,
        },
        Platform.OS === 'web' && ({ cursor: 'text' } as object),
      ]}>
      {line.kind === 'blank' ? (
        <View style={{ height: 10 }} />
      ) : line.kind === 'numbered' ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
          <View
            style={{
              width: 28,
              height: 28,
              marginTop: -1,
              borderRadius: 14,
              borderWidth: 1.5,
              borderColor: PAPER.ink,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            {/* у рукописного шрифта высокие хвостики — даём строке запас, чтобы цифру не срезало */}
            <Text
              style={{
                color: PAPER.ink,
                fontFamily: hand(18).fontFamily,
                fontSize: 16,
                lineHeight: 26,
                height: 26,
                textAlign: 'center',
                textAlignVertical: 'center',
                includeFontPadding: false,
                paddingHorizontal: 3,
              }}>
              {line.num}
            </Text>
          </View>
          {body}
        </View>
      ) : line.kind === 'bullet' ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
          <Text style={[baseStyle, { paddingVertical: 0, width: 18, color: PAPER.inkSoft }]}>•</Text>
          {body}
        </View>
      ) : line.kind === 'quote' ? (
        // > цитата — серая полоска слева
        <View
          style={{
            flexDirection: 'row',
            borderLeftWidth: 3,
            borderLeftColor: PAPER.line,
            paddingLeft: 12,
            marginVertical: 2,
          }}>
          {body}
        </View>
      ) : line.kind === 'para' && line.callout ? (
        // «Практика: …» — заметка на полях
        <View
          style={{
            flexDirection: 'row',
            backgroundColor: 'rgba(239,159,39,0.14)',
            borderLeftWidth: 3,
            borderLeftColor: '#EF9F27',
            borderRadius: 8,
            paddingHorizontal: 10,
            paddingVertical: 6,
            marginVertical: 4,
          }}>
          {body}
        </View>
      ) : (
        <View style={{ flexDirection: 'row' }}>{body}</View>
      )}
    </Pressable>
  );
}

function Seg({ seg, onLink }: { seg: Inline; onLink?: (title: string) => void }) {
  if (seg.kind === 'bold') return <Text style={{ fontWeight: '700' }}>{seg.text}</Text>;
  if (seg.kind === 'italic') return <Text style={{ fontStyle: 'italic' }}>{seg.text}</Text>;
  if (seg.kind === 'strike') {
    return <Text style={{ textDecorationLine: 'line-through', color: PAPER.inkSoft }}>{seg.text}</Text>;
  }
  if (seg.kind === 'link') {
    // [[Название]] — синяя подчёркнутая ссылка; квадратные скобки не показываем
    return (
      <Text
        onPress={() => onLink?.(seg.text.trim())}
        style={{ color: '#378ADD', textDecorationLine: 'underline', fontWeight: '600' }}>
        {seg.text}
      </Text>
    );
  }
  if (seg.kind === 'code') {
    return (
      <Text style={{ fontFamily: 'monospace', fontSize: 14.5, backgroundColor: PAPER.panel, color: PAPER.ink }}>
        {` ${seg.text} `}
      </Text>
    );
  }
  if (seg.kind === 'label') return <Text style={{ fontWeight: '700' }}>{seg.text}</Text>;
  if (seg.kind === 'meta') {
    return (
      <Text style={{ fontWeight: '400', fontSize: 13, color: PAPER.inkSoft, backgroundColor: PAPER.panel }}>
        {` ${seg.text} `}
      </Text>
    );
  }
  return <Text>{seg.text}</Text>;
}

// на какую букву внутри строки нажали (по раскладке строк)
function offsetIn(lines: TextLayoutLine[], x: number, y: number, fallback: number) {
  if (!lines.length) return fallback;
  let idx = 0;
  for (let i = 0; i < lines.length; i++) {
    const L = lines[i];
    if (y < L.y + L.height || i === lines.length - 1) {
      const len = L.text.replace(/\n$/, '').length;
      const frac = L.width > 0 ? Math.min(1, Math.max(0, (x - L.x) / L.width)) : 1;
      return Math.min(fallback, idx + Math.round(frac * len));
    }
    idx += L.text.length;
  }
  return fallback;
}
