# Loop Engineering — Building Agent Loops That Actually Finish

Split out 2026-09-05 from `harness-engineering-vocabulary.md` on the user's call: a harness is the surrounding software, a loop is the specific practice of running one agent repeatedly toward a goal, and they deserve separate bite-size docs even though a loop always runs inside some harness. Recent term, possibly short-lived, possibly a lasting category, not yet settled either way.

Not about code review/verification tooling — for that, see [`review-and-verification-tooling.md`](./review-and-verification-tooling.md). This doc is about the "keep running the agent until the goal condition is met" pattern.

## What it actually is

Running the same agent in a cycle — see result, decide next step, act again — until a goal condition is met, instead of one single model call. The obvious naive version: just let the model keep going in one long session. In practice this doesn't hold up past a certain amount of work, which is the actual subject of loop engineering: not "how do you make a loop" (trivial), but "how do you make a loop that reliably finishes instead of drifting or lying about being done."

## Why plain looping fails

A source frequently misattributed on this point: it's *not* Anthropic's `effective-harnesses-for-long-running-agents` article arguing that looping alone is a core capability — that article argues close to the opposite. Direct quote: "compaction isn't sufficient. Out of the box, even a frontier coding model like Opus 4.5 running on the Claude Agent SDK in a loop across multiple context windows will fall short."

Its actual proposal is a **two-agent harness**, not a single loop:

- an **Initializer Agent** — runs once, first session, sets up scaffolding
- a **Coding Agent** — runs in subsequent sessions, makes incremental progress against state that was externalized by the first agent

The state that survives between fresh context windows lives in plain files, not in the model's memory or an automatic compaction summary: a `claude-progress.txt`, git commit history, a JSON feature-completion list.

The stated reason plain loops fail isn't infrastructure, it's a specific model behavior: Claude tends to "attempt to one-shot the app" and prematurely declare completion. A loop that trusts the model's own "I'm done" is a loop that stops early on hard tasks. The fix is giving the harness an explicit, externally-checkable definition of done, so the loop can verify completion itself instead of trusting self-report.

## Built-in loops in Claude Code

Added 2026-12-23. The external check described above is now a product feature, so try these before writing your own loop:

| Feature | What repeats | What stops it |
|---|---|---|
| [`/goal`](https://code.claude.com/docs/en/goal) | Claude keeps working turn after turn | A separate model checks your completion condition after every turn |
| `/loop` | One prompt, on an interval or self-paced | You, or the task being done |
| `Stop` hook | Claude is sent back to work when it tries to finish | Your own script, for example tests passing |
| Scheduled tasks | A fresh session on a schedule | The schedule |

`/goal` is the closest match to this doc: the model doing the work is not the one that decides it is done. The condition still has to be checkable. "All tests in `auth/` pass" works, "the code is clean" does not. Use a `Stop` hook when a script can decide, since a script can't be talked into a yes.

## The actionable shape

External progress file plus explicit, machine-checkable completion criteria the agent can't talk its way past. Cheap to build, no special infrastructure needed, just discipline about where state lives.

This repo already does this at two levels without having named it: the live store in `_architecture/items.yaml` at the project level, and planning records under `_architecture/plans/`. The practice predates the term; the term is just a name for something already working here.

## Open questions / weak sourcing

- Anthropic's context-engineering article and the long-running-agents article were both fetched and quoted directly during the original research pass — high confidence on the quotes above.
- A prior version of this research (from a secondary "dump" source) attributed "the agent loop as a core runtime capability" to that same Anthropic article — checked directly and found inaccurate, corrected above. Worth remembering that AI-search summaries sometimes misattribute a claim to a real source that actually argues something adjacent but different.
- Whether "loop engineering" survives as a distinct named term or gets folded back into general harness/agent design is unresolved as of this writing (2026-09).
