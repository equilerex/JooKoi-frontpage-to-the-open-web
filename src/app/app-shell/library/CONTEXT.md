# CONTEXT — library

updated: 2026-12-24

## What this is

`/library`: persistent **file tree on the left**, layered content on the right (decision 031). Landing/folder fill the pane; a **document** opens as a reader in the same pane, tree stays. `LibraryLayoutStore` (layout route providers) keeps tree scroll + filter text across drill-in. Opening a tile goes to that collection’s entry doc with `?expand=<collectionPath>`. Child order follows `reading-order` in the folder's `index.md`, else files A–Z, then subfolders A–Z. Document prose base is `0.8rem`. Crash-course path is `ai-tooling-crash-course-for-developers` (029). Entry doc is `README.md` (030). Shell `page--wide` for `/library`.

## Why it's built this way

Tree on the layout so every library URL keeps folder navigation. The right pane (`.library-body`) directly houses `<router-outlet />`. Document-to-document and folder-to-folder navigations are preserved in-place by `LibraryRouteReuseStrategy` (registered in `app.config.ts`), which checks `data.kind`. This allows `LibraryDocumentPage` to stay mounted and smoothly update its content via reactive signals and `linkedSignal` stale-while-revalidate without host remounts or DOM teardown. The ghost browse-underlay and CSS grid 1/1 hacks (formerly ADR 031) were dismantled. Filter text and tree scroll live in `LibraryLayoutStore`. Visible filter is `joo-console-input` on the layout. Shell VT is for Home/Search/Library only; library-internal skips VT.

## Gotchas

`index.md` is folder meta (survives sync). `README.md` is the entry document the crash-course tile opens (source still has `topic-index.md`; sync rewrites links to it and maps it to `README.md` and skips the source repo README). After crash-course edits: `pnpm run content:sync`. While a filter is active the tree renders node copies — folder expand toggles must use `Tree.getRootNode()`, not the raw `nodes` input. `?expand=` is kept on in-tree navigations that stay under that folder; dropped when you leave it. Old `/library/learn/...`, `/learn`, and `…/topic-index` URLs redirect into the real paths. Links inside a document are innerHTML, so `RouterLink` never sees them: `LibraryDocumentPage` adds the base path to `/library/...` and `#id` links and routes the clicks itself. Document `resource` uses TransferState `id: 'library-doc-html'` and keeps last HTML while loading — never swap painted content for a slower "Loading document" label. Sheet keeps `min-height` / empty slot so an empty load does not collapse `joo-paper-sheet`.

"Last edited" at the top of a document comes from `content/library/last-edited.json`, which the content build writes: a hash of the document's text and sidecars plus a date. When the hash changes, the date becomes today, so run `pnpm run content` and commit the file with the edit. Git dates are not used because CI checks out one commit.

## Languages

English is at `/library`, each translation at `/<lang>/library` (own route tree from `libraryRoutesFor`, so components never change language in place). Translations are `content/i18n/<doc>.json`, one object per English text holding every language. The content build adds new text with an empty value and drops text that is gone. An empty value renders English, and a page with nothing translated shows a notice. Interface text is listed in the content build and translated in `content/i18n/_ui.json`. Build internal links with `libraryCommands` / `libraryUrl`, never a literal `/library`. How to translate: `content/i18n/README.md`.

## Don't

Don't remove the tree from document views. Don't invent `##` folders. Don't read a sibling path from `pnpm build`.

**Designed docs (decision 040).** A `foo.html` beside `foo.md` in `content/library/` replaces the rendered body; doc meta carries `custom: true` and the page renders it through `bypassSecurityTrustHtml` (own `<style>`, inline SVG allowed; repo-authored only). `content:sync` only copies `.md`, so html survives. Pin `<!-- md-sha: xxxxxxxx -->` = first 8 hex of sha1 of the md; `pnpm run content` warns `STALE designed html` when it differs. Graphics with text go inline as `<svg>`: the translation step only reads the page html, so text in an `<img src="...svg">` file stays English. Art without text can go in `public/library-art/`, referenced without a leading slash.

Plain md docs get `.is-plain` styling (src/styles.css) and a generated banner img from `bannerHtml()` in the build script. Designed html docs skip both.

Sidecars next to a doc: `foo.top.html` (prepended), `foo.figs.html` (figures after named headings). Folder `index.md` `reading-order` drives tree and pager order. Hand-toggled folder state lives in `LibraryLayoutStore.folderOpen`. Figures in `foo.figs.html` carry a phone twin (`svg.fig-narrow` beside `svg.fig-wide`, swapped by CSS at 768px) or fall back to tap-to-enlarge (`ProseContentComponent` builds a `<dialog>` on `<body>`). Below 1024px the file tree opens from a small edge handle (`.library-tree-tab`, icon only, mid-height). See decision 040 addendum and `.agents/skills/library-figure-sidecars`.
