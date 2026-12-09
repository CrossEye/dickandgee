// Builds dist/ from src/ and static/.
//
//   src/christmas/YYYY.md     one letter: YAML front matter + the letter in markdown
//                             (see scripts/markdown.mjs for the extra syntax)
//   src/christmas/YYYY.css    optional extra styles for that letter
//   src/christmas/YYYY.js     optional script for that letter
//   src/pages/**.html         other pages (portal, trips index): front matter + content
//   src/css/*.css             shared stylesheets, inlined into every page
//   static/                   copied as-is (images, trips, stories, .htaccess)
//
// Every root-relative link ("/images/x.jpg") is rewritten relative to the page,
// so the site works at the root of dickandgee.com or in a sub-folder such as
// sauyet.com/DickAndGee2/.

import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import * as yaml from 'js-yaml';
import { createMarkdown } from './markdown.mjs';
import { peoplePhoto } from './people.mjs';
import { svg as faviconSvg, VARIANTS as ICON_VARIANTS } from './favicon.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC = path.join(ROOT, 'src');
const STATIC = path.join(ROOT, 'static');
const DIST = path.join(ROOT, 'dist');

const produced = new Set(); // every file this build writes or keeps in dist/
const warnings = [];
let written = 0;

// ---------------------------------------------------------------- helpers

function parse(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/\r\n?/g, '\n');
  const m = text.match(/^---\n([\s\S]*?)\n---\n/);
  const meta = {};
  if (m) {
    for (const line of m[1].split('\n')) {
      const kv = line.match(/^(\w+):\s*(.*)$/);
      if (kv) meta[kv[1]] = kv[2].trim();
    }
  }
  return { meta, body: m ? text.slice(m[0].length) : text };
}

const read = (...p) => fs.readFileSync(path.join(...p), 'utf8');
const readIfExists = (...p) => (fs.existsSync(path.join(...p)) ? read(...p) : '');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

function write(rel, content) {
  const file = path.join(DIST, rel);
  produced.add(path.normalize(file));
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === content) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  written++;
}

