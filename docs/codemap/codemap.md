# Code map: cozy-rooms

Generated: 2026-12-03T21:06:35Z | Commit: `9c646f6fd5cd` | Schema: 2
Generation: `490a4547374c68137fd3fccf9f2e58d94d0e518a5c90175f52b5618e433187a4`
Scope: package.json, src, test, tsconfig.json, vitest.config.ts, web, worker-configuration.d.ts, wrangler.jsonc | Inventory: working-tree
Nodes: 144 | Edges: 687 | Flows: 0

## Coverage

- Analysis: **partial**; 128 analyzed of 130 included files.
- Configuration files: 2; omitted untracked files: 0.
- Unresolved references and analysis limits: 208.
- Static references and call paths do not prove runtime execution or test coverage.

## Modules

- `external:javascript:@cloudflare/vitest-plugin` | external | External | callers: vitest.config.ts, vitest.config.ts | callees: none | tests: 0 | entry: none
- `external:javascript:@modelcontextprotocol/server` | external | External | callers: src/mcp.ts | callees: none | tests: 0 | entry: none
- `external:javascript:agents` | external | External | callers: src/mcp.ts, src/mcp.ts | callees: none | tests: 0 | entry: none
- `external:javascript:cloudflare:test` | external | External | callers: test/legacy.test.ts, test/legacy.test.ts, test/notify.test.ts, test/notify.test.ts | callees: none | tests: 4 | entry: none
- `external:javascript:cloudflare:workers` | external | External | callers: src/limit.ts, src/room.ts, test/board.test.ts, test/fluency.test.ts | callees: none | tests: 10 | entry: none
- `external:javascript:cmu-pronouncing-dictionary` | external | External | callers: web/src/g2p.ts | callees: none | tests: 0 | entry: none
- `external:javascript:mermaid` | external | External | callers: web/src/diagram.ts | callees: none | tests: 0 | entry: none
- `external:javascript:node:fs` | external | External | callers: web/vite.config.ts, web/vite.config.ts | callees: none | tests: 0 | entry: none
- `external:javascript:node:path` | external | External | callers: web/vite.config.ts, web/vite.config.ts | callees: none | tests: 0 | entry: none
- `external:javascript:onnxruntime-web` | external | External | callers: web/src/tts-worker.ts, web/src/tts-worker.ts | callees: none | tests: 0 | entry: none
- `external:javascript:three` | external | External | callers: web/src/attachment-screen.ts, web/src/audit3d.ts, web/src/board-surface.ts, web/src/characters3d/actions.ts | callees: none | tests: 0 | entry: none
- `external:javascript:vite` | external | External | callers: web/vite.config.ts, web/vite.config.ts | callees: none | tests: 0 | entry: none
- `external:javascript:vitest` | external | External | callers: test/board.test.ts, test/board.test.ts, test/fluency.test.ts, test/fluency.test.ts | callees: none | tests: 12 | entry: none
- `external:javascript:zod` | external | External | callers: src/mcp.ts | callees: none | tests: 0 | entry: none
- `package.json` | module | Repository | callers: none | callees: none | tests: 0 | entry: none
- `src/board.ts` | module | Repository | callers: src/index.ts, src/room.ts, src/room.ts, test/board.test.ts | callees: none | tests: 1 | entry: none
- `src/common.ts` | module | Repository | callers: src/index.ts, src/index.ts, src/mcp.ts, src/mcp.ts | callees: src/scenes.ts, src/scenes.ts | tests: 10 | entry: none
- `src/game.ts` | module | Repository | callers: src/room.ts, src/room.ts, test/game.test.ts, test/game.test.ts | callees: none | tests: 1 | entry: none
- `src/index.ts` | module | Repository | callers: worker-configuration.d.ts | callees: src/board.ts, src/common.ts, src/common.ts, src/limit.ts | tests: 0 | entry: none
- `src/limit.ts` | module | Repository | callers: src/index.ts | callees: external:javascript:cloudflare:workers | tests: 0 | entry: none
- Showing 20 of 144 nodes. Query `impact --module <path>` or open the HTML hierarchy for the rest.

## Edges

