// Cinematic camera: a camera operator who picks shots like in a TV series, from the state of the scene (who
// talks, who reacts, the routines' pairs and groups, who walks and who uses an object). Whatever does not come from
// an event comes from the clock and the ids, like the routines: two people watching the same room see more or less the
// same shots.
//
// Language: in a chat for two, shot and reverse shot over the shoulder without crossing the axis (the camera always stays
// on the same side of the line between the two); in groups and games, a shot that sees every face and cuts to whoever
// reacts; for someone walking, a tracking shot that goes with them from the front; in close shots, a very light handheld
// camera. It cuts when someone starts talking, right before the big moment of a meeting (`moment()`), when
// someone reacts strongly or when a movement ends.
//
// Each shot tries several positions and keeps the first one that works: it sees the face of whoever it frames (or the
// profile, in group shots) and has a clear view. The view is tested with rays against the room meshes and
// with one cylinder per character, only when cutting (and every 0.3 s in the tracking shot).
import * as THREE from 'three';
import type { Character3D } from './characters3d';
import type { Display, Room } from './rooms';

export type Subject = { id: string; model: Character3D; talk: boolean };
/**
 * What the scene knows about the routines: the current pair, everyone in the meeting (with the third, if one joined) and
 * who reacted to the last turn.
 */
export type Context = { pair: { who: [Character3D, Character3D]; phase: string } | null; group: Character3D[]; reactors: Character3D[] };

/**
 * `entry`: the whole room at the start, slowly moving in. `wide`: the whole room from above a
 * corner. `talk`: a medium shot of the speaker that moves in by itself up to a close-up. `closeup`: a fixed close-up of
 * the speaker. `shoulder`: the speaker (or chatter) over the other's shoulder. `reaction`: whoever listens or reacts.
 * `listeners`: two who listened together. `two`: a pair (with the game, if they are playing). `group`: the three in a chat.
 * `follow`: whoever is standing, from the front. `detail`: the object someone uses (the TV, the coffee machine).
 * `portrait`: a medium shot of someone seated while nothing happens. `screen`: the room's display when an attachment arrives.
 */
export type ShotType = 'entry' | 'wide' | 'talk' | 'closeup' | 'shoulder' | 'reaction' | 'listeners' | 'two' | 'group' | 'follow' | 'detail' | 'portrait' | 'screen';
/** Shots of one person: they have to see the face. */
const SINGLE_SHOTS: readonly ShotType[] = ['talk', 'closeup', 'shoulder', 'reaction', 'portrait', 'follow'];
/** Shots of someone talking. */
const TALK_SHOTS: readonly ShotType[] = ['talk', 'closeup', 'shoulder'];
/** Handheld camera: how much it moves in each shot (the tighter ones, more). */
const HANDHELD: Partial<Record<ShotType, number>> = { closeup: 1, shoulder: 1, reaction: 0.9, talk: 0.7, portrait: 0.6, listeners: 0.5, two: 0.5, group: 0.4 };
/** Strong reactions: cut to whoever does them. End-of-turn ones (clapping, laughing) already have their reverse shot. */
const STRONG = new Set(['celebrate', 'lament', 'surprise']);
/** Game actions: the coverage shows the game and cuts to each player, instead of shot and reverse shot. */
const GAMES = new Set(['darts', 'pinball', 'remote', 'guitar', 'golf', 'chess', 'hockey', 'dance', 'bocce', 'pool', 'foosball', 'pingpong', 'board']);
type Request = { type: ShotType; who: Character3D[]; other: Character3D | null; key: string; corner?: number; item?: THREE.Vector2 };
type Framing = { pos: THREE.Vector3; lookAt: THREE.Vector3; fov: number };
/** `ignore`: characters that may be close to the lens. `cover`: of those, the ones that still cannot cover what is seen. */
type Candidate = Framing & Extra & { points: number; sees: THREE.Vector3[]; ignore: Character3D[]; cover?: Character3D[] };
/**
 * `dolly`: how much the camera moves toward what it frames during the shot (0 to 1); `arc`: how much it turns around
 * (rad). Both already tested with `works`. `back`, `covered` and `empty`: how long the back of whoever
 * it frames has been showing, someone has been stuck to the lens or no face of those in the shot is in the frame. `urgent`:
 * it came in through an urgent cut.
 */
type Shot = Request & Framing & { since: number; base: THREE.Vector3; startFace: THREE.Vector3; back: number; covered: number; empty: number; dolly: number; arc: number; urgent: boolean };
/**
 * What a candidate asks for besides `works`: `clean`, how much of the frame another character closer than
 * the subject may cover, wherever it looks; `table`, how much the furniture closer than the subject may take up; `inside`, points
 * that must fall inside the frame; `against`, characters whose meshes cannot cover any point in `sees`; `peek`, someone in the foreground
 * who may only show at the frame edge (see `peeks`), and with `over` must show there, as over the shoulder; `heads`, every head in the
 * frame whole or none (see `wholeHeads`).
 */
type Extra = { clean?: number; table?: number; inside?: THREE.Vector3[]; against?: Character3D[]; peek?: Character3D; over?: boolean; heads?: boolean };
/** Line between two characters (ordered by id) and the side the camera ended up on last time (0: none yet). */
type Axis = { key: string; a: THREE.Vector2; b: THREE.Vector2; side: number };

/** No shot lasts less than this (times the tone's `hold`). */
const MIN = 4;
/** Milliseconds a cut may spend testing takes in one frame; it goes on in the next one (see `Director.progress`). */
const BUDGET = 8;
/**
 * The room template's tone: `hold` stretches the shortest shot, `push` the dolly and the handheld camera, and without
 * `react` a strong reaction does not cut in. Work: longer, calmer takes; Game: quicker and more dramatic; Hangout: as it was.
 */
export const TONES = {
  hangout: { hold: 1, push: 1, react: true },
  work: { hold: 1.8, push: 0.5, react: false },
  game: { hold: 0.85, push: 1.6, react: true },
} as const;
export type Tone = keyof typeof TONES;
/** Whoever starts talking or reacts strongly is shown right away (the previous shot lasts at least this). */
const ON_TALK = 1.5;
/**
 * No shot lasts less than this, even if the take is ruined (from behind, covered, empty): until then, the aim keeps
 * reframing. Only a shot left without anyone cuts earlier.
 */
const MIN_SHOT = 1.5;
/** A shot that came in through an urgent cut lasts at least this, even if another urgent one arrives: they do not chain. */
const URGENT_GAP = 2.5;
/** A wide shot lasts this: it only reorients. */
const WIDE = 4;
/** With nothing to show, a wide shot only after this much time since the previous one. */
const WIDE_GAP = 25;
/** A follow shot gives way to a wide one after this time. */
const LENGTH = 11;
/** A cut that is not urgent waits at most this much longer for whoever is in the shot to finish walking. */
const WAIT = 4;
/** How long a new attachment waits for its shot (seconds): past that, it is no longer news. */
const SCREEN_WAIT = 12;
/** A replay take on the display: after this long (seconds), whoever sent the file, so a long take does not stay on the display. */
const SCREEN_HOLD = 4;
/**
 * Near plane of the close shots: hides the particles that pass right by the lens. Positions are picked
 * with nothing solid closer than `NEAR + 0.15 m` at the frame edge (see `works`), so it does not cut furniture.
 */
const NEAR = 0.45;
/** How far the camera can go (the room is 10 × 10). */
const EDGE = 4.6;
/** Shots of one person: the camera, at most this many degrees from the front. */
const FACE = 60;
/**
 * Group shots: each one, at most in profile; the one closest to the camera, never past profile (more than that, up
 * close, looks like a back view).
 */
const PROFILE = THREE.MathUtils.degToRad(105);
const NEAREST = THREE.MathUtils.degToRad(90);
/** A shot of one person that leaves them with their back turned (past this angle) for more than 0.7 s is redone or changed. */
const BACK = THREE.MathUtils.degToRad(110);

const V = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), d: new THREE.Vector3(), e: new THREE.Vector3(), f: new THREE.Vector3(), g: new THREE.Vector3() };
const ZERO = new THREE.Vector2();
const UP = new THREE.Vector3(0, 1, 0);
const cross = (a: THREE.Vector2, b: THREE.Vector2) => a.x * b.y - a.y * b.x;
const soft = (x: number) => x * x * (3 - 2 * x);
const rad = THREE.MathUtils.degToRad;
const degrees = THREE.MathUtils.radToDeg;
const clamp = THREE.MathUtils.clamp;
/** A fixed number from 0 to 1 for (a, b). */
function hash(a: number, b: number) {
  let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca6b)) >>> 0;
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
const textHash = (s: string) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) | 0, 7);

/**
 * Demo with `?shots=1`: every cut records the shots it tried and, for each one, how many positions each rule discarded
 * (`window.__shots`). `edge` and `ray` carry what was hit (`char:<id>` or the point, rounded to 10 cm), for checking.
 */
const LOG = typeof location !== 'undefined' && /[?&]demo=1/.test(location.search) && /[?&]shots=1/.test(location.search);
type Try = { type: ShotType; ok: boolean; why: Record<string, number>; who: string; other?: string };
export type CutLog = { t: number; plan: string | null; key: string; tries: Try[]; final: ShotType };
const shotLog: CutLog[] = [];
if (LOG) Object.assign(globalThis, { __shots: shotLog });
const where = (h: THREE.Intersection) => `${h.point.x.toFixed(1)},${h.point.y.toFixed(1)},${h.point.z.toFixed(1)}`;

/** A wall goes down when the camera is less than 1 m from it or on the other side (the room goes from -5 to 5). */
export const lidWall = (normal: THREE.Vector3, c: THREE.Vector3) => normal.x * c.x + normal.z * c.z > 4;

/** Character height: from the seat (or the floor, if standing) to the crown. Shots are measured in heights. */
const height = (m: Character3D) => Math.max(0.3, m.top(V.d).y - (m.seated ? m.group.position.y : 0));
/** Real center of the face in the world; without a face of its own, the crown minus a quarter of the height. */
function face(m: Character3D, v = new THREE.Vector3()) {
  m.face(v);
  if (v.distanceToSquared(m.top(V.f)) < 1e-6) v.y -= height(m) * 0.24;
  return v;
}
/** Average of the faces of `ms`. */
function facesCenter(ms: Character3D[], v = new THREE.Vector3()) {
  v.set(0, 0, 0);
  for (const m of ms) v.add(face(m, V.g));
  return ms.length ? v.divideScalar(ms.length) : v;
}
/** Where `v` falls in the frame height (-1 bottom, 1 top) with the camera at `pos` looking at `lookAt`. */
function heightInFrame(pos: THREE.Vector3, lookAt: THREE.Vector3, fov: number, v: THREE.Vector3) {
  const f = O.a.subVectors(lookAt, pos).normalize(), upAxis = O.b.crossVectors(O.b.crossVectors(f, UP).normalize(), f);
  const q = V.f.subVectors(v, pos);
  return q.dot(upAxis) / (Math.max(0.01, q.dot(f)) * Math.tan(rad(fov) / 2));
}
/**
 * Height of the aim for a camera at `pos` looking toward `at` (x and z), so the face goes at `faceAt` of the frame height and
 * the crown at most at `crown` (-1 bottom, 1 top): the exact tilt, so a face far below the crown (Clanky's TV, the toaster)
 * still fits. Null if the crown only fits with the face below the middle. `tan`: half-field tangent.
 */