// "/images/a.jpg" -> "../../images/a.jpg" for a page two folders down
function relativize(html, depth) {
  const prefix = depth ? '../'.repeat(depth) : './';
  return html.replace(/(\s(?:src|href)=["'])\/(?!\/)/g, `$1${prefix}`);
}

// icon: which colouring of the DG icon (scripts/favicon.mjs) the tab shows
function page({ title, bodyClass = '', bodyStyle = '', css, extraCss = '', head = '', content, script = '', icon = 'portal' }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<link rel="icon" href="/icons/${icon}.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/icons/${icon}-180.png">
<style>
${css.trim()}
</style>${extraCss ? `\n<style>\n${extraCss.trim()}\n</style>` : ''}${head}
</head>
<body${bodyClass ? ` class="${bodyClass}"` : ''}${bodyStyle ? ` style="${bodyStyle}"` : ''}>
${content.trim()}
${script ? `<script>\n${script.trim()}\n</script>\n` : ''}</body>
</html>
`;
}

// ---------------------------------------------------------------- letters

const letterCss = read(SRC, 'css', 'letter.css');
const siteCss = read(SRC, 'css', 'site.css');

// Straight quotes become curly ones; SMART_QUOTES=0 turns that off for comparison.
const markdown = createMarkdown({ smartQuotes: process.env.SMART_QUOTES !== '0' });

function readLetter(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/\r\n?/g, '\n');
  const m = text.match(/^---\n([\s\S]*?)\n---\n/);
  return { meta: m ? (yaml.load(m[1]) ?? {}) : {}, body: m ? text.slice(m[0].length) : text };
}

const letters = fs
  .readdirSync(path.join(SRC, 'christmas'))
  .filter((f) => /^\d{4}\.md$/.test(f))
  .sort()
  .map((f) => {
    const { meta, body } = readLetter(path.join(SRC, 'christmas', f));
    const year = f.slice(0, 4);
    return { year, meta, body, thumbSource: meta.thumb ?? firstImage(meta) };
  });

function firstImage(meta) {
  // the first photo, preferring the full-size image it links to
  const pic = meta.pictures?.[0];
  if (pic) return pic.full ?? pic.src;
  const m = (meta.picturesHtml ?? '').match(/<a\s[^>]*href="(\/images\/[^"]+\.(?:jpe?g|png))"[^>]*>\s*<img|<img\s[^>]*src="(\/images\/[^"]+)"/i);
  return m && (m[1] ?? m[2]);
}

const stripTags = (html) => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

// Photos with people marked on them need their pixel size for the overlay.
for (const { meta } of letters) {
  for (const p of [...(meta.pictures ?? []), ...(meta.extraPictures ?? [])]) {
    if (!p.people?.length) continue;
    const file = path.join(STATIC, decodeURIComponent(p.src));
    if (!fs.existsSync(file)) {
      warnings.push(`photo missing: ${p.src}`);
      delete p.people;
      continue;
    }
    const { width, height } = await sharp(file).metadata();
    p.size = { width, height };
  }
}

// A photo column: one framed photo per entry, linked to its full-size version.
// In the feature layout, photos are shown large inside one frame instead.
// Returns { html, css } (css: the hover rules for photos with people).
function pictureColumn(id, pictures, { feature = false, uid = id } = {}) {
  const css = [];
  const items = pictures.map((p, i) => {
    const caption = p.caption ? markdown.inline(p.caption) : '';
    if (p.people?.length) {
      const photo = peoplePhoto(p, `${uid}-${i}`, caption);
      css.push(photo.css);
      return feature ? photo.html : `<div class="clip">\n${photo.html}\n</div>`;
    }
    const img = `<img src="${esc(p.src)}" alt="${esc(p.alt ?? stripTags(caption))}">`;
    if (feature) {
      return `<figure class="photo"><a href="${esc(p.full ?? p.src)}">${img}</a>${caption ? `<figcaption>${caption}</figcaption>` : ''}</figure>`;
    }
    return `  <div class="clip">
    <a href="${esc(p.full ?? p.src)}">${img}</a>${caption ? `\n    <p class="caption">${caption}</p>` : ''}
  </div>`;
  });
  return { html: `<div id="${id}">\n${items.join('\n')}\n</div>`, css: css.join('\n') };
}

function letterBody(meta, body) {
  const { verse, html } = markdown.letter(body);
  const feature = meta.layout === 'feature';
  const pics = meta.pictures ? pictureColumn('pictures', meta.pictures, { feature }) : { html: '', css: '' };
  const extra = meta.extraPictures ? pictureColumn('extra-pictures', meta.extraPictures) : { html: '', css: '' };
  return {
    html: [
      (meta.picturesHtml ?? pics.html).trim(),
      extra.html,
      '<div id="text">',
      verse && `<div id="wrapper">${verse}</div>`,
      `<div id="letter">\n${html.trim()}\n</div>`,
      '</div>',
    ]
      .filter(Boolean)
      .join('\n'),
    css: [pics.css, extra.css].filter(Boolean).join('\n'),
  };
}

letters.forEach((letter, i) => {
  const { year, meta } = letter;
  const { html: body, css: photoCss } = letterBody(meta, letter.body);
  const prev = letters[i - 1];
  const next = letters[i + 1];
  const nav = `<nav class="years" aria-label="Letters">
  ${prev ? `<a class="prev" rel="prev" href="/${prev.year}/Christmas/">&larr; ${prev.year}</a>` : '<span></span>'}
  <a class="all" href="/christmas/">&uarr; All letters</a>
  ${next ? `<a class="next" rel="next" href="/${next.year}/Christmas/">${next.year} &rarr;</a>` : '<span></span>'}
</nav>`;

  const classes = [`layout-${meta.layout ?? 'column'}`];
  if (meta.asideColor === 'green') classes.push('aside-green');
  if (meta.indent === 'none') classes.push('indent-none');
  if (meta.class) classes.push(meta.class);
  if (meta.dim === 'wash') classes.push('dim-wash');

  const html = page({
    title: meta.title ?? `Dick and Gee Sauvageau's ${year} Holiday Greeting`,
    css: letterCss,
    extraCss: [photoCss, readIfExists(SRC, 'christmas', `${year}.css`)].filter(Boolean).join('\n'),
    bodyClass: classes.join(' '),
    icon: 'christmas',
    bodyStyle: meta.photoWidth ? `--photo-width: ${meta.photoWidth}px` : '',
    content: `${nav}\n<main class="sheet">\n${body.trim()}\n</main>\n${nav}`,
    script: readIfExists(SRC, 'christmas', `${year}.js`),
  });
  write(`${year}/Christmas/index.html`, relativize(html, 2));
});

// ---------------------------------------------------------------- thumbnails

const THUMB_W = 480;
const THUMB_H = 360;

