// Room registry: `scene.ts` creates each one by its id. Each room lives in its own file and uses the kit in `common.ts`.
import type { Scene } from '../data';
import type { Room } from './common';
import { livingRoom } from './living-room';
import { bar } from './bar';
import { office } from './office';
import { library } from './library';
import { greenhouse } from './greenhouse';
import { arcade } from './arcade';
import { meetingRoom } from './meeting-room';
import { tavern } from './tavern';

export type { StandingAction, Interest, Place, Room, Display, Surface } from './common';
export { EFFECTS_LAYER } from './common';

export const SCENES: Record<Scene, { create: () => Room }> = {
  'living-room': { create: livingRoom },
  bar: { create: bar },
  office: { create: office },
  library: { create: library },
  greenhouse: { create: greenhouse },
  arcade: { create: arcade },
  'meeting-room': { create: meetingRoom },
  tavern: { create: tavern },
};
