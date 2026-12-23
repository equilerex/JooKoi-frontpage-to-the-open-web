# AGENTS.md — JooKoi: Front Page to the Open Web

Project-level. Inherits from `~/.agents/AGENTS.md` (personal, cross-project, cross-provider) — do not restate anything from there. This file is the source of truth for this repo and is mostly pointers.

## What this is

A curated launcher and directory for the open web, for personal and small-community use. Not a business, not a competitor to search. It sends people to original sources rather than reproducing them.

Also the user's personal reference and experimenting ground for a modern Angular application.

Stage: **Phases 1 to 3 complete.** An Angular 22 workspace at the repo root: zoneless, strict, statically prerendered, deployed to GitHub Pages by CI. Live pages: home (launcher console), `/search`, `/library` (content pipeline plus file tree and reader), `/tools` (markdown preview, LLM cleanup), `/about` and the public `/calendar-sync` pages. The source dataset is authored in `sources/*.json` and compiled into `src/app/shared/curated-websites/`. Performance pass done (decisions 032, 033), lab numbers still above target on `/search` and LCP. Open work is in the items store, and the next planned slices are the open plans in `_architecture/plans/` (link verification step 2, browser search, SEO basics). Structure and rules: `_architecture/ARCHITECTURE.md`. Visual direction is mocked up in `features/design-theme/`.

## Build philosophy (the gate — read before proposing work)

**What the gate applies to:** pages, features and content. It does **not** apply to the foundation phases. A build system, architecture, testing setup and design system are the minimum starting point, and they get set up deliberately and properly up front — the Phase 1 plan (`_architecture/plans/implemented/2026-09-15-angular-foundation-phase-1.md`) is the worked example. Once the foundation is in place, everything built on top of it obeys the gate.

- **Minimal viable feature first, always.** Don't build a page, feature or content pipeline in advance of needing it. Accumulate features incrementally; let the repo's shape emerge from what's been built, not from an upfront design. Framework choice (Angular) already answers most of "what does a good repo look like" — don't re-litigate structure the framework settled, and don't re-litigate what `ARCHITECTURE.md` already settled either.
- **No scope creep during implementation.** If work branches into an additional feature or task, park it with the `jookoi-paper-trail` script (`add --status=parked`) and report it back. Do not pursue it inline.
- **Not a business.** No startup/corporate framing. No formal model-comparison process. No production-readiness pipeline built around prototype pages and features — CI and hosting are designed (`_architecture/ARCHITECTURE.md`) and built when the app is close to done, not now. Try one approach; if it causes a real problem, that's its own task later.
- **No tests for the sake of tests.** Add a test only if it adds real value to the LLM-assisted iteration loop. Not for future-proofing, not as stability insurance on something small enough that an agent is unlikely to break it. This is a proof-of-concept prototype; over-engineering against risks that haven't materialised is itself the thing to avoid.

This constrains scope and ceremony. It does not relax the personal layer's engineering stances — strict typing, explicit errors, compiler-as-correctness-gate still apply.

## Iteration loop (read before running anything)

Verification is cheap; rebuilding is not. Never pay for a full production build to look at one change.

**One mechanism per trigger. If a trigger already has a mechanism, do not add a second one for the same trigger — that is the failure mode this table exists to stop.**

| Trigger                                            | What runs                         | How                                                                                                                                                                                                                                                                                                                                                                                                    |
| -------------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Every save                                         | Typecheck + compile               | The watch dev server. Free and continuous; errors land in the terminal and the browser overlay. **This is the per-change gate.**                                                                                                                                                                                                                                                                       |
| End of a turn                                      | Lint + format, changed files only | `scripts/lint-changed.mjs` via a `Stop` hook. Automatic. **Never run lint or prettier by hand, and never list either as a task step.**                                                                                                                                                                                                                                                                 |
| Batch boundary                                     | Test suite                        | `pnpm run test:ci` once after a group of components. Not per component. Not per change.                                                                                                                                                                                                                                                                                                                |
| End of a UI project / investigating a paint glitch | Local UX smoke                    | Agent runs `pnpm run ux:smoke` **once** against the already running dev server — not per change, not mid-feature. Same class as `test:ci`: deliberate batch gate. Add a `SCENARIOS` row when shipping a new page. Occasional lab: `pnpm run ux:lab` on static preview (:4321). Plans: `implemented/2026-09-18-local-ux-quality-and-motion-system.md`, `implemented/2026-09-18-app-quality-harness.md`. |
| Production builds                                  | Never, in the agent loop          | CI (GitHub Actions) owns them. See the bullet below.                                                                                                                                                                                                                                                                                                                                                   |
| Any time                                           | Looking at the app                | The running dev server, by whoever holds the browser tools — in a delegated run, the controller, never the subagent writing the code.                                                                                                                                                                                                                                                                  |

The bullets below are the reasons behind it.

