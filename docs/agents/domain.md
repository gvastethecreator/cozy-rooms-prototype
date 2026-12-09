# Domain docs

Single context. Published domain docs are `docs/spec.md` (product contract) and `docs/api.md` (HTTP and MCP contract). Read the relevant sections before changing code in that area.

## Also read when present

- `CONTEXT.md` at the repo root, or `CONTEXT-MAP.md` if it exists.
- `docs/adr/` for published decisions that touch the area.

If `CONTEXT.md`, `CONTEXT-MAP.md`, or `docs/adr/` is absent, proceed silently. `/grill-with-docs` creates them lazily when terms or decisions resolve.

## Where notes go

Keep tickets and in-flight architecture notes out of tracked `docs/`. Local tickets live in `.scratch/cozy-rooms/issues/`; operator architecture lives in `.scratch/architecture/`. `docs/adr/` is only for a published decision log.

## Vocabulary and ADRs

- Use glossary terms from `CONTEXT.md` when present; do not drift to synonyms.
- If a change contradicts an ADR, state the conflict explicitly instead of overriding silently.
