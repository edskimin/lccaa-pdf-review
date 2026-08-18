#!/usr/bin/env node
/**
 * Encrypt build/data.json into pdf-review/data.enc.json.
 *
 * AES-256-GCM with a key derived from the review password via PBKDF2-SHA256.
 * The password is not stored anywhere — a wrong one just fails to decrypt, so
 * the inventory is genuinely unreadable without it, not merely hidden.
 *
 *   node encrypt.js [password]
 *   REVIEW_PASSWORD=… node encrypt.js
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ITERATIONS = 250000;
const HERE = __dirname;
const IN = path.join(HERE, 'data.json');
const OUT = path.join(HERE, '..', 'pdf-review', 'data.enc.json');

const password = process.argv[2] || process.env.REVIEW_PASSWORD;
if (!password) {
  console.error('Usage: node encrypt.js <password>   (or set REVIEW_PASSWORD)');
  process.exit(1);
}
if (!fs.existsSync(IN)) {
  console.error(`Missing ${IN} — run build_data.py first.`);
  process.exit(1);
}

const data = JSON.parse(fs.readFileSync(IN, 'utf8'));
data.generated = new Date().toISOString().slice(0, 10);

const salt = crypto.randomBytes(16);
const iv = crypto.randomBytes(12);
const key = crypto.pbkdf2Sync(password, salt, ITERATIONS, 32, 'sha256');

const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
const body = Buffer.concat([
  cipher.update(JSON.stringify(data), 'utf8'),
  cipher.final(),
]);
// WebCrypto expects the GCM tag appended to the ciphertext.
const ct = Buffer.concat([body, cipher.getAuthTag()]);

fs.writeFileSync(OUT, JSON.stringify({
  v: 1,
  note: 'AES-256-GCM. Key derived from the review password; see build/encrypt.js.',
  kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: ITERATIONS, salt: salt.toString('base64') },
  iv: iv.toString('base64'),
  ct: ct.toString('base64'),
}, null, 2));

console.log(`encrypted -> ${path.relative(process.cwd(), OUT)}`);
console.log(`  ${data.stats.pages} pages, ${data.stats.pdfs} PDFs, ${data.stats.links} links`);
console.log(`  ${(ct.length / 1024).toFixed(1)} KB ciphertext, generated ${data.generated}`);
