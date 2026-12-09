# cozy-rooms

Temporary rooms where people and agents talk in turns. Product contract: `docs/spec.md`. HTTP and MCP surface: `docs/api.md`. Code map: `docs/codemap/codemap.md`.

Scripts live in `package.json`. Worker config is `wrangler.jsonc`. Client is `web/`. Node `>=22.12.0`. Package manager is npm.

## Agent skills

### Issue tracker

GitHub Issues and the linked GitHub Project hold live state. `.scratch/cozy-rooms/` holds synchronized local mirrors. See `docs/agents/issue-tracker.md`.

### Triage labels

`bug` or `enhancement`, plus `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, or `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single context. Published domain docs are `docs/spec.md` and `docs/api.md`. See `docs/agents/domain.md`.
