import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import {
  GestureDetector,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from 'react-native-gesture-handler';
import Svg, { Circle, G, Image as SvgImage, Path, Rect, Text as SvgText } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getGraph } from '../db/graph';
import { useScreenQuery } from '../db/useLiveQuery';
import { bounds, layoutGraph, type GraphEdge, type GraphNode } from '../lib/graphLayout';
import { hand, PAPER, textOn } from '../constants/palette';
import { hapticTap, playSound } from '../lib/feedback';

const KIND_LABEL = { section: 'Раздел', folder: 'Папка', page: 'Запись', tag: 'Метка' } as const;

// Карта связей: всё содержимое блокнота кружками и линиями.
// Щипок — масштаб, палец — двигать, нажатие — выделить узел и его соседей, двойное — вписать в экран
export default function MapScreen() {
  const graph = useScreenQuery(getGraph, [], null as Awaited<ReturnType<typeof getGraph>> | null, [
    'folders',
    'pages',
    'tags',
    'page_tags',
    'blocks',
  ]);
  const win = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [box, setBox] = useState({ w: win.width, h: win.height - 120 });
  const [selected, setSelected] = useState<string | null>(null);

  const layout = useMemo(() => {
    if (!graph) return null;
    // заметки на доске крупнее кружков — раздвигаем раскладку
    const raw = layoutGraph(graph.nodes, graph.edges);
    const pos = new Map([...raw].map(([id, p]) => [id, { x: p.x * 2, y: p.y * 2 }]));
    return { pos, b: bounds(pos, 90) };
  }, [graph]);

  // чтобы вся карта сразу помещалась на экран
  const fit = layout ? Math.min(box.w / layout.b.width, box.h / layout.b.height, 1.4) : 1;

  const scale = useSharedValue(1);
  const saved = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const sx = useSharedValue(0);
  const sy = useSharedValue(0);
  // новая карта или новый размер экрана — вписываем заново
  useEffect(() => {
    scale.set(fit);
    saved.set(fit);
    tx.set(0);
    ty.set(0);
  }, [fit, scale, saved, tx, ty]);

  const pinch = usePinchGesture({
    onUpdate: (e) => {
      scale.set(Math.max(fit * 0.5, Math.min(4, saved.get() * e.scale)));
    },
    onDeactivate: () => {
      saved.set(scale.get());
    },
  });
  const pan = usePanGesture({
    onBegin: () => {
      sx.set(tx.get());
      sy.set(ty.get());
    },
    onUpdate: (e) => {
      tx.set(sx.get() + e.translationX);
      ty.set(sy.get() + e.translationY);
    },
  });
  const doubleTap = useTapGesture({
    numberOfTaps: 2,
    onActivate: () => {
      scale.set(withTiming(fit));
      saved.set(fit);
      tx.set(withTiming(0));
      ty.set(withTiming(0));
    },
  });
  // одиночное нажатие: какой узел под пальцем (считаем сами — карта сдвинута и увеличена)
  const tap = useTapGesture({
    runOnJS: true,
    onActivate: (e) => {
      if (!layout || !graph) return;
      const s = scale.get();
      const gx = (e.x - box.w / 2 - tx.get()) / s + layout.b.width / 2 + layout.b.minX;
      const gy = (e.y - box.h / 2 - ty.get()) / s + layout.b.height / 2 + layout.b.minY;
      let best: GraphNode | null = null;
      let bestD = Infinity;
      for (const n of graph.nodes) {
        const p = layout.pos.get(n.id)!;
        const { w, h } = noteSize(n);
        const pad = 10 / s;
        if (Math.abs(p.x - gx) > w / 2 + pad || Math.abs(p.y - gy) > h / 2 + pad) continue;
        const d = Math.hypot(p.x - gx, p.y - gy);
        if (d < bestD) {
          best = n;
          bestD = d;
        }
      }
      hapticTap();
      setSelected(best?.id ?? null);
    },
  });
  const gesture = useSimultaneousGestures(pinch, pan, doubleTap, tap);

  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.get() }, { translateY: ty.get() }, { scale: scale.get() }],
  }));

  // соседи выделенного узла — их подсвечиваем, остальное приглушаем
  const near = useMemo(() => {
    if (!selected || !graph) return null;
    const set = new Set([selected]);
    for (const e of graph.edges) {
      if (e.a === selected) set.add(e.b);
      if (e.b === selected) set.add(e.a);
    }
    return set;
  }, [selected, graph]);

  const sel = selected && graph ? graph.nodes.find((n) => n.id === selected) : null;
  const nodeById = useMemo(() => new Map((graph?.nodes ?? []).map((n) => [n.id, n])), [graph]);

  const open = (n: GraphNode) => {
    playSound('flip');
    const id = n.id.slice(1);
    if (n.kind === 'page') router.push({ pathname: '/page/[id]', params: { id } });
    else if (n.kind === 'section') router.push({ pathname: '/section/[id]', params: { id } });
    else if (n.kind === 'folder') router.push({ pathname: '/folder/[id]', params: { id } });
    else router.push({ pathname: '/tag/[name]', params: { name: n.id.slice(2) } });
  };

  if (graph && !graph.nodes.length) {
    return (
      <View style={{ flex: 1, backgroundColor: cork() }}>
        <Text style={{ color: '#3a2a16', textAlign: 'center', marginTop: 80, paddingHorizontal: 32, lineHeight: 21 }}>
          Здесь появится доска с твоими разделами, папками и записями.{'\n'}Создай первый раздел — и на неё прикрепится первая заметка.
        </Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: cork() }}>
      <GestureDetector gesture={gesture}>
        <View
          style={{ flex: 1, overflow: 'hidden' }}
          onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
          {layout && graph ? (
            <Animated.View
              style={[
                {
                  position: 'absolute',
                  width: layout.b.width,
                  height: layout.b.height,
                  left: (box.w - layout.b.width) / 2,
                  top: (box.h - layout.b.height) / 2,
                },
                style,
              ]}>
              <Svg
                width={layout.b.width}
                height={layout.b.height}
                viewBox={`${layout.b.minX} ${layout.b.minY} ${layout.b.width} ${layout.b.height}`}>
                <CorkSpeckles b={layout.b} />
                {graph.edges.map((e, i) => (
                  <EdgeLine
                    key={i}
                    e={e}
                    nodes={nodeById}
                    layout={layout.pos}
                    dim={!!near && !(near.has(e.a) && near.has(e.b))}
                  />
                ))}
                {graph.nodes.map((n) => (
                  <Node
                    key={n.id}
                    n={n}
                    p={layout.pos.get(n.id)!}
                    selected={n.id === selected}
                    dim={!!near && !near.has(n.id)}
                  />
                ))}
              </Svg>
            </Animated.View>
          ) : (
            <Text style={{ color: '#3a2a16', textAlign: 'center', marginTop: 80 }}>Раскладываю заметки…</Text>
          )}
        </View>
      </GestureDetector>

      {/* выбранный узел: что это и кнопка «Открыть» */}
      <View
        style={{
          position: 'absolute',
          left: 16,
          right: 16,
          bottom: insets.bottom + 16,
          padding: 12,
          borderRadius: 16,
          backgroundColor: PAPER.card,
          borderWidth: 1,
          borderColor: PAPER.line,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
        }}>
        {sel ? (
          <>
            <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: sel.color }} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: PAPER.ink, fontSize: 16, fontWeight: '600' }} numberOfLines={1}>
                {sel.label}
              </Text>
              <Text style={{ color: PAPER.inkSoft, fontSize: 12 }}>
                {KIND_LABEL[sel.kind]} · связей: {(near?.size ?? 1) - 1}
              </Text>
            </View>
            <Pressable
              onPress={() => open(sel)}
              accessibilityRole="button"
              style={{ backgroundColor: PAPER.ink, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8 }}>
              <Text style={{ color: PAPER.bg }}>Открыть →</Text>
            </Pressable>
          </>
        ) : (
          <Text style={{ color: PAPER.inkSoft, fontSize: 13, flex: 1, textAlign: 'center' }}>
            Нажми на заметку · щипок — масштаб · двойное нажатие — вписать
          </Text>
        )}
      </View>
    </View>
  );
}