function aim(pos: THREE.Vector3, at: THREE.Vector3, tan: number, f: THREE.Vector3, top: number, crown: number, faceAt: number) {
  const H = Math.hypot(at.x - pos.x, at.z - pos.z), z = ((f.x - pos.x) * (at.x - pos.x) + (f.z - pos.z) * (at.z - pos.z)) / H;
  const af = Math.atan2(f.y - pos.y, z), tilt = Math.min(Math.atan(faceAt * tan) - af, Math.atan(crown * tan) - Math.atan2(top - pos.y, z));
  return tilt < -af ? null : pos.y - Math.tan(tilt) * H;
}
const onFloor = (m: Character3D) => new THREE.Vector2(m.group.position.x, m.group.position.z);
const onFloor3 = (v: THREE.Vector3) => new THREE.Vector2(v.x, v.z);
/** Where the body faces, on the floor. */
const front = (m: Character3D) => new THREE.Vector2(Math.sin(m.group.rotation.y), Math.cos(m.group.rotation.y));
const heads = new WeakMap<Character3D, THREE.Object3D>();
/** Where the face looks, on the floor: the `head` bone (it turns toward the speaker) or, if there is none, the body. */
function gaze(m: Character3D) {
  let c = heads.get(m);
  if (!c) heads.set(m, c = m.group.getObjectByName('head') ?? m.group);
  const v = V.e.set(0, 0, 1).transformDirection(c.matrixWorld), r = new THREE.Vector2(v.x, v.z);
  return r.lengthSq() > 0.04 ? r.normalize() : front(m);
}
/** Angle between `dir` (normalized) and where `m`'s face looks. */
const faceAngle = (m: Character3D, dir: THREE.Vector2) => Math.acos(clamp(dir.dot(gaze(m)), -1, 1));
/** Radius of a character for covering and getting in the way: wide ones, like the ogre or the TV, more. */
const radio = (m: Character3D) => clamp(height(m) * 0.3, 0.24, 0.4);
const O = { a: new THREE.Vector3(), b: new THREE.Vector3() };
const boxes = new WeakMap<Character3D, { box: THREE.Box3; stamp: number }>();
/** Changes on every cut and every frame: the characters' boxes are recomputed once per stamp. */
let stamp = 0;
/** The world box of `m`'s meshes (with arms, hat and whatever it holds). */
function box(m: Character3D) {
  let c = boxes.get(m);
  if (!c) boxes.set(m, c = { box: new THREE.Box3(), stamp: -1 });
  if (c.stamp !== stamp) { c.box.setFromObject(m.group); c.stamp = stamp; }
  return c.box;
}
/**
 * What part of the frame (0 to 1) `m` covers seen from `pos` (its projected box), at what depth its center is and
 * where that center falls across the frame width (-1 to 1); `edge`: whether the frame edge cuts it. `f`, `right` and `up`:
 * the camera axes; `tx` and `ty`: half-field tangents.
 */
function occupies(m: Character3D, pos: THREE.Vector3, f: THREE.Vector3, right: THREE.Vector3, upAxis: THREE.Vector3, tx: number, ty: number) {
  const b = box(m), z = b.getCenter(O.b).sub(pos).dot(f);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, behind = 0;
  for (let i = 0; i < 8; i++) {
    const q = O.a.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).sub(pos);
    let zq = q.dot(f);
    // A corner behind the camera is projected as if it were right in front: it goes far away on its side of the frame
    // (someone beside the camera, off frame, covers nothing; someone stuck in front, everything).
    if (zq < 0.05) { behind++; zq = 0.05; }
    const x = q.dot(right) / (zq * tx), y = q.dot(upAxis) / (zq * ty);
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  if (behind === 8) return { part: 0, z, cx: 0, edge: false };
  const ox = Math.max(0, Math.min(1, x1) - Math.max(-1, x0)), oy = Math.max(0, Math.min(1, y1) - Math.max(-1, y0));
  return { part: (ox * oy) / 4, z, cx: (x0 + x1) / 2, edge: ox * oy > 0 && (behind > 0 || x0 < -1 || x1 > 1 || y0 < -1 || y1 > 1) };
}
/**
 * The top of the head: the crown or, if its meshes go above it (Clanky's TV, a hat), its box, at
 * most 35 % of the height higher (raised arms do not count).
 */
function ceiling(m: Character3D) {
  const c = m.top(new THREE.Vector3()).y;
  return Math.max(c, Math.min(box(m).max.y, c + height(m) * 0.35));
}
/** How much of the frame someone in the foreground with their back turned may cover. */
const OBSTACLE = 0.15;
/**
 * Someone is in the foreground only this much closer (m) than what is framed: whoever sits beside the speaker at a full table is part
 * of the shot, not in the way (the rays to the face still test that nobody covers it).
 */
const BESIDE = 0.35;
/**
 * The top of the head, at most at this height of the frame (-1 bottom, 1 top). `AIR`, in medium and
 * group shots: leaves room for the bubble above the head (about 95 px in a 730 frame). `CROWN`, in close-ups
 * and over-the-shoulder shots, where the bubble goes beside the face.
 */
const AIR = 0.68;
const CROWN = 0.85;
/**
 * Shots of one person: how much farther (with a longer lens, the same frame) and how much higher (in heights) the camera goes. First at
 * eye level or a little higher; then, around a full table, farther and from above in diagonal, over the heads of whoever sits between
 * (otherwise the neighbors stick to the lens).
 */
const LIFTS = [[1, 0], [1, 0.3], [1, 0.6], [1.5, 0.8], [1.5, 1.3], [2, 1.3], [2, 1.9]] as const;
/** The table in front of the subject: never more than half the frame (a third is normal, see `one`). */
const TABLE_MAX = 0.5;
/** Direction on the floor from `from` to `a`, normalized. */
const toward = (from: THREE.Vector2, a: THREE.Vector3) => new THREE.Vector2(a.x - from.x, a.z - from.y).normalize();
/** Does `m` have its back to a camera at `pos`? The face more than 100° away or the body more than 115°. */
const facingAway = (m: Character3D, pos: THREE.Vector3) => {
  const d = toward(onFloor(m), pos);
  return faceAngle(m, d) > rad(100) || Math.acos(clamp(d.dot(front(m)), -1, 1)) > rad(115);
};
/** Which side of the axis line `pos` is on (1 or -1; 0 right on it). */
const sideOf = (e: Axis, pos: THREE.Vector3 | THREE.Vector2) => {
  const x = pos instanceof THREE.Vector3 ? pos.z : pos.y;
  return Math.sign((e.b.x - e.a.x) * (x - e.a.y) - (e.b.y - e.a.y) * (pos.x - e.a.x));
};

/**
 * Current idle window: the wall clock in 30 s blocks, each split into four segments of different
 * length (between about 4 and 15 s). The same for everyone watching.
 */
function window() {
  const s = Date.now() / 1000, b = Math.floor(s / 30);
  const lengths = [0, 1, 2, 3].map(i => 1 + hash(b, 40 + i)), total = lengths.reduce((x, y) => x + y);
  let x = (s / 30 - b) * total, i = 0;
  while (i < 3 && x >= lengths[i]) x -= lengths[i++];
  return b * 4 + i;
}

export class Director {
  shot: Shot | null = null;
  /** Set from the room template (scene.ts `tone`). */
  tone: Tone = 'hangout';
  /** The last one who talked before the current speaker: the other one in the shot and reverse shot. */
  private previous: Character3D | null = null;
  private talked: Character3D | null = null;
  /** The last one who talked, even if there was silence afterwards. */
  private last: Character3D | null = null;
  /** End of the last turn: the reverse shot is shown once. */
  private end: { who: Character3D; t: number; seen: boolean } | null = null;
  /** Since when each one has been doing something next to an object (for the detail shot). */
  private doing = new Map<Character3D, number>();
  /** Since when each one has been doing a strong reaction. */
  private strong = new Map<Character3D, number>();
  /** Requests that found no position that works: not retried until the stored time. */
  private rejections = new Map<string, number>();
  /** The last shot of someone talking: to alternate shots and keep the shot and reverse shot. */
  private lastChat: { type: ShotType; who: Character3D; other: Character3D | null } | null = null;
  /** Which side of each duo's axis the camera ended up on (180° rule). Forgotten with a wide shot. */
  private axes = new Map<string, number>();
  /** The current meeting (a routines pair or group): since when, and whether it is a game. */
  private enc: { key: string; since: number; seed: number; game: boolean; limbs: Character3D[]; open: boolean } | null = null;
  /** Tracking of the current follow shot: where the camera goes and where it is walking, smoothed. */
  private stroll: { goal: THREE.Vector3; test: number; heading: THREE.Vector2; side: number } | null = null;
  /** The last two wide views (0 to 7), the latest first: the next one repeats neither. */
  private lastWides = [0, 0];
  /** When the last follow shot ended: two in a row of loose walkers get tiring. */
  private followEnd = -Infinity;
  /** When the last wide shot (or the entry) started. */
  private lastWide = -Infinity;
  private all: Character3D[] = [];
  private view = new THREE.Vector3();
  private ray = new THREE.Raycaster();
  private meshes: { o: THREE.Mesh; wall: Room['walls'][number] | null }[] = [];
  /** The meshes that cover in the current cut, with their world sphere (see `prepareCut`). */
  private pieces: { o: THREE.Mesh; c: THREE.Vector3; r: number; wall: Room['walls'][number] | null }[] = [];
  private q = new THREE.Vector3();
  private q2 = new THREE.Vector3();
  private q3 = new THREE.Vector3();
  private q4 = new THREE.Vector3();
  private q5 = new THREE.Vector3();
  private roomMeshes: Room | null = null;
  appearance = 16 / 9;
  /** The room: its meshes block the view. */
  room: Room | null = null;
  /** Distance from the camera to what it frames (for the one-pixel outline). */
  spotlight = 6;
  /** The most expensive cut (ms) since it was built: testing positions with rays. For checking. */
  cost = 0;
  /** The display with a new attachment, waiting for its shot; `since`: when it was first asked for (-1 not yet). */
  private board: { d: Display; since: number; key: string; shown?: boolean } | null = null;
  /** The replay take whose display shot already gave way to whoever sent the file (see `planned`). */
  private looked: string | null = null;
  /** Until when (`performance.now()`) the current cut may test takes in this frame: `BUDGET` across all its attempts (see `progress`). */
  private until = Infinity;
  /**
   * A cut that ran out of time goes on in the next frame where it stopped: how many takes of each shot (`trying`) are already
   * tested, and the request it was for (`late`). So a full room does not fall to the wide shot just because it has many takes to test.
   */
  private progress = new Map<string, number>();
  private trying = '';
  private late: string | null = null;
  /** With `?shots=1`: the shots tried in the current cut (see `LOG`). */
  private tries: Try[] = [];
  /** Counts one discarded position for `rule` in the shot being composed. */
  private no(rule: string) {
    if (LOG) { const w = this.tries.at(-1)?.why; if (w) w[rule] = (w[rule] ?? 0) + 1; }
    return false;
  }

  /**
   * The replay asks for each take's shot (`src/replay.ts`), so the film and the storyboard show the proposed one. It wins over the
   * director's own choice whenever it can be filmed (a two-shot needs someone to answer, the screen a new file); `key` changes per take.
   */
  plan: { shot: 'wide' | 'two' | 'close' | 'medium' | 'screen'; key: string; instant?: boolean } | null = null;

  /** A new attachment is on the room's display: a short shot of it once nobody is talking. */
  showScreen(d: Display) { this.board = { d, since: -1, key: `screen|${Math.round(performance.now())}` }; }

  /** Moves `cam` for this frame. `t`: scene seconds; the wall clock picks the idle shots. */
  frame(cam: THREE.PerspectiveCamera, held: Subject[], ctx: Context, t: number, dt: number, moving: boolean) {
    const talk = held.find(s => s.talk)?.model ?? null;
    if (talk !== this.talked) {
      if (talk && this.last && this.last !== talk) this.previous = this.last;
      if (this.talked && !talk) { this.end = { who: this.talked, t, seen: false }; }
      this.talked = talk;
      if (talk) this.last = talk;
    }
    this.all = held.map(s => s.model);
    const present = new Set(this.all);
    if (this.previous && !present.has(this.previous)) this.previous = null;
    if (this.last && !present.has(this.last)) this.last = null;
    const meeting = new Set<Character3D>([...(ctx.pair?.who ?? []), ...ctx.group]);
    for (const m of this.all) {
      if (m.stage === 'act' && m.target && !meeting.has(m)) { if (!this.doing.has(m)) this.doing.set(m, t); }
      else this.doing.delete(m);
      if (STRONG.has(m.currentAction ?? '')) { if (!this.strong.has(m)) this.strong.set(m, t); }
      else this.strong.delete(m);
    }
    for (const [key, until] of this.rejections) if (t > until) this.rejections.delete(key);

    const p = this.shot, age = p ? t - p.since : 0;
    const order = [...held].sort((a, b) => (a.id < b.id ? -1 : 1)).map(s => s.model);
    const lost = !p || p.who.some(m => !present.has(m)) || (!!p.other && !present.has(p.other));
    let want = this.request(held, ctx, talk, t);
    // The request has no take: something else from idle that is not a wide shot; if there is none either, the current shot stays
    // (a wide shot only if nothing else is left). While someone talks, never a shot of someone else: the current shot if it
    // includes them and, otherwise, the wide shot (the speaker shows and their bubble fits on top).
    if (this.rejections.has(want.key)) {
      if (talk) want = p && !lost && p.who.includes(talk) ? p : this.wide(want.key);
      else want = this.rest(order, t, true) ?? (p && !lost ? p : this.wide(want.key));
    }
    // Motivated cuts: whoever starts talking or reacts strongly comes in right away. The others wait their time and,
    // if someone in the shot is halfway along a path, until they arrive (unless the shot is exactly following them).
    const startsTalking = !!talk && want.who[0] === talk && p?.who[0] !== talk;
    // A new attachment on the display is also motivated: it comes right after whoever sent it finishes talking.
    const urgent = startsTalking || (TONES[this.tone].react ? /^(strong|moment|screen)\|/ : /^(moment|screen)\|/).test(want.key);
    // If everyone in the shot leaves, the shot has nobody left: it does not wait.
    const walking = !!p && p.type !== 'follow' && p.type !== 'wide' && p.type !== 'entry' && p.who.some(m => m.walking) && !p.who.every(m => m.walking);
    const arrived = p?.type === 'follow' && !p.who[0].walking;
    // Two urgent cuts in a row do not step on each other: the second waits for the first to last its time.
    const hold = MIN * TONES[this.tone].hold;
    const min = p?.type !== 'entry' && urgent ? (p?.urgent ? URGENT_GAP : ON_TALK) : arrived ? 2 : hold;
    const wait = !urgent && walking && age < hold + WAIT;
    // A shot of one person that left them with their back turned (they turned around, walked away), with someone stuck to the lens
    // or without any of its faces in the frame is changed. If the scene keeps asking for the same person (talking,
    // walking), another take; otherwise, whatever it asks for.
    const bad = !!p && age >= MIN_SHOT && (p.back > 0.7 || p.covered > 0.4 || p.empty > 0.6);
    // A redone take carries «@» in its key: it is still the same request.
    const current = p?.key.split('@')[0], same = want.key.split('@')[0] === current;
    if (bad && same && !p.key.includes('@')) want = { ...want, key: `${current}@${Math.round(t)}` };
    else if (bad) { this.rejections.set(current!, t + 6); if (same) want = this.rest(order, t, true) ?? this.wide(current!); }
    // The storyboard asks for each take's shot at once (`plan.instant`): no shot has to last its time.
    const now = !!this.plan?.instant && !!p && want.key !== p.key && (want.key.startsWith('plan|') || want.type === 'screen');
    if (lost || bad || now || (want.key !== current && want.key !== p.key && age >= min && !wait)) this.standing(() => this.cut(want, t, lost || bad, urgent));
    this.move(cam, t, dt, moving);
  }

