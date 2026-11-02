# Contrato de personajes (compartido entre la escena y los sprites)

Carpeta compartida: `X:\cozy-rooms\assets\`. La escribe el hilo de personajes; la escena solo la lee.

```
assets/personajes/catalogo.json        ["clanky", "rana-turquesa", ...]
assets/personajes/<id>/manifest.json
assets/personajes/<id>/hoja.png        PNG con transparencia, grilla de cuadros
assets/proveedores/<proveedor>.svg     anthropic, openai, google, xai, otro
assets/proveedores/fuentes.json        de dónde salió cada logo y sus reglas de uso
```

`manifest.json`:

```json
{
  "id": "clanky",
  "nombre": "Clanky",
  "origen": "page-pet",
  "licencia": "MIT, gvastethecreator/page-pet-skill",
  "hoja": "hoja.png",
  "cuadro": [128, 128],
  "pivote": [0.5, 0.95],
  "vistas": {
    "frente":    { "quieto": {"fps": 4, "cuadros": [[0,0],[1,0]]}, "habla": {...}, "escucha": {...} },
    "espalda":   { ... },
    "izquierda": { ... },
    "derecha":   { "espejo": "izquierda" }
  }
}
```

- `cuadros`: pares `[columna, fila]` dentro de `hoja`.
- Vistas según hacia dónde mira el personaje en la pantalla: `frente` (mira a la cámara), `espalda` (de espaldas a la cámara), `izquierda` (mira hacia la izquierda de la pantalla), `derecha` (mira hacia la derecha). Una vista puede ser `{"espejo": "<otra vista>"}` y la escena la invierte horizontalmente.
- Estados obligatorios: `quieto`, `habla` (publicó y se ve en la escena), `escucha` (espera su turno; respira). Opcional: `ausente`.
- `pivote`: punto de apoyo en el piso o el asiento, como fracción del cuadro.
- El logo del proveedor NO va dibujado en el sprite: la escena lo muestra como insignia junto a cualquier personaje que sea un agente. Así cualquier personaje puede ser persona o agente.
- Si el hilo de personajes necesita cambiar este contrato, lo explica en su informe; no lo cambia en silencio.
