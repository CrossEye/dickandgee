// One-time import from the old hand-built site (../DickAndGee_1) into src/ and static/.
// Kept for the record; running it again overwrites src/christmas and static/.
//
//   node scripts/migrate.mjs [path/to/old/DickAndGee_1]

import fs from 'node:fs';
import path from 'node:path';

const OLD = path.resolve(process.argv[2] ?? '../DickAndGee_1');
const ROOT = path.resolve(import.meta.dirname, '..');
const SRC = path.join(ROOT, 'src', 'christmas');
const STATIC = path.join(ROOT, 'static');

// --- decoding: some letters are UTF-8 (with or without BOM), some windows-1252,
// whatever their <meta> claims.
function decode(buf) {
  if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) buf = buf.subarray(3);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder('windows-1252').decode(buf);
  }
}

function cssProp(css, selector, prop) {
  const esc = selector.replace(/[.#*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(^|[},\\s])${esc}\\s*\\{([^}]*)\\}`, 'g');
  let value;
  for (const m of css.matchAll(re)) {
    const body = m[2].replace(/\/\*[\s\S]*?\*\//g, '');
    const p = body.match(new RegExp(`(?:^|;|\\s)${prop}\\s*:\\s*([^;]+)`));
    if (p) value = p[1].trim();
  }
  return value;
}

// Image references that are broken on the case-sensitive server, or point at
// files that never made it up there.
const FIXES = [
  ['/images/Dsc00414.jpg', '/images/DSC00414.JPG'],
  ['/images/Dsc00987.jpg', '/images/DSC00987.jpg'],
  ['/images/SebagoBeach_large.jpg', '/images/SebagoBeach.jpg'],
  ['/images/DickAndGeeOnCruise.jpg', '/images/DickAndGeeOnCruise_small.jpg'],
  ['http://dickandgee.com/trips/2022/Holland/', '/trips/holland/'],
  ['<a href="http://dickandgee.com/trips/ireland/">http://dickandgee.com/trips/ireland/</a>', '<a href="/trips/ireland/">dickandgee.com/trips/ireland/</a>'],
  ['http://dickandgee.com/', '/'],
];

const years = fs.readdirSync(OLD).filter((d) => /^\d{4}$/.test(d)).sort();
const referenced = new Set();

fs.mkdirSync(SRC, { recursive: true });

for (const year of years) {
  const file = path.join(OLD, year, 'Christmas', 'index.html');
  if (!fs.existsSync(file)) continue;
  const html = decode(fs.readFileSync(file)).replace(/\r\n?/g, '\n');

  const title = html.match(/<title>([\s\S]*?)<\/title>/)[1].replace(/\s+/g, ' ').trim();
  const css = html.match(/<style[^>]*>([\s\S]*?)<\/style>/)[1];
  let body = html.match(/<body[^>]*>([\s\S]*)<\/body>/)[1];

  // ---- layout from the old stylesheet
  const picWidth = parseInt(cssProp(css, '#pictures', 'width'), 10);
  const meta = { year, title };
  if (year === '2022') {
    meta.layout = 'two-column';
    meta.photoWidth = 240;
  } else if (picWidth >= 600) {
    meta.layout = 'feature';
  } else {
    meta.layout = 'column';
    meta.photoWidth = picWidth;
  }
  if (/#060/.test(cssProp(css, '.aside', 'border') ?? '')) meta.asideColor = 'green';
  if (!/p\.plain\s*\{/.test(css)) meta.indent = 'none';

  // ---- body clean-up
  for (const [from, to] of FIXES) body = body.split(from).join(to);
  body = body.replace(/<script[\s\S]*?<\/script>\s*/g, '');
  if (year === '2008') {
    body = body
      .replace(/(src|href|rel)="(Cousins[^"]*\.jpg)"/g, '$1="/images/2008/$2"')
      .replace(/ rel="[^"]*"/, '');
  }
  if (year === '2024' || year === '2025') {
    // a stray </div> closed #pictures twice
    body = body.replace(/(<\/p>\s*<\/div>)\s*<\/div>(\s*<div id="text">)/, '$1$2');
    // the src had a newline and spaces inside the quotes
    body = body.replace(/src="([^"]*?)\s+"/g, 'src="$1"');
  }
  // trim trailing whitespace; keep the authors' indentation
  body = body.replace(/[ \t]+$/gm, '').replace(/^\n+|\s+$/g, '') + '\n';

  for (const m of body.matchAll(/(?:src|href)="(\/images\/[^"]+)"/g)) referenced.add(m[1]);

  const front = Object.entries(meta)
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n');
  fs.writeFileSync(path.join(SRC, `${year}.html`), `---\n${front}\n---\n${body}`);
  console.log(year, meta.layout, meta.photoWidth ?? '', meta.asideColor ?? '', meta.indent ?? '');
}

// ---- static files
function copy(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
  const { atime, mtime } = fs.statSync(from);
  fs.utimesSync(to, atime, mtime);
}
function copyTree(from, to, skip = () => false) {
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const f = path.join(from, entry.name);
    if (skip(f)) continue;
    if (entry.isDirectory()) copyTree(f, path.join(to, entry.name), skip);
    else copy(f, path.join(to, entry.name));
  }
}

// Only the images the letters use: OLD/images is really sauyet.com's /images.
let missing = 0;
for (const ref of [...referenced].sort()) {
  if (ref.startsWith('/images/2008/')) continue; // copied below
  const from = path.join(OLD, decodeURIComponent(ref));
  if (fs.existsSync(from)) copy(from, path.join(STATIC, decodeURIComponent(ref)));
  else console.warn('missing image', ref), missing++;
}
for (const f of fs.readdirSync(path.join(OLD, '2008', 'Christmas'))) {
  if (/^Cousins.*\.jpg$/.test(f)) copy(path.join(OLD, '2008', 'Christmas', f), path.join(STATIC, 'images', '2008', f));
}
console.log(`${referenced.size} images referenced, ${missing} missing`);

// trips (minus the duplicate 2022/Holland copy) and stories, as-is
copyTree(path.join(OLD, 'trips'), path.join(STATIC, 'trips'), (f) => f === path.join(OLD, 'trips', '2022') || f.endsWith(`trips${path.sep}index.html`));
copyTree(path.join(OLD, 'stories'), path.join(STATIC, 'stories'));
