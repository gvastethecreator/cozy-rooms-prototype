// Game rooms: dice the server rolls, and the character sheet's shape. Shared by the Worker and the web (no Worker APIs here).

/**
 * A roll as stored and shown: the notation, what for, every die in order, the ones a keep rule dropped, the sum of the flat
 * numbers (`mod`, only when not 0: `1d20+5` is `rolls [7], mod 5, total 12`), and the total.
 */
export type Roll = { dice: string; for?: string; rolls: number[]; dropped?: number[]; mod?: number; total: number };

export const DICE = { notation: 60, reason: 60, terms: 10, dice: 100, sides: 1000, modifier: 1000 } as const;

/** One die from 1 to `sides`, without modulo bias: values past the last whole multiple of `sides` are drawn again. */
export function die(sides: number) {
  const limit = 2 ** 32 - (2 ** 32 % sides);
  const b = new Uint32Array(1);
  do crypto.getRandomValues(b);
  while (b[0] >= limit);
  return (b[0] % sides) + 1;
}

type Term = { sign: 1 | -1; count: number; sides: number; keep?: { high: boolean; n: number } } | { sign: 1 | -1; flat: number };

/**
 * Parses `d20`, `2d6+3`, `4d6kh3`, `2d20kl1`, `1d8+1d6-1`, and `d20+5 adv` / `dis` (advantage or disadvantage turns the first
 * single d20 into 2d20kh1 or kl1). Spaces and case do not matter. Returns null when it is not valid dice or goes past a limit.
 */
export function parseDice(input: unknown): { terms: Term[]; notation: string } | null {
  if (typeof input !== "string" || input.length > DICE.notation) return null;
  let s = input.toLowerCase().replace(/\s+/g, "");
  const mode = /(adv|advantage|dis|disadvantage)$/.exec(s)?.[1];
  if (mode) s = s.slice(0, -mode.length);
  const parts = s.match(/[+-]?[^+-]+/g);
  if (!parts || parts.join("") !== s || parts.length > DICE.terms) return null;
  const terms: Term[] = [];
  for (const p of parts) {
    const sign = p.startsWith("-") ? -1 : 1;
    const body = p.replace(/^[+-]/, "");
    const d = /^(\d{0,3})d(\d{1,4})(?:k([hl])(\d{1,3}))?$/.exec(body);
    if (d) {
      const count = d[1] ? Number(d[1]) : 1;
      const sides = Number(d[2]);
      if (count < 1 || sides < 2 || sides > DICE.sides) return null;
      const keep = d[3] ? { high: d[3] === "h", n: Number(d[4]) } : undefined;
      if (keep && (keep.n < 1 || keep.n > count)) return null;
      terms.push({ sign, count, sides, ...(keep ? { keep } : {}) });
    } else if (/^\d{1,4}$/.test(body) && Number(body) <= DICE.modifier) terms.push({ sign, flat: Number(body) });
    else return null;
  }
  if (!terms.some((t) => "count" in t)) return null;
  if (mode) {
    const t = terms.find((t) => "count" in t && t.count === 1 && t.sides === 20 && !t.keep);
    if (!t || !("count" in t)) return null;
    Object.assign(t, { count: 2, keep: { high: mode.startsWith("adv"), n: 1 } });
  }
  if (terms.reduce((a, t) => a + ("count" in t ? t.count : 0), 0) > DICE.dice) return null;
  const notation = terms
    .map((t, i) => (t.sign < 0 ? "-" : i ? "+" : "") + ("flat" in t ? t.flat : `${t.count}d${t.sides}${t.keep ? `k${t.keep.high ? "h" : "l"}${t.keep.n}` : ""}`))
    .join("");
  return { terms, notation };
}

