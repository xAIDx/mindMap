import { useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { BlockData, parseBlock } from '../../db/blocks';
import { useDebouncedCallback } from '../../hooks/useDebouncedCallback';
import { PAPER } from '../../constants/palette';
import { hapticTap } from '../../lib/feedback';
import { LivePreview } from '../LivePreview';
import { effectiveLang, TOKEN_COLORS, tokenize } from '../../lib/highlight';

import type { InnerProps } from './types';

// Блок кода: цветная подсветка, язык, «Копировать» и «▶ Запустить» (живой предпросмотр)
export function CodeBlock({ block, autoFocus, onChange, onFocus }: InnerProps) {
  const initial = parseBlock<'code'>(block);
  const [code, setCode] = useState(initial.code ?? '');
  const [lang, setLang] = useState(initial.lang ?? 'js');
  const [copied, setCopied] = useState(false);
  // читаем — цветной текст; нажали — обычное поле для правки
  const [editing, setEditing] = useState(!!autoFocus || !initial.code);
  const [tapped, setTapped] = useState(false);
  const [running, setRunning] = useState(false);
  const [runId, setRunId] = useState(0);
  const save = useDebouncedCallback((d: BlockData['code']) => onChange(d));
  // язык «js» по умолчанию, а вставили CSS/HTML — определяем сами
  const runLang = effectiveLang(lang, code);
  const tokens = useMemo(() => (editing ? [] : tokenize(code, runLang)), [code, runLang, editing]);

  const run = () => {
    hapticTap();
    if (running) {
      setRunning(false);
    } else {
      // старый блок с «js», а внутри CSS/HTML — заодно исправляем подпись
      if (runLang !== lang) {
        setLang(runLang);
        save({ code, lang: runLang });
      }
      setEditing(false);
      setRunId((n) => n + 1);
      setRunning(true);
    }
  };

  return (
    <View className="overflow-hidden rounded-xl" style={{ backgroundColor: PAPER.code }}>
      <View
        className="flex-row items-center px-3 py-1.5"
        style={{ backgroundColor: '#444441', gap: 14 }}>
        <TextInput
          onFocus={onFocus}
          value={lang}
          onChangeText={(t) => {
            setLang(t);
            save({ code, lang: t });
          }}
          autoCapitalize="none"
          autoCorrect={false}
          className="text-xs"
          style={{ color: '#D3D1C7', fontFamily: 'monospace', padding: 0, minWidth: 40, flex: 1 }}
        />
        {code.trim() ? (
          <Pressable hitSlop={8} onPress={run}>
            <Text className="text-xs" style={{ color: running ? '#F0997B' : '#9FE1CB' }}>
              {running ? '■ Стоп' : '▶ Запустить'}
            </Text>
          </Pressable>
        ) : null}
        <Pressable
          hitSlop={8}
          onPress={async () => {
            await Clipboard.setStringAsync(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}>
          <Text className="text-xs" style={{ color: copied ? '#9FE1CB' : '#D3D1C7' }}>
            {copied ? 'Скопировано' : 'Копировать'}
          </Text>
        </Pressable>
      </View>
      {editing ? (
        <TextInput
          onFocus={onFocus}
          onBlur={() => {
            if (code.trim()) setEditing(false);
          }}
          multiline
          scrollEnabled={false}
          autoFocus={autoFocus || tapped}
          value={code}
          onChangeText={(t) => {
            setCode(t);
            // язык не выбирали вручную — подписываем угаданный (css / html)
            const next = effectiveLang(lang, t);
            if (next !== lang && (lang === 'js' || !lang.trim())) setLang(next);
            save({ code: t, lang: next !== lang && (lang === 'js' || !lang.trim()) ? next : lang });
          }}
          placeholder="Код"
          placeholderTextColor="#888780"
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          textAlignVertical="top"
          style={CODE_STYLE}
        />
      ) : (
        <Pressable
          onPress={() => {
            onFocus?.();
            setTapped(true);
            setEditing(true);
          }}>
          <Text style={CODE_STYLE}>
            {tokens.map((t, i) => (
              <Text key={i} style={{ color: TOKEN_COLORS[t.kind] }}>
                {t.text}
              </Text>
            ))}
          </Text>
        </Pressable>
      )}
      {running ? <LivePreview key={runId} code={code} lang={runLang} /> : null}
    </View>
  );
}

const CODE_STYLE = {
  color: '#F1EFE8',
  fontFamily: 'monospace',
  fontSize: 13,
  lineHeight: 19,
  padding: 12,
  minHeight: 60,
} as const;
