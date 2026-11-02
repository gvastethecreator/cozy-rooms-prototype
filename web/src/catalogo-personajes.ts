// Pelvis/body contact points, measured on each 64×64 seated sprite.
// These are separate from the manifest's foot pivot. Right views mirror the left artwork.
export type ApoyoPersonaje = { punto: [number, number] };
export type DescriptorPersonaje = {
  nombre: string;
  apoyo: Record<'frente' | 'espalda' | 'izquierda' | 'derecha', ApoyoPersonaje>;
};

const personaje = (nombre: string, frente: [number, number], espalda: [number, number], izquierda: [number, number]): DescriptorPersonaje => {
  const punto = ([x, y]: [number, number]): ApoyoPersonaje => ({ punto: [x / 64, y / 64] });
  return { nombre, apoyo: { frente: punto(frente), espalda: punto(espalda), izquierda: punto(izquierda), derecha: punto([64 - izquierda[0], izquierda[1]]) } };
};

export const DESCRIPTORES: Record<string, DescriptorPersonaje> = {
  'babosa-bigotuda': personaje('Mustached Slug', [32, 49], [32, 50], [35, 56]),
  bocon: personaje('Bigmouth', [32, 48], [32, 49], [35, 54]),
  'bloque-gris': personaje('Gray Block', [32, 44], [32, 44], [37, 45]),
  'calcetin-grunon': personaje('Grumpy Sock', [32, 47], [32, 48], [35, 48]),
  'cangrejo-cascarrabias': personaje('Crabby Crab', [32, 48], [32, 49], [34, 50]),
  'carita-llorona': personaje('Teary Face', [32, 46], [32, 47], [35, 47]),
  clanky: personaje('Clanky', [32, 43], [32, 43], [37, 44]),
  'crt-besito': personaje('CRT Kiss', [32, 42], [32, 42], [37, 43]),
  'crt-carita': personaje('CRT Face', [32, 42], [32, 42], [37, 43]),
  'cubo-amarillo': personaje('Yellow Cube', [32, 48], [32, 49], [36, 49]),
  'dragoncito-hipo': personaje('Hiccup Dragon', [32, 47], [32, 48], [35, 49]),
  'gato-bloques': personaje('Block Cat', [32, 52], [32, 53], [34, 54]),
  'gato-sorpresa': personaje('Surprised Cat', [32, 51], [32, 52], [35, 56]),
  'germen-azul': personaje('Blue Germ', [32, 45], [32, 46], [35, 46]),
  goblin: personaje('Goblin', [32, 47], [32, 48], [35, 49]),
  influencer: personaje('Influencer', [32, 47], [32, 48], [35, 49]),
  'limo-ciclope': personaje('Cyclops Slime', [32, 48], [32, 49], [35, 50]),
  'migaja-monstruo': personaje('Crumb Monster', [32, 48], [32, 49], [35, 50]),
  moklo: personaje('Moklo', [32, 49], [32, 50], [36, 55]),
  'morado-sarcastico': personaje('Sarcastic Purple', [32, 43], [32, 44], [36, 44]),
  'mosca-negra': personaje('Black Fly', [32, 47], [32, 48], [35, 49]),
  'murcielago-albondiga': personaje('Meatball Bat', [32, 51], [32, 52], [35, 55]),
  'nube-grunona': personaje('Grumpy Cloud', [32, 50], [32, 51], [35, 54]),
  'ogro-grunon': personaje('Grumpy Ogre', [32, 48], [32, 49], [35, 51]),
  'ojo-flotante': personaje('Floating Eye', [32, 49], [32, 50], [35, 51]),
  orco: personaje('Orc', [32, 49], [32, 50], [35, 53]),
  pacman: personaje('Pacman', [32, 48], [32, 49], [36, 49]),
  pano: personaje('Pano', [32, 45], [32, 45], [35, 46]),
  'pato-depurador': personaje('Debug Duck', [32, 47], [32, 48], [37, 48]),
  pezpollo: personaje('Chickenfish', [32, 48], [32, 49], [35, 50]),
  'rana-turquesa': personaje('Turquoise Frog', [32, 43], [32, 43], [37, 44]),
  'red-baron': personaje('Red Baron', [32, 48], [32, 49], [35, 50]),
  'roca-tuerta': personaje('One-Eyed Rock', [32, 48], [32, 49], [35, 51]),
  'shader-boss': personaje('Shader Boss', [32, 45], [32, 46], [35, 46]),
  'tentaculo-timido': personaje('Shy Tentacle', [32, 46], [32, 47], [35, 48]),
  'tostadora-filosofa': personaje('Philosopher Toaster', [32, 47], [32, 48], [36, 48]),
  ventanilla: personaje('Little Window', [32, 51], [32, 52], [34, 53]),
  'yeti-frambuesa': personaje('Raspberry Yeti', [32, 47], [32, 48], [35, 50]),
};