- **Keep a dev server running in watch mode for the whole session.** `pnpm start` on a fixed port, left up. Angular rebuilds in a few seconds and the browser updates itself. Do not boot a fresh server per change, per fix round, or per subagent — a server already running is always cheaper than one you start.
- **Never start a second dev server.** If the one on the fixed port is down, or its file watchers look dead, report that and stop. Do not boot another on a different port, and do not route around a process you cannot kill — a second server hides the first problem and splits the evidence across two of them.
- **Tests are written in bulk and run at a boundary.** Write a component's spec when you write the component; run the suite after a batch of them. A test run per change, per fix, or per component is the overhead this rule removes.
- **UI smoke is a project-end / glitch-hunt gate, not a per-turn habit.** Run `pnpm run ux:smoke` when a UI slice is finished or when chasing a reported flicker — not after every edit. Prefer chrome-devtools on the live app during the work. Do not start a second server for smoke.
- **Debug in the running browser, not through builds.** For a CSS or template change, look at the live page and read the live DOM and computed styles. A `getComputedStyle` probe answers in seconds what a build answers in minutes. Prefer chrome-devtools MCP when connected.
- **Never run a production build in the agent loop.** Not per task, not at a phase boundary, not at the end of the plan. The dev build is the whole feedback loop: it typechecks, compiles and prerenders nothing, and it answers every question about whether the code is broken. A production build adds exactly two things on top — bundle and component-style **budgets**, and **prerendering** — and both of those are continuous-integration's job. A budget overage or a prerender crash is a finding for a branch, reported by CI, fixed deliberately. Reproducing CI's build by hand duplicates that job and competes with the dev server for `.angular/cache`. The one exception is work whose subject _is_ the build — bundle analysis, budget tuning, prerender debugging. Then you are building on purpose; say so in the report.
- **The agent that writes a change does not verify it.** In a delegated run: the subagent writes code and reports what it changed and what it could not check; the controller looks at the app. This is not a courtesy, it is the fix for the actual failure — a subagent has no browser tools here (the browser lives in the main session), so if it is asked to be careful it will reach for the only feedback it has, and the only feedback it has is the build. Remove the reason to build and the build stops happening.
- **Report a blocker; do not route around it.** A wedged process, a dead watcher, a permission refusal, a missing tool — say so and stop. Every "clever" workaround in this repo's history (a second dev server, a bypassed licence generator, a hand-rolled verification harness) cost more than the blocker it dodged. A refusal that gets reported is a correct outcome, not a failure.
- **If you are building on purpose, do not stop the dev server to do it.** Measured 2026-09-15: `pnpm run build` with the server up exited 0, the server kept serving, and a mtime-only touch still triggered a watch rebuild. The two share `.angular/cache` — Angular exposes no way to separate them — so a build here is untidy rather than dangerous. If the cache ever does go stale, delete `.angular/cache` and restart.
- **`tsconfig.json` compiler options are read at server start.** Changing one needs a restart — a watch rebuild will not pick it up.
- **Experiment config is reverted inside the same task.** Confirm `git status` shows the file clean before committing.

## Where things are

| Need                                                         | File                                                                                                                                                      |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Product constraints, the four-claims gate                    | `.agents/context/principles.md`                                                                                                                           |
| What the product is (raw + parked ideas)                     | `.agents/context/product-concept.md`                                                                                                                      |
| Why this project exists                                      | `_architecture/plans/2026-08-22-founding-context.md`                                                                                                      |
| Dev-stack layers, repo naming, build sequence                | `_architecture/plans/implemented/2026-08-22-dev-stack-plan.md`                                                                                            |
| Critique of the concept, MVP call                            | `_architecture/plans/2026-08-22-discovery-phase-review.md`                                                                                                |
| Traps found the hard way                                     | `.agents/context/gotchas.md`                                                                                                                              |
| Live working set (now, parked, done, dropped items)          | `_architecture/items.yaml`, read and written only through the `jookoi-paper-trail` script                                                                 |
| Flushed items                                                | `_architecture/archive/items-YYYY-MM.yaml`                                                                                                                |
| Flushed TODO history                                         | `_architecture/archive/`                                                                                                                                  |
| Completed work log                                           | `llm-progress-complete.jsonl`                                                                                                                             |
| Whole-system architecture                                    | `_architecture/ARCHITECTURE.md`                                                                                                                           |
| How to build in `src/` (conventions, stores, tests)          | `.agents/context/engineering-guidelines.md`                                                                                                               |
| Access, tooling and instruction friction hit during sessions | `_architecture/workflow-friction-log.md`                                                                                                                  |
| Per-feature scoped context                                   | `features/<name>/CONTEXT.md`, `src/app/<area>/CONTEXT.md`                                                                                                 |
| Why a rule exists (background, not rules)                    | `_architecture/plans/decision-history/` (`index.md` first)                                                                                                |
| Page types and routes                                        | `_architecture/sitemap.yaml`                                                                                                                              |
| Visual direction, CSS tokens and mockups                     | `features/design-theme/`                                                                                                                                  |
| Motion recipes (durations, VT, pending-without-wipe)         | `src/app/shared/design-system/CONTEXT.md` (Motion recipes)                                                                                                |
| Local UX smoke (app-wide CLS / glitch / metrics)             | `pnpm run ux:smoke` → `scripts/ux-smoke.mjs` + `ux-smoke.budgets.json`                                                                                    |
| Lighthouse lab and per-commit baselines                      | `pnpm run ux:lab` (`-- --record`, `-- --compare`), static preview :4321; baselines in `_architecture/perf-baselines/`; CI runs `ux:lab:ci` (decision 033) |
| UX / motion / quality plans                                  | `_architecture/plans/implemented/2026-09-18-local-ux-quality-and-motion-system.md`, `_architecture/plans/implemented/2026-09-18-app-quality-harness.md`   |
| Codebase knowledge graph, god nodes, relationships           | `graphify-out/` (`graph.html`, `graph.json`, `GRAPH_REPORT.md`)                                                                                           |

