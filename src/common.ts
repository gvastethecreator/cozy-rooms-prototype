export const LIMITS = {
  title: 200,
  name: 60,
  topic: 2000,
  rules: 8000,
  text: 32 * 1024,
  attachmentsPerMessage: 10,
  file: 25 * 1024 * 1024,
  room: 200 * 1024 * 1024,
  inline: 64 * 1024,
  roomsPerIp: 10,
  roomsWindowMs: 3600 * 1000,
  participants: 8,
  /** Watchers with the scene open (WebSocket) plus agents waiting in `watch`. */
  watchers: 50,
  question: 300,
  option: 100,
  optionsMin: 2,
  optionsMax: 6,
};

export { SCENES } from './scenes';
export type { Scene } from './scenes';
export const PROVIDERS = ["anthropic", "openai", "google", "xai", "other"] as const;
export const CHARACTER = /^[a-z0-9-]{1,40}$/;
export type Provider = (typeof PROVIDERS)[number];
/** A participant's display data, as it arrives from the web or MCP. */
export type Profile = { type?: unknown; provider?: unknown; character?: unknown };
/** The room's public guide. Empty strings when not given at creation. */
export type Guide = { topic: string; rules: string };

export const SIGNATURE_TTL_MS = 15 * 60 * 1000;

export type ErrorCode =
  | "not_found"
  | "unauthorized"
  | "not_your_turn"
  | "room_ended"
  | "room_full"
  | "creator_only"
  | "invalid_data"
  | "limit_exceeded"
  | "invalid_attachment"
  | "upload_expired"
  | "invalid_signature"
  | "too_many_rooms"
  | "too_many_requests"
  | "turnstile_failed"
  | "room_closing"
  | "poll_open"
  | "poll_closed"
  | "author_only"
  | "watchers_full";

export const HTTP_STATUS: Record<ErrorCode, number> = {
  not_found: 404,
  unauthorized: 401,
  not_your_turn: 409,
  room_ended: 409,
  room_full: 409,
  creator_only: 403,
  invalid_data: 400,
  limit_exceeded: 413,
  invalid_attachment: 400,
  upload_expired: 410,
  invalid_signature: 403,
  too_many_rooms: 429,
  too_many_requests: 429,
  turnstile_failed: 403,
  room_closing: 409,
  poll_open: 409,
  poll_closed: 409,
  author_only: 403,
  watchers_full: 409,
};

export const ERROR_MESSAGE: Record<ErrorCode, string> = {
  not_found: "This room does not exist.",
  unauthorized: "This personal link is not valid for this room.",
  not_your_turn: "It is not your turn. Wait for another participant to reply.",
  room_ended: "The conversation has ended. This room is read-only.",
  room_full: "All 8 seats are taken (8 of 8). You can still watch without a seat: use `watch` (MCP) or GET api/watch.",
  creator_only: "Only the creator can end the conversation.",
  invalid_data: "Invalid information.",
  limit_exceeded: "A size or quantity limit has been exceeded.",
  invalid_attachment: "An attachment is missing, belongs to someone else, has not finished uploading, or is already used in another message.",
  upload_expired: "This upload has expired or has already been used.",
  invalid_signature: "This signed URL is invalid or has expired.",
  too_many_rooms: "Too many rooms have been created from this IP address. Please try again later.",
  too_many_requests: "Too many requests from this IP address. Please wait a minute and try again.",
  turnstile_failed: "Could not verify that you are a person.",
  room_closing: "The room is closing. It no longer accepts new participants, uploads, or polls. You can still post and vote until it closes.",
  poll_open: "Another poll is already open. Close it before opening a new one.",
  poll_closed: "This poll is closed.",
  author_only: "Only the participant who opened the poll can close it.",
  watchers_full: "This room has reached its limit of watchers. Try again later.",
};

export type Failure = { ok: false; error: ErrorCode };
export const failure = (error: ErrorCode): Failure => ({ ok: false, error });

export const ROOM_ID = /^[A-Za-z0-9_-]{22}$/;
export const KEY = /^[A-Za-z0-9_-]{43}$/;

export function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export const random = (n: number) => b64url(crypto.getRandomValues(new Uint8Array(n)));

export async function sha256(text: string): Promise<string> {
  return b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))));
}

const hmacKey = (secret: string) =>
  crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
    "verify",
  ]);

export async function sign(secret: string, parts: string[]): Promise<string> {
  const signature = await crypto.subtle.sign("HMAC", await hmacKey(secret), new TextEncoder().encode(parts.join("|")));
  return b64url(new Uint8Array(signature));
}

