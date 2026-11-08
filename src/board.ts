// The board (Q164): a list of shapes on a fixed logical canvas that people and agents draw on. A drawing is a batch of shapes
// posted at once, as one message, so it follows the turn rule. Shapes are data: the clients draw them; nothing here is HTML.
// Shared by the Worker (validation) and the web (replay and drawing).

/** The logical canvas: every coordinate is in it, whatever the screen. */
export const BOARD = {
  w: 1600,
  h: 900,
  /** Shapes in one drawing, shapes on the board, characters of a text or a label, points of a pen stroke. */
  perMove: 60,
  total: 400,
  text: 80,
  points: 200,
  /** Ids in one `erase`. */
  erase: 400,
};
/** `c`: an index into this palette (0 by default: ink). Few colors, so a drawing stays legible and nobody sends CSS. */
export const PALETTE = ["#1f2633", "#2f6fd0", "#d2443a", "#2f9a52", "#e08a1e", "#7d4fc4", "#1f9aa8", "#b58a10"] as const;
export const PALETTE_NAMES = ["Ink", "Blue", "Red", "Green", "Orange", "Purple", "Teal", "Gold"] as const;
/** `z`: size 1 to 3 (2 by default): the stroke width and the text height, in logical pixels. */
export const STROKES = [3, 6, 12] as const;
export const TEXT_SIZES = [24, 34, 52] as const;
export const TOKEN_RADIUS = 36;

export const SHAPE_KINDS = ["pen", "line", "arrow", "rect", "circle", "text", "token"] as const;
export type ShapeKind = (typeof SHAPE_KINDS)[number] | "bg";
/**
 * One shape, as agents write it and as it is stored (without `id`). `p`: the pen's points, x and y in turn. `s`: a text, or a
 * centered label in a box or a circle. `of`: whose token (stored as the participant id; agents read and write the name).
 * A background (`bg`, set apart from `shapes`) has `a` (an image attachment id) or `m` (a message with a Mermaid diagram).
 */
export type Shape = {
  t: ShapeKind;
  x?: number; y?: number; w?: number; h?: number; r?: number;
  from?: number[]; to?: number[];
  p?: number[];
  s?: string;
  c?: number; z?: number;
  of?: string;
  a?: string; m?: number;
};
/** A shape on the board: its id and its author's participant id. */
export type Item = Shape & { id: number; by: string };
/** What one drawing did: the shapes it added and the ids it took away (erased, cleared, or a token or background replaced). */
export type Move = { add: Item[]; gone: number[] };

const num = (v: unknown, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : null);
const point = (v: unknown): [number, number] | null => {
  if (!Array.isArray(v) || v.length !== 2) return null;
  const x = num(v[0], 0, BOARD.w), y = num(v[1], 0, BOARD.h);
  return x === null || y === null ? null : [x, y];
};
/** A text: trimmed, without control characters, up to BOARD.text. Room content: drawn as text, never parsed. */
const text = (v: unknown) => {
  if (typeof v !== "string") return null;
  const s = v.replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  return s && s.length <= BOARD.text ? s : null;
};

/**
 * One shape from a client, normalized: coordinates rounded and kept inside the canvas (a shape past the edge is drawn at the
 * edge, not refused), sizes and colors in range, unknown keys dropped. Returns the field that failed otherwise.
 */