- `src/common.ts` -> `src/scenes.ts` | imports
- `src/common.ts` -> `src/scenes.ts` | imports (type only)
- `src/index.ts` -> `src/board.ts` | imports
- `src/index.ts` -> `src/common.ts` | calls
- `src/index.ts` -> `src/common.ts` | imports
- `src/index.ts` -> `src/limit.ts` | imports
- `src/index.ts` -> `src/mcp.ts` | calls
- `src/index.ts` -> `src/mcp.ts` | imports
- `src/index.ts` -> `src/push.ts` | calls
- `src/index.ts` -> `src/push.ts` | imports
- `src/index.ts` -> `src/room.ts` | calls
- `src/index.ts` -> `src/room.ts` | imports
- `src/index.ts` -> `src/shared.ts` | calls
- `src/index.ts` -> `src/shared.ts` | imports
- `src/limit.ts` -> `external:javascript:cloudflare:workers` | imports
- `src/mcp.ts` -> `external:javascript:@modelcontextprotocol/server` | imports
- `src/mcp.ts` -> `external:javascript:agents` | calls
- `src/mcp.ts` -> `external:javascript:agents` | imports
- `src/mcp.ts` -> `external:javascript:zod` | imports
- `src/mcp.ts` -> `src/common.ts` | calls
- `src/mcp.ts` -> `src/common.ts` | imports
- `src/mcp.ts` -> `src/room.ts` | calls
- `src/mcp.ts` -> `src/room.ts` | imports
- `src/mcp.ts` -> `src/shared.ts` | imports
- `src/push.ts` -> `src/common.ts` | calls
- `src/push.ts` -> `src/common.ts` | imports
- `src/room.ts` -> `external:javascript:cloudflare:workers` | imports
- `src/room.ts` -> `src/board.ts` | calls
- `src/room.ts` -> `src/board.ts` | imports
- `src/room.ts` -> `src/common.ts` | calls
- `src/room.ts` -> `src/common.ts` | imports
- `src/room.ts` -> `src/game.ts` | calls
- `src/room.ts` -> `src/game.ts` | imports
- `src/room.ts` -> `src/mentions.ts` | calls
- `src/room.ts` -> `src/mentions.ts` | imports
- `src/room.ts` -> `src/push.ts` | calls
- `src/room.ts` -> `src/push.ts` | imports
- `src/room.ts` -> `src/replay.ts` | calls
- `src/room.ts` -> `src/replay.ts` | imports
- `src/room.ts` -> `src/shared.ts` | calls
- `src/room.ts` -> `src/shared.ts` | imports
- `src/shared.ts` -> `src/scenes.ts` | imports (type only)
- `test/board.test.ts` -> `external:javascript:cloudflare:workers` | imports
- `test/board.test.ts` -> `external:javascript:vitest` | calls
- `test/board.test.ts` -> `external:javascript:vitest` | imports
- `test/board.test.ts` -> `src/board.ts` | calls
- `test/board.test.ts` -> `src/board.ts` | imports
- `test/board.test.ts` -> `src/common.ts` | calls
- `test/board.test.ts` -> `src/common.ts` | imports
- `test/fluency.test.ts` -> `external:javascript:cloudflare:workers` | imports
- Showing 50 of 687 edges; JSON contains every edge and its evidence.

## Unknown

- `src/index.ts:307`: object-member-call-not-resolved (REACTIONS)
- `src/index.ts:409`: object-member-call-not-resolved (LINK_KINDS)
- `src/index.ts:409`: object-member-call-not-resolved (KEY)
- `src/index.ts:412`: object-member-call-not-resolved (LINK_KINDS)
- `src/index.ts:704`: object-member-call-not-resolved (ROOM_ID)
- `src/mcp.ts:69`: object-member-call-not-resolved (z)
- `src/mcp.ts:70`: object-member-call-not-resolved (z)
- `src/mcp.ts:71`: object-member-call-not-resolved (z)
- `src/mcp.ts:72`: object-member-call-not-resolved (z)
- `src/mcp.ts:73`: object-member-call-not-resolved (z)
- `src/mcp.ts:75`: object-member-call-not-resolved (z)
- `src/mcp.ts:76`: object-member-call-not-resolved (z)

## Flows

- no source-backed call path from a recognized trigger

## Architecture changes

- Nodes: +3 / -0; edges: +5 / -0.
- Boundary changes: 0; new cycles: 0.

## Read next

- Use `status` before relying on this generation.
- Use `impact --changed` for possible impact and related test evidence.
- Use `diff --before <model> --after <model>` for architecture changes.