  /** The shot the scene state asks for now. */
  private request(held: Subject[], ctx: Context, talk: Character3D | null, t: number): Request {
    const p = this.shot, age = p ? t - p.since : 0;
    // On entry: the whole room, moving in.
    if (!p) return { type: 'entry', who: [], other: null, key: 'entry', corner: Math.floor(hash(window(), 9) * 4) * 2 };
    const order = [...held].sort((a, b) => (a.id < b.id ? -1 : 1)).map(s => s.model);
    const planned = this.plan && this.planned(talk, t);
    if (planned) return planned;
    if (talk) {
      // While someone talks it does not cut: a phrase lasts at most 7 s.
      if (TALK_SHOTS.includes(p.type) && p.who[0] === talk) return p;
      // The other one in the chat: the one it talks to (`listener`, set by the routines: it is where the head turns, so over
      // their shoulder the face shows) or, if there is none, the previous speaker.
      const cand = this.aLookAtWho(talk) ?? talk.listener ?? this.previous, other = cand && cand !== talk && cand.position.distanceTo(talk.position) < 6.5 ? cand : null;
      // With someone it answers: almost always over their shoulder, and if the previous shot of the chat
      // was the reverse shot of this same duo, it stays on the other side. Otherwise, a medium shot or a close-up (by id and
      // the clock; the close-up does not repeat).
      const r = hash(talk.seed, Math.floor(Date.now() / 10000)), u = this.lastChat;
      const against = !!other && u?.type === 'shoulder' && u.who === other && u.other === talk;
      const type: ShotType = other && r < (against ? 0.85 : 0.55) ? 'shoulder' : u?.type === 'closeup' || r < 0.8 ? 'talk' : 'closeup';
      return { type, who: [talk], other, key: `${type}|${talk.id}|${other?.id ?? ''}` };
    }
    // A new attachment: once whoever sent it finishes their phrase, the display (it never cuts a speaker: that goes first).
    // Once its shot is on, it is not asked for again: the next request takes over after the usual 4 s (a new speaker, after 2.5 s).
    const b = this.board;
    if (b) {
      if (b.since < 0) b.since = t;
      // Once filmed it is not shown again (the replay's take of the display also counts).
      if (p.key === b.key || b.shown || t - b.since > SCREEN_WAIT) this.board = null;
      else return { type: 'screen', who: [], other: null, key: b.key };
    }
    // A meeting reaches its big moment (the glasses touching, the shot, the high five, the phone): if the camera
    // is on something else, it cuts to the meeting right before (less than 1.8 s left). Never in the middle of a phrase: this goes
    // after the speaker in the circle.
    const enc = this.meeting(ctx, t);
    if (enc && !p.who.some(m => enc.limbs.includes(m))) {
      const beak = enc.limbs.map(m => m.moment()).find(x => x && x.missing > 0 && x.missing < 1.8);
      if (beak) {
        const type: ShotType = enc.limbs.length > 2 ? 'group' : 'two';
        return { type, who: enc.limbs, other: null, key: `moment|${type}|${enc.key}`, item: this.itemOf(enc.limbs, enc.game) };
      }
    }
    // Someone reacts strongly (celebrates, laments, is surprised): cut to them, unless they are already in the shot.
    let strong: Character3D | null = null, since = -Infinity;
    for (const [m, d] of this.strong) if (t - d < 1.5 && d > since) { strong = m; since = d; }
    if (strong && !(SINGLE_SHOTS.includes(p.type) && p.who[0] === strong) && !(p.key.startsWith('strong|') && p.who.includes(strong))) {
      // Two strong reactions in a row (the first one's shot is still on): both together, instead of another cut.
      const ya = p.key.startsWith('strong|') ? p.who[0] : null;
      if (ya && ya !== strong && ya.position.distanceTo(strong.position) < 3) {
        const [x, y] = ya.id < strong.id ? [ya, strong] : [strong, ya];
        return { type: 'listeners', who: [x, y], other: null, key: `strong|${x.id}|${y.id}|${since}` };
      }
      const other = ctx.group.find(m => m !== strong) ?? ctx.pair?.who.find(m => m !== strong) ?? null;
      return { type: 'reaction', who: [strong], other, key: `strong|${strong.id}|${since}` };
    }
    const end = this.end;
    if (end && !end.seen && t - end.t < 6) {
      // Reverse shot: whoever reacted to the turn or, if nobody did, whoever was closest to the speaker. If another
      // listener is next to them, sometimes both together.
      const listeners = order.filter(m => m !== end.who && m.seated);
      const near = (a: Character3D) => (x: Character3D, y: Character3D) => x.position.distanceTo(a.position) - y.position.distanceTo(a.position);
      const l = ctx.reactors.find(m => listeners.includes(m)) ?? [...listeners].sort(near(end.who))[0];
      if (l) {
        const l2 = listeners.filter(m => m !== l && m.position.distanceTo(l.position) < 1.7).sort(near(l))[0];
        if (l2 && hash(Math.floor(end.t * 10), l.seed) < 0.5) return { type: 'listeners', who: [l, l2], other: end.who, key: `listeners|${l.id}|${l2.id}|${end.t}` };
        return { type: 'reaction', who: [l], other: end.who, key: `reaction|${l.id}|${end.t}` };
      }
    }
    // Someone starts using an object: a detail shot of the object.
    for (const [m, since] of this.doing) {
      if (t - since < 3.5 && m.target) return { type: 'detail', who: [m], other: null, key: `detail|${m.id}|${since}`, item: m.target.clone() };
    }
    const tired = p.type === 'follow' && age > LENGTH;
    const just = (p.type === 'wide' || p.type === 'entry') && age < WIDE;
    const pair = ctx.pair;
    if (pair && !just) {
      const [a] = pair.who;
      if (pair.phase === 'go') { if (a.walking && !tired) return this.following(a); }
      else if (enc) return this.coverage(enc, t);
    }
    const walks = order.find(m => m.walking && (!pair || !pair.who.includes(m)));
    // Follow shots of loose walkers: the current one continues; another, only 8 s after the previous one (chained ones get tiring).
    if (walks && !tired && !just && (p.type === 'follow' ? p.who[0] === walks : t - this.followEnd > 8)) return this.following(walks);
    if (just) return p;
    return this.rest(order, t)!;
  }

  /**
   * The current meeting (a routines pair or group, already in its game or chat), or null. Whoever is still walking to
   * join does not count; when they arrive, the meeting changes and the coverage starts again with a shot of everyone.
   */
  private meeting(ctx: Context, t: number) {
    const pair = ctx.pair;
    if (!pair || pair.phase === 'go') return null;
    const limbs = (ctx.group.length > 2 ? ctx.group : pair.who).filter(m => !m.walking);
    if (limbs.length < 2) return null;
    const key = limbs.map(m => m.id).join('|');
    if (this.enc?.key !== key) this.enc = { key, since: t, seed: textHash(key), game: false, limbs, open: false };
    this.enc.limbs = limbs;
    if (limbs.some(m => GAMES.has(m.currentAction ?? ''))) this.enc.game = true;
    return this.enc;
  }

  /** The game object (where the first player looks), if it is a game. */
  private itemOf(ms: Character3D[], game: boolean) {
    return game ? ms.find(m => m.stage === 'act' && m.target)?.target?.clone() : undefined;
  }

  /**
   * Coverage of a meeting, in segments of 4 to 6.5 s (by meeting and segment number): every three segments, a
   * shot of everyone (with the game, if they play); in between, in a chat, over the shoulder of whoever says their
   * phrase (`talking`) toward the one they talk to, so shot and reverse shot follow the chat; in a game, each player
   * from the front.
   */
  private coverage(enc: NonNullable<Director['enc']>, t: number): Request {
    const ms = enc.limbs;
    let i = 0, x = t - enc.since;
    for (let l = 4 + 2.5 * hash(enc.seed, 0); x >= l; l = 4 + 2.5 * hash(enc.seed, ++i)) x -= l;
    const ids = enc.key;
    // The shot of everyone goes first even if its segment has already passed (the camera was on something else).
    if (i % 3 === 0 || !enc.open) {
      const type: ShotType = ms.length > 2 ? 'group' : 'two';
      return { type, who: ms, other: null, key: `${type}|${ids}|${i}`, item: this.itemOf(ms, enc.game) };
    }
    const j = Math.floor(i / 3) * 2 + (i % 3) - 1;
    const speaker = enc.game ? undefined : ms.find(m => m.talking());
    const a = speaker ?? ms[j % ms.length], b = (speaker && speaker.partners.find(m => ms.includes(m))) ?? ms[(ms.indexOf(a) + 1) % ms.length];
    const type: ShotType = enc.game ? 'reaction' : 'shoulder';
    return { type, who: [a], other: b, key: `${type}|${a.id}|${b.id}|${ids}|${i}` };
  }

  /** Who `m` is looking at now: the closest to its gaze, within 30° and 6.5 m. */
  private aLookAtWho(m: Character3D) {
    const mi = gaze(m).clone(), p = onFloor(m);
    let best: Character3D | null = null, ang = rad(30);
    for (const o of this.all) {
      if (o === m || o.position.distanceTo(m.position) > 6.5) continue;
      const a = Math.acos(clamp(mi.dot(toward(p, o.group.position)), -1, 1));
      if (a < ang) { ang = a; best = o; }
    }
    return best;
  }

  /** Follow `m`: the current shot if it already follows it (even if it was redone from another side). */
  private following(m: Character3D): Request {
    const p = this.shot;
    return p?.type === 'follow' && p.who[0] === m ? p : { type: 'follow', who: [m], other: null, key: `follow|${m.id}` };
  }

  /**
   * With nothing to show: by clock windows, the whole room, the portrait of someone seated or two who are
   * seated next to each other. Two windows in a row do not repeat the same option, and a wide shot only comes `WIDE_GAP`
   * after the previous one. Skips what was rejected; with `noWide`, null if nothing is left.
   */
  private rest(order: Character3D[], t: number, noWide = false): Request | null {
    const w = window(), seated = order.filter(m => m.seated);
    if (!noWide && (!seated.length || (hash(w, 3) < 0.2 && t - this.lastWide > WIDE_GAP))) return this.wide(String(w));
    if (!seated.length) return null;
    const options: Request[] = seated.map(m => ({ type: 'portrait', who: [m], other: null, key: `portrait|${m.id}` }));
    seated.forEach((a, i) => {
      const b = seated.slice(i + 1).find(x => x.position.distanceTo(a.position) < 1.7);
      if (b) options.push({ type: 'listeners', who: [a, b], other: null, key: `listeners|${a.id}|${b.id}` });
    });
    // If there is no portrait or pair of seated characters that works, over the shoulder of whoever each one looks at (before a wide shot).
    const n = options.length;
    for (const a of seated) {
      const b = this.aLookAtWho(a);
      if (b) options.push({ type: 'shoulder', who: [a], other: b, key: `shoulder|${a.id}|${b.id}|rest` });
    }
    const pick = (k: number) => Math.floor(hash(k, 5) * n);
    let i = pick(w);
    if (i === pick(w - 1)) i = (i + 1) % n;
    for (let k = 0; k < options.length; k++) { const o = options[k < n ? (i + k) % n : k]; if (!this.rejections.has(o.key)) return o; }
    return noWide ? null : this.wide(String(w));
  }