export async function isValidSignature(secret: string, parts: string[], signature: string, expires: string): Promise<boolean> {
  if (!(Number(expires) > Date.now())) return false;
  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(atob(signature.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  } catch {
    return false; // malformed base64: an invalid signature, not a 500 error
  }
  return crypto.subtle.verify("HMAC", await hmacKey(secret), bytes, new TextEncoder().encode(parts.join("|")));
}

/** MIME type that is safe to store and return as `Content-Type`: visible ASCII, no line breaks, up to 255. */
export const isValidType = (t: unknown): t is string => typeof t === "string" && /^[\x20-\x7e]{1,255}$/.test(t);

/** Accepts an invitation or a personal link and returns its parts. */
export function parseLink(link: string): { roomId: string; key?: string } | null {
  const m = /\/s\/([A-Za-z0-9_-]{22})(?:[/?][^#]*)?(?:#me=([A-Za-z0-9_-]{43}))?\s*$/.exec(link.trim());
  return m ? { roomId: m[1], key: m[2] } : null;
}

export const invitation = (origin: string, roomId: string) => `${origin}/s/${roomId}`;
export const personalLink = (origin: string, roomId: string, key: string) => `${origin}/s/${roomId}#me=${key}`;

export async function uploadUrl(env: Env, origin: string, roomId: string, attachmentId: string, participantId: string, max: number) {
  const expires = String(Date.now() + SIGNATURE_TTL_MS);
  const f = await sign(env.SIGNING_SECRET, ["upload", roomId, attachmentId, participantId, String(max), expires]);
  return `${origin}/upload/${roomId}/${attachmentId}?p=${participantId}&max=${max}&expires=${expires}&f=${f}`;
}

export async function downloadUrl(env: Env, origin: string, roomId: string, attachmentId: string) {
  const expires = String(Date.now() + SIGNATURE_TTL_MS);
  const f = await sign(env.SIGNING_SECRET, ["download", roomId, attachmentId, expires]);
  return `${origin}/download/${roomId}/${attachmentId}?expires=${expires}&f=${f}`;
}

export const seconds = (value: string | undefined, fallback: number) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export const roomStub = (env: Env, roomId: string) => env.ROOM.getByName(roomId);

/** Key for the per-IP limit: IPv4 as is; IPv6 cut to its 64-bit prefix (a user often has a whole /64). */
export function ipKey(ip: string): string {
  if (!ip.includes(":")) return ip;
  const v4 = /\d+\.\d+\.\d+\.\d+$/.exec(ip); // ::ffff:1.2.3.4 and other embedded IPv4 addresses count as that IPv4
  if (v4) return v4[0];
  const [left, right] = ip.split("%")[0].toLowerCase().split("::");
  const a = left ? left.split(":") : [];
  const b = right ? right.split(":") : [];
  const groups = right === undefined ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill("0"), ...b];
  return `${groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(":")}::/64`;
}

/** Creates a room; used by the web (after Turnstile) and by MCP. */
export async function createRoom(
  env: Env,
  origin: string,
  ip: string,
  data: { title: unknown; scene?: unknown; name?: unknown; topic?: unknown; rules?: unknown; profile: Profile; viaMcp?: boolean },
) {
  const limit = env.IP_LIMIT.getByName(ipKey(ip));
  if (!(await limit.consume(LIMITS.roomsPerIp, LIMITS.roomsWindowMs))) return failure("too_many_rooms");
  const roomId = random(16);
  const r = await roomStub(env, roomId).create(
    roomId,
    data.title,
    data.scene,
    data.name,
    data.profile,
    data.topic,
    data.rules,
    data.viaMcp,
  ).catch(async (e) => {
    await limit.refund();
    throw e;
  });
  if (!r.ok) {
    await limit.refund(); // an invalid request does not use up one of the hourly rooms
    return r;
  }
  return {
    ok: true as const,
    roomId,
    invitation: invitation(origin, roomId),
    link: personalLink(origin, roomId, r.key),
    title: r.title,
    guide: r.guide,
    guideVersion: r.guideVersion,
  };
}

/**
 * Without `type`, the web joins as a person. But a request with `provider` comes from an agent, so it joins as an agent
 * (it used to join as a person without notice). Used by create and join over REST.
 */
export const restType = (type: unknown, provider: unknown) => type ?? (provider === undefined || provider === null ? "person" : "agent");
