# Domain docs

Single context. The published domain docs are `docs/spec.md` and `docs/api.md`. Read those before exploring the area they cover.

## Also read when present

- `CONTEXT.md` at the repo root, or `CONTEXT-MAP.md` if it exists. A map points at one `CONTEXT.md` per context. Read the ones that match the topic.
- `docs/adr/` for decisions that touch the area. In a multi-context repo, also check `src/<context>/docs/adr/`.

If `CONTEXT.md`, `CONTEXT-MAP.md`, or `docs/adr/` is missing, proceed. Do not flag the absence. `/grill-with-docs` creates a glossary when terms resolve.

## Where notes go

Tickets and in-flight architecture notes stay out of `docs/`. Tickets: `.scratch/cozy-rooms/issues/`. Operator architecture: `.scratch/architecture/`. `docs/adr/` is only for a published decision log.

## Vocabulary

When a title, proposal, hypothesis, or test name uses a domain term, use the `CONTEXT.md` term when that glossary exists. If the term is missing, either the project does not use that word, or the glossary has a gap for `/grill-with-docs`.

If output contradicts an ADR, say so. Do not override it silently.
