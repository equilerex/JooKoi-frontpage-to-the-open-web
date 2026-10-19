import type { ModeId } from './engine/core/pipeline';

/** A setting the user can change. Which ones show depends on the selected mode. */
export type StripperSettingId =
  | 'keepInfo'
  | 'jsonArrays'
  | 'sample'
  | 'textOnly'
  | 'keepClass'
  | 'mainOnly'
  | 'smartRename'
  | 'maxLen';

export interface StripperMode {
  readonly id: ModeId;
  readonly label: string;
  readonly hint: string;
  readonly settings: readonly StripperSettingId[];
}

const HTML_SETTINGS: readonly StripperSettingId[] = ['textOnly', 'keepClass', 'mainOnly'];

export const STRIPPER_MODES: readonly StripperMode[] = [
  {
    id: 'auto',
    label: 'Auto-detect',
    hint: 'Not sure, or a mix? Picks the cleaner from what you pasted. A paste with logs, JSON and code blocks is split and each part is cleaned on its own.',
    settings: ['keepInfo', 'jsonArrays', 'sample', ...HTML_SETTINGS, 'maxLen'],
  },
  {
    id: 'logs',
    label: 'Console / error log',
    hint: 'Keeps errors, warnings and stack traces. Merges repeated errors into one line with a count, drops timestamps and info chatter, collapses library stack frames.',
    settings: ['keepInfo', 'maxLen'],
  },
  {
    id: 'tests',
    label: 'Test results',
    hint: 'Drops passing tests. Keeps failures with their details, plus the totals line.',
    settings: ['keepInfo', 'maxLen'],
  },
  {
    id: 'json',
    label: 'JSON',
    hint: 'Long lists keep a few examples plus error rows and unusual rows, and the rest are summarised by their fields. Long strings are shortened.',
    settings: ['jsonArrays', 'sample', 'maxLen'],
  },
  {
    id: 'html',
    label: 'HTML',
    hint: 'Removes scripts, styles, hidden elements and most attributes, drops empty wrapper tags, and collapses repeated items such as list rows.',
    settings: [...HTML_SETTINGS, 'maxLen'],
  },
  {
    id: 'search',
    label: 'Search results (grep)',
    hint: 'file:line:text output. Caps the matches kept per file and keeps lines that look like errors.',
    settings: ['maxLen'],
  },
  {
    id: 'diff',
    label: 'Git diff',
    hint: 'Keeps the changed lines with a little context, drops index lines, and limits very large diffs.',
    settings: [],
  },
  {
    id: 'config',
    label: 'Config (YAML / TOML / INI)',
    hint: 'Removes comments and blank lines, folds repeated blocks, and drops bookkeeping fields from kubectl output.',
    settings: [],
  },
  {
    id: 'tabular',
    label: 'CSV / table',
    hint: 'Keeps the header and a few rows, then describes the columns of the rest.',
    settings: ['jsonArrays'],
  },
  {
    id: 'text',
    label: 'Plain text',
    hint: 'Keeps the most informative sentences, drops near-duplicates.',
    settings: [],
  },
  {
    id: 'code',
    label: 'Code outline',
    hint: 'JavaScript, TypeScript and Python. Keeps imports and signatures, replaces long function bodies with a one-line summary.',
    settings: [],
  },
  {
    id: 'errors',
    label: 'Frontend errors',
    hint: 'For a pile of console errors (Angular, React, Vue). Works out the most likely root cause and lists the rest as follow-on errors.',
    settings: [],
  },
  {
    id: 'shape',
    label: 'To TypeScript interfaces',
    hint: 'Turns data (JSON, YAML, XML, CSV) or declarations (TS, Python, Go, Java, SQL, GraphQL) into TypeScript interfaces.',
    settings: [],
  },
  {
    id: 'deobfuscate',
    label: 'Format / deobfuscate code',
    hint: 'Re-indents minified code with Prettier. Obfuscated or bundled JavaScript is unpacked first with webcrack (needs internet).',
    settings: ['smartRename'],
  },
];

/** Modes whose output does not change with the minified toggle, so they run once. */
export const SINGLE_RUN_MODES: ReadonlySet<ModeId> = new Set<ModeId>(['deobfuscate']);
