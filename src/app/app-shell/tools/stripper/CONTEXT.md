# tools/stripper

`/tools/stripper`, titled "LLM cleanup". Paste logs, JSON, HTML, code, diffs or config and get a smaller text for an LLM. Runs fully in the browser.

## Layout

- `stripper-tool.page.*`: Angular UI built from design-system components. Debounced run on every input or setting change. The engine is imported dynamically, so it stays out of the tools index chunk.
- `stripper-modes.ts`: mode list, hints, and which settings each mode shows.
- `engine/`: the framework-free pipeline (`core/pipeline.ts` is the entry). Ported from the standalone `jookoi-llm-fluffy-stripper` repo (github.com/equilerex/jookoi-llm-fluffy-stripper). Its old Vite UI, CodeMirror diff panel and tests were not brought over.

## Things to know

- `engine/` is a one-time copy, not a submodule or package. Upstream fixes are not picked up automatically. It was adjusted to pass this app's strict flags (`noUncheckedIndexedAccess`, `noPropertyAccessFromIndexSignature`), behavior unchanged.
- Input shorter than the pipeline's gain threshold comes back unchanged. That is intended, not a bug.
- Deobfuscate mode fetches libraries from jsDelivr at run time: webcrack when the code looks bundled or obfuscated, Wakaru when "rename mangled names" is on. The pasted text is not sent. Other modes make no network calls.
- Runtime dependencies used only by this chunk: `prettier`, `@babel/parser`, `yaml`, `smol-toml`.
