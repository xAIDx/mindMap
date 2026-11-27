import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { GrowingTextInput } from '../GrowingTextInput';
import { Check, Copy, Play, Square } from 'lucide-react-native';
import * as Clipboard from 'expo-clipboard';
import { BlockData, parseBlock } from '../../db/blocks';
import { useDebouncedCallback } from '../../hooks/useDebouncedCallback';
import { hapticTap } from '../../lib/feedback';
import { closePreview, getPreview, openPreview, subscribePreview } from '../../lib/preview';
import { effectiveLang, langOf, TOKEN_COLORS, tokenize } from '../../lib/highlight';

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
  const save = useDebouncedCallback((d: BlockData['code']) => onChange(d));
  // язык «js» по умолчанию, а вставили CSS/HTML — определяем сами
  const runLang = effectiveLang(lang, code);
  const tokens = useMemo(() => (editing ? [] : tokenize(code, runLang)), [code, runLang, editing]);

  // анимация играет в плавающем окне (PreviewHost); «запущено» — если окно открыто этим блоком
  const preview = useSyncExternalStore(subscribePreview, getPreview);
  const running = preview?.owner === block.id;

  // ушли со страницы или удалили блок — закрываем его окно
  useEffect(() => () => closePreview(block.id), [block.id]);

  const run = () => {
    hapticTap();
    if (running) {
      closePreview(block.id);
    } else {
      // старый блок с «js», а внутри CSS/HTML — заодно исправляем подпись
      if (runLang !== lang) {
        setLang(runLang);
        save({ code, lang: runLang });
      }
      setEditing(false);
      openPreview(code, runLang, block.id);
    }
  };

  const lines = code.split('\n').length;
  const badge = LANG_BADGES[langOf(runLang)] ?? LANG_BADGES.js;

  const copy = async () => {
    hapticTap();
    await Clipboard.setStringAsync(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <View style={styles.window}>
      {/* шапка окна: «светофор», ярлык языка, кнопки */}
      <View style={styles.header}>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {['#FF5F57', '#FEBC2E', '#28C840'].map((c) => (
            <View key={c} style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c }} />
          ))}
        </View>
        <TextInput
          onFocus={onFocus}
          value={lang}
          onChangeText={(t) => {
            setLang(t);
            save({ code, lang: t });
          }}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Язык кода"
          style={[styles.badge, { backgroundColor: badge.bg, color: badge.fg }]}
        />
        <View style={{ flex: 1 }} />
        {code.trim() ? (
          <Pressable
            onPress={run}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={running ? 'Остановить' : 'Запустить'}
            style={[styles.iconBtn, running && { backgroundColor: 'rgba(240,153,123,0.18)' }]}>
            {running ? <Square size={13} color="#F0997B" fill="#F0997B" /> : <Play size={14} color="#98C379" fill="#98C379" />}
          </Pressable>
        ) : null}
        <Pressable onPress={copy} hitSlop={8} accessibilityRole="button" accessibilityLabel="Копировать код" style={styles.iconBtn}>
          {copied ? <Check size={15} color="#98C379" /> : <Copy size={14} color="#ABB2BF" />}
        </Pressable>
      </View>

      {editing ? (
        <GrowingTextInput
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
          placeholder="Вставь или напиши код"
          placeholderTextColor="#5C6370"
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          textAlignVertical="top"
          style={[styles.code, { color: TOKEN_COLORS.plain, padding: 14, minHeight: 64 }]}
        />
      ) : (
        <View style={{ flexDirection: 'row' }}>
          {/* номера строк */}
          <View style={styles.gutter}>
            <Text style={[styles.code, { color: '#495162', textAlign: 'right' }]}>
              {Array.from({ length: lines }, (_, i) => i + 1).join('\n')}
            </Text>
          </View>
          {/* длинные строки не переносим — листаются вбок, как в редакторе */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}>
            <Pressable
              onPress={() => {
                onFocus?.();
                setTapped(true);
                setEditing(true);
              }}
              style={{ paddingVertical: 12, paddingLeft: 12, paddingRight: 20, flexGrow: 1 }}>
              <Text style={styles.code}>
                {tokens.map((t, i) => (
                  <Text
                    key={i}
                    style={{ color: TOKEN_COLORS[t.kind], fontStyle: t.kind === 'comment' ? 'italic' : 'normal' }}>
                    {t.text}
                  </Text>
                ))}
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      )}

    </View>
  );
}

// цвет ярлыка языка — как привыкли в вебе
const LANG_BADGES: Record<string, { bg: string; fg: string }> = {
  js: { bg: '#F7DF1E', fg: '#323330' },
  css: { bg: '#2965F1', fg: '#FFFFFF' },
  html: { bg: '#E34F26', fg: '#FFFFFF' },
};

const styles = StyleSheet.create({
  window: {
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#282C34',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    elevation: 3,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    height: 40,
    backgroundColor: '#21252B',
  },
  badge: {
    fontFamily: 'monospace',
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    minWidth: 34,
    textAlign: 'center',
  },
  iconBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  code: {
    fontFamily: 'monospace',
    fontSize: 12.5,
    lineHeight: 20,
    color: '#ABB2BF',
  },
  gutter: {
    paddingVertical: 12,
    paddingLeft: 10,
    paddingRight: 8,
    borderRightWidth: 1,
    borderRightColor: 'rgba(255,255,255,0.05)',
    backgroundColor: '#262A31',
  },
});
