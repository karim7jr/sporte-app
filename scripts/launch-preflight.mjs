#!/usr/bin/env node
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const failures = [];

function checkFileExists(rel) {
  if (!fs.existsSync(path.join(root, rel))) {
    failures.push(`Missing required file: ${rel}`);
  }
}

function scanForSecretLeaks(relPaths) {
  const secretPatterns = [
    /\bsk_live_[0-9A-Za-z]{16,}\b/,
    /\bsk_test_[0-9A-Za-z]{16,}\b/,
    /\bwhsec_[0-9A-Za-z]{16,}\b/,
    /\bghp_[0-9A-Za-z]{20,}\b/,
    /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  ];

  const walk = (target) => {
    const abs = path.join(root, target);
    if (!fs.existsSync(abs)) return;
    const stat = fs.statSync(abs);
    if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(abs)) {
        if (entry === 'node_modules' || entry === 'dist' || entry === '.git') continue;
        walk(path.join(target, entry));
      }
      return;
    }
    if (!/\.(ts|tsx|js|mjs|json|yml|yaml|html|rules)$/i.test(target)) return;
    const content = fs.readFileSync(abs, 'utf8');
    for (const pattern of secretPatterns) {
      if (pattern.test(content)) {
        failures.push(`Potential private secret detected in ${target}`);
      }
    }
  };

  for (const p of relPaths) walk(p);
}

checkFileExists('.env.example');
checkFileExists('vercel.json');
checkFileExists('firestore.rules');
checkFileExists('firebase-blueprint.json');
checkFileExists('firebase-applet-config.json');
checkFileExists('DEPLOYMENT_CHECKLIST.md');

scanForSecretLeaks(['src', 'api', 'server.ts', '.github', '.env.example']);

let projectId = 'serious-ability-5drm3';
let databaseId = 'ai-studio-qowafitsmartfitn-35b73b85-404f-4ddb-b24d-08cab6be018c';
try {
  const fb = JSON.parse(
    fs.readFileSync(path.join(root, 'firebase-applet-config.json'), 'utf8')
  );
  if (fb.projectId) projectId = fb.projectId;
  if (fb.firestoreDatabaseId) databaseId = fb.firestoreDatabaseId;
} catch {
  failures.push('Unable to parse firebase-applet-config.json');
}

const vercel = JSON.parse(
  fs.readFileSync(path.join(root, 'vercel.json'), 'utf8')
);
const headerKeys = new Set(
  (vercel.headers ?? []).flatMap((h) => (h.headers ?? []).map((x) => x.key))
);
for (const requiredHeader of [
  'Strict-Transport-Security',
  'X-Content-Type-Options',
  'Referrer-Policy',
  'Content-Security-Policy',
]) {
  if (!headerKeys.has(requiredHeader)) {
    failures.push(`Missing security header in vercel.json: ${requiredHeader}`);
  }
}

const cspHeader = (vercel.headers ?? [])
  .flatMap((h) => h.headers ?? [])
  .find((x) => x.key === 'Content-Security-Policy')?.value;
const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const inlineScripts = [
  ...indexHtml.matchAll(
    /<script(?![^>]*src=)(?![^>]*application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/g
  ),
];
if (inlineScripts.length !== 1) {
  failures.push(
    `Expected exactly 1 inline executable <script> in index.html, found ${inlineScripts.length}`
  );
} else if (cspHeader) {
  const expectedHash = `sha256-${crypto
    .createHash('sha256')
    .update(inlineScripts[0][1], 'utf8')
    .digest('base64')}`;
  if (!cspHeader.includes(`'${expectedHash}'`)) {
    failures.push(
      `vercel.json Content-Security-Policy is missing inline script hash '${expectedHash}'`
    );
  }
}

if (failures.length > 0) {
  console.error('Launch preflight FAILED:');
  for (const f of failures) console.error(` - ${f}`);
  process.exit(1);
}

const ts = new Date().toISOString().replace(/[:.]/g, '-');
console.log('Launch preflight PASSED.');
console.log('Pre-migration Firestore backup command:');
console.log(
  `  gcloud firestore export gs://${projectId}-backups/pre-migration-${ts} --project=${projectId} --database=${databaseId}`
);