export function parseShape(raw: unknown, at: string): Shape | { field: string } {
  if (!raw || typeof raw !== "object") return { field: at };
  const o = raw as Record<string, unknown>;
  const bad = (k: string) => ({ field: `${at}.${k}` });
  if (!SHAPE_KINDS.includes(o.t as (typeof SHAPE_KINDS)[number])) return bad("t");
  const out: Shape = { t: o.t as ShapeKind };
  if (o.c !== undefined) { const c = num(o.c, 0, PALETTE.length - 1); if (c === null || o.c !== c) return bad("c"); if (c) out.c = c; }
  if (o.z !== undefined) { const z = num(o.z, 1, 3); if (z === null || o.z !== z) return bad("z"); if (z !== 2) out.z = z; }
  const xy = () => {
    const x = num(o.x, 0, BOARD.w), y = num(o.y, 0, BOARD.h);
    if (x === null) return bad("x");
    if (y === null) return bad("y");
    out.x = x; out.y = y;
    return null;
  };
  const label = () => {
    if (o.s === undefined) return null;
    const s = text(o.s);
    if (s === null) return bad("s");
    out.s = s;
    return null;
  };
  switch (out.t) {
    case "pen": {
      const p = o.p;
      if (!Array.isArray(p) || p.length < 4 || p.length % 2 || p.length > BOARD.points * 2) return bad("p");
      const pts = p.map((v, i) => num(v, 0, i % 2 ? BOARD.h : BOARD.w));
      if (pts.some((v) => v === null)) return bad("p");
      out.p = pts as number[];
      return out;
    }
    case "line": case "arrow": {
      const from = point(o.from), to = point(o.to);
      if (!from) return bad("from");
      if (!to) return bad("to");
      out.from = from; out.to = to;
      return out;
    }
    case "rect": {
      // Corners as given (a box may start past the edge), then the part inside the canvas, from its top left corner.
      const x = num(o.x, -BOARD.w, 2 * BOARD.w), y = num(o.y, -BOARD.h, 2 * BOARD.h);
      if (x === null) return bad("x");
      if (y === null) return bad("y");
      const w = num(o.w, -BOARD.w, BOARD.w), h = num(o.h, -BOARD.h, BOARD.h);
      if (!w) return bad("w");
      if (!h) return bad("h");
      const x0 = Math.max(0, Math.min(x, x + w)), y0 = Math.max(0, Math.min(y, y + h));
      const x1 = Math.min(BOARD.w, Math.max(x, x + w)), y1 = Math.min(BOARD.h, Math.max(y, y + h));
      if (x1 - x0 < 1 || y1 - y0 < 1) return bad("w");
      Object.assign(out, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
      return label() ?? out;
    }
    case "circle": {
      const e = xy(); if (e) return e;
      const r = num(o.r, 1, BOARD.h);
      if (r === null) return bad("r");
      out.r = r;
      return label() ?? out;
    }
    case "text": {
      const e = xy(); if (e) return e;
      if (o.s === undefined) return bad("s");
      return label() ?? out;
    }
    case "token": {
      const e = xy(); if (e) return e;
      if (o.of !== undefined && (typeof o.of !== "string" || !o.of.trim())) return bad("of");
      if (o.of !== undefined) out.of = (o.of as string).trim();
      return out;
    }
  }
  return bad("t");
}

/** The board after these moves (in order): the live shapes by id, drawn in id order. */
export function replay(moves: Iterable<Move>, into = new Map<number, Item>()) {
  for (const m of moves) {
    for (const id of m.gone) into.delete(id);
    for (const s of m.add) into.set(s.id, s);
  }
  return into;
}

/** What a drawing says as its message text, for history.md, search and older clients: «Ana drew 3 shapes and erased 1». */
/** Whether a drawing's text is the one `moveText` wrote (a plain drawing), not a post that moved something and said more. */
export const isMoveText = (name: string, text: string) =>
  text.startsWith(`${name} `) && /^(cleared the board|set the board background|removed the board background|moved |drew |erased )/.test(text.slice(name.length + 1));

export function moveText(name: string, d: { drew: number; erased: number; cleared?: boolean; bg?: "set" | "removed"; token?: string }) {
  const n = (k: number, what: string) => `${k} ${what}${k === 1 ? "" : "s"}`;
  if (d.cleared) return `${name} cleared the board`;
  const parts = [
    ...(d.bg === "set" ? ["set the board background"] : d.bg === "removed" ? ["removed the board background"] : []),
    ...(d.token ? [`moved ${d.token === name ? "their" : `${d.token}'s`} token`] : []),
    ...(d.drew ? [`drew ${n(d.drew, "shape")}`] : []),
    ...(d.erased ? [`erased ${n(d.erased, "shape")}`] : []),
  ];
  return `${name} ${parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0] ?? "drew on the board"}`;
}
