#!/usr/bin/env node
// Creates the Ed25519 key pair used to sign content manifests.
// Run once. Keep content-keys/secret.key private (never commit it);
// put the public key into app.json -> expo.extra.contentPublicKey.
import fs from 'node:fs';
import path from 'node:path';
import nacl from 'tweetnacl';

const dir = path.resolve('content-keys');
const secretPath = path.join(dir, 'secret.key');
if (fs.existsSync(secretPath)) {
  console.error(`${secretPath} already exists. Delete it first if you really want a new key.`);
  process.exit(1);
}
fs.mkdirSync(dir, { recursive: true });
const kp = nacl.sign.keyPair();
const hex = (b) => Buffer.from(b).toString('hex');
fs.writeFileSync(secretPath, hex(kp.secretKey), { mode: 0o600 });
fs.writeFileSync(path.join(dir, 'public.key'), hex(kp.publicKey));
console.log('Public key (put this in app.json -> expo.extra.contentPublicKey):');
console.log(hex(kp.publicKey));
