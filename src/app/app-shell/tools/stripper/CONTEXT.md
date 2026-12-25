# tools/stripper

`/tools/stripper`, titled "LLM cleanup". Paste logs, JSON, HTML, code, diffs or config and get a smaller text for an LLM. Runs fully in the browser.

## Layout

- `stripper-tool.page.*`: the Source panel (what was pasted) and the Output panel (format, level, fine-tune, copy), built from design-system components. It draws state and passes input on.
- `engine/`: a synced copy of `src/engine/` in the standalone `jookoi-llm-fluffy-stripper` repo (github.com/equilerex/jookoi-llm-fluffy-stripper). It decides what is visible, what resets and what is remembered, and holds the texts of the report. Rules: `engine/CONTEXT.md`.

## Things to know

- Never edit `engine/` here. Change the standalone repo, commit there, then run `pnpm run stripper:sync`. The script refuses to overwrite a copy that was edited here, `--check` only verifies it. Prettier and ESLint skip the folder, because reformatting would count as an edit.
- The engine is imported statically. The route is its own chunk, and importing the engine needs no DOM, so prerendering works. Its parsers load on demand.
- Stored preferences are read after the first render. The prerendered page cannot know them.
- The Formatted output of packed code downloads an unpacker from jsDelivr, and Wakaru when renaming is on. The pasted text is not sent. Nothing else uses the network.
- The standalone app has "Show removed", a marked-up comparison. It needs CodeMirror, so it is left out here.
- Runtime dependencies of this chunk: `marked`, `prettier`, `@babel/parser`, `yaml`, `smol-toml`.
