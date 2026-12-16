import nacl from 'tweetnacl';

import { allowDraftContent, contentBaseUrl, contentPublicKeyHex, isContentConfigured } from './config';
import type { Manifest } from './types';

export class ContentError extends Error {
  constructor(
    public readonly kind: 'not-configured' | 'network' | 'invalid',
    message: string,
  ) {
    super(message);
  }
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim().toLowerCase();
  if (!/^[0-9a-f]*$/.test(clean) || clean.length % 2 !== 0) {
    throw new ContentError('invalid', 'Bad hex string');
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

async function fetchText(url: string): Promise<string> {
  let res: Response;
  try {
    res = await fetch(url, { cache: 'no-store' });
  } catch {
    throw new ContentError('network', `Could not reach ${url}`);
  }
  if (!res.ok) throw new ContentError('network', `${url} returned ${res.status}`);
  return res.text();
}

/**
 * Downloads manifest.json and manifest.sig and checks the Ed25519 signature
 * against the public key built into the app. A manifest that fails the check
 * is never used, so altered content cannot reach the reader.
 */
export async function fetchVerifiedManifest(): Promise<Manifest> {
  if (!isContentConfigured()) {
    throw new ContentError('not-configured', 'contentBaseUrl or contentPublicKey missing');
  }
  const [text, sigHex] = await Promise.all([
    fetchText(`${contentBaseUrl}manifest.json`),
    fetchText(`${contentBaseUrl}manifest.sig`),
  ]);
  const ok = nacl.sign.detached.verify(
    new TextEncoder().encode(text),
    hexToBytes(sigHex),
    hexToBytes(contentPublicKeyHex),
  );
  if (!ok) throw new ContentError('invalid', 'Manifest signature does not match');

  const manifest = JSON.parse(text) as Manifest;
  if (manifest.draft && !__DEV__ && !allowDraftContent) {
    throw new ContentError('invalid', 'Draft (unreviewed) content is not allowed in release builds');
  }
  return manifest;
}
