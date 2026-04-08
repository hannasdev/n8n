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

The first build takes a lot of time.

Build fails due to kafka dependency that is not compatible with Node v25. (SlowBuffer was removed in Node v10!).

Trying out v22 instead.

n8n-editor-ui - EPIPE error during build (Node v25.8.2 issue)
n8n-nodes-base - also failed

Found a claude plugin mentioned in /.claude/. Trying to set it up to get any potential benef