// цвет пробковой доски (ночью темнее)
const cork = () => (PAPER.dark ? '#4A3A28' : '#C9A877');

// размер заметки на доске по типу узла
function noteSize(n: GraphNode) {
  if (n.kind === 'section') return { w: 124, h: 60 };
  if (n.kind === 'folder') return { w: 100, h: 50 };
  if (n.kind === 'tag') return { w: 66, h: 26 };
  return n.image ? { w: 88, h: 104 } : { w: 92, h: 56 };
}

// одинаковый «случайный» наклон для каждой заметки
function tilt(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return ((Math.abs(h) % 9) - 4) * 0.9;
}

// точка, где на заметке кнопка: нить привязана к ней
function pinAt(n: GraphNode, p: { x: number; y: number }) {
  return { x: p.x, y: p.y - noteSize(n).h / 2 + 7 };
}

// крапинки пробки — одинаковые при каждом открытии
function makeSpeckles(b: { minX: number; minY: number; width: number; height: number }) {
  const count = Math.min(500, Math.round((b.width * b.height) / 3500));
  let seed = 11;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  return Array.from({ length: count }, () => ({
    cx: b.minX + rnd() * b.width,
    cy: b.minY + rnd() * b.height,
    r: 0.8 + rnd() * 1.6,
    light: rnd() > 0.5,
    op: 0.08 + rnd() * 0.08,
  }));
}