// Crops a 4:3 thumbnail.
//   focus: [x, y], the centre of the crop as fractions of the photo
//          (default: the middle, or a little above it for portraits, where faces usually are)
//   zoom:  1 = the largest 4:3 box that fits; 2 = half as wide; below 1 zooms out,
//          filling the edges with a blurred copy of the photo (0.75 shows a whole 3:4 portrait)
// Thumbnails are regenerated every build (they're quick) but only written when
// they change, so a deploy doesn't re-upload them.
async function thumbnail(source, rel, { focus, zoom = 1 } = {}) {
  if (!source) return null;
  const from = path.join(STATIC, decodeURIComponent(source));
  const to = path.join(DIST, rel);
  produced.add(path.normalize(to));
  if (!fs.existsSync(from)) {
    warnings.push(`thumbnail source missing: ${source}`);
    return null;
  }

  // drop plain white or black margins some of the old scans have
  const { data: trimmed, info } = await sharp(from).rotate().trim({ threshold: 20 }).toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const [fx, fy] = focus ?? [0.5, h > w * 1.1 ? 0.4 : 0.5];

  // The crop box, in photo pixels. Below zoom 1 it can be bigger than the photo;
  // the part outside is filled with a blurred, darkened copy of the photo.
  const cw = Math.min(w, (h * THUMB_W) / THUMB_H) / zoom;
  const ch = (cw * THUMB_H) / THUMB_W;
  // keep the box over the photo where it fits; centre it where it doesn't
  const place = (f, size, box) => (box >= size ? (size - box) / 2 : Math.min(Math.max(f * size - box / 2, 0), size - box));
  const left = place(fx, w, cw);
  const top = place(fy, h, ch);

  let out;
  if (cw <= w && ch <= h) {
    out = await sharp(trimmed)
      .extract({ left: Math.round(left), top: Math.round(top), width: Math.min(Math.round(cw), w - Math.round(left)), height: Math.min(Math.round(ch), h - Math.round(top)) })
      .resize(THUMB_W, THUMB_H, { fit: 'fill', kernel: 'lanczos3' })
      .jpeg({ quality: 80, mozjpeg: true })
      .toBuffer();
  } else {
    const scale = THUMB_W / cw;
    const ix = Math.max(0, left), iy = Math.max(0, top);
    const iw = Math.min(w, left + cw) - ix, ih = Math.min(h, top + ch) - iy;
    const fg = await sharp(trimmed)
      .extract({ left: Math.round(ix), top: Math.round(iy), width: Math.round(iw), height: Math.round(ih) })
      .resize(Math.round(iw * scale), Math.round(ih * scale), { kernel: 'lanczos3' })
      .toBuffer();
    const bg = await sharp(trimmed).resize(THUMB_W, THUMB_H, { fit: 'cover' }).blur(18).modulate({ brightness: 0.6 }).toBuffer();
    out = await sharp(bg)
      .composite([{ input: fg, left: Math.round((ix - left) * scale), top: Math.round((iy - top) * scale) }])
      .jpeg({ quality: 80, mozjpeg: true })
      .toBuffer();
  }
  if (!fs.existsSync(to) || !fs.readFileSync(to).equals(out)) {
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, out);
    written++;
  }
  return '/' + rel.split(path.sep).join('/');
}

for (const letter of letters) {
  const { thumbFocus, thumbZoom } = letter.meta;
  letter.thumb = await thumbnail(letter.thumbSource, path.join('images', 'thumbs', `christmas-${letter.year}.jpg`), {
    focus: thumbFocus?.split(/[\s,]+/).map(Number),
    zoom: thumbZoom ? Number(thumbZoom) : 1,
  });
}

// ---------------------------------------------------------------- christmas index

const cards = [...letters]
  .reverse()
  .map(
    ({ year, thumb }) => `  <li><a href="/${year}/Christmas/">
    ${thumb ? `<img src="${thumb}" alt="" width="${THUMB_W}" height="${THUMB_H}" loading="lazy">` : '<span class="no-photo"></span>'}
    <span class="label">${year}</span>
  </a></li>`
  )
  .join('\n');

write(
  'christmas/index.html',
  relativize(
    page({
      title: "Dick and Gee's Christmas Letters",
      icon: 'christmas',
      css: siteCss,
      bodyClass: 'christmas',
      content: `<nav class="crumbs"><a href="/">Dick &amp; Gee</a></nav>
<header>
  <h1>Christmas Letters</h1>
  <p>From Dick &amp; Gee Sauvageau, ${letters[0].year}&ndash;${letters.at(-1).year}</p>
</header>
<ul class="cards">
${cards}
</ul>`,
    }),
    1
  )
);

// ---------------------------------------------------------------- other pages

const tripsThumb = await thumbnail('/trips/ireland/images/Beautiful%2520view.jpg', path.join('images', 'thumbs', 'trips.jpg'));
const storiesThumb = await thumbnail('/images/stories/DickAndGee.jpg', path.join('images', 'thumbs', 'stories.jpg'), { focus: [0.47, 0.36] });
const pageVars = {
  latestYear: letters.at(-1).year,
  christmasThumb: letters.at(-1).thumb ?? '',
  tripsThumb: tripsThumb ?? '',
  storiesThumb: storiesThumb ?? '',
};

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
}

