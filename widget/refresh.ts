// Обновить виджет на рабочем столе (вызываем, когда уходим из приложения)
export async function refreshWidget() {
  try {
    /* eslint-disable @typescript-eslint/no-require-imports */
    const { requestWidgetUpdate } = require('react-native-android-widget');
    const { RecentWidget } = require('./RecentWidget');
    const { loadWidgetPages } = require('./taskHandler');
    /* eslint-enable @typescript-eslint/no-require-imports */
    const pages = await loadWidgetPages();
    await requestWidgetUpdate({ widgetName: 'Recent', renderWidget: () => RecentWidget({ pages }) });
  } catch {
    // модуля виджетов ещё нет в сборке — ничего страшного
  }
}
