import { useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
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

// наименьшая ширина столбца: на ПК места больше
const COL_W = Platform.OS === 'web' ? 180 : 130;

// Таблица: сетка из ячеек, первая строка — заголовок.
// Под таблицей кнопки: добавить строку/столбец, а для выбранной ячейки — удалить её строку/столбец.
export function TableBlock({ block, autoFocus, onChange, onFocus }: InnerProps) {
  const [table, setTable] = useState<TableData>(() => normalizeTable(parseBlock<'table'>(block)));
  // ячейка, где курсор (или был последним) — от неё считаем, куда добавлять и что удалять
  const [cur, setCur] = useState<{ r: number; c: number } | null>(null);
  const save = useDebouncedCallback((t: TableData) => onChange(t satisfies BlockData['table']));

  const update = (t: TableData) => {
    setTable(t);
    save(t);
  };
  const act = (fn: () => TableData, next?: { r: number; c: number } | null) => {
    hapticTap();
    update(fn());
    if (next !== undefined) setCur(next);
  };

  const cols = table.rows[0]?.length ?? 1;
  const rows = table.rows.length;

  return (
    <View
      className="rounded-xl"
      style={{
        backgroundColor: PAPER.card,
        borderWidth: 1,
        borderColor: PAPER.line,
        overflow: 'hidden',
        ...PAPER_SHADOW,
      }}>
      {/* широкая таблица листается вбок */}
      {/* столбцы растягиваются на всю ширину; если не помещаются — таблица листается вбок */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ flexGrow: 1 }}>
        <View style={{ flex: 1 }}>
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
                    style={{
                      flex: 1,
                      minWidth: COL_W,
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

      {/* кнопки: что делать с таблицей */}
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
          <ToolButton label="− столбец" onPress={() => act(() => removeCol(table, cur.c), null)} />
        ) : null}
      </View>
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
