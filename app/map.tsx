import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PixelRatio, Platform, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { router, useNavigation } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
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
import { getSetting, setSetting } from '../db/settings';
import { useScreenQuery } from '../db/useLiveQuery';
import { bounds, layoutGraph, type GraphEdge, type GraphNode, type Point } from '../lib/graphLayout';
import { BOARD_KEY, growBox, parsePositions, serializePositions } from '../lib/boardPositions';
import { hand, PAPER, textOn } from '../constants/palette';
import { hapticSoft, hapticTap, playSound } from '../lib/feedback';
import { showMenu } from '../lib/menu';

const KIND_LABEL = { section: 'Раздел', folder: 'Папка', page: 'Запись', tag: 'Метка' } as const;
// сколько миллисекунд держать палец на заметке, чтобы её «снять с кнопки»
const HOLD_MS = 280;
// запас пробки вокруг заметок, куда их можно утащить
const BOARD_EXTRA = 320;
// Android рисует SVG одной картинкой размером с доску; больше ~100 МБ — приложение падает.
// Держим картинку не больше 16 млн точек (~64 МБ) — большую доску рисуем мельче и растягиваем
const MAX_BOARD_PIXELS = 16_000_000;
function boardRenderScale(w: number, h: number) {
  const d = PixelRatio.get();
  return Math.min(1, Math.sqrt(MAX_BOARD_PIXELS / (w * h * d * d)));
}