  /**
   * The current wide shot or a new one that does not repeat the previous two: it rotates through eight views (four
   * corners, high and far or low and closer, see `compose`) and skips one or four depending on the request.
   */
  /** The replay's shot for this take, or null when it cannot be filmed now (then the director chooses). */
  private planned(talk: Character3D | null, t: number): Request | null {
    const { shot, key } = this.plan!;
    if (shot === 'wide') return this.shot?.key === `plan|${key}` ? this.shot : { ...this.wide(key), key: `plan|${key}` };
    if (shot === 'screen') {
      // A long take: after `SCREEN_HOLD` on the display, whoever sent the file while they say their message, until the next take.
      const s = this.shot;
      if (s?.type === 'screen' && s.key === this.board?.key && t - s.since >= SCREEN_HOLD) this.looked = key;
      if (this.looked === key) return talk ? { type: 'talk', who: [talk], other: null, key: `plan|${key}|sender` } : null;
      return this.board ? { type: 'screen', who: [], other: null, key: this.board.key } : null;
    }
    if (!talk) return null;
    const cand = this.aLookAtWho(talk) ?? talk.listener ?? this.previous, other = cand && cand !== talk && cand.position.distanceTo(talk.position) < 6.5 ? cand : null;
    // A two-shot with nobody close enough to answer: the speaker alone.
    const type: ShotType = shot === 'two' && other ? 'shoulder' : shot === 'close' ? 'closeup' : 'talk';
    return { type, who: [talk], other, key: `plan|${key}` };
  }

  private wide(seed: string): Request {
    if (this.shot?.type === 'wide') return this.shot;
    let corner = (this.lastWides[0] + 1 + Math.floor(hash(textHash(seed), 7) * 2) * 3) % 8;
    while (this.lastWides.includes(corner)) corner = (corner + 1) % 8; // neither the last nor the one before
    return { type: 'wide', who: [], other: null, key: `wide|${corner}`, corner };
  }

  /** A shot's duo, if it has an axis: whoever is framed and the other in the chat, or the pair of the two-shot. */
  private duo(q: Request): [Character3D, Character3D] | null {
    if (q.other && (TALK_SHOTS.includes(q.type) || q.type === 'reaction')) return [q.who[0], q.other];
    return (q.type === 'two' || q.type === 'listeners') && q.who.length === 2 ? [q.who[0], q.who[1]] : null;
  }

  /** The axis between `x` and `y` and the camera side in the duo's previous shots. */
  private axis(x: Character3D, y: Character3D): Axis {
    const [a, b] = x.id < y.id ? [x, y] : [y, x], key = `${a.id}|${b.id}`;
    return { key, a: onFloor(a), b: onFloor(b), side: this.axes.get(key) ?? 0 };
  }

  /**
   * Hard cut: camera moves happen inside each shot (see `move`). If no take works, the current
   * shot stays; if it must cut no matter what (`forced`: the shot was left without anyone, with a back view or covered), a wide shot.
   */
  private cut(q: Request, t: number, forced: boolean, urgent: boolean) {
    const t0 = performance.now();
    this.until = t0 + BUDGET;
    if (this.late !== q.key) { this.tries = []; this.progress.clear(); }
    this.late = null;
    this.prepareCut();
    if (this.shot?.type === 'follow') this.followEnd = t;
    let take = this.compose(q);
    // No take: over the shoulder gives way to a shot of one person; medium shot and close-up take turns; the
    // shot of everyone in a meeting, to each of the first two, from the front.
    const talk = !!this.talked && q.who[0] === this.talked;
    const [a, b] = q.who;
    // In a meeting, if none of that works, the shot of everyone.
    const enc = this.enc && this.enc.limbs.includes(a) ? this.enc : null;
    const all: Request[] = enc && !talk && (q.type === 'shoulder' || q.type === 'reaction') ? [{ ...q, type: enc.limbs.length > 2 ? 'group' : 'two', who: enc.limbs, other: null, item: this.itemOf(enc.limbs, enc.game) }] : [];
    // The shot of everyone (or of two) without a take: over each one's shoulder toward the other, and otherwise each one alone.
    // The speaker is always in the frame: if no take of theirs works, with the one they talk to in a two-shot, if they are close
    // (farther away, both look small: the wide shot is better).
    const two: Request[] = talk && q.other && a.position.distanceTo(q.other.position) < 2.5 ? [{ ...q, type: 'two', who: [a, q.other], other: null }] : [];
    const others: Request[] = q.type === 'shoulder' ? [...(talk ? ['talk', 'closeup'] : ['reaction']).map(type => ({ ...q, type: type as ShotType })), ...all, ...two]
      : q.type === 'reaction' && all.length ? all
      : q.type === 'talk' ? [{ ...q, type: 'closeup' }, ...two] : q.type === 'closeup' ? [{ ...q, type: 'talk' }, ...two]
      : (q.type === 'two' || q.type === 'group' || q.type === 'listeners') && b ? [{ ...q, type: 'shoulder', who: [a], other: b }, { ...q, type: 'shoulder', who: [b], other: a }, { ...q, type: 'reaction', who: [a], other: b }, { ...q, type: 'reaction', who: [b], other: a }] : [];
    for (const other of others) {
      if (take) break;
      take = this.compose(other);
      if (take) q = other;
    }
    // Out of time: the same cut goes on in the next frame (the current shot stays meanwhile), unless it has to cut now.
    if (!take && this.late && !forced) { this.late = q.key; this.cost = Math.max(this.cost, performance.now() - t0); return; }
    if (!take) {
      // The speaker moves (turns the head, changes who they talk to) and whoever walks past the display goes away: their shot is
      // tested again soon.
      this.rejections.set(q.key, t + (talk || q.type === 'screen' ? 2 : 6));
      if (!forced) { if (LOG) shotLog.push({ t: Math.round(t * 10) / 10, plan: this.plan?.shot ?? null, key: `kept|${q.key}`, tries: this.tries, final: this.shot?.type ?? 'wide' }); return; }
      // It has to cut: something from idle (a portrait, two seated) and, if nothing works, the wide shot.
      const r = this.rest([...this.all].sort((x, y) => (x.id < y.id ? -1 : 1)), t, true);
      take = r && r.key !== q.key ? this.compose(r) : null;
      if (take) q = r!;
      else q = this.wide(q.key);
    }
    if (!take) {
      if (q === this.shot) return; // already on the wide shot: it stays the same
      take = this.compose(q)!;
    }
    // The dolly and the arc inside the shot also need a clear view at the end; otherwise, neither.
    const dolly = Math.min(0.6, TONES[this.tone].push * (q.type === 'talk' ? 0.38 : q.type === 'portrait' || q.type === 'reaction' || q.type === 'listeners' || q.type === 'detail' || q.type === 'screen' ? 0.08 : 0));
    const sees = q.who.map(m => face(m));
    const free = !dolly || this.works(take.pos.clone().lerp(take.lookAt, dolly), take.lookAt, take.fov, sees.slice(0, 1), q.who);
    let arc = 0;
    if (q.type === 'two' || q.type === 'group' || q.type === 'listeners') {
      arc = rad(hash(textHash(q.key), 11) < 0.5 ? 5 : -5);
      const end = take.pos.clone().sub(take.lookAt).applyAxisAngle(UP, arc).add(take.lookAt);
      if (!this.works(end, take.lookAt, take.fov, sees, q.who)) arc = 0;
    }
    this.cost = Math.max(this.cost, performance.now() - t0);
    if (LOG) shotLog.push({ t: Math.round(t * 10) / 10, plan: this.plan?.shot ?? null, key: q.key, tries: this.tries, final: q.type });
    this.shot = { ...q, ...take, since: t, base: take.pos, startFace: facesCenter(q.who), back: 0, covered: 0, empty: 0, dolly: free ? this.noHeadCut(q, take, dolly) : 0, arc, urgent: urgent && q.type !== 'wide' };
    this.stroll = null;
    // 180° rule: the duo stays on this side of the axis until the next wide shot.
    const d = this.duo(q);
    if (d) { const e = this.axis(d[0], d[1]); this.axes.set(e.key, sideOf(e, take.pos) || 1); }
    if (q.type === 'wide' || q.type === 'entry') { this.axes.clear(); this.lastWides = [q.corner ?? 0, this.lastWides[0]]; this.lastWide = t; }
    if ((q.type === 'two' || q.type === 'group') && this.enc && q.who.length === this.enc.limbs.length) this.enc.open = true;
    if (this.end && (q.type === 'reaction' || q.type === 'listeners')) this.end.seen = true;
    if (q.type === 'screen' && this.board?.key === q.key) this.board.shown = true;
    if (talk && TALK_SHOTS.includes(q.type)) { this.end = null; this.lastChat = { type: q.type, who: q.who[0], other: q.other }; } // the next speaker's shot is already the reverse shot
    this.view.copy(take.lookAt);
  }

  /**
   * How far the camera can move in (from 0 to `dolly`) without the top of the framed person's head going past
   * `AIR` (in the medium shot that moves in while talking, the bubble still fits on top): the camera advances along the line
   * toward the aim, so only the depth changes.
   */
  private noHeadCut(q: Request, take: Framing, dolly: number) {
    if (!dolly || !SINGLE_SHOTS.includes(q.type)) return dolly;
    const m = q.who[0], f = face(m), up = V.a.set(f.x, ceiling(m), f.z).sub(take.pos);
    const fw = V.b.subVectors(take.lookAt, take.pos), D = fw.length();
    fw.divideScalar(D);
    const upAxis = V.c.crossVectors(V.d.crossVectors(fw, UP).normalize(), fw), ty = Math.tan(rad(take.fov) / 2);
    return clamp((up.dot(fw) - up.dot(upAxis) / (AIR * ty)) / D, 0, dolly);
  }

  /** Position, aim point and field of each shot, from where the characters are now; null if none works. */
  private compose(q: Request): Framing | null {
    this.trying = `${q.type}|${q.who.map(m => m.id)}|${q.other?.id ?? ''}`;
    if (!LOG) return this.framing(q);
    this.tries.push({ type: q.type, ok: false, why: {}, who: q.who.map(m => `${m.id}:${m.stage}`).join(' '), other: q.other?.id });
    const x = this.framing(q);
    this.tries.at(-1)!.ok = !!x;
    return x;
  }

  private framing(q: Request): Framing | null {
    const [a] = q.who;
    // A just-built character has not been drawn yet: its crown would come out of the origin.
    for (const m of q.who) m.group.updateMatrixWorld();
    q.other?.group.updateMatrixWorld();
    switch (q.type) {
      case 'entry':
      case 'wide': {
        // Even views: from a corner, high and far. Odd ones: low and closer, shifted from the corner (at people's
        // height); if from there something covers the frame edge or someone with their back turned covers more than 15 %, the high one.
        const k = q.corner ?? 0, az = Math.PI / 4 + Math.floor(k / 2) * (Math.PI / 2);
        const high = { pos: new THREE.Vector3(Math.sin(az) * 7.6, 3.9, Math.cos(az) * 7.6), lookAt: new THREE.Vector3(0, 0.45, 0), fov: 46 };
        if (k % 2 === 0 || q.type === 'entry') return high;
        const b = az + 0.25, low = { pos: new THREE.Vector3(Math.sin(b) * 5.2, 2.1, Math.cos(b) * 5.2), lookAt: new THREE.Vector3(0, 0.7, 0), fov: 52 };
        return this.works(low.pos, low.lookAt, low.fov, [new THREE.Vector3(0, 1.4, 0)], []) && !this.someoneCuts(low) ? low : high;
      }
      // The number is how many character heights fit in the frame, top to bottom.
      case 'talk': return this.one(a, q.other, 2.1, 32, true);
      case 'closeup': return this.one(a, q.other, 1.45, 30, true);
      case 'shoulder': return q.other ? this.shoulder(a, q.other) : null;
      case 'reaction': return this.one(a, q.other, 1.6, 32);
      case 'portrait': return this.one(a, null, 2.2, 32);
      case 'two': case 'listeners': case 'group': return this.set(q.who, q.item);
      case 'follow': return this.follow(a);
      case 'detail': return this.detail(a, q.item!);
      case 'screen': return this.board ? this.screen(this.board.d) : null;
    }
  }

