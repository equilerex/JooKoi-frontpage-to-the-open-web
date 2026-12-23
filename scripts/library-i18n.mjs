// Library translations: content/i18n/<doc path>.json maps each English text to
// its translations, { "Text": { "et": "...", "da": "..." } }. The content build
// adds new or changed English with empty values, drops text that is gone, and
// shows English wherever a value is empty. A piece of text is what sits between
// two block tags in the built HTML.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Code and the name shown in the language switch. Adding a line is the whole setup. */
export const LANGUAGES = { et: 'Eesti' };
export const TRANSLATION_LANGUAGES = Object.keys(LANGUAGES);

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const storeDir = join(root, 'content', 'i18n');

const INLINE_TAGS = new Set(
  'a abbr b br code del em i kbd mark s small span strong sub sup tspan'.split(' '),
);
const TAG = `<\\/?[a-zA-Z][^\\s/>]*(?:\\s+[^\\s"'=<>\\/]+(?:\\s*=\\s*(?:"[^"]*"|'[^']*'|[^\\s"'=<>\`]+))?)*\\s*\\/?>`;
const TOKEN = new RegExp(
  `<!--[\\s\\S]*?-->|<(style|script|pre)\\b[\\s\\S]*?<\\/\\1>|<div class="mermaid">[\\s\\S]*?<\\/div>|${TAG}|[^<]+|<`,
  'g',
);
const RAW = /^(<!--|<(style|script|pre)\b|<div class="mermaid">)/;
const ATTRIBUTE = /(\s(?:aria-label|alt|title)=")([^"]*)"/g;

const tagsOf = (value) => (value.match(new RegExp(TAG, 'g')) ?? []).sort().join('');

/** The translation, or '' when there is none or it lost a tag or link. */
function translationOf(source, key, memory) {
  const text = memory[key];
  if (!text) return '';
  if (tagsOf(source) === tagsOf(text)) return text;
  console.warn(`i18n: tags differ, showing English: ${key.slice(0, 60)}`);
  return '';
}

const keyOf = (source) => source.replace(/\s+/g, ' ').trim();

function tagName(token) {
  return /^<\/?([a-zA-Z][^\s/>]*)/.exec(token)?.[1]?.toLowerCase() ?? '';
}

function hasWords(source) {
  const visible = source
    .replace(/<code\b[\s\S]*?<\/code>/g, '')
    .replace(/<[^>]*>/g, '')
    .replace(/&#?\w+;/g, '');
  return /\p{L}/u.test(visible);
}

/** Index of each tag's partner inside the run; absent when unmatched. */
function pairTags(run) {
  const partners = new Map();
  const open = [];
  run.forEach((token, index) => {
    if (!token.startsWith('<') || token.endsWith('/>') || tagName(token) === 'br') return;
    if (!token.startsWith('</')) {
      open.push(index);
      return;
    }
    for (let i = open.length - 1; i >= 0; i--) {
      if (tagName(run[open[i]]) !== tagName(token)) continue;
      partners.set(open[i], index).set(index, open[i]);
      open.length = i;
      return;
    }
  });
  return partners;
}

/** [start, end) of the translatable part of a run: no wrapping or stray tags. */
function trimRun(run) {
  const partners = pairTags(run);
  let start = 0;
  let end = run.length;
  const strayTag = (i) => run[i].startsWith('<') && tagName(run[i]) !== 'br' && !partners.has(i);
  for (;;) {
    if (start >= end) return [start, end];
    if (!run[start].trim() || strayTag(start)) start++;
    else if (!run[end - 1].trim() || strayTag(end - 1)) end--;
    else if (partners.get(start) === end - 1 && end - start > 1) {
      start++;
      end--;
    } else return [start, end];
  }
}

/** Returns the translated HTML and every English key found in it, in page order. */
export function translateHtml(html, memory) {
  const keys = new Set();
  let translatedCount = 0;

  const lookup = (source) => {
    const key = keyOf(source);
    keys.add(key);
    const text = translationOf(source, key, memory);
    if (text) translatedCount++;
    return text;
  };

  const translateAttributes = (tag) =>
    tag.replace(ATTRIBUTE, (full, head, value) =>
      hasWords(value) ? `${head}${lookup(value) || value}"` : full,
    );

  let out = '';
  let run = [];
  const flush = () => {
    const [start, end] = trimRun(run);
    const inner = run.slice(start, end).join('');
    const source = inner.trim();
    let body = inner;
    if (source && hasWords(source)) {
      const text = lookup(source);
      if (text) body = inner.replace(source, () => text);
      else body = run.slice(start, end).map(translateAttributes).join('');
    }
    out +=
      run.slice(0, start).map(translateAttributes).join('') +
      body +
      run.slice(end).map(translateAttributes).join('');
    run = [];
  };

  for (const [token] of html.matchAll(TOKEN)) {
    const isText = !token.startsWith('<') || token === '<';
    if (isText || (!RAW.test(token) && INLINE_TAGS.has(tagName(token)))) {
      run.push(token);
      continue;
    }
    flush();
    out += RAW.test(token) ? token : translateAttributes(token);
  }
  flush();

  return { html: out, keys, translatedCount };
}

/** A whole plain string such as a title. */
export function translateLabel(source, memory, keys) {
  if (!source) return source;
  const key = keyOf(source);
  keys.add(key);
  return translationOf(source, key, memory) || source;
}

export function storeFile(name) {
  return join(storeDir, `${name}.json`);
}

/** One language's view of a store file: { english: translation }. */
export function memoryFor(store, language) {
  return Object.fromEntries(Object.entries(store).map(([key, value]) => [key, value[language]]));
}

/** Rewrite a store file to match the English. Returns untranslated counts per language. */
export function syncStore(name, store, keys) {
  const next = Object.fromEntries(
    [...keys].map((key) => [
      key,
      {
        ...store[key],
        ...Object.fromEntries(TRANSLATION_LANGUAGES.map((l) => [l, store[key]?.[l] ?? ''])),
      },
    ]),
  );
  if (keys.size > 0 && JSON.stringify(next) !== JSON.stringify(store)) {
    writeJson(storeFile(name), next);
  }
  return TRANSLATION_LANGUAGES.map((language) => ({
    language,
    name,
    total: keys.size,
    missing: Object.values(next).filter((value) => !value[language]).length,
  }));
}

export function readJson(file) {
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
}

export function writeJson(file, value) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}