// «Доска детектива»: всё содержимое блокнота заметками на пробке, связи — нитками.
// Щипок — масштаб, палец — двигать доску, зажать заметку — перетащить её,
// нажатие — выделить заметку и её соседей, двойное — вписать в экран
export default function MapScreen() {
  const db = useSQLiteContext();
  const navigation = useNavigation();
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

  // раскладка, которую ты сохранил раньше (undefined — ещё читаем из базы)
  const [saved, setSaved] = useState<Map<string, Point> | undefined>(undefined);
  useEffect(() => {
    getSetting(db, BOARD_KEY).then((raw) => setSaved(parsePositions(raw)));
  }, [db]);
  // что передвинуто за этот раз (поверх сохранённого)
  const [moved, setMoved] = useState<Record<string, Point>>({});
  // заметка, которую сейчас держат пальцем
  const [lifted, setLifted] = useState<string | null>(null);

  const layout = useMemo(() => {
    if (!graph || !saved) return null;
    // заметки на доске крупнее кружков — раздвигаем раскладку
    const raw = layoutGraph(graph.nodes, graph.edges);
    const pos = new Map<string, Point>();
    for (const [id, p] of raw) pos.set(id, saved.get(id) ?? { x: p.x * 2, y: p.y * 2 });
    const content = bounds(pos, 90); // где лежат заметки — по ней вписываем в экран
    return { pos, content, board: growBox(content, BOARD_EXTRA) }; // board — вся пробка
  }, [graph, saved]);

  // итоговые места: передвинутые заметки поверх раскладки
  // (у непередвинутых объект тот же — они не перерисовываются, пока тащишь одну)
  const pos = useMemo(() => {
    if (!layout) return null;
    const m = new Map(layout.pos);
    for (const [id, p] of Object.entries(moved)) if (m.has(id)) m.set(id, p);
    return m;
  }, [layout, moved]);

  // чтобы все заметки сразу помещались на экран
  const fit = layout ? Math.min(box.w / layout.content.width, box.h / layout.content.height, 1.4) : 1;

  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const sx = useSharedValue(0);
  const sy = useSharedValue(0);
  // новая карта или новый размер экрана — вписываем заново
  useEffect(() => {
    scale.set(fit);
    savedScale.set(fit);
    tx.set(0);
    ty.set(0);
  }, [fit, scale, savedScale, tx, ty]);

  // точка на экране → координаты на доске (доска сдвинута и увеличена)
  const toBoard = useCallback(
    (x: number, y: number) => {
      if (!layout) return { x: 0, y: 0 };
      const s = scale.get();
      const b = layout.board;
      return {
        x: (x - box.w / 2 - tx.get()) / s + b.width / 2 + b.minX,
        y: (y - box.h / 2 - ty.get()) / s + b.height / 2 + b.minY,
      };
    },
    [layout, box, scale, tx, ty]
  );

  // какая заметка под пальцем (ближайшая к центру, если их несколько)
  const hitTest = useCallback(
    (x: number, y: number): GraphNode | null => {
      if (!graph || !pos) return null;
      const g = toBoard(x, y);
      const pad = 10 / scale.get();
      let best: GraphNode | null = null;
      let bestD = Infinity;
      for (const n of graph.nodes) {
        const p = pos.get(n.id);
        if (!p) continue;
        const { w, h } = noteSize(n);
        if (Math.abs(p.x - g.x) > w / 2 + pad || Math.abs(p.y - g.y) > h / 2 + pad) continue;
        const d = Math.hypot(p.x - g.x, p.y - g.y);
        if (d < bestD) {
          best = n;
          bestD = d;
        }
      }
      return best;
    },
    [graph, pos, toBoard, scale]
  );

  // запоминаем всю доску целиком — после этого она больше не перекладывается сама
  const persist = useCallback(
    (all: Map<string, Point>) => {
      setSetting(db, BOARD_KEY, serializePositions(all));
    },
    [db]
  );

  // --- перетаскивание заметки ---
  // Пока тащишь, React доску НЕ перерисовывает: заметка и её нитки едут отдельным слоем
  // в потоке анимаций (shared values). Доска перерисовывается только дважды —
  // когда заметка «снялась» и когда ты её отпустил.
  const dragging = useSharedValue(false); // заметка снята и едет за пальцем
  const boardPan = useSharedValue(false); // палец уже двигает доску — заметку не снимаем
  const dx = useSharedValue(0); // насколько сдвинута заметка (в координатах доски)
  const dy = useSharedValue(0);
  const lim = useSharedValue({ minX: 0, maxX: 0, minY: 0, maxY: 0 }); // докуда можно сдвинуть
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const posRef = useRef(pos);
  const layoutRef = useRef(layout);
  const hitRef = useRef(hitTest);
  const liftedRef = useRef(lifted);
  useEffect(() => {
    posRef.current = pos;
    layoutRef.current = layout;
    hitRef.current = hitTest;
    liftedRef.current = lifted;
  });

  // палец лёг: если под ним заметка и его подержать — снимаем её с кнопки
  const pressStart = useCallback(
    (x: number, y: number) => {
      if (holdTimer.current) clearTimeout(holdTimer.current);
      holdTimer.current = null;
      const hit = hitRef.current(x, y);
      if (!hit) return;
      holdTimer.current = setTimeout(() => {
        holdTimer.current = null;
        const p = posRef.current?.get(hit.id);
        const board = layoutRef.current?.board;
        if (!p || !board || boardPan.get()) return;
        const m = 40; // не ближе 40 к краю пробки
        lim.set({
          minX: board.minX + m - p.x,
          maxX: board.minX + board.width - m - p.x,
          minY: board.minY + m - p.y,
          maxY: board.minY + board.height - m - p.y,
        });
        dx.set(0);
        dy.set(0);
        dragging.set(true);
        hapticSoft();
        setLifted(hit.id); // выделение не трогаем — иначе перерисуется вся доска
      }, HOLD_MS);
    },
    [boardPan, dragging, dx, dy, lim]
  );

  const cancelHold = useCallback(() => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
  }, []);

  // отпустили заметку: записываем новое место и сохраняем всю доску
  const drop = useCallback(
    (ox: number, oy: number) => {
      const id = liftedRef.current;
      const all = posRef.current;
      setLifted(null);
      if (!id || !all) return;
      const start = all.get(id);
      if (!start) return;
      const p = { x: start.x + ox, y: start.y + oy };
      playSound('tap');
      setMoved((m) => ({ ...m, [id]: p }));
      const next = new Map(all);
      next.set(id, p);
      persist(next);
    },
    [persist]
  );

  // Щипок: увеличиваем вокруг точки между пальцами — она остаётся под пальцами.
  // Если пальцы при этом едут, доска едет вместе с ними.
  // Считаем маленькими шагами от прошлого кадра (а не от начала щипка) — так ничего не уплывает.
  const pinching = useSharedValue(false);
  const rebase = useSharedValue(false); // щипок закончился, а один палец остался — пересчитать сдвиг
  const last = useSharedValue({ ready: false, k: 1, fx: 0, fy: 0 }); // прошлый кадр щипка
  const cx = box.w / 2; // центр области жестов: вокруг него доска масштабируется
  const cy = box.h / 2;
  const pinch = usePinchGesture({
    onActivate: () => {
      pinching.set(true);
      boardPan.set(true); // во время щипка заметки не снимаем
      last.set({ ready: false, k: 1, fx: 0, fy: 0 });
      scheduleOnRN(cancelHold);
    },
    onUpdate: (e) => {
      const fx = e.focalX - cx;
      const fy = e.focalY - cy;
      const l = last.get();
      last.set({ ready: true, k: e.scale, fx, fy });
      if (!l.ready || l.k <= 0) return; // первый кадр — только запоминаем
      const s0 = scale.get();
      const s1 = Math.max(fit * 0.5, Math.min(4, (s0 * e.scale) / l.k));
      const ds = s1 / s0;
      // точка, что была под пальцами в прошлом кадре, — под пальцами сейчас
      tx.set(fx - (l.fx - tx.get()) * ds);
      ty.set(fy - (l.fy - ty.get()) * ds);
      scale.set(s1);
    },
    onDeactivate: () => {
      savedScale.set(scale.get());
      pinching.set(false);
      rebase.set(true);
    },
  });

  // этот жест работает в потоке анимаций — поэтому плавный; в JS уходят только начало и конец
  const pan = usePanGesture({
    onBegin: (e) => {
      sx.set(tx.get());
      sy.set(ty.get());
      boardPan.set(false);
      rebase.set(false);
      scheduleOnRN(pressStart, e.x, e.y);
    },
    onActivate: () => {
      // палец поехал раньше, чем заметка снялась, — значит двигаем доску
      if (!dragging.get()) {
        boardPan.set(true);
        scheduleOnRN(cancelHold);
      }
    },
    onUpdate: (e) => {
      if (dragging.get()) {
        const s = scale.get();
        const l = lim.get();
        dx.set(Math.min(l.maxX, Math.max(l.minX, e.translationX / s)));
        dy.set(Math.min(l.maxY, Math.max(l.minY, e.translationY / s)));
      } else if (!pinching.get()) {
        // после щипка продолжаем двигать с того места, где доска сейчас, — без рывка
        if (rebase.get()) {
          rebase.set(false);
          sx.set(tx.get() - e.translationX);
          sy.set(ty.get() - e.translationY);
        }
        tx.set(sx.get() + e.translationX);
        ty.set(sy.get() + e.translationY);
      }
    },
    onFinalize: () => {
      boardPan.set(false);
      if (dragging.get()) {
        dragging.set(false);
        scheduleOnRN(drop, dx.get(), dy.get());
      } else {
        scheduleOnRN(cancelHold);
      }
    },
  });

  // касание — это когда палец почти не сдвинулся. Без этого два быстрых свайпа
  // принимались за двойное касание и масштаб сбрасывался
  const doubleTap = useTapGesture({
    numberOfTaps: 2,
    maxDistance: 12,
    maxDuration: 250,
    maxDelay: 300,
    onActivate: () => {
      scale.set(withTiming(fit));
      savedScale.set(fit);
      tx.set(withTiming(0));
      ty.set(withTiming(0));
    },
  });
  // одиночное нажатие — выделить заметку
  const tap = useTapGesture({
    runOnJS: true,
    maxDistance: 12,
    onActivate: (e) => {
      hapticTap();
      setSelected(hitTest(e.x, e.y)?.id ?? null);
    },
  });
  const gesture = useSimultaneousGestures(pinch, pan, doubleTap, tap);

  // ПК: колёсико мыши — масштаб вокруг курсора (щипка у мыши нет)
  const boardRef = useRef<HTMLElement | null>(null); // на ПК это обычный элемент страницы
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = boardRef.current;
    if (!el?.addEventListener) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const fx = e.clientX - r.left - r.width / 2;
      const fy = e.clientY - r.top - r.height / 2;
      const s0 = scale.get();
      const s1 = Math.max(fit * 0.5, Math.min(4, s0 * Math.exp(-e.deltaY * 0.0015)));
      const ds = s1 / s0;
      // точка под курсором остаётся под курсором
      tx.set(fx - (fx - tx.get()) * ds);
      ty.set(fy - (fy - ty.get()) * ds);
      scale.set(s1);
      savedScale.set(s1);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [fit, scale, savedScale, tx, ty, graph]);

  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.get() }, { translateY: ty.get() }, { scale: scale.get() }],
  }));

  // «Разложить заново»: забываем, куда ты двигал заметки
  const hasCustom = (saved?.size ?? 0) > 0 || Object.keys(moved).length > 0;
  const resetBoard = useCallback(() => {
    showMenu({
      title: 'Разложить доску заново?',
      message: 'Заметки вернутся на места, которые приложение выбирает само.',
      actions: [
        {
          label: 'Разложить',
          destructive: true,
          onPress: () => {
            setSetting(db, BOARD_KEY, '');
            setMoved({});
            setSaved(new Map());
          },
        },
      ],
    });
  }, [db]);
  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: hasCustom
        ? () => (
            <Pressable onPress={resetBoard} hitSlop={10} accessibilityRole="button" accessibilityLabel="Разложить заново">
              <Text style={{ color: PAPER.inkSoft, fontSize: 14 }}>↺ Разложить</Text>
            </Pressable>
          )
        : undefined,
    });
  }, [navigation, hasCustom, resetBoard]);

  // соседи выделенной заметки — их подсвечиваем, остальное приглушаем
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
  // заметку, которую держишь, и её нитки рисуем отдельным слоем сверху — на доске их прячем
  const liftedNode = lifted ? nodeById.get(lifted) : undefined;
  const liftedEdges = useMemo(
    () => (lifted && graph ? graph.edges.filter((e) => e.a === lifted || e.b === lifted) : []),
    [graph, lifted]
  );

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

  const b = layout?.board;
  const rs = b ? boardRenderScale(b.width, b.height) : 1;
  return (
    <View style={{ flex: 1, backgroundColor: cork() }}>
      <GestureDetector gesture={gesture}>
        <View
          ref={boardRef as never}
          style={{ flex: 1, overflow: 'hidden' }}
          onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
          {b && pos && graph ? (
            <Animated.View
              style={[
                {
                  position: 'absolute',
                  width: b.width,
                  height: b.height,
                  left: (box.w - b.width) / 2,
                  top: (box.h - b.height) / 2,
                },
                style,
              ]}>
              {/* rs < 1 — доска слишком большая для одной картинки: рисуем мельче и растягиваем обратно */}
              <Svg
                width={b.width * rs}
                height={b.height * rs}
                viewBox={`${b.minX} ${b.minY} ${b.width} ${b.height}`}
                style={rs < 1 ? { transform: [{ scale: 1 / rs }], transformOrigin: '0 0' } : undefined}>
                <CorkSpeckles b={b} />
                {graph.edges.map((e, i) =>
                  lifted && (e.a === lifted || e.b === lifted) ? null : (
                    <EdgeLine
                      key={i}
                      kind={e.kind}
                      na={nodeById.get(e.a)}
                      nb={nodeById.get(e.b)}
                      pa={pos.get(e.a)}
                      pb={pos.get(e.b)}
                      dim={!!near && !(near.has(e.a) && near.has(e.b))}
                    />
                  )
                )}
                {graph.nodes.map((n) =>
                  n.id === lifted ? null : (
                    <Node
                      key={n.id}
                      n={n}
                      p={pos.get(n.id)!}
                      selected={n.id === selected}
                      lifted={false}
                      dim={!!near && !near.has(n.id)}
                    />
                  )
                )}
              </Svg>

              {/* слой «в руке»: нитки и заметка — обычные View, которые только сдвигаются и
                  поворачиваются. Ничего не рисуется заново, поэтому это дёшево для телефона */}
              {liftedNode && lifted && pos.get(lifted) ? (
                <>
                  {liftedEdges.map((e, i) => {
                    const other = e.a === lifted ? e.b : e.a;
                    const on = nodeById.get(other);
                    const op = pos.get(other);
                    if (!on || !op) return null;
                    return (
                      <TautThread
                        key={i}
                        kind={e.kind}
                        from={pinAt(liftedNode, pos.get(lifted)!)}
                        to={pinAt(on, op)}
                        origin={b}
                        dx={dx}
                        dy={dy}
                      />
                    );
                  })}
                  <LiftedNote n={liftedNode} p={pos.get(lifted)!} origin={b} dx={dx} dy={dy} />
                </>
              ) : null}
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
            {Platform.OS === 'web' ? 'Нажми на заметку · зажми — перетащить · колёсико — масштаб · двойной клик — вписать' : 'Нажми на заметку · зажми — перетащить · двойное нажатие — вписать'}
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
const CorkSpeckles = memo(function CorkSpeckles({ b }: { b: { minX: number; minY: number; width: number; height: number } }) {
  const dots = useMemo(() => makeSpeckles(b), [b]);
  return (
    <G>
      {dots.map((d, i) => (
        <Circle key={i} cx={d.cx} cy={d.cy} r={d.r} fill={d.light ? '#fff' : '#000'} fillOpacity={d.op} />
      ))}
    </G>
  );
});

// нитка между двумя заметками (memo — пока тащишь одну, остальные нитки не перерисовываются)
const EdgeLine = memo(function EdgeLine({
  kind,
  na,
  nb,
  pa,
  pb,
  dim,
}: {
  kind: GraphEdge['kind'];
  na?: GraphNode;
  nb?: GraphNode;
  pa?: Point;
  pb?: Point;
  dim: boolean;
}) {
  if (!na || !nb || !pa || !pb) return null;
  // нить натянута между кнопками и чуть провисает
  const a = pinAt(na, pa);
  const b = pinAt(nb, pb);
  const sag = Math.min(30, Math.hypot(b.x - a.x, b.y - a.y) * 0.08);
  const d = `M${a.x} ${a.y} Q${(a.x + b.x) / 2} ${(a.y + b.y) / 2 + sag} ${b.x} ${b.y}`;
  const color = kind === 'link' ? '#2F6FB5' : '#B3261E';
  return (
    <Path
      d={d}
      fill="none"
      stroke={color}
      strokeWidth={kind === 'tag' ? 1.2 : 2}
      strokeDasharray={kind === 'tag' ? '5 4' : undefined}
      strokeOpacity={dim ? 0.12 : kind === 'tag' ? 0.6 : 0.9}
      strokeLinecap="round"
    />
  );
});

type Origin = { minX: number; minY: number };

// натянутая нитка снятой заметки — тонкая полоска View: считаем только длину и угол
function TautThread({
  kind,
  from,
  to,
  origin,
  dx,
  dy,
}: {
  kind: GraphEdge['kind'];
  from: Point;
  to: Point;
  origin: Origin;
  dx: SharedValue<number>;
  dy: SharedValue<number>;
}) {
  const thick = kind === 'tag' ? 1.5 : 2;
  const style = useAnimatedStyle(() => {
    const ax = from.x + dx.get();
    const ay = from.y + dy.get();
    const len = Math.hypot(to.x - ax, to.y - ay);
    return {
      width: len,
      left: (ax + to.x) / 2 - origin.minX - len / 2,
      top: (ay + to.y) / 2 - origin.minY - thick / 2,
      transform: [{ rotate: `${Math.atan2(to.y - ay, to.x - ax)}rad` }],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          height: thick,
          borderRadius: thick,
          backgroundColor: kind === 'link' ? '#2F6FB5' : '#B3261E',
          opacity: kind === 'tag' ? 0.6 : 0.9,
        },
        style,
      ]}
    />
  );
}

// сама снятая заметка: маленький SVG только вокруг неё, который едет за пальцем
function LiftedNote({
  n,
  p,
  origin,
  dx,
  dy,
}: {
  n: GraphNode;
  p: Point;
  origin: Origin;
  dx: SharedValue<number>;
  dy: SharedValue<number>;
}) {
  const { w, h } = noteSize(n);
  const size = Math.max(w, h) * 1.4 + 30; // с запасом под наклон и тень
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: dx.get() }, { translateY: dy.get() }] }));
  return (
    <Animated.View
      pointerEvents="none"
      renderToHardwareTextureAndroid
      style={[
        { position: 'absolute', left: p.x - origin.minX - size / 2, top: p.y - origin.minY - size / 2, width: size, height: size },
        style,
      ]}>
      <Svg width={size} height={size} viewBox={`${p.x - size / 2} ${p.y - size / 2} ${size} ${size}`}>
        <Node n={n} p={p} selected lifted dim={false} />
      </Svg>
    </Animated.View>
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

// одна заметка на доске (memo — перерисовывается, только если поменялась она сама)
const Node = memo(function Node({
  n,
  p,
  selected,
  lifted,
  dim,
}: {
  n: GraphNode;
  p: Point;
  selected: boolean;
  lifted: boolean;
  dim: boolean;
}) {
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
    <G opacity={dim && !lifted ? 0.3 : 1}>
      {/* снятая с кнопки заметка чуть больше, ровнее и с длинной тенью — «висит» над доской */}
      <G rotation={lifted ? tilt(n.id) / 3 : tilt(n.id)} originX={p.x} originY={p.y} scale={lifted ? 1.08 : 1}>
        <Rect
          x={x + (lifted ? 6 : 2)}
          y={y + (lifted ? 10 : 3)}
          width={w}
          height={h}
          fill="#000"
          fillOpacity={lifted ? 0.28 : 0.18}
        />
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
});
