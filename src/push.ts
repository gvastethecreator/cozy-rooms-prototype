// Web Push without dependencies: payload encryption (RFC 8291, aes128gcm) and VAPID (RFC 8292), with WebCrypto.
import { b64url } from "./common";

const enc = new TextEncoder();

export const unb64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of parts) out.set(p, (i += p.length) - p.length);
  return out;
};

const hkdf = async (salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, bytes: number) =>
  new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "HKDF", hash: "SHA-256", salt, info },
      await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]),
      bytes * 8,
    ),
  );

/** A P-256 private key from its raw `d` and the uncompressed public point (0x04 || x || y). */
const privateKey = (d: string, publicKey: Uint8Array, algorithm: "ECDH" | "ECDSA") =>
  crypto.subtle.importKey(
    "jwk",
    { kty: "EC", crv: "P-256", d, x: b64url(publicKey.slice(1, 33)), y: b64url(publicKey.slice(33, 65)), ext: true },
    { name: algorithm, namedCurve: "P-256" },
    false,
    algorithm === "ECDH" ? ["deriveBits"] : ["sign"],
  );

/**
 * The endpoint is a URL the Worker will POST to, so only the browsers' push services are accepted (Chrome, Firefox, Safari, Edge).
 * Otherwise anyone could make the Worker call any address.
 */
const PUSH_HOSTS = /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/;
export const validEndpoint = (e: unknown): e is string =>
  typeof e === "string" && e.length <= 1024 && URL.parse(e)?.protocol === "https:" && PUSH_HOSTS.test(URL.parse(e)!.hostname);

/** A valid subscription key: an uncompressed P-256 point (65 bytes) and a 16-byte auth secret. */
export function validKeys(p256dh: unknown, auth: unknown) {
  try {
    return typeof p256dh === "string" && typeof auth === "string" && unb64url(p256dh).length === 65 && unb64url(p256dh)[0] === 4 && unb64url(auth).length === 16;
  } catch {
    return false;
  }
}

/**
 * Encrypts one push message for a subscription (RFC 8291): one aes128gcm record, record size 4096.
 * `fixed` is only for the RFC test vector: the sender key pair (d and public) and the salt.
 */
export async function encrypt(payload: string, p256dh: string, auth: string, fixed?: { d: string; publicKey: string; salt: string }) {
  const uaPublic = unb64url(p256dh);
  let asPublic: Uint8Array;
  let asPrivate: CryptoKey;
  if (fixed) {
    asPublic = unb64url(fixed.publicKey);
    asPrivate = await privateKey(fixed.d, asPublic, "ECDH");
  } else {
    const pair = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
    asPublic = new Uint8Array((await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer);
    asPrivate = pair.privateKey;
  }
  const ua = await crypto.subtle.importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  // The algorithm field is `public` at runtime; the Workers types name it `$public`.
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: ua } as unknown as SubtleCryptoDeriveKeyAlgorithm, asPrivate, 256));
  const ikm = await hkdf(unb64url(auth), ecdh, concat(enc.encode("WebPush: info\0"), uaPublic, asPublic), 32);
  const salt = fixed ? unb64url(fixed.salt) : crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  // 0x02: the delimiter of the last (and only) record, without padding.
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, concat(enc.encode(payload), new Uint8Array([2]))));
  const header = new Uint8Array(21);
  new DataView(header.buffer).setUint32(16, 4096);
  header.set(salt);
  header[20] = 65;
  return concat(header, asPublic, sealed);
}

/** The VAPID `Authorization` header (RFC 8292) for the push service of `endpoint`: an ES256 JWT for 12 hours. */
export async function vapid(endpoint: string, publicKey: string, privateD: string, subject: string) {
  const part = (o: object) => b64url(enc.encode(JSON.stringify(o)));
  const unsigned = `${part({ typ: "JWT", alg: "ES256" })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })}`;
  const key = await privateKey(privateD, unb64url(publicKey), "ECDSA");
  // WebCrypto signs ECDSA as r || s, which is what JWS expects.
  const signature = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(unsigned)));
  return `vapid t=${unsigned}.${b64url(signature)}, k=${publicKey}`;
}

export type Subscription = { endpoint: string; p256dh: string; auth: string };

/**
 * Sends one push. Returns "gone" when the push service says the subscription no longer exists (404 or 410): the caller deletes it.
 * Any other failure is "failed" and the subscription stays. The payload is encrypted; the push service only sees its size.
 */
export async function sendPush(env: Env, s: Subscription, payload: string, subject: string): Promise<"sent" | "gone" | "failed"> {
  try {
    const r = await fetch(s.endpoint, {
      method: "POST",
      headers: {
        Authorization: await vapid(s.endpoint, env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY, subject),
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        TTL: "3600", // a turn an hour later is stale
        Urgency: "normal",
      },
      body: await encrypt(payload, s.p256dh, s.auth),
    });
    await r.body?.cancel();
    if (r.status === 404 || r.status === 410) return "gone";
    return r.ok ? "sent" : "failed";
  } catch {
    return "failed";
  }
}

/** Push is on only when both VAPID keys are configured. */
export const pushReady = (env: Env) => Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);
