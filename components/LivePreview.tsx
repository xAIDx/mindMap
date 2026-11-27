import { Component, createElement, type ReactNode } from 'react';
import { Platform, Text, View } from 'react-native';
import { PAPER } from '../constants/palette';
import { langOf } from '../lib/highlight';

type Props = { code: string; lang: string; height?: number; /** растянуть на всю высоту родителя */ fill?: boolean };

// Живой предпросмотр: код из заметки запускается в маленьком встроенном браузере (WebView).
// JS получает готовый <canvas id="canvas"> и <div id="app">, CSS — квадратик .box, HTML — как есть.
export function LivePreview({ code, lang, height = 260, fill = false }: Props) {
  return (
    <PreviewBoundary>
      <PreviewWebView html={buildPage(code, lang)} height={fill ? undefined : height} />
    </PreviewBoundary>
  );
}

function PreviewWebView({ html, height }: { html: string; height?: number }) {
  // ПК: встроенного браузера-модуля нет, зато есть обычный <iframe> (код изолирован через sandbox)
  if (Platform.OS === 'web') {
    return (
      <View style={{ height, flex: height === undefined ? 1 : undefined, backgroundColor: PAPER.card }}>
        {createElement('iframe', {
          srcDoc: html,
          sandbox: 'allow-scripts',
          style: { border: 0, width: '100%', height: '100%', background: 'transparent' },
        })}
      </View>
    );
  }
  // модуль подключаем лениво: в старой сборке его нет, тогда сработает PreviewBoundary
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { WebView } = require('react-native-webview') as typeof import('react-native-webview');
  return (
    <View style={{ height, flex: height === undefined ? 1 : undefined, backgroundColor: PAPER.card }}>
      <WebView
        source={{ html, baseUrl: '' }}
        originWhitelist={['*']}
        javaScriptEnabled
        scrollEnabled={false}
        nestedScrollEnabled
        androidLayerType="hardware"
        style={{ flex: 1, backgroundColor: 'transparent' }}
      />
    </View>
  );
}

const escapeScript = (s: string) => s.replace(/<\/script/gi, '<\\/script');

export function buildPage(code: string, lang: string) {
  const kind = langOf(lang);
  const bg = PAPER.card;
  const ink = PAPER.ink;
  const base = `<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
  html,body{margin:0;height:100%;background:${bg};color:${ink};font-family:sans-serif;overflow:hidden}
  #canvas{position:absolute;inset:0;width:100%;height:100%}
  #app{position:relative}
  #err{position:fixed;left:8px;right:8px;bottom:8px;color:#E24B4A;font:12px monospace;white-space:pre-wrap}
  .box{width:60px;height:60px;margin:40px auto;background:#D85A30;border-radius:10px}
</style>
<script>
  // ошибки кода показываем прямо в окошке, а не молча
  window.onerror=function(m,s,l){var e=document.getElementById('err')||document.body.appendChild(Object.assign(document.createElement('div'),{id:'err'}));e.textContent='Ошибка: '+m+(l?' (строка '+l+')':'');};
</script>`;

  if (kind === 'html') {
    return /<html[\s>]/i.test(code) ? code : `<!doctype html><html><head>${base}</head><body>${code}</body></html>`;
  }
  if (kind === 'css') {
    return `<!doctype html><html><head>${base}<style>${code}</style></head><body><div id="app"><div class="box"></div></div></body></html>`;
  }
  return `<!doctype html><html><head>${base}</head><body>
<canvas id="canvas"></canvas><div id="app"></div>
<script>
  (function(){var c=document.getElementById('canvas');c.width=innerWidth*devicePixelRatio;c.height=innerHeight*devicePixelRatio;c.getContext('2d').scale(devicePixelRatio,devicePixelRatio);})();
</script>
<script>
${escapeScript(code)}
</script></body></html>`;
}

// Если WebView нет в сборке (или он упал) — показываем подсказку вместо красного экрана
class PreviewBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <View style={{ padding: 14, backgroundColor: PAPER.card }}>
          <Text style={{ color: PAPER.inkSoft, fontSize: 13 }}>
            Предпросмотр заработает после новой сборки приложения (нужен модуль WebView).
          </Text>
        </View>
      );
    }
    return this.props.children;
  }
}
