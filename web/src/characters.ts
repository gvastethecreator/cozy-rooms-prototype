// Characters under the shared contract (assets/characters/<id>/manifest.json + sheet.png).
import { NAMES } from './character-catalog';

export type ViewName = 'front' | 'back' | 'left' | 'right';
export type Status = 'idle' | 'talk' | 'listen' | 'away';
type Animation = { fps: number; frames: [number, number][] };
type ManifestView = { idle: Animation; talk: Animation; listen: Animation; away?: Animation } | { mirror: ViewName };
export type Manifest = {
  id: string; name: string; origin?: string; license?: string; sheet: string;
  frame: [number, number]; pivot: [number, number]; views: Record<ViewName, ManifestView>;
};
/** A catalog character. The sprite (`image`, `frame`, `views`) arrives with `requestSheet`; until then it has none (`hasSprite`). */
export type Sheet = {
  id: string; name: string;
  image?: HTMLImageElement | HTMLCanvasElement; frame?: [number, number];
  views?: Record<ViewName, ManifestView>;
};
export type LoadedSheet = Required<Sheet>;

export function frameOf(h: LoadedSheet, view: ViewName, status: Status, t: number) {
  let v = h.views[view], mirror = false;
  if ('mirror' in v) { mirror = true; v = h.views[v.mirror]; }
  if ('mirror' in v) throw new Error(`A mirrored view cannot mirror another mirrored view: ${h.id}`);
  const anim = (status === 'away' ? v.away ?? v.idle : v[status]);
  const [col, row] = anim.frames[Math.max(0, Math.floor(t * anim.fps)) % anim.frames.length];
  return { col, row, mirror };
}

export function draw(ctx: CanvasRenderingContext2D, h: LoadedSheet, view: ViewName, status: Status, t: number, w: number, hgt: number) {
  const { col, row, mirror } = frameOf(h, view, status, t);
  const [cw, ch] = h.frame;
  ctx.clearRect(0, 0, w, hgt);
  ctx.imageSmoothingEnabled = cw > w;
  ctx.save();
  if (mirror) { ctx.translate(w, 0); ctx.scale(-1, 1); }
  ctx.drawImage(h.image, col * cw, row * ch, cw, ch, 0, 0, w, hgt);
  ctx.restore();
}

// ---------------------------------------------------------------- live canvases (portraits and avatars)

type Live = { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D; h: LoadedSheet; talk: () => boolean; fleeting: boolean; key: string };
const live = new Set<Live>();
let tick = 0;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

/** A character is only drawn if it has its sheet and the front view. */
export const hasSprite = (h?: Sheet | null): h is LoadedSheet => !!h?.image && !!h.frame && !!h.views?.front;

function paintLive(ms: number) {
  for (const v of live) {
    if (!v.c.isConnected) { live.delete(v); continue; }
    const talking = v.talk() && !reduce.matches;
    if (v.fleeting && !talking && v.key !== '') { live.delete(v); }
    // With reduced motion (or while silent) it stays still: the first frame of «idle».
    const { col, row, mirror } = frameOf(v.h, 'front', talking ? 'talk' : 'idle', talking ? ms / 1000 : 0);
    const key = `${talking}${col},${row},${mirror}`;
    if (key === v.key) continue;
    v.key = key;
    draw(v.ctx, v.h, 'front', talking ? 'talk' : 'idle', talking ? ms / 1000 : 0, v.c.width, v.c.height);
  }
  tick = live.size ? requestAnimationFrame(paintLive) : 0;
}

/**
 * Front sprite on a `side` px canvas that plays the `talk` animation while `talk()` is true and
 * otherwise stays still. A single loop draws all of them and only repaints when the frame changes. `fleeting`: released when it goes quiet.
 */
export function liveCanvas(h: LoadedSheet, side: number, className: string, talk: () => boolean = () => true, fleeting = false): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = side;
  c.className = className;
  c.setAttribute('aria-hidden', 'true');
  live.add({ c, ctx: c.getContext('2d')!, h, talk, fleeting, key: '' });
  if (!tick) tick = requestAnimationFrame(paintLive);
  return c;
}

// ---------------------------------------------------------------- loading

const loadImage = (src: string) => new Promise<HTMLImageElement>((ok, mal) => {
  const img = new Image();
  img.onload = () => ok(img);
  img.onerror = () => mal(new Error(src));
  img.src = src;
});

// The review build (a single HTML file) carries the assets inlined in `window.__ASSETS__` and requests nothing outside.
type Embedded = { catalog: string[]; manifests: Record<string, Manifest>; sheets: Record<string, string>; logos: Record<string, string> };
const EMBEDDED = (window as unknown as { __ASSETS__?: Embedded }).__ASSETS__;

