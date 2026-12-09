# Triage fields

GitHub Issues carry one category label and one triage label. Local mirrors record the same values.

## Categories

| Canonical category | GitHub label | Meaning |
| --- | --- | --- |
| `bug` | `bug` | Existing behavior is wrong |
| `enhancement` | `enhancement` | New behavior or improvement |

## Statuses

| Canonical status | GitHub label | Meaning |
| --- | --- | --- |
| `needs-triage` | `needs-triage` | Maintainer evaluation required |
| `needs-info` | `needs-info` | Waiting for missing information |
| `ready-for-agent` | `ready-for-agent` | Fully specified, ready for an AFK agent |
| `ready-for-human` | `ready-for-human` | Requires human implementation or judgment |
| `wontfix` | `wontfix` | Deliberately not actioned |

## Project status

Exact `Status` values on Project `39` (`Cozy Rooms`):

| Workflow state | Project value |
| --- | --- |
| Queued | `Todo` |
| Active | `In Progress` |
| Finished | `Done` |

Update the GitHub label and local `Category:` or `Status:` field together. When work starts or finishes, update the Project item and local `Project status:` field together.

Local `Execution:` is separate from triage `Status:`. Use `queued`, `active`, `blocked`, or `finished`.

## Workflow labels

- `spec`: parent specification for implementation tickets.
- `wayfinder:map`: parent decision map.
- `wayfinder:research`, `wayfinder:prototype`, `wayfinder:grilling`, `wayfinder:task`: wayfinding sub-issue types (create lazily when used).
