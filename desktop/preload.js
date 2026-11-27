// Мостик между окном программы и Windows: страница может узнать и поменять «запуск вместе с Windows».
// Больше ничего из системы странице не доступно.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mindmapDesktop', {
  getAutoStart: () => ipcRenderer.invoke('autostart:get'),
  setAutoStart: (on) => ipcRenderer.invoke('autostart:set', !!on),
});
