// Связь с программой для Windows (Electron). На телефоне и в обычном браузере её нет — всё возвращает null.
type Bridge = {
  getAutoStart: () => Promise<boolean>;
  setAutoStart: (on: boolean) => Promise<boolean>;
};

const bridge = (): Bridge | null =>
  typeof window !== 'undefined' ? ((window as unknown as { mindmapDesktop?: Bridge }).mindmapDesktop ?? null) : null;

/** открыто в программе для Windows */
export const isDesktopApp = () => !!bridge();

export const getAutoStart = async () => (await bridge()?.getAutoStart()) ?? null;
export const setAutoStart = async (on: boolean) => (await bridge()?.setAutoStart(on)) ?? null;