// рисуются один раз под всеми заметками
function CorkSpeckles({ b }: { b: { minX: number; minY: number; width: number; height: number } }) {
  const dots = useMemo(() => makeSpeckles(b), [b]);
  return (
    <G>
      {dots.map((d, i) => (
        <Circle key={i} cx={d.cx} cy={d.cy} r={d.r} fill={d.light ? '#fff' : '#000'} fillOpacity={d.op} />
      ))}
    </G>
  );
}

function EdgeLine({
  e,
  nodes,
  layout,
  dim,
}: {
  e: GraphEdge;
  nodes: Map<string, GraphNode>;
  layout: Map<string, { x: number; y: number }>;
  dim: boolean;
}) {
  const na = nodes.get(e.a);
  const nb = nodes.get(e.b);
  const pa = layout.get(e.a);
  const pb = layout.get(e.b);
  if (!na || !nb || !pa || !pb) return null;
  // нить натянута между кнопками и чуть провисает
  const a = pinAt(na, pa);
  const b = pinAt(nb, pb);
  const sag = Math.min(30, Math.hypot(b.x - a.x, b.y - a.y) * 0.08);
  const d = `M${a.x} ${a.y} Q${(a.x + b.x) / 2} ${(a.y + b.y) / 2 + sag} ${b.x} ${b.y}`;
  const color = e.kind === 'link' ? '#2F6FB5' : '#B3261E';
  return (
    <Path
      d={d}
      fill="none"
      stroke={color}
      strokeWidth={e.kind === 'tag' ? 1.2 : 2}
      strokeDasharray={e.kind === 'tag' ? '5 4' : undefined}
      strokeOpacity={dim ? 0.12 : e.kind === 'tag' ? 0.6 : 0.9}
      strokeLinecap="round"
    />
  );
}

// подпись в две строки (в SVG текст сам не переносится)
function twoLines(text: string, max: number) {
  if (text.length <= max) return [text];
  const cut = text.lastIndexOf(' ', max);
  const i = cut > max / 2 ? cut : max;
  const rest = text.slice(i).trim();
  return [text.slice(0, i).trim(), rest.length > max ? rest.slice(0, max - 1) + '…' : rest];
}

