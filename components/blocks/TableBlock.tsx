import { useEffect, useRef, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { BlockData, parseBlock } from '../../db/blocks';
import { useDebouncedCallback } from '../../hooks/useDebouncedCallback';
import { PAPER, PAPER_SHADOW } from '../../constants/palette';
import { hapticTap } from '../../lib/feedback';
import {
  addCol,
  addRow,
  normalizeTable,
  removeCol,
  removeRow,
  setCell,
  type TableData,
} from '../../lib/table';
import { GrowingTextInput } from '../GrowingTextInput';
import type { InnerProps } from './types';

const WEB = Platform.OS === 'web';
// наименьшая ширина столбца: на ПК места больше
const COL_W = WEB ? 180 : 130;

type Cell = { r: number; c: number };

// Таблица: сетка из ячеек, первая строка — заголовок.
// Телефон: под таблицей кнопки «+ строка / + столбец» (и «−» для выбранной ячейки).
// ПК: кнопок нет — те же действия в меню по правому клику на ячейке.
export function TableBlock({ block, autoFocus, onChange, onFocus }: InnerProps) {
  const [table, setTable] = useState<TableData>(() => normalizeTable(parseBlock<'table'>(block)));
  // ячейка, где курсор (или был последним) — от неё считаем, куда добавлять и что удалять
  const [cur, setCur] = useState<Cell | null>(null);
  // ПК: открытое меню правого клика — по какой ячейке и где на экране
  const [menu, setMenu] = useState<(Cell & { x: number; y: number }) | null>(null);
  const save = useDebouncedCallback((t: TableData) => onChange(t satisfies BlockData['table']));

  const update = (t: TableData) => {
    setTable(t);
    save(t);
  };
  const act = (fn: () => TableData, next?: Cell | null) => {
    hapticTap();
    update(fn());
    if (next !== undefined) setCur(next);
  };

  const cols = table.rows[0]?.length ?? 1;
  const rows = table.rows.length;

  // Одинаковая ширина у всех ячеек столбца: делим ширину блока поровну,
  // но не уже COL_W — тогда таблица листается вбок. Длинный текст переносится внутри ячейки.
  const [boxW, setBoxW] = useState(0);
  const colW = Math.max(COL_W, boxW > 0 ? Math.floor((boxW - 2) / cols) : COL_W);

  // ПК: правый клик по ячейке открывает наше меню вместо меню браузера
  const boxRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = boxRef.current;
    if (!WEB || !el?.addEventListener) return;
    const onContext = (e: MouseEvent) => {
      const cell = (e.target as HTMLElement).closest<HTMLElement>('[data-r]');
      if (!cell) return;
      e.preventDefault();
      e.stopPropagation(); // чтобы не открылось меню всего блока
      setMenu({ r: Number(cell.dataset.r), c: Number(cell.dataset.c), x: e.clientX, y: e.clientY });
    };
    el.addEventListener('contextmenu', onContext);
    return () => el.removeEventListener('contextmenu', onContext);
  }, []);

  return (
    <View
      ref={(v) => {
        boxRef.current = v as unknown as HTMLElement | null;
      }}
      className="rounded-xl"
      style={{
        backgroundColor: PAPER.card,
        borderWidth: 1,
        borderColor: PAPER.line,
        overflow: 'hidden',
        ...PAPER_SHADOW,
      }}
      onLayout={(e) => setBoxW(e.nativeEvent.layout.width)}>
      {/* столбцы растягиваются на всю ширину; если не помещаются — таблица листается вбок */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View>
          {table.rows.map((row, r) => (
            <View
              key={r}
              style={{
                flexDirection: 'row',
                backgroundColor: r === 0 ? PAPER.panel : undefined,
                borderTopWidth: r === 0 ? 0 : 1,
                borderColor: PAPER.line,
              }}>
              {row.map((cell, c) => {
                const here = cur?.r === r && cur?.c === c;
                return (
                  <View
                    key={c}
                    // ПК: по этим меткам меню правого клика узнаёт ячейку
                    {...(WEB ? { dataSet: { r, c } } : null)}
                    style={{
                      width: colW,
                      borderLeftWidth: c === 0 ? 0 : 1,
                      borderColor: PAPER.line,
                      backgroundColor: here ? 'rgba(250,199,117,0.18)' : undefined,
                    }}>
                    <GrowingTextInput
                      multiline
                      value={cell}
                      autoFocus={autoFocus && r === 0 && c === 0}
                      onFocus={() => {
                        setCur({ r, c });
                        onFocus?.();
                      }}
                      onChangeText={(t) => update(setCell(table, r, c, t))}
                      placeholder={r === 0 ? 'Заголовок' : ''}
                      placeholderTextColor={PAPER.line}
                      style={{
                        color: PAPER.ink,
                        fontSize: 15,
                        lineHeight: 21,
                        fontWeight: r === 0 ? '600' : '400',
                        paddingHorizontal: 10,
                        paddingVertical: 8,
                      }}
                    />
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      </ScrollView>

      {/* телефон: кнопки под таблицей */}
      {!WEB ? (
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: 4,
            paddingHorizontal: 6,
            paddingVertical: 4,
            borderTopWidth: 1,
            borderColor: PAPER.line,
          }}>
          <ToolButton
            label="+ строка"
            onPress={() =>
              act(() => addRow(table, cur?.r ?? rows - 1), cur && { r: cur.r + 1, c: cur.c })
            }
          />
          <ToolButton
            label="+ столбец"
            onPress={() =>
              act(() => addCol(table, cur?.c ?? cols - 1), cur && { r: cur.r, c: cur.c + 1 })
            }
          />
          {cur && rows > 1 ? (
            <ToolButton label="− строка" onPress={() => act(() => removeRow(table, cur.r), null)} />
          ) : null}
          {cur && cols > 1 ? (
            <ToolButton
              label="− столбец"
              onPress={() => act(() => removeCol(table, cur.c), null)}
            />
          ) : null}
        </View>
      ) : null}

      {/* ПК: меню правого клика */}
      {menu ? (
        <CellMenu
          x={menu.x}
          y={menu.y}
          onClose={() => setMenu(null)}
          items={[
            { label: 'Строка выше', run: () => act(() => addRow(table, menu.r - 1), null) },
            { label: 'Строка ниже', run: () => act(() => addRow(table, menu.r), null) },
            { label: 'Столбец слева', run: () => act(() => addCol(table, menu.c - 1), null) },
            { label: 'Столбец справа', run: () => act(() => addCol(table, menu.c), null) },
            ...(rows > 1
              ? [
                  {
                    label: 'Удалить строку',
                    danger: true,
                    run: () => act(() => removeRow(table, menu.r), null),
                  },
                ]
              : []),
            ...(cols > 1
              ? [
                  {
                    label: 'Удалить столбец',
                    danger: true,
                    run: () => act(() => removeCol(table, menu.c), null),
                  },
                ]
              : []),
          ]}
        />
      ) : null}
    </View>
  );
}

function ToolButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      className="rounded-md px-2 py-1"
      accessibilityRole="button">
      <Text className="text-sm" style={{ color: PAPER.inkSoft }}>
        {label}
      </Text>
    </Pressable>
  );
}

type MenuItem = { label: string; danger?: boolean; run: () => void };

// Маленькое меню у курсора; клик мимо — закрывается
function CellMenu({
  x,
  y,
  items,
  onClose,
}: {
  x: number;
  y: number;
  items: MenuItem[];
  onClose: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const W = 200;
  const H = items.length * 36 + 8;
  // не вылезать за край окна
  const left = Math.min(x, width - W - 8);
  const top = y + H > height - 8 ? Math.max(8, y - H) : y;
  return (
    <Modal visible transparent onRequestClose={onClose}>
      <Pressable style={{ flex: 1 }} onPress={onClose}>
        <View
          style={{
            position: 'absolute',
            left,
            top,
            width: W,
            paddingVertical: 4,
            borderRadius: 10,
            backgroundColor: PAPER.card,
            borderWidth: 1,
            borderColor: PAPER.line,
            ...PAPER_SHADOW,
          }}>
          {items.map((it) => (
            <Pressable
              key={it.label}
              onPress={() => {
                onClose();
                it.run();
              }}
              style={(state) => ({
                height: 36,
                justifyContent: 'center',
                paddingHorizontal: 12,
                // на ПК подсветка под мышью (hovered есть только в веб-версии)
                backgroundColor:
                  (state as { hovered?: boolean }).hovered || state.pressed
                    ? PAPER.panel
                    : undefined,
              })}>
              <Text style={{ fontSize: 14, color: it.danger ? '#A32D2D' : PAPER.ink }}>
                {it.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </Pressable>
    </Modal>
  );
}
