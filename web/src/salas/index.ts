// Registro de salas: `escena.ts` crea cada una por su id. Cada sala vive en su archivo y usa el kit de `comun.ts`.
import type { Escena } from '../datos';
import type { Sala } from './comun';
import { salaDeEstar } from './sala-de-estar';
import { bar } from './bar';
import { oficina } from './oficina';
import { biblioteca } from './biblioteca';
import { invernadero } from './invernadero';
import { arcade } from './arcade';

export type { AccionDePie, Interes, Lugar, Sala } from './comun';
export { CAPA_EFECTOS } from './comun';

export const ESCENAS: Record<Escena, { crear: () => Sala }> = {
  'sala-de-estar': { crear: salaDeEstar },
  bar: { crear: bar },
  oficina: { crear: oficina },
  biblioteca: { crear: biblioteca },
  invernadero: { crear: invernadero },
  arcade: { crear: arcade },
};
