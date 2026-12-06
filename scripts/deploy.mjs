// Uploads dist/ to the server with WinSCP, using the session saved in WinSCP.
// Only new or changed files go up (images included), so routine deploys are quick.
//
//   npm run deploy                      build, then upload
//   npm run deploy:preview              build, then list what would change
//   npm run deploy -- --delete          also remove server files that aren't in dist/
//
// The target is /www/DickAndGee (dickandgee.com); DEPLOY_DIR overrides it.
//
// --delete is refused unless the server folder already holds this site
// (its .htaccess carries our marker). The old hand-built site's images/ was a
// symlink to sauyet.com's shared /images, and mirroring with deletion into
// that would wipe images other sites use.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const WINSCP = process.env.WINSCP ?? 'C:\\Program Files (x86)\\WinSCP\\WinSCP.com';
const SESSION = process.env.DEPLOY_SESSION ?? 'sauyet@sauyet.com FTP';
const REMOTE_DIR = process.env.DEPLOY_DIR ?? '/www/DickAndGee';
const MARKER = 'BASE is the URL path of this folder';

const args = new Set(process.argv.slice(2));
const preview = args.has('--preview');
const remove = args.has('--delete');

const local = path.resolve(import.meta.dirname, '..', 'dist');
if (!fs.existsSync(path.join(local, 'index.html'))) {
  console.error('dist/ is missing or empty; run npm run build first.');
  process.exit(1);
}

function winscp(lines, stdio = 'inherit') {
  const file = path.join(os.tmpdir(), `dickandgee-deploy-${process.pid}.txt`);
  fs.writeFileSync(file, [`open "${SESSION}"`, 'option confirm off', ...lines, 'exit'].join('\n'));
  const result = spawnSync(WINSCP, [`/script=${file}`], { stdio, encoding: 'utf8' });
  fs.rmSync(file, { force: true });
  return result;
}

if (remove) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dickandgee-'));
  winscp([`get "${REMOTE_DIR}/.htaccess" "${tmp}\\"`], 'pipe');
  const remote = path.join(tmp, '.htaccess');
  const ours = fs.existsSync(remote) && fs.readFileSync(remote, 'utf8').includes(MARKER);
  fs.rmSync(tmp, { recursive: true, force: true });
  if (!ours) {
    console.error(`Refusing --delete: ${REMOTE_DIR} doesn't look like this site yet (no marked .htaccess).`);
    process.exit(1);
  }
}

// Images are compared by size only. The server lists files older than about six
// months by date alone, in UTC, so a photo saved on a local evening always looks
// changed by time. An edited or re-cropped image practically always changes size.
// Everything else (mostly generated HTML) is compared by time and size.
const IMAGES = '*.jpg; *.jpeg; *.png; *.gif';
const common = ['-mirror', remove && '-delete', preview && '-preview'].filter(Boolean).join(' ');
console.log(`${preview ? 'Previewing' : 'Deploying'} dist/ -> ${SESSION}:${REMOTE_DIR}${remove ? ' (with --delete)' : ''}`);
const result = winscp([
  // create the target folder if needed (an error just means it's already there)
  ...(preview ? [] : ['option batch continue', `mkdir "${REMOTE_DIR}"`, 'option batch abort']),
  `synchronize remote ${common} -criteria=size -filemask="${IMAGES}" "${local}" "${REMOTE_DIR}"`,
  `synchronize remote ${common} -criteria=time,size -filemask="|${IMAGES}" "${local}" "${REMOTE_DIR}"`,
]);
process.exit(result.status ?? 1);