  /**
   * Tests the takes from lowest to highest score and returns the first that works. If none keeps the table within its limit,
   * another round with the table up to half the frame (behind a desk with a monitor, otherwise there is no portrait).
   * Stops testing past `until`, so the cut does not go past the frame, and goes on from there in the next frame (see `progress`).
   */
  private first(shots: Candidate[]) {
    shots.sort((x, y) => x.points - y.points);
    const n = shots.length, id = this.trying;
    for (let i = this.progress.get(id) ?? 0; i < 2 * n; i++) {
      if (performance.now() > this.until) { this.progress.set(id, i); this.late = id; this.no('time'); return null; }
      const strict = i < n, x = shots[i % n];
      if (!strict && x.table === undefined) continue;
      if ((this.inside(x) || this.no('inside')) && this.works(x.pos, x.lookAt, x.fov, x.sees, x.ignore, x.cover, x.clean) && (this.peeks(x) || this.no('peek')) && (!x.heads || this.wholeHeads(x) || this.no('head')) && (this.clear(x, strict ? x.table : TABLE_MAX) || this.no(strict ? 'table' : 'table½')) && (this.noCover(x) || this.no('against'))) return { pos: x.pos, lookAt: x.lookAt, fov: x.fov };
    }
    this.progress.set(id, 2 * n); // all tested: it does not test them again while the cut goes on
    return null;
  }

  /**
   * Does `peek` stay at the frame edge, as the shoulder over the shoulder: off frame, barely in (4 %) or at most 15 % away from the
   * middle, and not stuck to the lens?
   */
  private peeks(x: Candidate) {
    if (!x.peek) return true;
    const f = V.a.subVectors(x.lookAt, x.pos).normalize(), right = V.b.crossVectors(f, UP).normalize(), upAxis = V.c.crossVectors(right, f);
    const ty = Math.tan(rad(x.fov) / 2), o = occupies(x.peek, x.pos, f, right, upAxis, ty * this.appearance, ty);
    // Over the shoulder: the shoulder shows, at most a quarter of the frame, on one side.
    if (x.over) return o.z > 0.9 && o.part >= 0.02 && o.part <= 0.25 && Math.abs(o.cx) >= 0.5;
    return o.part === 0 || (o.z > 0.9 && (o.part <= 0.04 || (o.part <= OBSTACLE && Math.abs(o.cx) >= 0.5)));
  }

  /**
   * Does every head show whole, as a figure in the foreground, or not at all? The top of its meshes (a helmet, a hat), the chin and
   * both sides of each face: some in the frame and some out is half a head cut by the edge. Out means 15 % past the edge: the CRT's
   * curved glass shows a little more than the frame.
   */
  private wholeHeads(x: Candidate) {
    const f = V.a.subVectors(x.lookAt, x.pos).normalize(), right = V.b.crossVectors(f, UP).normalize(), upAxis = V.c.crossVectors(right, f);
    const ty = Math.tan(rad(x.fov) / 2), tx = ty * this.appearance;
    return this.all.every(m => {
      const c = face(m, this.q4), top = Math.max(ceiling(m), box(m).max.y), r = radio(m), chin = c.y - (ceiling(m) - c.y) * 0.7;
      let inside = 0, near = 0;
      for (const [l, y] of [[0, top], [0, chin], [-r, c.y], [r, c.y]]) {
        const q = V.d.set(c.x, y, c.z).addScaledVector(right, l).sub(x.pos), z = q.dot(f);
        if (z <= 0.05) continue;
        const e = Math.max(Math.abs(q.dot(right)) / (z * tx), Math.abs(q.dot(upAxis)) / (z * ty));
        if (e <= 1) inside++;
        if (e <= 1.15) near++;
      }
      return near === 0 || inside === 4;
    });
  }

  /**
   * Runs `fn` with every wall standing: a wall lowered for the current shot squashes what hangs on it (the living room's TV, the bar's
   * menu) down to the floor, and a shot measured like that aims at the floor once the wall rises again. Then the walls are left as
   * they were (the scene lowers them for the new camera in its next frame).
   */
  private standing<T>(fn: () => T): T {
    const low = this.room?.walls.filter(w => w.group.scale.y !== 1).map(w => [w, w.group.scale.y] as const) ?? [];
    for (const [w] of low) { w.group.scale.y = 1; w.group.updateMatrixWorld(true); }
    try { return fn(); } finally { for (const [w, y] of low) { w.group.scale.y = y; w.group.updateMatrixWorld(true); } }
  }

  /** Do the meshes of those in `against` cover none of the points in `sees`? */
  private noCover(x: Candidate) {
    if (!x.against?.length) return true;
    const r = this.ray, dir = this.q2;
    return x.sees.every(v => {
      const d = x.pos.distanceTo(v) - 0.05;
      r.set(x.pos, dir.subVectors(v, x.pos).normalize()); r.near = 0; r.far = d;
      return !x.against!.some(m => r.intersectObject(m.group, true).length);
    });
  }

  /** Do the candidate's `inside` points fall in the frame (with a 10 % margin)? */
  private inside(x: Candidate) {
    if (!x.inside) return true;
    const f = V.a.subVectors(x.lookAt, x.pos).normalize(), right = V.b.crossVectors(f, UP).normalize(), upAxis = V.c.crossVectors(right, f);
    const ty = Math.tan(rad(x.fov) / 2), tx = ty * this.appearance;
    return x.inside.every(v => {
      const q = V.d.subVectors(v, x.pos), z = q.dot(f);
      return z > 0.3 && Math.abs(q.dot(right)) < 0.9 * z * tx && Math.abs(q.dot(upAxis)) < 0.9 * z * ty;
    });
  }

