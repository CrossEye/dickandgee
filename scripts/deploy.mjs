// Uploads dist/ to the server with WinSCP, using the session saved in WinSCP.
// Only new or changed files go up (images included), so routine deploys are quick.
//
//   npm run deploy                      build, then upload
//   npm run deploy:preview              build, then list what would change
//   npm run deploy -- --delete          also remove server files that aren't in dist/
//
// The target is DickAndGee2 (seen at https://sauyet.com/DickAndGee2/) until we
// switch over; then change REMOTE_DIR to /www/DickAndGee, or set DEPLOY_DIR.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const WINSCP = process.env.WINSCP ?? 'C:\\Program Files (x86)\\WinSCP\\WinSCP.com';
const SESSION = process.env.DEPLOY_SESSION ?? 'sauyet@sauyet.com FTP';
const REMOTE_DIR = process.env.DEPLOY_DIR ?? '/www/DickAndGee2';

const args = new Set(process.argv.slice(2));
const preview = args.has('--preview');
const remove = args.has('--delete');

const local = path.resolve(import.meta.dirname, '..', 'dist');
if (!fs.existsSync(path.join(local, 'index.html'))) {
  console.error('dist/ is missing or empty; run npm run build first.');
  process.exit(1);
}

const flags = ['-mirror', '-criteria=time,size', remove && '-delete', preview && '-preview'].filter(Boolean).join(' ');
const script = [
  `open "${SESSION}"`,
  'option confirm off',
  // create the target folder if needed (an error just means it's already there)
  ...(preview ? [] : ['option batch continue', `mkdir "${REMOTE_DIR}"`, 'option batch abort']),
  `synchronize remote ${flags} "${local}" "${REMOTE_DIR}"`,
  'exit',
].join('\n');

const file = path.join(os.tmpdir(), `dickandgee-deploy-${process.pid}.txt`);
fs.writeFileSync(file, script);
console.log(`${preview ? 'Previewing' : 'Deploying'} dist/ -> ${SESSION}:${REMOTE_DIR}${remove ? ' (with --delete)' : ''}`);
const result = spawnSync(WINSCP, [`/script=${file}`], { stdio: 'inherit' });
fs.rmSync(file, { force: true });
process.exit(result.status ?? 1);
