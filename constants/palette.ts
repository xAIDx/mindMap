import { Platform } from 'react-native';
// Бумажная палитра: фон карточки + цвет текста на нём.
// Две версии — дневная бумага и «ночная бумага» (тёмная тема)
const LIGHT = {
  dark: false,
  bg: '#F6F1E6',
  panel: '#EFE8D8',
  card: '#FBF8F1',
  line: '#B4B2A9',
  ink: '#2C2C2A',
  inkSoft: '#5F5E5A',
  field: '#FFFFFF', // фон полей ввода в диалогах
  veil: 'rgba(246,241,230,0.6)', // полупрозрачная бумага поверх экрана (меню «+»)
  toast: '#2C2C2A',
  toastInk: '#F1EFE8',
  toastAction: '#FAC775',
  code: '#2C2C2A',
};

const DARK: typeof LIGHT = {
  dark: true,
  bg: '#1C1B18',
  panel: '#252320',
  card: '#2B2925',
  line: '#4A4740',
  ink: '#ECE6D8',
  inkSoft: '#A39E92',
  field: '#33312C',
  veil: 'rgba(28,27,24,0.7)',
  toast: '#ECE6D8',
  toastInk: '#2C2C2A',
  toastAction: '#854F0B',
  code: '#141311',
};

// Текущая палитра. Объект один и тот же, меняются только значения —
// поэтому везде можно писать PAPER.ink, а при смене темы экраны перерисовываются (см. lib/theme.ts)
export const PAPER = { ...LIGHT };

export function applyPalette(dark: boolean) {
  Object.assign(PAPER, dark ? DARK : LIGHT);
}

// Рукописный шрифт для заголовков (Caveat, есть кириллица)
export const FONT = {
  hand: 'Caveat_700Bold',
  handMedium: 'Caveat_500Medium',
};

// Стиль рукописного текста. У Caveat длинные хвостики букв (д, у, р),
// поэтому высота строки больше обычной — иначе Android их обрезает
export function hand(size: number, medium = false) {
  const base = {
    fontFamily: medium ? FONT.handMedium : FONT.hand,
    fontSize: size,
    lineHeight: Math.round(size * 1.45),
    // запас снизу под хвостики букв — Android обрезает всё, что вылезает за рамку текста
    paddingTop: Math.round(size * 0.05),
    paddingBottom: Math.round(size * 0.18),
    // буквы Caveat наклонены и вылезают вправо за свою ширину — Android их срезает
    paddingLeft: Math.round(size * 0.06),
    paddingRight: Math.round(size * 0.2),
  } as const;
  if (Platform.OS !== 'web') return base;
  // ПК (браузер): однострочный текст обрезается по рамке ещё жёстче — хвостики «р», «у», «з» пропадают.
  // Делаем рамку выше (больше отступ внутри), а лишнее убираем отступом снаружи — раскладка та же
  const extraTop = Math.round(size * 0.12);
  const extraBottom = Math.round(size * 0.25);
  return {
    ...base,
    paddingTop: base.paddingTop + extraTop,
    paddingBottom: base.paddingBottom + extraBottom,
    marginTop: -extraTop,
    marginBottom: -extraBottom,
  } as const;
}

// Мягкая тень, как у бумажки на столе
export const PAPER_SHADOW = {
  elevation: 2,
  shadowColor: '#5F5E5A',
  shadowOpacity: 0.15,
  shadowRadius: 3,
  shadowOffset: { width: 0, height: 1 },
};

export const FOLDER_COLORS = [
  { bg: '#FAC775', text: '#412402' },
  { bg: '#BA7517', text: '#FAEEDA' },
  { bg: '#9FE1CB', text: '#04342C' },
  { bg: '#0F6E56', text: '#E1F5EE' },
  { bg: '#F5C4B3', text: '#4A1B0C' },
  { bg: '#D85A30', text: '#FAECE7' },
  { bg: '#F4C0D1', text: '#4B1528' },
  { bg: '#CECBF6', text: '#26215C' },
  { bg: '#C0DD97', text: '#173404' },
  { bg: '#D3D1C7', text: '#2C2C2A' },
  { bg: '#444441', text: '#F1EFE8' },
];

export function textOn(bg: string) {
  return FOLDER_COLORS.find((c) => c.bg === bg)?.text ?? PAPER.ink;
}

export function nextColor(bg: string) {
  const i = FOLDER_COLORS.findIndex((c) => c.bg === bg);
  return FOLDER_COLORS[(i + 1) % FOLDER_COLORS.length].bg;
}
