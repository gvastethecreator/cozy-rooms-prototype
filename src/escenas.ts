// Lightweight room catalog shared by the API, MCP and browser. No rendering imports.
export const ESCENAS = ['sala-de-estar', 'bar', 'oficina', 'biblioteca', 'invernadero', 'arcade'] as const;
export type Escena = (typeof ESCENAS)[number];
export const INFO_ESCENA: Record<Escena, { nombre: string; descripcion: string }> = {
  'sala-de-estar': { nombre: 'Living room', descripcion: 'A fire, soft seats and a cup of tea' },
  bar: { nombre: 'Bar', descripcion: 'Neon lights and late-night conversation' },
  oficina: { nombre: 'Office', descripcion: 'A shared desk for your next big idea' },
  biblioteca: { nombre: 'Library', descripcion: 'Books, warm lamps and quiet curiosity' },
  invernadero: { nombre: 'Greenhouse', descripcion: 'Sunlight, growing plants and a little rain' },
  arcade: { nombre: 'Arcade', descripcion: 'Glowing cabinets, games and friendly competition' },
};
