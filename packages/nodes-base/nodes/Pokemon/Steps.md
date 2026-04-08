# Steps

I copied the assignment into a .md file and shared it with Claude Sonnet 4.6 which I have integrated in VS Code via the Anthropic Extension.

Upon opening the repo, the IDE gave me suggested extensions and warnings for multiple things, Vitest, python environment variables etc.

I installed the recommended extensions, but declined the other side-quests.
A few extensions kept giving errors, I disabled them to reduce the noise.

## My Prompt for Claude

Hello. I got an assignment for a role I am applying for. It's in assignment.md. Let's review it together, check the code that exists, and plan how we should approach this task. Consider tradeoffs and risks. And that I need to be able to fully understand, reason and explain the decisions made in the follow-up interview.

## The Plan

### What the task asks for

A new n8n node integrating pokeapi.co with two operations:

- List Pokémon — paginated list endpoint
- Get one Pokémon — by name or ID

### What we'd build

New directory: `packages/nodes-base/nodes/Pokemon/`

| File | Purpose |
| -- | -- |
| Pokemon.node.ts | Main node class (description + execute logic) |
| GenericFunctions.ts | pokeApiRequest helper (single HTTP abstraction) |
| Pokemon.node.json | Codex metadata (categories, doc links) |
| pokemon.svg | Icon (simple pokeball SVG) |

### PokeAPI behavior

The API is public, no auth needed. Two endpoints:

`GET https://pokeapi.co/api/v2/pokemon?limit=20&offset=0` → { count: 1350, next, previous, results: [{name, url}] }

`GET https://pokeapi.co/api/v2/pokemon/{name|id}` → large JSON with abilities, stats, types, sprites, moves, etc.

### Design decisions & tradeoffs

1. No credentials — PokeAPI is fully public. No credential file needed. This is simpler, and correct.

2. usableAsTool: true — n8n supports AI agent tool usage. Setting this flag makes the node work as a tool in AI workflows (relevant for n8n's current product direction).

3. One resource, two operations — The spec only asks for pokemon. We could model it as just operation (no resource picker) since there's one entity. Using resource + operation is the established pattern for scalability and matches every other node in the codebase. Since the interview will probe these decisions: the resource selector adds one click of friction but makes the schema consistent and extensible.

4. getMany with ReturnAll + Limit — PokeAPI paginates via limit/offset. The n8n pattern is a returnAll toggle (iterates pages until exhausted) plus a limit field. With 1350 Pokémon, returnAll=true means ~14 requests at 100/page — acceptable.

5. Raw response vs. filtered — We return the full API response. It's 50+ fields per Pokémon, but that's the right call: nodes shouldn't make opinionated data-shaping decisions. Users add a Set node to filter.

6. Error handling — PokeAPI returns 404 for unknown names. We wrap in try/catch per item and use NodeApiError, with continueOnFail support (standard n8n pattern: don't crash the whole workflow on one bad input).

7. No versioning (v1/ subdirectory) — That pattern is for nodes that have already shipped a breaking change. Starting fresh at v1 with the flat structure (like HackerNews) is correct.

### Risks

- **Rate limiting** — PokeAPI has no documented rate limits but does throttle. returnAll on a large run could hit this. Acceptable for an exercise; in production you'd add retries.
- **No tests without a running server** — Unit tests for HTTP nodes mock this.helpers.request. We can write one or two with nock for the interview.
- **Icon** — No official SVG. We'd create a minimal pokeball SVG or use a placeholder. This is cosmetic only.

### Recommended implementation order

1. GenericFunctions.ts (the API helper)
2. Pokemon.node.ts (description + execute)
3. Pokemon.node.json (metadata)
4. pokemon.svg (icon)
5. Register in package.json
6. Unit test
7. Manual smoke test with pnpm dev

## The Implementation

### Build failures (Node.js compatibility)

The first `pnpm build` failed with a misleading error:

```sh
ApplicationError: Class could not be found. Please check if the class is named correctly. { className: 'Kafka' }
```

Root cause: `avsc@5.7.6` (transitive dep via `@kafkajs/confluent-schema-registry` → Kafka node) calls `new buffer.SlowBuffer()` at module load time. `SlowBuffer` was removed in Node.js 22+. The VM isolation used by `n8n-generate-metadata` catches the `TypeError` and surfaces it as the misleading "class not found" error.

Fix: created `patches/avsc@5.7.6.patch` (backporting the fix from `avsc@5.7.9`) and registered it in `pnpm.patchedDependencies`. This was submitted upstream as [PR #28206](https://github.com/n8n-io/n8n/pull/28206) with associated [issue #28207](https://github.com/n8n-io/n8n/issues/28207).

A second issue: `sqlite3` native binary was missing. `sqlite3` uses N-API (`prebuild-install -r napi`), so binaries are forward-compatible across Node versions — but the `postinstall` download had silently failed during `pnpm install`. Running `prebuild-install -r napi` manually from the sqlite3 package directory resolved it.

After switching to Node.js 22 (via nvm) and applying both fixes: `Tasks: 57 successful, 57 total`.

### Pokemon node implementation

Followed the recommended order from the plan exactly:

1. **`GenericFunctions.ts`** — `pokeApiRequest` wraps `this.helpers.httpRequest` against `https://pokeapi.co/api/v2`, throwing `NodeApiError` on failure. `pokeApiRequestAllItems` paginates at 100/page via `limit`/`offset` until `offset >= count`.

2. **`Pokemon.node.ts`** — Node class with resource/operation selectors. One small refinement from the plan: `NodeOperationError` is used for unknown resource/operation branches (logic errors), while `NodeApiError` is used for HTTP failures in `GenericFunctions.ts`. This is the correct split per n8n conventions. Names are normalised to lowercase and trimmed before being passed to the API.

3. **`Pokemon.node.json`** — Codex metadata: category `Miscellaneous`, `primaryDocumentation` pointing to the PokéAPI docs.

4. **`pokemon.svg`** — Minimal pokéball SVG (no official asset exists).

5. **Registered** in `packages/nodes-base/package.json` under `n8n.nodes`.

6. **Tests** — 7 Jest unit tests covering: get by name, get by numeric ID, name normalisation to lowercase, error re-throw when `continueOnFail=false`, error stored in output when `continueOnFail=true`, limited list, return-all via pagination helper.

7. **Smoke test** — ran `pnpm dev`, opened `http://localhost:5678`, added the Pokémon node to a workflow. Both `Get` (pikachu, 25) and `Get Many` (limit + returnAll) returned correct data. Initial testing on a homeserver appeared to fail — confirmed to be a firewall blocking outbound requests to `pokeapi.co`, not a node bug.

### Quality checks

| Check | Result |
| --- | --- |
| `pnpm test` (Pokemon) | ✅ 7/7 passed |
| `pnpm typecheck` | ✅ Clean |
| `pnpm lint` (incl. schema + load-options validators) | ✅ Clean |
| Biome pre-commit hook | ✅ Clean |
| Manual UI smoke test | ✅ Get + Get Many both work |

One typecheck issue was caught and fixed: mock `params` objects in the test file were typed as `Record<string, unknown>` but `getNodeParameter` requires a narrower return type. Changed to `Record<string, string | number | boolean>`.

### What I'd do differently with more time

- Add a workflow-level integration test using `NodeTestHarness` + `nock` to intercept real HTTP calls
- Add retry logic in `pokeApiRequestAllItems` for rate-limit resilience on large `returnAll` runs
- Consider adding a `.nvmrc` to the repo root (separate PR) to prevent the Node version mismatch footgun for new contributors
