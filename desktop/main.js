// mindMap для Windows и Mac: окно Electron, внутри — та же программа, что на телефоне (веб-сборка из папки app/).
// Страница открывается по адресу app://mindmap/ — так у неё есть своё постоянное хранилище (база SQLite)
// и нужные заголовки безопасности, без которых SQLite в браузере не работает.
const { app, BrowserWindow, ipcMain, Menu, protocol, net, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const ROOT = path.join(__dirname, 'app');
const HOME = 'app://mindmap/';
// запустили вместе с Windows — открываемся свёрнутыми в панель задач, а не на весь экран
const IS_MAC = process.platform === 'darwin';
const STARTED_AT_LOGIN = IS_MAC
  ? app.getLoginItemSettings().wasOpenedAtLogin // на Mac аргументы при автозапуске не передаются
  : process.argv.includes('--at-login');

// ---- запуск вместе с Windows ----
function setAutoStart(on) {
  app.setLoginItemSettings({ openAtLogin: on, args: ['--at-login'] });
}
function getAutoStart() {
  return app.getLoginItemSettings({ args: ['--at-login'] }).openAtLogin;
}
// при самом первом запуске установленной программы включаем автозапуск (выключить можно в меню ☰)
function enableAutoStartOnFirstRun() {
  if (!app.isPackaged) return; // при запуске из проекта (npm run desktop) не трогаем
  const flag = path.join(app.getPath('userData'), 'autostart-initialized');
  if (fs.existsSync(flag)) return;
  setAutoStart(true);
  fs.writeFileSync(flag, '1');
}
ipcMain.handle('autostart:get', () => getAutoStart());
ipcMain.handle('autostart:set', (_e, on) => {
  setAutoStart(!!on);
  return getAutoStart();
});

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

// вторую копию программы не открываем — показываем уже открытое окно
if (!app.requestSingleInstanceLock()) app.quit();

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 820,
    minWidth: 420,
    minHeight: 500,
    title: 'mindMap',
    backgroundColor: '#F6F1E6',
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'icon.png'),
    show: !STARTED_AT_LOGIN,
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      spellcheck: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  });
  win.loadURL(HOME);
  if (STARTED_AT_LOGIN) {
    // свёрнуто, но при открытии из панели задач — сразу на весь экран
    win.maximize();
    win.minimize();
  } else {
    // открываемся развёрнутыми на весь экран (с панелью задач Windows)
    win.maximize();
  }
  // F11 — совсем во весь экран, без рамки окна и панели задач; ещё раз F11 — обратно
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      e.preventDefault();
      win.setFullScreen(!win.isFullScreen());
    }
  });

  // ссылки из записей открываем в обычном браузере, а не внутри программы
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(HOME)) {
      e.preventDefault();
      if (/^https?:/.test(url)) shell.openExternal(url);
    }
  });
  return win;
}

// Windows: английское меню Electron (File, Edit, View…) не нужно — иначе оно выскакивает по Alt,
// а Ctrl+C / Ctrl+V / Ctrl+Z работают и без него.
// Mac: меню вверху экрана обязательно — без него не работают ⌘C, ⌘V, ⌘Z и ⌘Q
Menu.setApplicationMenu(
  IS_MAC
    ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }])
    : null
);

app.whenReady().then(() => {
  protocol.handle('app', async (req) => {
    const { pathname } = new URL(req.url);
    let file = path.normalize(path.join(ROOT, decodeURIComponent(pathname)));
    // любой «внутренний» адрес (/page/5 и т.п.) — это всё та же страница index.html
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(ROOT, 'index.html');
    const res = await net.fetch(pathToFileURL(file).toString());
    const headers = new Headers(res.headers);
    // «изолированная» страница: без этого браузерная SQLite не может хранить базу
    headers.set('Cross-Origin-Opener-Policy', 'same-origin');
    headers.set('Cross-Origin-Embedder-Policy', 'credentialless');
    if (file.endsWith('.wasm')) headers.set('Content-Type', 'application/wasm');
    return new Response(res.body, { status: res.status, headers });
  });

  enableAutoStartOnFirstRun();
  createWindow();
  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows();
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
});

app.on('window-all-closed', () => app.quit());