  /**
   * Does whatever is between the camera and the subject (the backrest, the screen, a monitor) take up at most `table` of the frame? A
   * grid of 5 × 4 rays up to 30 cm before the face (`sees[0]`), with what each one sees first. The floor does not count, nor the top of
   * a table seen from above below the face: across a round table, it is the foreground of everyone seated, not something in the way.
   */
  private clear(x: Candidate, table = x.table) {
    if (table === undefined) return true;
    const f = V.e.subVectors(x.lookAt, x.pos).normalize(), right = V.f.crossVectors(f, UP).normalize(), upAxis = V.g.crossVectors(right, f);
    const ty = Math.tan(rad(x.fov) / 2), tx = ty * this.appearance, zs = O.a.subVectors(x.sees[0], x.pos).dot(f) - 0.3, r = this.ray, dir = this.q2;
    if (zs <= NEAR) return true;
    const low = x.sees[0].y - 0.03, normal = this.q3;
    let n = 0;
    for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) {
      dir.copy(f).addScaledVector(right, (-0.9 + i * 0.45) * tx).addScaledVector(upAxis, (-0.9 + j * 0.6) * ty).normalize();
      // Down to 8 cm above the floor: below it, nothing counts.
      const length = Math.min(zs / dir.dot(f), dir.y < 0 ? (x.pos.y - 0.08) / -dir.y : Infinity);
      r.set(x.pos, dir); r.near = 0; r.far = length;
      const h = r.intersectObjects(this.solid(x.pos, dir, length), false)[0];
      if (h && h.point.y > 0.08 && !(h.point.y < low && h.face && normal.copy(h.face.normal).transformDirection(h.object.matrixWorld).y > 0.9)) n++;
      if (n > table * 20) return false;
    }
    return true;
  }

  /**
   * Shot of one person, from the front: the camera goes at most 60° from between the front of their body and where
   * their head looks, and at most 70° from the face (whoever talks standing far from their seat turns toward the center). With `other`, the
   * camera stays on the axis side of the duo's previous shots (or, the first time, on the side of the room
   * center), and the face goes in the third opposite the other: it leaves room toward where they look.
   */
  private one(m: Character3D, other: Character3D | null, frame: number, fov: number, talk = false, over = false): Framing | null {
    const h = height(m), f = face(m), p = onFloor(m), top = ceiling(m);
    // Where to shoot from: between the front of the body and where the head looks (a listener turns their head toward the
    // speaker; shot only from the front of the body, you see the back of their head).
    const body = talk && m.raised && p.length() > 0.5 ? p.clone().negate().normalize() : front(m), cab = gaze(m);
    const fr = Math.acos(clamp(cab.dot(body), -1, 1)) < rad(100) ? body.clone().add(cab).normalize() : body;
    const tan = Math.tan(rad(fov) / 2);
    // The frame is at least as big as what fits the whole head with room on top (a big head, like Clanky's
    // TV, needs a wider close-up; in medium shots, with room for the bubble), with the face at most in
    // the center.
    const lim = frame >= 1.6 ? AIR : CROWN, cMin = (2 * (top - f.y)) / (lim * 0.85 * h);
    const e = other ? this.axis(m, other) : null, center = e && !e.side ? sideOf(e, ZERO) : 0;
    const o = other ? onFloor(other).sub(p) : null;
    const air = o && o.lengthSq() > 0.01 ? o.normalize() : fr;
    // With another, the camera shifts toward them (up to 40°): that is where it will look when talking to them. Otherwise, turn by turn, the
    // same person is shot from the front or from one side or the other (by id and the clock).
    // The speaker, facing where their face looks (in the seated circle they turn their head toward the one they talk to: a three
    // quarter view of the body is the face from the front). Otherwise, toward the other.
    const bias = talk ? clamp(degrees(Math.atan2(cross(fr, cab), fr.dot(cab))), -FACE, FACE) : o && o.lengthSq() > 0.01 ? clamp(degrees(Math.atan2(cross(fr, air), fr.dot(air))), -40, 40) : [0, 25, -25][Math.floor(hash(m.seed, Math.floor(Date.now() / 10000)) * 3)];
    const shots: Candidate[] = [];
    // Closer only in the wider shots: a close-up at medium distance cuts the head.
    // The camera at eye level or a little higher (above the table, looking slightly down) and, if not, farther and from above (`LIFTS`).
    const ks = [...new Set((frame > 1.5 ? [1, 0.8, 0.62, 0.5] : [1, 0.87]).map(k => Math.max(k, cMin / frame)))];
    for (const g of [0, 20, -20, 40, -40, FACE, -FACE]) for (const k of ks) for (const [far, raise] of LIFTS) {
      // The frame measures `frame × k` heights: the face in the top third and on the side opposite the other (room toward
      // where they look).
      // Vertically, the face in the top third, unless that pushes the crown out: then it goes down until it
      // fits, without the face going past the middle of the frame (see `aim`).
      const c = frame * k, mid = c * h / 2, lookAt = f.clone().add(new THREE.Vector3(air.x, 0, air.y).multiplyScalar(0.18 * c * h));
      const tf = tan / far, fv = degrees(2 * Math.atan(tf)), dir = fr.clone().rotateAround(ZERO, rad(g)), dist = mid / tf;
      if (faceAngle(m, dir) > rad(FACE + 10)) { this.no('face'); continue; } // facing the face, at most 70°
      // The frame is measured at the face, which goes in front of the body.
      const pos = new THREE.Vector3(f.x + dir.x * dist, f.y + c * h * 0.06 + raise * h, f.z + dir.y * dist);
      const side = e ? sideOf(e, pos) : 0;
      if (e?.side && side !== e.side) { this.no('axis'); continue; } // does not cross the axis
      // The tilt that leaves the top of the head in the frame with room (from above, the tilt counts).
      const y = aim(pos, lookAt, tf, f, top, lim * 0.95, 0.33);
      if (y === null) { this.no('crown'); continue; }
      lookAt.y = y;
      // The whole face: center and the mouth on one side and the other (a glass on the table covers exactly the mouth).
      const mouth = f.clone().setY(f.y - h * 0.07), lat = new THREE.Vector3(-dir.y, 0, dir.x).multiplyScalar(h * 0.15);
      // Nobody else between the camera and the face covering more than 6 % (not even from the side: a nape in profile also covers), and the
      // table or whatever is in front, at most a third of the frame. Whoever the speaker talks to may peek in at the edge, as over the
      // shoulder (`peek`).
      const peek = talk && other ? other : undefined;
      shots.push({ pos, lookAt, fov: fv, points: Math.abs(g - bias) + (1 - k) * 60 + raise * 50 + (far - 1) * 60 + (center && side !== center ? 100 : 0), sees: [f, mouth.clone().add(lat), mouth.sub(lat)], ignore: peek ? [m, peek] : [m], cover: peek ? [peek] : [], peek, over, clean: 0.06, table: 0.34 });
    }
    return this.first(shots);
  }

  /**
   * Over the shoulder: `a` from the front, from behind `b`, shifted to one side. `b`'s shoulder enters from one
   * frame edge (at most a quarter of the frame) without covering `a`'s face, which goes in the opposite third with room toward `b`.
   * If that does not fit (two very close together), a three-quarter view of `a` from `b`'s side, with `b` off frame. It respects the
   * axis.
   */
  private shoulder(a: Character3D, b: Character3D, frame = 1.5): Framing | null {
    const fa = face(a), fb = face(b), pa = onFloor(a), pb = onFloor(b), h = height(a), hb = height(b), ceilingA = ceiling(a);
    const u = pa.clone().sub(pb), D = u.length();
    if (D < 0.4 || D > 6.5) return null;
    u.divideScalar(D);
    const n = new THREE.Vector2(-u.y, u.x), e = this.axis(a, b), center = e.side ? 0 : sideOf(e, ZERO);
    // The farther `a` is, the farther behind `b` the camera goes: the shoulder does not eat the frame with the telephoto.
    const behind = clamp(D * 0.4, 0.8, 1.9);
    const shots: Candidate[] = [];
    // Shifted more to one side, more than three quarters: `b` stays barely at the edge. Farther back, `b` covers less (up close,
    // two chatting standing 0.7 m apart do not fit any other way).
    // Also a little above `b`'s head, looking down past it: seated side by side, at eye level the head fills half the frame.
    for (const s of [1, -1]) for (const kb of [1, 1.5, 2, 2.6, 0.75]) for (const kl of [1, 1.25, 1.6, 2, 2.6, 0.8]) for (const raise of [0, 0.35, 0.7]) {
      const rear = behind * kb, fov = clamp(degrees(2 * Math.atan(frame * h / 2 / (D + rear))), 16, 42);
      const ty = Math.tan(rad(fov) / 2), tx = ty * this.appearance;
      const c = pb.clone().addScaledVector(u, -rear).addScaledVector(n, s * rear * tx * 1.25 * kl);
      const pos = new THREE.Vector3(c.x, Math.max(fb.y, fa.y - 0.15) + 0.06 + raise * hb, c.y);
      const side = sideOf(e, pos);
      // `a`, facing with the face; standing, also with the body (the head comes and goes). Seated in the circle, the body
      // faces the table but the head goes to the one it talks to (`listener`).
      const towardA = toward(pa, pos);
      if ((e.side && side !== e.side) || faceAngle(a, towardA) > rad(FACE + 10) || (a.raised && Math.acos(clamp(towardA.dot(front(a)), -1, 1)) > rad(80))) { this.no(e.side && side !== e.side ? 'axis' : 'face'); continue; }
      // `a`'s face in the third opposite `b` and a little above the center.
      const f = V.a.subVectors(fa, pos), dist = f.length();
      f.divideScalar(dist);
      const right = V.b.crossVectors(f, UP).normalize(), sb = Math.sign(V.c.subVectors(fb, pos).dot(right)) || s;
      // Vertically, the face a little above the center, unless then the crown has no room: then it goes down.
      const lookAt = fa.clone().addScaledVector(right, sb * dist * tx / 3);
      // The top of `a`'s head, in the frame with room.
      const y = aim(pos, lookAt, ty, fa, ceilingA, CROWN * 0.92, 0.25);
      if (y === null) { this.no('crown'); continue; }
      lookAt.y = y;
      // Where `b` falls in the frame (its projected box): it peeks in from its edge without reaching `a`'s face (see `against`).
      const fw = V.a.subVectors(lookAt, pos).normalize(), r = V.b.crossVectors(fw, UP).normalize();
      const zb = V.d.subVectors(fb, pos).dot(fw);
      if (zb < 0.75) { this.no('close'); continue; }
      const o = occupies(b, pos, fw, r, new THREE.Vector3().crossVectors(r, fw), tx, ty);
      // If `b` does not peek in, a three-quarter view of `a` from `b`'s side remains (it works, but peeking in is preferred). If it peeks in,
      // its shoulder takes at most a quarter of the frame, on its side: you see a shoulder, not a nape.
      const peek = o.part > 0;
      if (o.part > 0.25 || (o.part > 0.04 && o.cx * sb < 0.5)) { this.no('shoulder'); continue; }
      // The face and the mouth on one side and the other, with nothing in front: not a piece of furniture, nor the arm or whatever is held by
      // whoever gives the shoulder (`against`: with its meshes, not with a cylinder). The more frontal, the better.
      const mouth = fa.clone().setY(fa.y - h * 0.07), lat = new THREE.Vector3(-towardA.y, 0, towardA.x).multiplyScalar(h * 0.15);
      shots.push({ pos, lookAt, fov, points: Math.abs(kb - 1) * 15 + Math.abs(kl - 1) * 25 + (peek ? 0 : 30) + raise * 20 + (center && side !== center ? 25 : 0) + degrees(faceAngle(a, towardA)) * 0.6, sees: [fa, mouth.clone().add(lat), mouth.sub(lat)], ignore: [a, b], table: 0.34, clean: 0.1, against: [b] });
    }
    // Around a full table, behind `b` there is someone else or the wall: `a` from the front over the table instead, with `b`'s shoulder
    // at the frame edge (see `peeks`).
    const take = this.first(shots);
    if (take || this.late) return take;
    this.trying += '|over';
    return this.one(a, b, frame, 32, true, true);
  }

  /**
   * Two-shot or three-shot (with the game object, if they play): the camera circles the group from where they look and
   * keeps the angle that sees their faces best. Nobody with their back turned: each one at most in profile and the one
   * closest to the camera, quite frontal (in a game, in profile: in front of a machine, there is no room for frontal).
   * The distance is the one that fits everyone. In a pair, it respects the axis.
   */
  private set(ms: Character3D[], item?: THREE.Vector2): Framing | null {
    const faces = ms.map(m => face(m)), floors = ms.map(onFloor);
    const h = ms.reduce((s, m) => s + height(m), 0) / ms.length, yFaces = faces.reduce((s, c) => s + c.y, 0) / faces.length;
    const points = faces.slice();
    // The game object, at most a little higher than the faces (against a wall, the ray hits at the very top).
    if (item) points.push(new THREE.Vector3(item.x, clamp(this.height(item) - 0.12, 0.35, yFaces + 0.3), item.y));
    // The aim, between the faces and (with half the weight) the object: the game fits without pulling the camera away from the people.
    const lookAt = faces.reduce((s, c) => s.add(c), new THREE.Vector3());
    if (item) lookAt.addScaledVector(points[points.length - 1], 0.5);
    lookAt.divideScalar(faces.length + (item ? 0.5 : 0));
    lookAt.y = Math.min(lookAt.y, yFaces) - h * 0.1;
    // The top of each head: with room for the bubble on top (see `AIR`).
    const crowns = ms.map((m, i) => new THREE.Vector3(faces[i].x, ceiling(m), faces[i].z));
    // From where they look; in a pair, sideways to the line between the two (on the side they look at or, if they look at
    // each other, on the side of the room center).
    const look = ms.reduce((s, m) => s.add(gaze(m)), new THREE.Vector2());
    let base = look.length() > 0.4 * ms.length ? look.clone().normalize() : onFloor3(lookAt).negate().normalize();
    if (ms.length === 2) {
      const ab = floors[1].clone().sub(floors[0]), perp = new THREE.Vector2(-ab.y, ab.x).normalize();
      if (perp.dot(look.length() > 0.4 * ms.length ? look : onFloor3(lookAt).negate()) < 0) perp.negate();
      if (perp.lengthSq() > 0.5) base = perp;
    }
    if (base.lengthSq() < 0.5) base.set(0, 1);
    const e = ms.length === 2 ? this.axis(ms[0], ms[1]) : null, center = e && !e.side ? sideOf(e, ZERO) : 0;
    const shots: Candidate[] = [];
    const angles = (pos: THREE.Vector3) => floors.map((p, i) => {
      // What counts is the worst between the face and the body (the body, with a 15° tolerance): a face turning
      // toward the camera does not save a back view.
      const d = toward(p, pos);
      return Math.max(faceAngle(ms[i], d), Math.acos(clamp(d.dot(front(ms[i])), -1, 1)) - rad(15));
    });
    const distances = (pos: THREE.Vector3) => floors.map(p => Math.hypot(pos.x - p.x, pos.z - p.y));
    // In a game against a wall (the darts), also a little behind the players' line; for three,
    // the whole way around (see below).
    const rotations = [0, 20, -20, 40, -40, 60, -60, 85, -85, ...(item ? [100, -100] : []), ...(ms.length > 2 ? [110, -110, 135, -135, 160, -160, 180] : [])];
    for (const g of rotations) for (const fov of [40, 50]) {
      const dir = base.clone().rotateAround(ZERO, rad(g));
      const ty = Math.tan(rad(fov) / 2), tx = ty * this.appearance;
      // The minimum distance that fits `pts` in the frame, with the camera looking at `m` from `dir`.
      const place = (pts: THREE.Vector3[], m: THREE.Vector3, cor: THREE.Vector3[]) => {
        const fw = V.a.set(-dir.x, 0, -dir.y), right = V.b.set(dir.y, 0, -dir.x);
        let d = 1.7;
        for (const c of pts) {
          const q = V.c.subVectors(c, m), z = q.dot(fw);
          d = Math.max(d, (Math.abs(q.dot(right)) + h * 0.3) / (0.75 * tx) - z, (Math.abs(q.y) + h * 0.35) / (0.7 * ty) - z);
        }
        for (const c of cor) { const q = V.c.subVectors(c, m); d = Math.max(d, q.y / (AIR * 0.9 * ty) - q.dot(fw)); }
        return new THREE.Vector3(m.x + dir.x * d, yFaces + h * 0.35, m.z + dir.y * d);
      };
      let pos = place(points, lookAt, crowns), cor = crowns, ang = angles(pos), mi = lookAt, sees = faces, extra = 0, back: Character3D | null = null;
      // For three, someone always ends up sideways: the farthest one (at the back, not in the foreground) may end up
      // three quarters turned away.
      let dist = distances(pos), near = dist.indexOf(Math.min(...dist));
      const far = dist.indexOf(Math.max(...dist)), cap = (i: number) => (ms.length > 2 && i === far ? rad(140) : item ? rad(115) : PROFILE);
      let valid = ang[near] <= (item ? rad(100) : NEAREST) && ang.every((x, i) => x <= cap(i));
      if (!valid && ms.length > 2) {
        // For three, looking at each other in a circle, one always has their back turned and it is the closest: the other two from the front and that one
        // barely to one side (not in the middle), as over the shoulder (at most 15 % of the frame).
        const x = ang.indexOf(Math.max(...ang)), rest = [0, 1, 2].filter(i => i !== x);
        mi = rest.reduce((v, i) => v.add(faces[i]), new THREE.Vector3()).divideScalar(2);
        mi.y -= h * 0.2;
        // Farther away or higher (looking over their head), the one with their back turned covers less and does not cross in front of the
        // faces: it tries up to 2.4 times the exact distance and up to 1.6 heights higher. To one side it may cover up to
        // 15 %; in the middle, almost nothing (4 %).
        cor = rest.map(i => crowns[i]);
        const exact = place([...rest.map(i => faces[i]), ...(item ? [points[3]] : [])], mi, cor);
        search: for (const raise of [0, 0.9, 1.6]) for (const k of [1, 1.4, 1.8, 2.4]) {
          pos = new THREE.Vector3(mi.x + (exact.x - mi.x) * k, exact.y + raise * h, mi.z + (exact.z - mi.z) * k);
          ang = angles(pos);
          dist = distances(pos);
          near = rest.reduce((a, i) => (dist[i] < dist[a] ? i : a));
          const f = new THREE.Vector3().subVectors(mi, pos).normalize(), right = new THREE.Vector3().crossVectors(f, UP).normalize();
          const o = occupies(ms[x], pos, f, right, new THREE.Vector3().crossVectors(right, f), tx, ty);
          valid = ang[near] <= NEAREST && rest.every(i => ang[i] <= PROFILE) && (o.part <= 0.04 || (o.part <= OBSTACLE && Math.abs(o.cx) >= 0.5));
          extra = 20 + raise * 15 + (k - 1) * 10;
          if (valid) break search;
        }
        sees = rest.map(i => faces[i]);
        back = ms[x]; // the one with their back turned may be in the frame, but not cover the other two's faces
        ang = rest.map(i => ang[i]);
      }
      if (!valid || cor.some(c => heightInFrame(pos, mi, fov, c) > AIR + 0.04)) { this.no(valid ? 'crown' : 'angles'); continue; }
      // Nobody small: each one takes up at least 28 % of the frame height.
      if (ms.some((m, i) => m !== back && height(m) / (2 * ty * Math.max(0.5, pos.distanceTo(faces[i]))) < 0.28)) { this.no('small'); continue; }
      const side = e ? sideOf(e, pos) : 0;
      if (e?.side && side !== e.side) { this.no('axis'); continue; }
      const avg = degrees(ang.reduce((s, x) => s + x, 0) / ang.length);
      // Whatever is in front (a table, a fountain) up to the farthest one's face, at most a third of the frame: nobody
      // ends up behind something big (`clear` measures up to `sees[0]`, the farthest one).
      const distant = [...sees].sort((x, y) => y.distanceToSquared(pos) - x.distanceToSquared(pos));
      shots.push({ pos, lookAt: mi, fov, points: avg + Math.abs(g) * 0.25 + (fov - 40) * 0.6 + extra + (center && side !== center ? 15 : 0), sees: distant, ignore: ms, cover: back ? [back] : [], table: 0.34 });
    }
    return this.first(shots);
  }

  /**
   * Whoever walks, from the front: the camera starts next to where they go (the object or, on the way back, their seat), shifted to
   * one side, and sees them coming. Then it goes with them (see `accompany`).
   */
  private follow(m: Character3D): Framing | null {
    const w = onFloor(m), f = face(m);
    const target = m.stage === 'return' && m.place ? new THREE.Vector2(m.place.pos.x, m.place.pos.z) : m.target?.clone() ?? w.clone().addScaledVector(m.heading, 2);
    const u = w.clone().sub(target);
    if (u.length() < 0.8) u.copy(m.heading);
    u.normalize();
    const shots: Candidate[] = [];
    for (const g of [35, -35, 55, -55, 75, -75]) for (const d of [2.5, 1.9, 3.1]) {
      const c = target.clone().addScaledVector(u.clone().rotateAround(ZERO, rad(g)), d);
      const pos = new THREE.Vector3(c.x, 1.45, c.y);
      const h = c.clone().sub(w).normalize();
      // It sees them coming: the camera, at most 70° from where they walk.
      if (m.heading.lengthSq() > 0.1 && h.angleTo(m.heading) > rad(70)) continue;
      shots.push({ pos, lookAt: f.clone(), fov: this.zoom(m, pos), points: Math.abs(g) + Math.abs(d - 2.5) * 30, sees: [f], ignore: [m], clean: 0.15, table: 0.34 });
    }
    // Also ahead, toward where they walk now (the path goes around furniture: it does not always go straight to the target).
    if (m.heading.lengthSq() > 0.1) for (const g of [20, -20, 40, -40]) for (const d of [2.6, 3.4]) {
      const c = w.clone().addScaledVector(m.heading.clone().rotateAround(ZERO, rad(g)), d), pos = new THREE.Vector3(c.x, 1.45, c.y);
      shots.push({ pos, lookAt: f.clone(), fov: this.zoom(m, pos), points: 40 + Math.abs(g) + Math.abs(d - 2.6) * 20, sees: [f], ignore: [m], clean: 0.15, table: 0.34 });
    }
    return this.first(shots);
  }

  /**
   * Tracking: the camera stays still while the walker comes from far away; when they get closer than 2.1 m,
   * it backs off, and when they turn, it circles them until it is back at about 40° from their front (at most 1.5 m/s). Every 0.3 s it tests
   * with `works` where it wants to go; if it cannot, it stays and only pans.
   */
  private accompany(p: Shot, m: Character3D, t: number, dt: number) {
    const w = onFloor(m), r0 = new THREE.Vector2(p.base.x - w.x, p.base.z - w.y);
    if (!this.stroll) {
      const heading = (m.heading.lengthSq() > 0.1 ? m.heading : front(m)).clone();
      this.stroll = { goal: p.base.clone(), test: t, heading, side: Math.sign(cross(heading, r0)) || 1 };
    }
    const s = this.stroll;
    if (m.heading.lengthSq() > 0.1) s.heading.lerp(m.heading, 1 - Math.exp(-dt * 1.2)).normalize();
    if (t >= s.test) {
      s.test = t + 0.3;
      const r = Math.max(2.1, r0.length()), current = Math.atan2(r0.x, r0.y);
      const ideal = Math.atan2(s.heading.x, s.heading.y) - s.side * rad(40);
      const dif = Math.atan2(Math.sin(ideal - current), Math.cos(ideal - current)), step = Math.min(rad(12), 0.45 / r);
      const b = current + clamp(dif, -step, step), f = face(m);
      const c = new THREE.Vector3(w.x + Math.sin(b) * r, p.base.y, w.y + Math.cos(b) * r);
      // With the same rule as when cutting: nobody big in front and the table at most a third.
      const free = this.standing(() => { this.prepareCut(); return this.works(c, f, p.fov, [f], [m], [], 0.15) && this.clear({ pos: c, lookAt: f, fov: p.fov, sees: [f], ignore: [m], points: 0, table: 0.34 }); });
      if (free) s.goal.copy(c);
    }
    p.base.lerp(s.goal, 1 - Math.exp(-dt * 1.6));
  }

  /** Field of the follow shot: the walker takes up more or less half the frame height. */
  private zoom(m: Character3D, pos: THREE.Vector3) {
    const d = Math.max(0.8, pos.distanceTo(face(m, V.b)));
    return clamp(degrees(2 * Math.atan(2.4 * height(m) / 2 / d)), 20, 46);
  }

  /** Height of the top of whatever is at (x, z): a ray downward from above the room. */
  private height(item: THREE.Vector2) {
    this.ray.set(V.a.set(item.x, 3.2, item.y), V.b.set(0, -1, 0));
    this.ray.near = 0; this.ray.far = 3.2;
    return this.ray.intersectObjects(this.solid(V.a, V.b, 3.2), false)[0]?.point.y ?? 1;
  }

  /**
   * Detail shot: the object someone uses and their hands, up close and quite from the side. The aim, between the top of the
   * object and the chest of whoever uses it. The user enters the frame, but neither stuck to the lens nor covering the object.
   */
  private detail(m: Character3D, item: THREE.Vector2): Framing | null {
    // The top, at most a little higher than their face (hung on a wall, the ray hits at the very top).
    const f = face(m), cap = Math.min(this.height(item), f.y + 0.35), chest = f.clone().lerp(m.group.position, 0.45);
    const white = new THREE.Vector3(item.x, Math.max(0.35, cap - 0.12), item.y).lerp(chest, 0.35);
    // What the ray tests: right above its top (the center is inside the object).
    const above = new THREE.Vector3(item.x, cap + 0.05, item.y);
    const u = onFloor(m).sub(item);
    if (u.lengthSq() < 0.01) u.copy(front(m)).negate();
    u.normalize();
    const shots: Candidate[] = [];
    for (const g of [60, -60, 45, -45, 75, -75, 30, -30]) for (const d of [1.3, 1.6, 1]) {
      const c = item.clone().addScaledVector(u.clone().rotateAround(ZERO, rad(g)), d);
      const pos = new THREE.Vector3(c.x, white.y + 0.3, c.y);
      // Without lowering walls: whatever hangs on a lowered wall hides with it.
      if (this.room?.walls.some(p => lidWall(p.normal, pos))) continue;
      // The user, with the face in the frame, away from the lens (see `stuck`) and without covering the object (otherwise the shot ends up
      // on a shelf or a wall with nobody).
      if (Math.hypot(pos.x - m.group.position.x, pos.z - m.group.position.z) < 0.9 + radio(m)) continue;
      shots.push({ pos, lookAt: white, fov: 40, points: Math.abs(Math.abs(g) - 60) + Math.abs(d - 1.3) * 40, sees: [above], ignore: [m], cover: [m], inside: [f] });
    }
    return this.first(shots);
  }

  /**
   * The display from the front or up to 35° to a side, slightly from above, at the distance at which it takes 40 % of the
   * frame. Without positions that lower a wall (whatever hangs on it would hide).
   */
  private screen(d: Display): Framing | null {
    d.plane.updateWorldMatrix(true, false);
    const c = d.plane.getWorldPosition(new THREE.Vector3()), normal = new THREE.Vector3(0, 0, 1).transformDirection(d.plane.matrixWorld);
    const out = new THREE.Vector2(normal.x, normal.z).normalize(), fov = 34;
    const base = Math.max(d.h, d.w / this.appearance) / (0.4 * 2 * Math.tan(rad(fov) / 2));
    // The center and the four corners (a little inside) in view, nobody in front covering more than 12 % of the frame and no head cut
    // by the frame edge (whole or out; a little higher, the heads in front go below the frame).
    const corners = [[0, 0], [-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]].map(([x, y]) => d.plane.localToWorld(new THREE.Vector3(x * d.w, y * d.h, 0)));
    const shots: Candidate[] = [];
    // Closer too (the display fills up to two thirds): between the wall and whoever sits in front of it, they stay behind the camera.
    for (const g of [0, 20, -20, 35, -35]) for (const k of [1, 1.25, 0.85, 0.7, 0.6]) for (const lift of [0, 0.4]) {
      const dir = out.clone().rotateAround(ZERO, rad(g)), dist = Math.max(0.9, base * k);
      const pos = new THREE.Vector3(c.x + dir.x * dist, Math.max(0.6, c.y + 0.12 + dist * 0.08) + lift, c.z + dir.y * dist);
      if (this.room?.walls.some(p => lidWall(p.normal, pos))) continue;
      shots.push({ pos, lookAt: c.clone(), fov, points: Math.abs(g) + Math.abs(k - 1) * 40 + lift * 40, sees: corners, ignore: [], inside: corners, clean: 0.12, heads: true });
    }
    return this.first(shots);
  }

  /** The room's solid meshes, with the wall they hang from (the ones that go down do not cover). */
  private prepareMeshes() {
    if (this.roomMeshes === this.room) return;
    this.roomMeshes = this.room;
    this.meshes = [];
    if (!this.room) return;
    const walls = new Map(this.room.walls.map(p => [p.group as THREE.Object3D, p]));
    const goVisit = (o: THREE.Object3D, wall: Room['walls'][number] | null) => {
      const pa = walls.get(o) ?? wall;
      // Only layer 0 (whatever has volume) and nothing transparent (glass, light cones).
      if (o instanceof THREE.Mesh && o.layers.mask === 1 && ![o.material].flat().some((x: THREE.Material) => x.transparent && x.opacity < 0.6)) {
        // The spheres and boxes of each mesh, now (the ray computes them the first time, in the middle of a cut).
        o.geometry.boundingSphere ?? o.geometry.computeBoundingSphere();
        o.geometry.boundingBox ?? o.geometry.computeBoundingBox();
        this.meshes.push({ o, wall: pa });
      }
      for (const c of o.children) goVisit(c, pa);
    };
    goVisit(this.room.group, null);
  }

  /**
   * Builds `pieces`, once per cut: the visible meshes with their world sphere, and those of every wall
   * (which cover or not depending on where you look from). So each `works` test does not walk the whole room.
   */
  private prepareCut() {
    stamp++;
    this.prepareMeshes();
    const visible = (o: THREE.Object3D | null): boolean => !o || (o.visible && visible(o.parent));
    this.pieces = this.meshes.filter(x => x.wall || visible(x.o)).map(({ o, wall }) => {
      const s = o.geometry.boundingSphere!;
      return { o, wall, c: s.center.clone().applyMatrix4(o.matrixWorld), r: s.radius * o.matrixWorld.getMaxScaleOnAxis() };
    });
  }

  /**
   * What may cover the segment from `pos` toward `dir` (normalized) of length `length`: the meshes whose sphere touches the
   * segment, without those of the walls that go down with the camera at `pos`.
   */
  private solid(pos: THREE.Vector3, dir: THREE.Vector3, length: number) {
    const list: THREE.Mesh[] = [], q = this.q;
    for (const x of this.pieces) {
      if (x.wall && lidWall(x.wall.normal, pos)) continue;
      q.subVectors(x.c, pos);
      const k = clamp(q.dot(dir), 0, length);
      if (q.addScaledVector(dir, -k).lengthSq() < x.r * x.r) list.push(x.o);
    }
    return list;
  }

  /**
   * Does the camera at `pos` looking at `lookAt` work? Inside the room, with no characters stuck to the lens (except `ignore`),
   * with nothing solid near the frame edge (the near plane would cut it) and seeing every point of `sees` (except
   * the last 15 cm, inside the head) without a piece of furniture or another character covering it (nor those in `cover`).
   */
  private works(pos: THREE.Vector3, lookAt: THREE.Vector3, fov: number, sees: THREE.Vector3[], ignore: Character3D[], cover: Character3D[] = [], clean = Infinity) {
    if (Math.abs(pos.x) > EDGE || Math.abs(pos.z) > EDGE || pos.y < 0.35) return this.no('room');
    const f = V.a.subVectors(lookAt, pos).normalize(), right = V.b.crossVectors(f, UP).normalize(), upAxis = V.c.crossVectors(right, f);
    const ty = Math.tan(rad(fov) / 2), tx = ty * this.appearance;
    // No other character closer than 1.5 m (plus its radius) inside the frame: it would cover half the screen, blurry from being so
    // close. Wide ones, like the ogre or the TV, count with their size.
    const others = this.all.filter(m => !ignore.includes(m));
    for (const m of others) {
      const rm = radio(m);
      for (const k of [0, 0.5, 1]) {
        const q = V.d.copy(m.group.position).lerp(m.top(V.e), k).sub(pos), z = q.dot(f);
        if (z > -0.3 && z < 1.5 + rm && Math.abs(q.dot(right)) < (Math.max(z, 0) * tx + rm + 0.1) && Math.abs(q.dot(upAxis)) < (Math.max(z, 0) * ty + 0.3)) return this.no(LOG ? `lens ${m.id}` : 'lens');
      }
    }
    // Nobody with their back turned in the foreground (`BESIDE` closer than what is framed) covering more than 15 % of the frame, nor anyone
    // (wherever they look) more than `clean`.
    const zs = sees.length ? Math.min(...sees.map(v => O.a.subVectors(v, pos).dot(f))) : Infinity;
    for (const m of others) {
      const o = occupies(m, pos, f, right, upAxis, tx, ty);
      if (o.z < zs - BESIDE && (o.part > clean || (o.part > OBSTACLE && facingAway(m, pos)))) return this.no(`${o.part > clean ? 'clean' : 'nape'}${LOG ? ` ${m.id}` : ''}`);
    }
    // The frame edge (corners and the middle of each side), up to a little past the near plane: the meshes
    // whose sphere reaches that distance from the camera.
    const r = this.ray, near: THREE.Mesh[] = [];
    r.near = 0; r.far = NEAR + 0.15;
    for (const x of this.pieces) if (!(x.wall && lidWall(x.wall.normal, pos)) && x.c.distanceToSquared(pos) < (r.far + x.r) ** 2) near.push(x.o);
    if (near.length) for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]]) {
      r.set(pos, V.d.copy(f).addScaledVector(right, sx * tx * 0.95).addScaledVector(upAxis, sy * ty * 0.95).normalize());
      const h = r.intersectObjects(near, false)[0];
      if (h) return this.no(LOG ? `edge ${where(h)}` : 'edge');
    }
    // The other characters, as cylinders of their height and a radius by their size (wide ones, like the TV, cover more).
    const cylinders = [...others, ...cover].map(m => ({ id: m.id, x: m.group.position.x - pos.x, z: m.group.position.z - pos.z, y0: m.group.position.y - 0.1, y1: m.top(V.e).y + 0.08, r: radio(m) }));
    for (const v of sees) {
      const d = pos.distanceTo(v) - 0.15;
      if (d <= 0.05) continue;
      r.set(pos, V.d.subVectors(v, pos).normalize());
      r.far = d;
      const h = r.intersectObjects(this.solid(pos, V.d, d), false)[0];
      if (h) return this.no(LOG ? `ray ${where(h)}` : 'ray');
      for (const c of cylinders) {
        const k = clamp((c.x * V.d.x + c.z * V.d.z) / Math.max(1e-6, V.d.x * V.d.x + V.d.z * V.d.z), 0, d);
        const y = pos.y + V.d.y * k;
        if (Math.hypot(c.x - V.d.x * k, c.z - V.d.z * k) < c.r && y > c.y0 && y < c.y1) return this.no(LOG ? `ray char:${c.id}` : 'ray char');
      }
    }
    return true;
  }

  /** Is any character in the near half of the shot cut by the frame edge? (Low wide shot.) */
  private someoneCuts(x: Framing) {
    const f = V.a.subVectors(x.lookAt, x.pos), d = f.length();
    f.divideScalar(d);
    const right = V.b.crossVectors(f, UP).normalize(), upAxis = V.c.crossVectors(right, f), ty = Math.tan(rad(x.fov) / 2);
    return this.all.some(m => { const o = occupies(m, x.pos, f, right, upAxis, ty * this.appearance, ty); return o.edge && o.z < d * 0.6; });
  }

  /**
   * Did anyone end up stuck to the lens or in the way? Another character closer than 1.1 m inside the frame, the framed one
   * closer than 0.7 m (got up, walked toward the camera), or someone with their back turned closer than what is framed
   * covering more than 15 % of the frame (whoever gives the shoulder, only if they get up): 1. In a shot of one person,
   * someone crossing in front covering more than 20 %, wherever they look: 0.5 (someone walking past does not deserve a cut
   * right away). Nothing: 0.
   */
  private stuck(cam: THREE.PerspectiveCamera, p: Shot) {
    if (p.type === 'wide' || p.type === 'entry') return 0;
    let crosses = false;
    const f = cam.getWorldDirection(this.q2), right = this.q3.crossVectors(f, UP).normalize(), upAxis = this.q4.crossVectors(right, f);
    const ty = Math.tan(rad(cam.fov) / 2), tx = ty * cam.aspect;
    const zs = p.who.length ? facesCenter(p.who, this.q5).sub(cam.position).dot(f) : Infinity;
    const stuck = this.all.some(m => {
      const inShot = p.who.includes(m);
      // Whoever gives the shoulder, or peeks in while the speaker talks to them, is there on purpose (when cutting its edge is measured, see
      // `shoulder` and `peeks`): it is only in the way if it gets up.
      if (TALK_SHOTS.includes(p.type) && m === p.other) return m.walking;
      if (!inShot && p.type !== 'detail') {
        const o = occupies(m, cam.position, f, right, upAxis, tx, ty);
        if (o.z < zs - BESIDE && o.part > OBSTACLE && facingAway(m, cam.position)) return true;
        if (SINGLE_SHOTS.includes(p.type) && o.z < zs - BESIDE && o.part > 0.2) crosses = true;
      }
      const limit = inShot ? 0.7 : 1.1, r = radio(m);
      return [0.2, 0.6, 1].some(k => {
        const q = V.f.copy(m.group.position).lerp(m.top(V.g), k).sub(cam.position), z = q.dot(f);
        return z > 0 && z < limit + r && Math.abs(q.dot(right)) < z * tx + r && Math.abs(q.y) < z * ty + 0.3;
      });
    });
    return stuck ? 1 : crosses ? 0.5 : 0;
  }

  /**
   * Where the camera goes this frame: the pan that follows whoever is framed, the slow dolly of each shot, the arc of
   * the group shots, the follow shot's tracking and the handheld camera. With reduced motion, none of that:
   * the camera stays where it cut and the aim jumps.
   */
  private move(cam: THREE.PerspectiveCamera, t: number, dt: number, moving: boolean) {
    const p = this.shot!, age = t - p.since, a = p.who[0];
    stamp++; // the characters moved: new boxes for this frame's tests
    // Whatever is framed is followed with the aim (pan); the camera stays where it is, except in the tracking shot.
    const lookAt = V.a;
    if (p.type === 'wide' || p.type === 'entry' || p.type === 'detail' || p.type === 'screen') lookAt.copy(p.lookAt);
    else if (p.type === 'follow') {
      lookAt.copy(face(a, V.b)).y -= height(a) * 0.2;
      const fov = this.zoom(a, p.base);
      p.fov = moving ? p.fov + (fov - p.fov) * (1 - Math.exp(-dt * 2)) : fov;
      if (moving) this.accompany(p, a, t, dt);
    } else lookAt.copy(p.lookAt).add(facesCenter(p.who, V.b)).sub(p.startFace);
    // Shots of one person: how long the camera has been seeing their back (or a walker passing stuck to it, or
    // someone who was still has started walking: they leave the shot).
    if (SINGLE_SHOTS.includes(p.type)) {
      const dir = new THREE.Vector2(p.base.x - a.group.position.x, p.base.z - a.group.position.z), d = dir.length();
      const out = p.type === 'follow' ? d < 1.1 : a.walking;
      // A walker is followed from the front: a back view also counts if the body (not just the face) moves away from the camera.
      dir.normalize();
      const behind = faceAngle(a, dir) > BACK || (p.type === 'follow' && Math.acos(clamp(dir.dot(front(a)), -1, 1)) > rad(120));
      p.back = behind || out ? p.back + dt : 0;
    } else if (p.type === 'two' || p.type === 'group' || p.type === 'listeners') {
      // Shots of everyone: the one closest to the camera turned around (back turned in the foreground, more than 20 % of the
      // frame; for three, the one with their back turned at the edge is fine).
      const near = p.who.reduce((x, y) => (x.group.position.distanceToSquared(p.base) <= y.group.position.distanceToSquared(p.base) ? x : y));
      const f = cam.getWorldDirection(this.q3), right = this.q4.crossVectors(f, UP).normalize(), ty = Math.tan(rad(cam.fov) / 2);
      const o = occupies(near, cam.position, f, right, this.q5.crossVectors(right, f), ty * cam.aspect, ty);
      const block = facingAway(near, p.base) && (o.part > 0.2 || (o.part > 0.06 && Math.abs(o.cx) < 0.4));
      p.back = block ? p.back + dt : 0;
    }
    // Right after a cut, the camera still has the previous take: what is seen is measured from the next frame.
    const stick = age > 0 ? this.stuck(cam, p) : 0;
    p.covered = stick ? p.covered + dt * stick : 0;
    // No face of those in the shot is in the frame (they left, the object was left alone): the shot is empty.
    if (age > 0 && p.type !== 'wide' && p.type !== 'entry' && p.type !== 'screen') p.empty = p.who.some(m => { const n = face(m, this.q3).project(cam); return n.z < 1 && Math.abs(n.x) < 1 && Math.abs(n.y) < 1; }) ? 0 : p.empty + dt;
    const pos = V.c.copy(p.base);
    if (moving && p.type === 'wide') {
      // A slow drift around the room.
      const az = Math.atan2(p.base.x, p.base.z) + age * 0.012, r = Math.hypot(p.base.x, p.base.z);
      pos.set(Math.sin(az) * r, p.base.y, Math.cos(az) * r);
    } else if (moving && p.type === 'entry') {
      // From farther and higher, it moves in over 8 s, turning a little.
      const u = 1 - soft(Math.min(1, age / 8)), az = Math.atan2(p.base.x, p.base.z) - u * 0.25, r = Math.hypot(p.base.x, p.base.z) * (1 + u * 0.35);
      pos.set(Math.sin(az) * r, p.base.y + u * 1.6, Math.cos(az) * r);
    } else if (moving && p.type === 'talk') {
      // From a medium shot to a close-up, slowly, while they talk.
      pos.lerp(lookAt, soft(clamp((age - 2.2) / 4, 0, 1)) * p.dolly);
    } else if (moving) pos.lerp(lookAt, Math.min(age * 0.01, p.dolly));
    // A slow arc around the group.
    if (moving && p.arc) pos.sub(p.lookAt).applyAxisAngle(UP, p.arc * soft(Math.min(1, age / 10))).add(p.lookAt);
    // The aim follows with a delay (slow reframing; for a walker, a little faster); with reduced motion, it jumps.
    if (moving) this.view.lerp(lookAt, 1 - Math.exp(-dt * (p.type === 'follow' ? 3 : 1.8)));
    else this.view.copy(lookAt);
    // Handheld camera: a slow sway of a few millimeters and tenths of a degree, with frequencies that do not repeat.
    const k = moving ? (HANDHELD[p.type] ?? 0) * TONES[this.tone].push : 0;
    if (k) {
      pos.x += k * 0.009 * (Math.sin(t * 0.83 + 1.3) + 0.5 * Math.sin(t * 2.11 + 0.4));
      pos.y += k * 0.006 * (Math.sin(t * 1.07 + 2.2) + 0.4 * Math.sin(t * 2.63));
      pos.z += k * 0.009 * (Math.sin(t * 0.71 + 4.1) + 0.5 * Math.sin(t * 1.93 + 1.7));
    }
    cam.position.copy(pos);
    cam.lookAt(this.view);
    if (k) cam.rotateZ(k * 0.004 * Math.sin(t * 0.61 + 0.8));
    cam.fov = p.fov;
    cam.aspect = this.appearance;
    this.spotlight = pos.distanceTo(this.view);
    // The position already has a clear view (see `works`): the near plane cuts nothing.
    cam.near = p.type === 'wide' || p.type === 'entry' ? 0.1 : NEAR;
    cam.far = 40;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }
}
