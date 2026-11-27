// Подсветка кода: режем текст на кусочки (токены) и красим каждый по типу.
// Без библиотек — простые регулярки для JS/TS, CSS и HTML, этого хватает для заметок.

export type TokenKind = 'plain' | 'keyword' | 'string' | 'number' | 'comment' | 'fn' | 'tag' | 'attr' | 'prop';
export type Token = { text: string; kind: TokenKind };

// Цвета темы One Dark (как в VS Code / Atom) — фон блока кода всегда тёмный
export const TOKEN_COLORS: Record<TokenKind, string> = {
  plain: '#ABB2BF',
  keyword: '#C678DD',
  string: '#98C379',
  number: '#D19A66',
  comment: '#7F848E',
  fn: '#61AFEF',
  tag: '#E06C75',
  attr: '#D19A66',
  prop: '#56B6C2',
};

const JS_KEYWORDS = new Set(
  (
    'const let var function return if else for while do break continue switch case default new this class ' +
    'extends super import export from as async await try catch finally throw typeof instanceof in of ' +
    'true false null undefined void delete yield static get set interface type enum implements public private'
  ).split(' ')
);

type Rule = [RegExp, TokenKind | ((m: string, rest: string) => TokenKind)];

const JS_RULES: Rule[] = [
  [/\/\/[^\n]*/y, 'comment'],
  [/\/\*[\s\S]*?(\*\/|$)/y, 'comment'],
  [/`(?:\\[\s\S]|[^\\`])*`?/y, 'string'],
  [/'(?:\\.|[^\\'\n])*'?/y, 'string'],
  [/"(?:\\.|[^\\"\n])*"?/y, 'string'],
  [/\b(?:0x[\da-fA-F]+|\d+(?:\.\d+)?(?:e[+-]?\d+)?)\b/y, 'number'],
  [
    /[A-Za-z_$][\w$]*/y,
    (m, rest) => (JS_KEYWORDS.has(m) ? 'keyword' : /^\s*\(/.test(rest) ? 'fn' : 'plain'),
  ],
];

const CSS_RULES: Rule[] = [
  [/\/\*[\s\S]*?(\*\/|$)/y, 'comment'],
  [/'(?:\\.|[^\\'\n])*'?/y, 'string'],
  [/"(?:\\.|[^\\"\n])*"?/y, 'string'],
  [/@[\w-]+/y, 'keyword'],
  [/#[\da-fA-F]{3,8}\b/y, 'number'],
  [/-?\d*\.?\d+(?:px|em|rem|%|s|ms|deg|vh|vw|fr)?\b/y, 'number'],
  // «color:» — свойство, а «a:hover {» — селектор
  [/[\w-]+(?=\s*:(?!:))/y, (_m, rest) => (isSelector(rest) ? 'tag' : 'prop')],
  [/[\w-]+(?=\s*\()/y, 'fn'],
  [/[.#]?[A-Za-z][\w-]*(?=[^;{}]*\{)/y, 'tag'],
];

function isSelector(rest: string) {
  const brace = rest.indexOf('{');
  const end = rest.search(/[;}]/);
  return brace !== -1 && (end === -1 || brace < end);
}

const HTML_RULES: Rule[] = [
  [/<!--[\s\S]*?(-->|$)/y, 'comment'],
  [/<\/?[A-Za-z][\w-]*/y, 'tag'],
  [/\/?>/y, 'tag'],
  [/[\w-:@]+(?==)/y, 'attr'],
  [/"[^"]*"?/y, 'string'],
  [/'[^']*'?/y, 'string'],
];

export function langOf(lang: string | undefined): 'js' | 'css' | 'html' {
  const l = (lang ?? '').trim().toLowerCase();
  if (['css', 'scss', 'sass', 'less'].includes(l)) return 'css';
  if (['html', 'htm', 'xml', 'svg', 'vue'].includes(l)) return 'html';
  return 'js';
}

export function tokenize(code: string, lang?: string): Token[] {
  const kind = langOf(lang);
  const rules = kind === 'css' ? CSS_RULES : kind === 'html' ? HTML_RULES : JS_RULES;
  const out: Token[] = [];
  const push = (text: string, k: TokenKind) => {
    const last = out[out.length - 1];
    // соседние кусочки одного цвета склеиваем — меньше элементов на экране
    if (last && last.kind === k) last.text += text;
    else out.push({ text, kind: k });
  };

  let i = 0;
  while (i < code.length) {
    let matched = false;
    for (const [re, k] of rules) {
      re.lastIndex = i;
      const m = re.exec(code);
      if (m && m[0].length > 0) {
        const text = m[0];
        push(text, typeof k === 'function' ? k(text, code.slice(i + text.length, i + text.length + 40)) : k);
        i += text.length;
        matched = true;
        break;
      }
    }
    if (!matched) {
      push(code[i], 'plain');
      i++;
    }
  }
  return out;
}

/** угадать язык по самому коду: «<div…» — HTML, «.box { color: … }» без JS-слов — CSS, иначе JS */
export function guessLang(code: string): 'js' | 'css' | 'html' {
  const t = code.trim();
  if (!t) return 'js';
  if (t.startsWith('<')) return 'html';
  const looksCss = /^[^{};=()]*\{[^{}]*:[^{}]*;?[^{}]*\}/.test(t) || /^@(keyframes|media|import|font-face)\b/.test(t);
  const looksJs = /\b(const|let|var|function|return|document|window|console)\b|=>|\(\)/.test(t);
  return looksCss && !looksJs ? 'css' : 'js';
}

/** язык для запуска: если оставлен «js» по умолчанию, а код явно CSS/HTML — берём угаданный */
export function effectiveLang(lang: string, code: string) {
  const l = (lang ?? '').trim().toLowerCase();
  return !l || l === 'js' || l === 'javascript' ? guessLang(code) : lang;
}
