import crypto from 'node:crypto';
import type { PushSubscriptionRecord } from '../types/index.ts';

export interface VapidKeyPair {
  publicKey: string;
  privateKeyPem: string;
}

function toBase64Url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Buffer {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  return Buffer.from(str.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64');
}

export function generateVapidKeys(): VapidKeyPair {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', {
    namedCurve: 'prime256v1',
  });
  // Extract raw 65-byte uncompressed public point from SPKI DER
  const spki = publicKey.export({ type: 'spki', format: 'der' }) as Buffer;
  const rawPub = spki.subarray(spki.length - 65);
  const privateKeyPem = privateKey.export({ type: 'pkcs8', format: 'pem' }) as string;
  return {
    publicKey: toBase64Url(rawPub),
    privateKeyPem,
  };
}

function hkdfExtract(salt: Buffer, ikm: Buffer): Buffer {
  return crypto.createHmac('sha256', salt).update(ikm).digest();
}

function hkdfExpand(prk: Buffer, info: Buffer, length: number): Buffer {
  const out: Buffer[] = [];
  let prev = Buffer.alloc(0);
  let counter = 1;
  while (Buffer.concat(out).length < length) {
    prev = crypto
      .createHmac('sha256', prk)
      .update(Buffer.concat([prev, info, Buffer.from([counter++])]))
      .digest();
    out.push(prev);
  }
  return Buffer.concat(out).subarray(0, length);
}

export function encryptWebPushPayload(
  payloadJson: string,
  uaPublicKeyB64: string,
  authSecretB64: string
): Buffer {
  const uaPublicKey = fromBase64Url(uaPublicKeyB64);
  const authSecret = fromBase64Url(authSecretB64);
  if (uaPublicKey.length !== 65 || authSecret.length !== 16) {
    throw new Error('Invalid push subscription key material');
  }

  const localEcdh = crypto.createECDH('prime256v1');
  localEcdh.generateKeys();
  const asPublicKey = localEcdh.getPublicKey(); // 65 bytes uncompressed
  const sharedSecret = localEcdh.computeSecret(uaPublicKey);

  // RFC 8291 Section 3.3
  const prkKey = hkdfExtract(authSecret, sharedSecret);
  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0', 'utf8'), uaPublicKey, asPublicKey]);
  const ikm = hkdfExpand(prkKey, keyInfo, 32);

  const salt = crypto.randomBytes(16);
  const prk = hkdfExtract(salt, ikm);
  const cek = hkdfExpand(prk, Buffer.from('Content-Encoding: aes128gcm\0', 'utf8'), 16);
  const nonce = hkdfExpand(prk, Buffer.from('Content-Encoding: nonce\0', 'utf8'), 12);

  const plaintext = Buffer.concat([Buffer.from(payloadJson, 'utf8'), Buffer.from([0x02])]);
  const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();

  const header = Buffer.alloc(16 + 4 + 1 + asPublicKey.length);
  salt.copy(header, 0);
  header.writeUInt32BE(4096, 16);
  header.writeUInt8(asPublicKey.length, 20);
  asPublicKey.copy(header, 21);

  return Buffer.concat([header, encrypted, authTag]);
}

function createVapidJwt(audience: string, subject: string, privateKeyPem: string): string {
  const header = toBase64Url(Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600;
  const payload = toBase64Url(Buffer.from(JSON.stringify({ aud: audience, exp, sub: subject })));
  const signingInput = `${header}.${payload}`;
  const sig = crypto.sign('sha256', Buffer.from(signingInput), {
    key: privateKeyPem,
    dsaEncoding: 'ieee-p1363',
  });
  return `${signingInput}.${toBase64Url(sig)}`;
}

export async function sendWebPushNotification(
  sub: PushSubscriptionRecord,
  vapid: VapidKeyPair,
  notificationPayload: {
    id: string;
    title: string;
    body: string;
    tag?: string;
    linkType?: string;
    linkId?: string;
    type?: string;
    createdAt?: string;
  }
): Promise<{ ok: boolean; gone?: boolean; status?: number }> {
  try {
    const endpointUrl = new URL(sub.endpoint);
    const jwt = createVapidJwt(
      endpointUrl.origin,
      'mailto:tamvesta@tamansiswabatam.sch.id',
      vapid.privateKeyPem
    );
    const encryptedBody = encryptWebPushPayload(
      JSON.stringify(notificationPayload),
      sub.keys.p256dh,
      sub.keys.auth
    );
    const response = await fetch(sub.endpoint, {
      method: 'POST',
      headers: {
        Authorization: `vapid t=${jwt}, k=${vapid.publicKey}`,
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: '86400',
        Urgency: 'high',
      },
      body: new Uint8Array(encryptedBody),
      signal: AbortSignal.timeout(4000),
    });
    return {
      ok: response.ok,
      gone: response.status === 404 || response.status === 410,
      status: response.status,
    };
  } catch {
    return { ok: false };
  }
}
