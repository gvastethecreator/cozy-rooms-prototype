# Project tracker

This repository has no GitHub remote. Project work lives as Markdown in `.scratch/cozy-rooms/`.

## Layout

- Spec: `.scratch/cozy-rooms/spec.md` (`PRD.md` remains a compatible name).
- Tickets: `.scratch/cozy-rooms/issues/<NN>-<slug>.md`, from `01`, in dependency order. One file per ticket. Never `tickets.md`. Never under `docs/`.
- Rejected requests: `.scratch/cozy-rooms/out-of-scope/<concept>.md`.
- `.scratch/planning/` is execution state, not a feature directory.
- `.scratch/wayfinder/` is for decision maps, not ordinary tickets.
- `.scratch/archive/` is for unique stale docs moved off the tree. Not tickets.

`.scratch/` is gitignored.

## Fields

Near the top of each ticket: `Category:` and `Status:` from `docs/agents/triage-labels.md`. `Execution:` is `queued`, `active`, `blocked`, or `finished`. Comments go under `## Comments`.

## Writes

Create the local file first. If a write stops early, keep that file and finish the same path on retry. Search `issues/` for the slug before creating a file. Do not add a second file for the same work.

A remote issue URL is source only. Record it as `Source: <url>`. Do not create, edit, label, comment on, or close a remote issue from this workflow.

## Publish and fetch

When a skill says to publish to the tracker, write under `.scratch/cozy-rooms/`. `/to-spec` writes `spec.md`. `/to-tickets` writes one `issues/<NN>-<slug>.md` per approved ticket. Do not write project artifacts under `.scratch/planning/`.

When a skill says to fetch a ticket, read the local file. If the user gives a remote URL, read it as source and update the matching local file before planning.

## Wayfinding

Used by `/wayfinder`.

- Map: `.scratch/wayfinder/<effort-slug>/map.md` with Destination, Notes, Decisions So Far, Not Yet Specified, Out Of Scope.
- Child ticket: `.scratch/wayfinder/<effort-slug>/tickets/<NNN>-<slug>.md` with `Type: research|prototype|grilling|task`, `Status: ready-for-agent|ready-for-human`, `Execution: queued|active|blocked|finished|out-of-scope`, `Blocked by:`.
- A ticket is unblocked when every id in `Blocked by` has `Execution: finished`.
- Frontier: queued tickets with no unresolved blocker and no active claim, in numeric order.
- Set `Execution: active` before work. On resolve, fill `## Answer`, set `Execution: finished`, and add a one-line pointer to the map's Decisions So Far.

## Upgrade

If writable GitHub Issues and a linked Project become available, rerun `/setup-project`. Migrate only open work. Keep finished local files as history.