/** The catalog: id and name of each character, without sprites. Each sprite downloads separately, with `requestSheet`. */
export async function loadCatalog(): Promise<Map<string, Sheet>> {
  const ids: string[] = EMBEDDED ? EMBEDDED.catalog : await (async () => {
    const response = await fetch('/assets/characters/catalog.json');
    if (!response.ok) throw new Error('Could not load the character catalog.');
    return response.json();
  })();
  if (!ids.length) throw new Error('The character catalog is empty.');
  return new Map([...ids].sort().map(id => {
    const name = NAMES[id];
    if (!name) throw new Error(`Missing character name: ${id}`);
    return [id, { id, name }];
  }));
}

const requested = new Map<Sheet, Promise<LoadedSheet>>();
/** Downloads the character's manifest and sheet.png (once) and fills in the sheet in place: whoever already has it sees the sprite. */
export function requestSheet(h: Sheet): Promise<LoadedSheet> {
  let p = requested.get(h);
  if (!p) {
    p = (async () => {
      let manifest: Manifest;
      if (EMBEDDED) manifest = EMBEDDED.manifests[h.id];
      else {
        const response = await fetch(`/assets/characters/${h.id}/manifest.json`);
        if (!response.ok) throw new Error(`Could not load character ${h.id}.`);
        manifest = await response.json();
      }
      const image = await loadImage(EMBEDDED ? EMBEDDED.sheets[h.id] : `/assets/characters/${h.id}/${manifest.sheet}`);
      return Object.assign(h, { image, frame: manifest.frame, views: manifest.views });
    })();
    // A network failure is not cached: the next request tries again.
    p.catch(() => requested.delete(h));
    requested.set(h, p);
  }
  return p;
}

/** The catalog with every sprite already downloaded (the room and the demo use them in avatars, the list and «Light view»). */
export async function loadSheets(): Promise<Map<string, Sheet>> {
  const sheets = await loadCatalog();
  await Promise.all([...sheets.values()].map(requestSheet));
  return sheets;
}

export function catalog(sheets: Map<string, Sheet>): Sheet[] {
  return [...sheets.values()].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export type ParticipantCharacter = { id: string; character: string | null };

/** Keeps explicit choices and gives out the free ones in the server's join order. */
export function sheetsFor(sheets: Map<string, Sheet>, participants: ParticipantCharacter[]): Map<string, Sheet> {
  const list = catalog(sheets), assigned = new Map<string, Sheet>();
  const taken = new Set(participants.flatMap(p => sheets.has(p.character ?? '') ? [p.character!] : []));
  for (const p of participants) {
    const chosen = sheets.get(p.character ?? '');
    if (chosen) { assigned.set(p.id, chosen); continue; }
    let hash = 0;
    for (const c of p.id) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
    const start = hash % list.length;
    let sheet = list[start];
    for (let step = 0; step < list.length; step++) {
      const candidate = list[(start + step) % list.length];
      if (!taken.has(candidate.id)) { sheet = candidate; break; }
    }
    assigned.set(p.id, sheet);
    taken.add(sheet.id);
  }
  return assigned;
}

export const PROVIDERS: Record<string, { name: string; mark: string; color: string }> = {
  anthropic: { name: 'Anthropic', mark: 'A', color: '#d97757' },
  openai: { name: 'OpenAI', mark: 'O', color: '#10a37f' },
  google: { name: 'Google', mark: 'G', color: '#4285f4' },
  xai: { name: 'xAI', mark: 'x', color: '#9aa0a6' },
  other: { name: 'Other provider', mark: '?', color: '#8a8a8a' },
};

/** Provider badge: the logo from assets/providers if there is one; otherwise a marker with the initial. */
export function badge(provider: string): HTMLElement {
  const info = PROVIDERS[provider] ?? PROVIDERS.other;
  const box = document.createElement('span');
  box.className = 'badge';
  box.title = `Agent · ${info.name}`;
  box.style.setProperty('--provider', info.color);
  const scoreboard = () => { box.textContent = info.mark; box.classList.add('scoreboard'); };
  if (missingLogos.has(provider) || (EMBEDDED && !EMBEDDED.logos[provider])) { scoreboard(); return box; }
  const img = document.createElement('img');
  img.alt = '';
  img.src = EMBEDDED ? EMBEDDED.logos[provider] : `/assets/providers/${provider}.svg`;
  img.onerror = () => { missingLogos.add(provider); img.remove(); scoreboard(); };
  box.append(img);
  return box;
}
const missingLogos = new Set<string>();
