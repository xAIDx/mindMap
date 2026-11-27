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
import Svg, { Circle, G, Line, Text as SvgText } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getGraph } from '../db/graph';
import { useScreenQuery } from '../db/useLiveQuery';
import { bounds, layoutGraph, NODE_RADIUS, type GraphEdge, type GraphNode } from '../lib/graphLayout';
import { hand, PAPER, textOn } from '../constants/palette';
import { hapticTap, playSound } from '../lib/feedback';
import { PaperBackground } from '../components/PaperBackground';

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
    const pos = layoutGraph(graph.nodes, graph.edges);
    return { pos, b: bounds(pos) };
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
        const d = Math.hypot(p.x - gx, p.y - gy);
        if (d < NODE_RADIUS[n.kind] + 16 / s && d < bestD) {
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
      <PaperBackground>
        <Text style={{ color: PAPER.inkSoft, textAlign: 'center', marginTop: 80, paddingHorizontal: 32, lineHeight: 21 }}>
          Здесь появится карта твоих разделов, папок и записей.{'\n'}Создай первый раздел — и она начнёт расти.
        </Text>
      </PaperBackground>
    );
  }

  return (
    <PaperBackground dots>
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
                {graph.edges.map((e, i) => (
                  <EdgeLine key={i} e={e} layout={layout.pos} dim={!!near && !(near.has(e.a) && near.has(e.b))} />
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
            <Text style={{ color: PAPER.inkSoft, textAlign: 'center', marginTop: 80 }}>Рисую карту…</Text>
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
            Нажми на кружок · щипок — масштаб · двойное нажатие — вписать
          </Text>
        )}
      </View>
    </PaperBackground>
  );
}

function EdgeLine({ e, layout, dim }: { e: GraphEdge; layout: Map<string, { x: number; y: number }>; dim: boolean }) {
  const a = layout.get(e.a);
  const b = layout.get(e.b);
  if (!a || !b) return null;
  const color = e.kind === 'link' ? '#378ADD' : PAPER.line;
  return (
    <Line
      x1={a.x}
      y1={a.y}
      x2={b.x}
      y2={b.y}
      stroke={color}
      strokeWidth={e.kind === 'link' ? 2 : e.kind === 'tree' ? 1.5 : 1}
      strokeDasharray={e.kind === 'tag' ? '3 4' : undefined}
      strokeOpacity={dim ? 0.15 : 0.9}
    />
  );
}

function Node({ n, p, selected, dim }: { n: GraphNode; p: { x: number; y: number }; selected: boolean; dim: boolean }) {
  const r = NODE_RADIUS[n.kind];
  const big = n.kind === 'section' || n.kind === 'folder';
  const label = n.label.length > 20 ? n.label.slice(0, 19) + '…' : n.label;
  const font = hand(16).fontFamily;
  return (
    <G opacity={dim ? 0.25 : 1}>
      {selected ? <Circle cx={p.x} cy={p.y} r={r + 6} fill="none" stroke={PAPER.ink} strokeWidth={2} /> : null}
      <Circle
        cx={p.x}
        cy={p.y}
        r={r}
        fill={big ? n.color : n.kind === 'tag' ? PAPER.panel : PAPER.card}
        stroke={big ? 'rgba(0,0,0,0.15)' : n.kind === 'tag' ? PAPER.line : n.color}
        strokeWidth={big ? 1 : 2.5}
      />
      {n.kind === 'section' ? (
        // у раздела первая буква прямо в кружке
        <SvgText x={p.x} y={p.y + 7} fontSize={20} fontFamily={font} fill={textOn(n.color)} textAnchor="middle">
          {n.label.slice(0, 1).toUpperCase()}
        </SvgText>
      ) : null}
      <SvgText
        x={p.x}
        y={p.y + r + (big ? 18 : 13)}
        fontSize={n.kind === 'section' ? 18 : n.kind === 'folder' ? 14 : n.kind === 'tag' ? 10 : 11}
        fontFamily={big ? font : undefined}
        fill={n.kind === 'tag' ? PAPER.inkSoft : PAPER.ink}
        textAnchor="middle">
        {label}
      </SvgText>
    </G>
  );
}