for (const file of walk(path.join(SRC, 'pages')).filter((f) => f.endsWith('.html'))) {
  const rel = path.relative(path.join(SRC, 'pages'), file);
  const depth = rel.split(path.sep).length - 1;
  const { meta, body } = parse(file);
  const content = body.replace(/\{\{(\w+)\}\}/g, (_, k) => pageVars[k] ?? '');
  const icon = meta.icon ?? (rel.startsWith('trips') ? 'trips' : 'portal');
  const html = page({ title: meta.title, css: siteCss, bodyClass: meta.class, content, icon });
  // absoluteLinks: for 404.html, which is served at whatever address was missing
  write(rel, meta.absoluteLinks === 'true' ? html : relativize(html, depth));
}

// ---------------------------------------------------------------- icons
// One SVG per colouring for modern browsers, a 180px PNG for phones' home
// screens, and favicon.ico (portal colours) for pages the build doesn't
// write (stories, the individual trips), which browsers ask for by default.

function writeBinary(rel, buf) {
  const file = path.join(DIST, rel);
  produced.add(path.normalize(file));
  if (fs.existsSync(file) && fs.readFileSync(file).equals(buf)) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, buf);
  written++;
}

const iconPng = (name, size) => sharp(Buffer.from(faviconSvg(name)), { density: 400 }).resize(size, size).png().toBuffer();
for (const name of Object.keys(ICON_VARIANTS)) {
  write(`icons/${name}.svg`, faviconSvg(name));
  writeBinary(`icons/${name}-180.png`, await iconPng(name, 180));
}
// .ico holding PNGs (every current browser reads these)
{
  const sizes = [16, 32, 48];
  const pngs = await Promise.all(sizes.map((s) => iconPng('portal', s)));
  const head = Buffer.alloc(6 + 16 * sizes.length);
  head.writeUInt16LE(0, 0);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(sizes.length, 4);
  let offset = head.length;
  sizes.forEach((s, i) => {
    const e = 6 + 16 * i;
    head.writeUInt8(s, e);
    head.writeUInt8(s, e + 1);
    head.writeUInt16LE(1, e + 4);
    head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(pngs[i].length, e + 8);
    head.writeUInt32LE(offset, e + 12);
    offset += pngs[i].length;
  });
  writeBinary('favicon.ico', Buffer.concat([head, ...pngs]));
}

// ---------------------------------------------------------------- static files

// Timestamps are rounded down to whole seconds: FTP keeps only seconds, and a
// leftover fraction makes WinSCP think the file changed on every deploy.
let copied = 0;
for (const from of walk(STATIC)) {
  const to = path.join(DIST, path.relative(STATIC, from));
  produced.add(path.normalize(to));
  const s = fs.statSync(from);
  const mtime = Math.floor(s.mtimeMs / 1000); // seconds
  if (fs.existsSync(to)) {
    const d = fs.statSync(to);
    if (d.size === s.size && Math.abs(d.mtimeMs - s.mtimeMs) < 2000) {
      if (d.mtimeMs !== mtime * 1000) fs.utimesSync(to, mtime, mtime);
      continue;
    }
  }
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
  fs.utimesSync(to, mtime, mtime);
  copied++;
}

// ---------------------------------------------------------------- prune stale files

let removed = 0;
for (const file of walk(DIST)) {
  if (!produced.has(path.normalize(file))) {
    fs.rmSync(file);
    removed++;
  }
}

// ---------------------------------------------------------------- link check
// Windows (and so local Apache) ignores case; the server does not.

const exact = new Set(walk(DIST).map((f) => path.relative(DIST, f).split(path.sep).join('/')));
for (const rel of exact) {
  if (!rel.endsWith('.html') || rel === '404.html' || rel.startsWith('trips/') || rel.startsWith('stories/')) continue;
  const html = fs.readFileSync(path.join(DIST, rel), 'utf8');
  const dir = path.posix.dirname(rel);
  for (const [, url] of html.matchAll(/\s(?:src|href)="([^"]+)"/g)) {
    if (/^(?:[a-z]+:|#|\/\/)/i.test(url)) continue;
    let target = path.posix.normalize(path.posix.join(dir, decodeURIComponent(url.split(/[?#]/)[0])));
    if (url.endsWith('/') || target === '.') target = path.posix.join(target, 'index.html');
    if (!exact.has(target)) warnings.push(`${rel}: broken link ${url}`);
  }
}

console.log(`built ${letters.length} letters; ${written} files written, ${copied} copied, ${removed} removed`);
for (const w of warnings) console.warn('  warning:', w);
