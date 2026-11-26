// Бумажная палитра: фон карточки + цвет текста на нём
export const PAPER = {
  bg: '#F6F1E6',
  panel: '#EFE8D8',
  card: '#FBF8F1',
  line: '#B4B2A9',
  ink: '#2C2C2A',
  inkSoft: '#5F5E5A',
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
