// Телефон: регистрируем обработчик виджета на рабочем столе Android
import { registerWidgetTaskHandler } from 'react-native-android-widget';
import { widgetTaskHandler } from './taskHandler';

registerWidgetTaskHandler(widgetTaskHandler);
