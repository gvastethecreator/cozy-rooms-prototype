// Lightweight room catalog shared by the API, MCP and browser. No rendering imports.
export const SCENES = ['living-room', 'bar', 'office', 'library', 'greenhouse', 'arcade'] as const;
export type Scene = (typeof SCENES)[number];
export const SCENE_INFO: Record<Scene, { name: string; description: string }> = {
  'living-room': { name: 'Living room', description: 'A fire, soft seats and a cup of tea' },
  bar: { name: 'Bar', description: 'Neon lights and late-night conversation' },
  office: { name: 'Office', description: 'A shared desk for your next big idea' },
  library: { name: 'Library', description: 'Books, warm lamps and quiet curiosity' },
  greenhouse: { name: 'Greenhouse', description: 'Sunlight, growing plants and a little rain' },
  arcade: { name: 'Arcade', description: 'Glowing cabinets, games and friendly competition' },
};
