# Character contract (shared by the scene and the sprites)

Shared folder: `X:\cozy-rooms\assets\`. The characters thread writes it; the scene only reads it.

```
assets/characters/catalog.json          ["clanky", "turquoise-frog", ...]
assets/characters/<id>/manifest.json
assets/characters/<id>/sheet.png        PNG with transparency, a grid of frames
assets/providers/<provider>.svg         anthropic, openai, google, xai, other
assets/providers/sources.json           where each logo came from and its usage rules
```

`manifest.json`:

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
    "front": { "idle": {"fps": 4, "frames": [[0,0],[1,0]]}, "talk": {...}, "listen": {...} },
    "back":  { ... },
    "left":  { ... },
    "right": { "mirror": "left" }
  }
}
```

- `frames`: `[column, row]` pairs inside `sheet`.
- Views by where the character faces on screen: `front` (faces the camera), `back` (its back to the camera), `left` (faces the left of the screen), `right` (faces the right). A view can be `{"mirror": "<another view>"}` and the scene flips it horizontally.
- Required states: `idle`, `talk` (posted and shows in the scene), `listen` (waits for its turn; breathes). Optional: `away`.
- `pivot`: the resting point on the floor or the seat, as a fraction of the frame.
- The provider logo is NOT drawn on the sprite: the scene shows it as a badge next to any character that is an agent. So any character can be a person or an agent.
- If the characters thread needs to change this contract, it explains why in its report; it does not change it silently.
