# Pokémon Node — Submission

## Approach

I started by reading the assignment and the existing codebase together with Claude Sonnet 4.6 to understand the conventions before writing any code. The goal was to produce a node that is indistinguishable in structure from the existing first-party nodes, not just something that works.

The node lives in `packages/nodes-base/nodes/Pokemon/` and consists of:

| File | Purpose |
| --- | --- |
| `Pokemon.node.ts` | Node class: `INodeTypeDescription` (UI schema) + `execute` (runtime logic) |
| `GenericFunctions.ts` | HTTP helpers: `pokeApiRequest`, `pokeApiRequestAllItems` |
| `Pokemon.node.json` | Codex metadata (category, documentation link) |
| `pokemon.svg` | Pokéball icon (no official SVG exists) |

The node is registered in `packages/nodes-base/package.json` under `n8n.nodes`.

### Key design decisions

**No credentials.** PokeAPI is fully public. Adding a credential file would be wrong.

**`usableAsTool: true`.** Makes the node callable from AI agent workflows — relevant to n8n's current product direction and costs nothing to add.

**Resource + operation pattern.** The task only requires one entity (Pokémon), so a flat "just operations" model would work. I used the resource/operation pattern anyway because it matches every other node in the codebase and makes future extension trivial. The tradeoff is one extra click in the UI.

**`getMany` with `returnAll` + `limit`.** PokeAPI paginates via `limit`/`offset`. The n8n convention is a `returnAll` toggle that iterates all pages, plus a `limit` field for bounded fetches. With ~1300 Pokémon, `returnAll` means ~13 requests at 100/page — acceptable.

**Raw response, no field filtering.** The full API response is returned. Nodes shouldn't make opinionated data-shaping decisions; users add a Set or Filter node for that.

**Error handling per item.** Each input item is processed in a `try/catch`. On failure: if `continueOnFail` is enabled the error is stored in the output item and processing continues; otherwise the error is re-thrown. This is the standard n8n pattern — it prevents one bad Pokémon name from crashing a whole workflow.

**Two error classes.** `NodeApiError` wraps HTTP failures (the API said no). `NodeOperationError` handles logic errors inside the node (unknown operation/resource). This is the correct split per n8n conventions.

**Name normalisation.** Input is `.toLowerCase().trim()` before being sent to the API. PokeAPI is case-sensitive and returns 404 for uppercase names.

**No node versioning.** The `v1/` subdirectory pattern is for nodes that have already shipped a breaking change. Starting flat (like the HackerNews node) is correct for a brand-new node.

---

## Assumptions

- The task is to integrate PokeAPI's Pokémon resource only (not items, berries, moves, etc.).
- "List Pokémon" means the `/pokemon` endpoint which returns name + URL per entry, not the full detail object. Users who want full details can chain a `Get` operation.
- The icon doesn't need to be official — a minimal SVG placeholder is fine.
- The node should follow the same patterns as existing nodes in `packages/nodes-base`, not take shortcuts because it's an exercise.

---

## How I tested it

**Unit tests (Jest, 7 tests):**

- `get` by name → calls `/pokemon/pikachu`
- `get` by numeric ID → calls `/pokemon/25`
- Name normalisation → `PIKACHU` is sent as `pikachu`
- Error re-thrown when `continueOnFail` is false
- Error stored in output when `continueOnFail` is true
- `getMany` with limit → returns first N results
- `getMany` with `returnAll` → calls the pagination helper

All HTTP calls are mocked with `jest.spyOn` on `GenericFunctions` — no real network requests.

**Quality gates:**

- `pnpm typecheck` — clean
- `pnpm lint` — clean (includes `validate-load-options-methods` and `validate-schema-versions` scripts)
- Biome pre-commit hook — clean

**Manual smoke test:**

Ran `pnpm dev` on Node.js 22, opened `http://localhost:5678`, created a workflow with the Pokémon node.

Verified:

- `Get` with name `pikachu` returns full Pokémon object
- `Get` with ID `25` returns the same object
- `Get Many` with limit 5 returns 5 entries
- `Get Many` with `returnAll` fetches all ~1300 entries

---

## What I'd do differently with more time

- **Workflow integration test** — add a `NodeTestHarness` + `nock` test that replays a full workflow execution against a mocked HTTP server, matching the pattern used by MailerLite, Linear, etc.
- **Retry logic** — `pokeApiRequestAllItems` makes ~13 sequential requests for a full fetch. PokeAPI has no documented rate limit but does throttle under load. A simple exponential backoff on 429 responses would make it production-safe.
- **`.nvmrc`** — add a repo-level `.nvmrc` file pinning Node.js 22 (separate PR) to prevent contributors from accidentally running `pnpm install` under the wrong Node version, which causes silent native addon failures.

---

## AI model used

**Claude Sonnet 4.6**, integrated directly in VS Code via the GitHub Copilot extension (agent mode).

I chose it because it's directly integrated into my editor and maintains full context across the session — file reads, terminal output, git state — without copy-pasting. This made it practical for a task that required understanding a large, unfamiliar codebase quickly.

The full list of task-relevant prompts is in `prompts.md`. The build-debugging detour (fixing a Node.js 22 incompatibility that blocked the build entirely) is documented separately in `SIDEQUEST.md`.

---

## Supplementary files

| File | Contents |
| --- | --- |
| `Steps.md` | Chronological working notes: initial plan, build failures encountered, implementation order, quality checks |
| `prompts.md` | All prompts sent to Claude that relate directly to the Pokémon node task |
| `SIDEQUEST.md` | Prompts and diagnosis for the unrelated build failures (`avsc@5.7.6` / Node.js 22 incompatibility) encountered before the task could begin |
