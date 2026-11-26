import { Appearance } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { applyPalette, PAPER } from '../constants/palette';

// Тема: светлая бумага, «ночная бумага» или как в системе
export type ThemeMode = 'light' | 'dark' | 'system';

export const THEME_MODES: { mode: ThemeMode; label: string }[] = [
  { mode: 'light', label: 'Светлая' },
  { mode: 'dark', label: 'Ночная' },
  { mode: 'system', label: 'Авто' },
];

let mode: ThemeMode = 'light';
// растёт при каждой смене палитры — по нему корневой layout перерисовывает экраны
let version = 0;
const listeners = new Set<() => void>();

function systemIsDark() {
  return Appearance.getColorScheme() === 'dark';
}

function apply() {
  const dark = mode === 'dark' || (mode === 'system' && systemIsDark());
  if (dark === PAPER.dark) return;
  applyPalette(dark);
  paintRoot();
  version++;
  listeners.forEach((l) => l());
}

// цвет «под» экранами — чтобы при анимации перехода не мелькал белый фон
function paintRoot() {
  // в старой сборке модуля нет — сначала проверяем, иначе require падает с красным экраном
  if (!requireOptionalNativeModule('ExpoSystemUI')) return;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const SystemUI = require('expo-system-ui');
  SystemUI.setBackgroundColorAsync(PAPER.bg).catch(() => {});
}

export function parseThemeMode(v: string | null): ThemeMode {
  return v === 'dark' || v === 'system' ? v : 'light';
}

export function setThemeMode(m: ThemeMode) {
  mode = m;
  apply();
}

export function getThemeMode() {
  return mode;
}

export function getThemeVersion() {
  return version;
}

export function subscribeTheme(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

// система переключилась на тёмную/светлую — подхватываем, если выбрано «Авто»
Appearance.addChangeListener(() => {
  if (mode === 'system') apply();
});
