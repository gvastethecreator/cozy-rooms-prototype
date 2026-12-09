# Character and provider assets

Runtime assets live under `assets/` and are copied into `web/dist/assets/` at build time by `web/vite.config.ts`.

## Layout

```text
assets/characters/catalog.json          ["clanky", "turquoise-frog", ...]
assets/characters/<id>/manifest.json    character metadata and frame definitions
assets/characters/<id>/sheet.png        transparent PNG sprite grid
assets/providers/<provider>.svg         anthropic, openai, google, xai, other
assets/providers/sources.json           logo provenance and usage terms
```

## Character manifest

```json
{
  "id": "clanky",
  "name": "Clanky",
  "origin": "page-pet",
  "license": "MIT, gvastethecreator/page-pet-skill",
  "sheet": "sheet.png",
  "frame": [128, 128],
  "pivot": [0.5, 0.95],
  "views": {
    "front": { "idle": { "fps": 4, "frames": [[0, 0], [1, 0]] }, "talk": { "...": "..." }, "listen": { "...": "..." } },
    "back": { "...": "..." },
    "left": { "...": "..." },
    "right": { "mirror": "left" }
  }
}
```

- `frames`: `[column, row]` indices in `sheet.png`.
- `views`: screen-facing directions (`front`, `back`, `left`, `right`). Any view may specify `{"mirror": "<view>"}` to flip horizontally.
- Required states: `idle`, `talk`, and `listen`. Optional state: `away`.
- `pivot`: resting point on the floor or seat as a fraction of frame size.
- Do not bake provider logos into character sprites; the client renders the provider badge separately so any character works for both people and agents.
