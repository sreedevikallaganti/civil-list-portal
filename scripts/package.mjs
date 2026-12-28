// scripts/package.mjs — make a shareable .zip of the project WITHOUT secrets or local data.
//
//   node scripts/package.mjs                 → ../meetings-<date>.zip
//   node scripts/package.mjs out/app.zip     → that file
//
// Left out on purpose (never share these):
//   .env* (except .env.example)       Google client secret, SMTP password, AI keys, sender passwords
//   .google-token*.json(.old)         Google refresh tokens — full access to the connected calendars / mail
//   .alerts-sent.json, .participant-mails-sent.json, .geocode-cache.json   local state with email addresses
//   pb_data/                          the local PocketBase database
//   node_modules/, .next/, .vinext/, .cloudflare/, dist/, .git/, *.tsbuildinfo   build output (rebuild with npm install)
//
// Uses the `tar` that ships with Windows 10+ / macOS (bsdtar), which can write .zip files.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const name = path.basename(root);
const stamp = new Date().toISOString().slice(0, 10);
const out = path.resolve(process.argv[2] || path.join(root, '..', `${name}-${stamp}.zip`));

export const EXCLUDE = [
  '.env', '.env.*', '.google-token*.json', '.google-token*.json.old',
  '.alerts-sent.json', '.participant-mails-sent.json', '.geocode-cache.json',
  'pb_data', 'node_modules', '.next', '.vinext', '.cloudflare', 'dist', '.git', '*.tsbuildinfo',
];

const bsdtar = process.platform === 'win32' ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : 'tar';
if (process.platform === 'win32' && !fs.existsSync(bsdtar)) {
  console.error('Windows tar.exe not found — needs Windows 10 (1803) or later.');
  process.exit(1);
}
if (out.startsWith(root + path.sep)) {
  console.error('Write the zip outside the project folder, so it does not include itself.');
  process.exit(1);
}

// .env.example must stay even though `.env.*` is excluded: list the top level explicitly
const top = fs.readdirSync(root).filter((f) => f === '.env.example' || !EXCLUDE.some((p) => matches(f, p)));

// inside sub-folders: everything in EXCLUDE except the `.env.*` wildcard (it would also drop
// .env.example); the known secret env names are listed instead
const nested = [...EXCLUDE.filter((p) => p !== '.env.*'), '.env.local', '.env.*.local', '.env.production', '.env.development'];
const args = ['-a', '-c', '-f', out, ...nested.flatMap((p) => ['--exclude', p]), '-C', path.dirname(root),
  ...top.map((f) => `${name}/${f}`)];
const r = spawnSync(bsdtar, args, { stdio: 'inherit' });
if (r.status !== 0) process.exit(r.status ?? 1);

// second pass check: nothing secret slipped in
const list = spawnSync(bsdtar, ['-t', '-f', out], { encoding: 'utf8' }).stdout || '';
const leaked = list.split(/\r?\n/).filter((p) => /(^|\/)(\.env(?!\.example$)[^/]*|\.google-token[^/]*|pb_data\/.+)$/.test(p));
if (leaked.length) {
  fs.rmSync(out, { force: true });
  console.error('Stopped — these secret files would have been included:\n  ' + leaked.join('\n  '));
  process.exit(1);
}
console.log(`✔ ${out} (${(fs.statSync(out).size / 1048576).toFixed(1)} MB) — no .env, tokens or local data inside`);

function matches(file, pattern) {
  const re = new RegExp('^' + pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$');
  return re.test(file);
}
