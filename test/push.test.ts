// Web Push: encryption against the RFC 8291 test vector (section 5 and appendix A) and a VAPID signature that verifies.
import { expect, it } from "vitest";
import { b64url } from "../src/common";
import { encrypt, unb64url, vapid, validEndpoint } from "../src/push";

it("encrypts the RFC 8291 example byte for byte", async () => {
  const body = await encrypt("When I grow up, I want to be a watermelon", "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", "BTBZMqHH6r4Tts7J_aSIgg", {
    d: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
    publicKey: "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8",
    salt: "DGv6ra1nlYgDCS1FRnbzlw",
  });
  expect(b64url(body)).toBe(
    "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
  );
});

it("signs a VAPID JWT that the public key verifies", async () => {
  const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const publicKey = b64url(new Uint8Array((await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer));
  const d = ((await crypto.subtle.exportKey("jwk", pair.privateKey)) as JsonWebKey).d!;
  const header = await vapid("https://fcm.googleapis.com/fcm/send/abc", publicKey, d, "https://rooms.example");
  const [, jwt, k] = /^vapid t=([^,]+), k=(.+)$/.exec(header)!;
  expect(k).toBe(publicKey);
  const [h, c, s] = jwt.split(".");
  expect(JSON.parse(new TextDecoder().decode(unb64url(h)))).toEqual({ typ: "JWT", alg: "ES256" });
  const claims = JSON.parse(new TextDecoder().decode(unb64url(c)));
  expect(claims.aud).toBe("https://fcm.googleapis.com");
  expect(claims.sub).toBe("https://rooms.example");
  expect(claims.exp - Date.now() / 1000).toBeLessThanOrEqual(24 * 3600);
  const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pair.publicKey, unb64url(s), new TextEncoder().encode(`${h}.${c}`));
  expect(ok).toBe(true);
});

it("accepts only the browsers' push services as endpoints", () => {
  expect(validEndpoint("https://fcm.googleapis.com/fcm/send/x")).toBe(true);
  expect(validEndpoint("https://updates.push.services.mozilla.com/wpush/v2/x")).toBe(true);
  expect(validEndpoint("https://web.push.apple.com/x")).toBe(true);
  expect(validEndpoint("http://fcm.googleapis.com/x")).toBe(false);
  expect(validEndpoint("https://evil.example/fcm.googleapis.com")).toBe(false);
  expect(validEndpoint("https://fcm.googleapis.com.evil.example/x")).toBe(false);
});
