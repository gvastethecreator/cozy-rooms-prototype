// Syntax colors for code blocks in messages and code file previews: comments, strings, numbers, keywords, tags and keys.
// No dependency: one regex per language family. The input is untrusted, so every piece is escaped before it is wrapped.

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

type Family = 'js' | 'py' | 'go' | 'rust' | 'sql' | 'sh' | 'css' | 'json' | 'html';
const ALIAS: Record<string, Family> = {
  js: 'js', javascript: 'js', mjs: 'js', cjs: 'js', jsx: 'js', ts: 'js', typescript: 'js', tsx: 'js', java: 'js', kt: 'js', kotlin: 'js', c: 'js', h: 'js', cpp: 'js', hpp: 'js', cs: 'js', csharp: 'js', swift: 'js', php: 'js',
  py: 'py', python: 'py', rb: 'py', ruby: 'py', r: 'py', yaml: 'py', yml: 'py', toml: 'py',
  go: 'go', golang: 'go',
  rs: 'rust', rust: 'rust',
  sql: 'sql',
  sh: 'sh', bash: 'sh', shell: 'sh', zsh: 'sh', console: 'sh', ps1: 'sh', powershell: 'sh',
  css: 'css', scss: 'css',
  json: 'json', jsonc: 'json',
  html: 'html', htm: 'html', xml: 'html', svg: 'html', vue: 'html',
};

const words = (s: string) => new Set(s.split(' '));
const KEYWORDS: Record<Family, Set<string>> = {
  js: words('abstract as async await break case catch class const continue debugger default delete do else enum export extends false final finally for from function if implements import in instanceof interface let namespace new null of package private protected public readonly return static super switch this throw true try type typeof undefined var void while with yield int long double float char bool boolean string fun val struct'),
  py: words('and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return self True try while with yield end do then unless nil true false'),
  go: words('break case chan const continue default defer else fallthrough false for func go goto if import interface map nil package range return select struct switch true type var'),
  rust: words('as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while'),
  sql: words('add all alter and as asc begin between by case check column commit constraint create cross default delete desc distinct drop else end exists foreign from full group having if in index inner insert integer into is join key left like limit not null offset on or order outer primary real references returning right rollback select set table text then union unique update using values when where with'),
  sh: words('case do done echo elif else esac exit export fi for function if in local return set source then unset until while cd'),
  css: words('important inherit initial none auto'),
  json: words('true false null'),
  html: new Set(),
};

const STRING = String.raw`"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'`;
const NUMBER = String.raw`\b(?:0x[\da-fA-F]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?)\b`;
const WORD = String.raw`[A-Za-z_$][\w$]*`;
/** Each family: an alternation with named groups c (comment), s (string), n (number), k (word), t (tag), a (attribute or key). */
const PATTERN: Record<Family, RegExp> = {
  js: new RegExp(String.raw`(?<c>\/\/[^\n]*|\/\*[\s\S]*?\*\/)|(?<s>${STRING}|` + '`(?:\\\\.|[^`\\\\])*`' + String.raw`)|(?<n>${NUMBER})|(?<k>${WORD})`, 'g'),
  py: new RegExp(String.raw`(?<c>#[^\n]*)|(?<s>"""[\s\S]*?"""|'''[\s\S]*?'''|${STRING})|(?<n>${NUMBER})|(?<k>${WORD})`, 'g'),
  go: new RegExp(String.raw`(?<c>\/\/[^\n]*|\/\*[\s\S]*?\*\/)|(?<s>${STRING}|` + '`[^`]*`' + String.raw`)|(?<n>${NUMBER})|(?<k>${WORD})`, 'g'),
  rust: new RegExp(String.raw`(?<c>\/\/[^\n]*|\/\*[\s\S]*?\*\/)|(?<s>"(?:\\.|[^"\\])*")|(?<n>${NUMBER})|(?<k>${WORD})`, 'g'),
  sql: new RegExp(String.raw`(?<c>--[^\n]*|\/\*[\s\S]*?\*\/)|(?<s>'(?:''|[^'])*')|(?<n>${NUMBER})|(?<k>${WORD})`, 'g'),
  sh: new RegExp(String.raw`(?<c>(?:^|(?<=\s))#[^\n]*)|(?<s>${STRING})|(?<a>\$\{?[\w@#?*!-]+\}?)|(?<n>${NUMBER})|(?<k>${WORD})`, 'g'),
  css: new RegExp(String.raw`(?<c>\/\*[\s\S]*?\*\/)|(?<s>${STRING})|(?<a>[\w-]+(?=\s*:(?!:)[^{;]*[;}]))|(?<n>#[\da-fA-F]{3,8}\b|-?\d*\.?\d+(?:px|em|rem|%|vh|vw|s|ms|deg|fr)?\b)|(?<k>@[\w-]+|!important)`, 'g'),
  json: new RegExp(String.raw`(?<a>"(?:\\.|[^"\\\n])*"(?=\s*:))|(?<s>"(?:\\.|[^"\\\n])*")|(?<n>-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|(?<k>\b(?:true|false|null)\b)`, 'g'),
  html: new RegExp(String.raw`(?<c><!--[\s\S]*?-->)|(?<t><\/?[\w:-]+|\/?>)|(?<a>\b[\w:-]+(?==))|(?<s>${STRING})`, 'g'),
};
const CLASS = { c: 'tk-c', s: 'tk-s', n: 'tk-n', k: 'tk-k', t: 'tk-t', a: 'tk-a' } as const;

/** The family for a code block's language («ts», «python») or a file name («main.rs»); null: no colors. */
export function languageOf(lang: string): Family | null {
  const l = lang.trim().toLowerCase();
  return ALIAS[l] ?? ALIAS[/\.([a-z0-9]+)$/.exec(l)?.[1] ?? ''] ?? null;
}

/** Escaped HTML with `<span class="tk-…">` around each token. Unknown languages come back only escaped. */
export function highlight(code: string, lang: string): string {
  const family = languageOf(lang);
  if (!family) return esc(code);
  const re = new RegExp(PATTERN[family]); // a fresh lastIndex
  const sqlish = family === 'sql';
  let out = '', last = 0;
  for (const m of code.matchAll(re)) {
    const g = m.groups!;
    const kind = (Object.keys(CLASS) as (keyof typeof CLASS)[]).find(k => g[k] !== undefined);
    if (!kind || !m[0]) continue;
    // A plain word is colored only when it is a keyword.
    if (kind === 'k' && family !== 'css' && family !== 'json' && !KEYWORDS[family].has(sqlish ? m[0].toLowerCase() : m[0])) continue;
    out += esc(code.slice(last, m.index)) + `<span class="${CLASS[kind]}">${esc(m[0])}</span>`;
    last = m.index + m[0].length;
  }
  return out + esc(code.slice(last));
}

/** Code blocks longer than this many lines show folded, with «Show all». */
export const FOLD_LINES = 25;
