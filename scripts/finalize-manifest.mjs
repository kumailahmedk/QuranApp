#!/usr/bin/env node
// Marks an already-built content folder as final (draft: false) and signs the manifest again.
// Only manifest.json and manifest.sig change; every pack stays byte-for-byte the same.
//
//   node scripts/finalize-manifest.mjs [dist-content-draft]
import fs from 'node:fs';
import path from 'node:path';
import nacl from 'tweetnacl';

const dir = path.resolve(process.argv[2] ?? 'dist-content-draft');
const mPath = path.join(dir, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(mPath, 'utf8'));
manifest.draft = false;
const text = JSON.stringify(manifest, null, 2);

const secret = Buffer.from(fs.readFileSync('content-keys/secret.key', 'utf8').trim(), 'hex');
const pub = Buffer.from(fs.readFileSync('content-keys/public.key', 'utf8').trim(), 'hex');
const sig = nacl.sign.detached(Buffer.from(text, 'utf8'), secret);
if (!nacl.sign.detached.verify(Buffer.from(text, 'utf8'), sig, pub)) throw new Error('Signature check failed');

fs.writeFileSync(mPath, text);
fs.writeFileSync(path.join(dir, 'manifest.sig'), Buffer.from(sig).toString('hex'));
console.log(`${mPath}: draft=false, signed again and verified.`);