`principles.md`, `product-concept.md` and `gotchas.md` in `.agents/context/` are gitignored, so a fresh clone does not have them. If one is missing, say so and continue without it.

## Knowledge graph (graphify)

A prebuilt knowledge graph covering code AST symbols, design tokens, architectural decisions, and visual mockups sits in `graphify-out/`. The folder is gitignored and built per machine. If it is missing, use `Grep` and targeted reads, or build it with `graphify update .` where graphify is installed.

### When to use it (nudges for agents)

Do not start with broad `grep` across the codebase or read multiple large files sequentially. Query the graph first:

- **Component & architecture discovery**: find which page, layout, or service owns a feature without guessing folder structure (`graphify query "<feature_or_symbol>"`).
- **Blast radius & refactoring impact**: inspect every symbol that depends on or calls a target before editing it (`graphify affected "<symbol>"`).
- **Cross-boundary connections**: see how two distant components or concepts connect across communities (`graphify path "<SymbolA>" "<SymbolB>"`).
- **Focused concept explanation**: extract a compact subgraph around an abstraction rather than loading full files into context (`graphify explain "<concept>"`).
- **Architectural overview & central hubs**: inspect `graphify-out/GRAPH_REPORT.md` for god nodes, community clusters, and cross-domain bridges.

### Running commands

Use the pinned python interpreter or direct CLI:

- Run query: `& (Get-Content graphify-out\.graphify_python) -m graphify query "<symbol_or_question>"`
- Run path: `& (Get-Content graphify-out\.graphify_python) -m graphify path "<SymbolA>" "<SymbolB>"`
- Run affected: `& (Get-Content graphify-out\.graphify_python) -m graphify affected "<Symbol>"`
- Visual exploration: open `graphify-out/graph.html` directly in the browser (static, zero-server).

### Maintenance & hooks

- **Git post-commit hook**: `.git/hooks/post-commit` automatically rebuilds changed AST code nodes in the background after each commit.
- **Incremental update**: run `graphify update .` during active multi-file editing to update the graph without committing.

## Conventions

- Paper trail follows `jookoi-paper-trail`: `_architecture/items.yaml` (live working set, script-owned, never hand-edited), `ARCHITECTURE.md`, `plans/` (design sessions, moved to `plans/archived-plans/` once built, older ones sit in `plans/implemented/`), `plans/decision-history/` (background on calls made outside a plan), `archive/` (flushed items and older markdown history). Folder-local `CONTEXT.md` beside code it describes.
- **Harness scratch is not the record.** A subagent-driven-development ledger, or any other progress file a harness owns, is scratch for one run: dispatch order, commit SHAs, which tasks are done. Nothing durable stays in it. A call made inside a plan goes to that plan, one made outside a plan to `plans/decision-history/` (`new-decision`), parked and live work to the items store, friction to `workflow-friction-log.md`. Write it at the moment it is decided, because a run's context is gone by the time it ends. Decision `016`.
- A call made outside a planning session, with reasoning, goes in `_architecture/plans/decision-history/NNN-slug.md` via the script's `new-decision`, numbered, never reused. Multi-part planning-session docs go in `_architecture/plans/YYYY-MM-DD-topic.md` (`new-plan`). Ship either in the same commit as the pattern it constrains.
- Skills live in `.agents/skills/<name>/SKILL.md` — provider-agnostic, plain markdown.
- Deterministic work goes in `scripts/`, not into a model's turn.
- After editing library content, run `pnpm run content`: it lists translations that need filling (`content/i18n/README.md`).
- `sources/` is human-authored data (editorial clock). `data/` is machine-observed data (fast clock).
- Log completed work to `llm-progress-complete.jsonl`; track outstanding work in the items store (`_architecture/items.yaml`).
- **Internal navigation must use Angular Router tooling (`RouterLink` / `Router.navigate`), never raw `href`.** Raw `<a href="/...">` triggers a full browser page load, wipes application and signal state, and breaks deployments on subpaths (like GitHub Pages) where root-relative URLs bypass `<base href>`. Raw `href` is reserved strictly for external outbound links (with `target="_blank"`).
- Gates are defined once, in the **Iteration loop** table above. Do not restate them in a task brief, a dispatch, a plan or a checklist — a second copy is how this repo ended up running lint and tests per change. UI verification during work: 390px and 1440px in the running browser. `ux:smoke` only at project end or when hunting a glitch. No lint or format by hand (the hook owns those); no test run outside a batch boundary; no production build at all — CI runs it.
