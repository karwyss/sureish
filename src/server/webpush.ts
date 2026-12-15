/** Web Push: RFC 8291 payload encryption (aes128gcm) and RFC 8292 VAPID, on WebCrypto only. */

const enc = new TextEncoder();

export type Bytes = Uint8Array<ArrayBuffer>;

export function b64uToBytes(s: string): Bytes {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export function bytesToB64u(bytes: Bytes): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const concat = (...parts: Bytes[]): Bytes => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

async function hkdf(salt: Bytes, ikm: Bytes, info: Bytes, bytes: number): Promise<Bytes> {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, bytes * 8);
  return new Uint8Array(bits);
}

export interface ServerKey {
  privateKey: CryptoKey;
  publicRaw: Bytes;
}

export async function newServerKey(): Promise<ServerKey> {
  const pair = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  return { privateKey: pair.privateKey, publicRaw: new Uint8Array((await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer) };
}

export interface EncryptInput {
  uaPublic: Bytes;
  authSecret: Bytes;
  plaintext: Bytes;
  /** Only tests pass these. In production both are random per message. */
  salt?: Bytes;
  serverKey?: ServerKey;
}

export async function encryptPayload(input: EncryptInput): Promise<Bytes> {
  const salt = input.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const server = input.serverKey ?? (await newServerKey());

  const uaKey = await crypto.subtle.importKey("raw", input.uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey } as never, server.privateKey, 256));

  const keyInfo = concat(enc.encode("WebPush: info\0"), input.uaPublic, server.publicRaw);
  const ikm = await hkdf(input.authSecret, ecdh, keyInfo, 32);
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);

  const padded = concat(input.plaintext, new Uint8Array([2]));
  const aes = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aes, padded));

  const recordSize = new Uint8Array([0, 0, 0x10, 0]);
  return concat(salt, recordSize, new Uint8Array([server.publicRaw.length]), server.publicRaw, cipher);
}

export interface VapidKeys {
  /** Uncompressed public key, base64url, as given to pushManager.subscribe. */
  publicKey: string;
  /** Private key as a JWK string. */
  privateJwk: string;
}

export async function vapidHeader(endpoint: string, subject: string, keys: VapidKeys, nowSeconds: number): Promise<string> {
  const jwk = JSON.parse(keys.privateJwk) as JsonWebKey;
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const part = (o: object) => bytesToB64u(enc.encode(JSON.stringify(o)));
  const unsigned = `${part({ typ: "JWT", alg: "ES256" })}.${part({ aud: new URL(endpoint).origin, exp: nowSeconds + 12 * 3600, sub: subject })}`;
  const signature = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(unsigned)));
  return `vapid t=${unsigned}.${bytesToB64u(signature)}, k=${keys.publicKey}`;
}

export interface PushSubscription {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export async function sendPush(
  sub: PushSubscription,
  message: string,
  subject: string,
  keys: VapidKeys,
  doFetch: typeof fetch = fetch,
): Promise<{ status: number; gone: boolean }> {
  const body = await encryptPayload({
    uaPublic: b64uToBytes(sub.p256dh),
    authSecret: b64uToBytes(sub.auth),
    plaintext: enc.encode(message),
  });
  const res = await doFetch(sub.endpoint, {
    method: "POST",
    headers: {
      Authorization: await vapidHeader(sub.endpoint, subject, keys, Math.floor(Date.now() / 1000)),
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: "43200",
      Urgency: "low",
    },
    body,
  });
  return { status: res.status, gone: res.status === 404 || res.status === 410 };
}
