# Library translations

Each JSON file maps an English text to its translations. An empty value shows English on the site.

```json
{ "Last edited": { "et": "Viimati muudetud", "da": "" } }
```

One file per page, plus `_labels.json` (titles) and `_ui.json` (interface text).

1. Run `pnpm run content`. New or changed English appears with empty values.
2. Give a file to any AI with the text below, and save its answer over the file.
3. Run `pnpm run content` again and commit.

```text
Fill every empty value in this JSON. "et" is Estonian, "da" is Danish.
Do not change the keys or filled values. Keep HTML tags, links and <code> content
exactly as in the key. Keep product names, commands and file names in English.
Keep short entries (diagram labels) about as short as the English. Return only JSON.
Estonian terms: harness = harness (gen. harnessi), context engineering =
kontekstitehnika, skill = oskus, subagent = alamagent, sandbox = liivakast,
prompting = promptimine.
```

New language: add one line to `LANGUAGES` in `scripts/library-i18n.mjs`, for example `da: 'Dansk'`, and run `pnpm run content`.
