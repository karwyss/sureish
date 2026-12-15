import { describe, expect, it } from "vitest";
import { b64uToBytes, bytesToB64u, encryptPayload, sendPush, vapidHeader, type ServerKey } from "./webpush";

// Appendix A of RFC 8291.
const V = {
  plaintext: "V2hlbiBJIGdyb3cgdXAsIEkgd2FudCB0byBiZSBhIHdhdGVybWVsb24",
  asPublic: "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8",
  asPrivate: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
  uaPublic: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
  salt: "DGv6ra1nlYgDCS1FRnbzlw",
  auth: "BTBZMqHH6r4Tts7J_aSIgg",
  body:
    "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27ml" +
    "mlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPT" +
    "pK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
};

async function rfcServerKey(): Promise<ServerKey> {
  const pub = b64uToBytes(V.asPublic);
  const privateKey = await crypto.subtle.importKey(
    "jwk",
    { kty: "EC", crv: "P-256", d: V.asPrivate, x: bytesToB64u(pub.slice(1, 33)), y: bytesToB64u(pub.slice(33, 65)) },
    { name: "ECDH", namedCurve: "P-256" },
    false,
    ["deriveBits"],
  );
  return { privateKey, publicRaw: pub };
}

describe("encryptPayload", () => {
  it("reproduces the RFC 8291 Appendix A message byte for byte", async () => {
    const body = await encryptPayload({
      uaPublic: b64uToBytes(V.uaPublic),
      authSecret: b64uToBytes(V.auth),
      plaintext: b64uToBytes(V.plaintext),
      salt: b64uToBytes(V.salt),
      serverKey: await rfcServerKey(),
    });
    expect(bytesToB64u(body)).toBe(V.body);
  });

  it("uses a fresh salt and key for each message", async () => {
    const input = { uaPublic: b64uToBytes(V.uaPublic), authSecret: b64uToBytes(V.auth), plaintext: new Uint8Array([1, 2, 3]) };
    const [a, b] = await Promise.all([encryptPayload(input), encryptPayload(input)]);
    expect(bytesToB64u(a)).not.toBe(bytesToB64u(b));
  });
});

describe("vapid", () => {
  it("signs a token that verifies with the public key", async () => {
    const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
    const publicKey = bytesToB64u(new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey)));
    const privateJwk = JSON.stringify(await crypto.subtle.exportKey("jwk", pair.privateKey));
    const header = await vapidHeader("https://push.example.net/send/abc", "mailto:a@example.org", { publicKey, privateJwk }, 1_000_000);

    const match = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(header);
    expect(match).not.toBeNull();
    const [, h, c, sig, k] = match as RegExpExecArray;
    expect(k).toBe(publicKey);
    const claims = JSON.parse(new TextDecoder().decode(b64uToBytes(c)));
    expect(claims).toEqual({ aud: "https://push.example.net", exp: 1_000_000 + 43_200, sub: "mailto:a@example.org" });
    const ok = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      pair.publicKey,
      b64uToBytes(sig) as BufferSource,
      new TextEncoder().encode(`${h}.${c}`) as BufferSource,
    );
    expect(ok).toBe(true);
  });
});

describe("sendPush", () => {
  it("posts the encrypted body with the push headers and flags gone subscriptions", async () => {
    const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
    const keys = {
      publicKey: bytesToB64u(new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey))),
      privateJwk: JSON.stringify(await crypto.subtle.exportKey("jwk", pair.privateKey)),
    };
    let seen: { url: string; init: RequestInit } | null = null;
    const fake = (async (url: string, init: RequestInit) => {
      seen = { url, init };
      return new Response(null, { status: 410 });
    }) as unknown as typeof fetch;
    const result = await sendPush({ endpoint: "https://push.example.net/x", p256dh: V.uaPublic, auth: V.auth }, "hello", "mailto:a@example.org", keys, fake);
    expect(result).toEqual({ status: 410, gone: true });
    const headers = (seen as unknown as { init: { headers: Record<string, string> } }).init.headers;
    expect(headers["Content-Encoding"]).toBe("aes128gcm");
    expect(headers.Authorization.startsWith("vapid t=")).toBe(true);
    expect(headers.TTL).toBe("43200");
  });
});