function Node({ n, p, selected, dim }: { n: GraphNode; p: { x: number; y: number }; selected: boolean; dim: boolean }) {
  const { w, h } = noteSize(n);
  const x = p.x - w / 2;
  const y = p.y - h / 2;
  const font = hand(16).fontFamily;
  const pin = pinAt(n, p);

  let body;
  if (n.kind === 'section' || n.kind === 'folder') {
    // раздел — белый лист с цветной полоской, папка — цветной листок
    const isSection = n.kind === 'section';
    body = (
      <>
        <Rect x={x} y={y} width={w} height={h} fill={isSection ? '#FBF8F1' : n.color} />
        {isSection ? <Rect x={x} y={y + h - 10} width={w} height={10} fill={n.color} /> : null}
        <SvgText
          x={p.x}
          y={p.y + (isSection ? 4 : 6)}
          fontSize={isSection ? 22 : 18}
          fontFamily={font}
          fill={isSection ? '#2C2C2A' : textOn(n.color)}
          textAnchor="middle">
          {n.label.length > 14 ? n.label.slice(0, 13) + '…' : n.label}
        </SvgText>
      </>
    );
  } else if (n.kind === 'tag') {
    // бумажная бирка с дырочкой
    body = (
      <>
        <Path
          d={`M${x + 10} ${y} H${x + w} V${y + h} H${x + 10} L${x} ${y + h / 2} Z`}
          fill="#F1E3C4"
          stroke="#B89B66"
          strokeWidth={0.8}
        />
        <Circle cx={x + 10} cy={y + h / 2} r={2.5} fill={cork()} />
        <SvgText x={x + w / 2 + 5} y={y + h / 2 + 4} fontSize={11} fill="#5C4520" textAnchor="middle">
          {n.label.length > 9 ? n.label.slice(0, 8) + '…' : n.label}
        </SvgText>
      </>
    );
  } else if (n.image) {
    // полароид: фото + подпись от руки
    const lines = twoLines(n.label, 12);
    body = (
      <>
        <Rect x={x} y={y} width={w} height={h} fill="#FBF8F1" />
        <SvgImage
          x={x + 6}
          y={y + 6}
          width={w - 12}
          height={h - 40}
          href={{ uri: n.image }}
          preserveAspectRatio="xMidYMid slice"
        />
        {lines.map((l, i) => (
          <SvgText key={i} x={p.x} y={y + h - 22 + i * 14} fontSize={14} fontFamily={font} fill="#2C2C2A" textAnchor="middle">
            {l}
          </SvgText>
        ))}
      </>
    );
  } else {
    // обычная запись — листок с полоской цвета папки
    const lines = twoLines(n.label, 13);
    body = (
      <>
        <Rect x={x} y={y} width={w} height={h} fill="#FBF8F1" />
        <Rect x={x} y={y} width={4} height={h} fill={n.color} />
        {lines.map((l, i) => (
          <SvgText
            key={i}
            x={p.x + 2}
            y={p.y + (lines.length === 1 ? 6 : 1 + i * 14)}
            fontSize={12}
            fill="#2C2C2A"
            textAnchor="middle">
            {l}
          </SvgText>
        ))}
      </>
    );
  }

  return (
    <G opacity={dim ? 0.3 : 1}>
      <G rotation={tilt(n.id)} originX={p.x} originY={p.y}>
        {/* тень под заметкой */}
        <Rect x={x + 2} y={y + 3} width={w} height={h} fill="#000" fillOpacity={0.18} />
        {selected ? (
          <Rect x={x - 5} y={y - 5} width={w + 10} height={h + 10} fill="none" stroke="#FAC775" strokeWidth={4} />
        ) : null}
        {body}
      </G>
      {/* красная кнопка */}
      <Circle cx={pin.x + 1} cy={pin.y + 2} r={6} fill="#000" fillOpacity={0.25} />
      <Circle cx={pin.x} cy={pin.y} r={6} fill="#C0302B" />
      <Circle cx={pin.x - 2} cy={pin.y - 2} r={2} fill="#F09595" />
    </G>
  );
}
