// ============================================================================
// WizardCard (巫师牌) - Zero-Dependency WebCrypto ECDH P-256 + AES-GCM Helper
// Encrypts per-player masked GameState payloads over shared Realtime Broadcast
// so inspecting raw WebSocket frames still cannot reveal other players' hands.
// ============================================================================

import type { EncryptedEnvelope } from './types';

export interface EphemeralEcdhPair {
  privateKey: CryptoKey;
  publicKeyJwk: JsonWebKey;
}

function getSubtleCrypto(): SubtleCrypto | null {
  if (typeof globalThis === 'undefined') return null;
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || !cryptoObj.subtle) return null;
  return cryptoObj.subtle;
}

export function isWebCryptoAvailable(): boolean {
  return getSubtleCrypto() !== null;
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(base64, 'base64');
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function createEcdhKeyPair(): Promise<EphemeralEcdhPair | null> {
  const subtle = getSubtleCrypto();
  if (!subtle) return null;
  try {
    const pair = await subtle.generateKey(
      { name: 'ECDH', namedCurve: 'P-256' },
      true,
      ['deriveKey'],
    );
    const publicKeyJwk = await subtle.exportKey('jwk', pair.publicKey);
    return {
      privateKey: pair.privateKey,
      publicKeyJwk,
    };
  } catch {
    return null;
  }
}

export async function deriveSharedAesKey(
  localPrivateKey: CryptoKey,
  remotePublicKeyJwk: JsonWebKey,
): Promise<CryptoKey | null> {
  const subtle = getSubtleCrypto();
  if (!subtle) return null;
  try {
    const remotePub = await subtle.importKey(
      'jwk',
      remotePublicKeyJwk,
      { name: 'ECDH', namedCurve: 'P-256' },
      false,
      [],
    );
    return await subtle.deriveKey(
      { name: 'ECDH', public: remotePub },
      localPrivateKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    );
  } catch {
    return null;
  }
}

export async function encryptJsonPayload(
  aesKey: CryptoKey,
  data: unknown,
): Promise<EncryptedEnvelope> {
  const subtle = getSubtleCrypto();
  if (!subtle) {
    throw new Error('WebCrypto subtle API unavailable');
  }
  const iv = new Uint8Array(12);
  globalThis.crypto.getRandomValues(iv);
  const plaintext = new TextEncoder().encode(JSON.stringify(data));
  const cipherBuf = await subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, plaintext);
  return {
    alg: 'AES-GCM',
    iv: bytesToBase64(iv),
    ct: bytesToBase64(new Uint8Array(cipherBuf)),
  };
}

export async function decryptJsonPayload<T>(
  aesKey: CryptoKey,
  envelope: EncryptedEnvelope,
): Promise<T> {
  const subtle = getSubtleCrypto();
  if (!subtle) {
    throw new Error('WebCrypto subtle API unavailable');
  }
  const iv = base64ToBytes(envelope.iv);
  const ct = base64ToBytes(envelope.ct);
  const plainBuf = await subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    aesKey,
    ct as BufferSource,
  );
  const text = new TextDecoder().decode(plainBuf);
  return JSON.parse(text) as T;
}