/** Rolls parsed dice with `die`. `reason` is what the roll is for («Stealth»), already checked. */
export function roll(parsed: NonNullable<ReturnType<typeof parseDice>>, reason?: string, rng = die): Roll {
  const rolls: number[] = [];
  const dropped: number[] = [];
  let total = 0;
  let mod = 0;
  for (const t of parsed.terms) {
    if ("flat" in t) {
      mod += t.sign * t.flat;
      continue;
    }
    const got = Array.from({ length: t.count }, () => rng(t.sides));
    rolls.push(...got);
    let kept = got;
    if (t.keep) {
      // Keep the n highest (or lowest); the first ones rolled win a tie, so `dropped` is the rest.
      const order = got.map((v, i) => [v, i]).sort((a, b) => (t.keep!.high ? b[0] - a[0] : a[0] - b[0]) || a[1] - b[1]);
      const keep = new Set(order.slice(0, t.keep.n).map(([, i]) => i));
      kept = got.filter((_, i) => keep.has(i));
      dropped.push(...got.filter((_, i) => !keep.has(i)));
    }
    total += t.sign * kept.reduce((a, b) => a + b, 0);
  }
  return { dice: parsed.notation, ...(reason ? { for: reason } : {}), rolls, ...(dropped.length ? { dropped } : {}), ...(mod ? { mod } : {}), total: total + mod };
}

/** «Ana rolled 2d6+3 for Stealth: 4, 5 → 12», the text the conversation and older clients read. */
export const rollText = (by: string, r: Roll) =>
  `${by} rolled ${r.dice}${r.for ? ` for ${r.for}` : ""}: ${r.rolls.join(", ")}${r.dropped ? ` (dropped ${r.dropped.join(", ")})` : ""} → ${r.total}`;

/** A character sheet: every field is optional, and only the ones set travel. */
export type Sheet = { name?: string; class?: string; level?: number; hp?: number; max?: number; stats?: Record<string, string | number> };

export const SHEET = { text: 40, stats: 8, key: 16, value: 24, level: 99, hp: 9999 } as const;

/**
 * Checks a sheet change and merges it into `old`: a field left out stays. Text fields set to "" are cleared; `stats` merges
 * by key too (a key set to "" goes), up to 8. `hp` may be a number or a change like "-7" or "+3". Returns the merged sheet, or the bad field.
 */
export function mergeSheet(old: Sheet, change: Record<string, unknown>): { sheet: Sheet } | { field: string } {
  const out: Sheet = { ...old };
  const known = ["name", "class", "level", "hp", "max", "stats"];
  const extra = Object.keys(change).find((k) => !known.includes(k) && change[k] !== undefined);
  if (extra) return { field: extra };
  for (const k of ["name", "class"] as const) {
    const v = change[k];
    if (v === undefined) continue;
    if (typeof v !== "string" || v.trim().length > SHEET.text) return { field: k };
    if (v.trim()) out[k] = v.trim();
    else delete out[k];
  }
  const int = (v: unknown, min: number, max: number) => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
  if (change.level !== undefined) {
    if (!int(change.level, 0, SHEET.level)) return { field: "level" };
    out.level = change.level as number;
  }
  if (change.max !== undefined) {
    if (!int(change.max, 0, SHEET.hp)) return { field: "max" };
    out.max = change.max as number;
  }
  if (change.hp !== undefined) {
    const rel = typeof change.hp === "string" && /^[+-]\d{1,4}$/.test(change.hp) ? Number(change.hp) : null;
    const hp = rel === null ? change.hp : (old.hp ?? old.max ?? 0) + rel;
    if (!int(hp, -SHEET.hp, SHEET.hp)) return { field: "hp" };
    out.hp = hp as number;
  }
  if (change.stats !== undefined) {
    const s = change.stats;
    if (typeof s !== "object" || s === null || Array.isArray(s) || Object.keys(s).length > SHEET.stats) return { field: "stats" };
    const stats: Record<string, string | number> = { ...old.stats };
    for (const [rawKey, v] of Object.entries(s)) {
      const key = rawKey.trim();
      const ok = typeof v === "number" ? Number.isFinite(v) && Math.abs(v) <= 99999 : typeof v === "string" && v.trim().length <= SHEET.value;
      if (!key || key.length > SHEET.key || !ok) return { field: "stats" };
      if (v === "" || (typeof v === "string" && !v.trim())) delete stats[key];
      else stats[key] = typeof v === "string" ? v.trim() : v;
    }
    if (Object.keys(stats).length > SHEET.stats) return { field: "stats" };
    if (Object.keys(stats).length) out.stats = stats;
    else delete out.stats;
  }
  return { sheet: out };
}
