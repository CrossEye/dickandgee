// One-time conversion of src/christmas/YYYY.html letters to YYYY.md.
//
//   node scripts/html2md.mjs [YYYY ...]
//
// Photo columns become a `pictures:` list in the front matter. The one-off
// feature photos (with hand-spaced name lines) are kept as raw HTML in
// `picturesHtml:` until the ellipse captions replace them.
// Text is normalised to plain ASCII punctuation: straight quotes, -- and ---, ...

import fs from 'node:fs';
import path from 'node:path';
import * as yaml from 'js-yaml';
import TurndownService from 'turndown';
import { parse } from 'node-html-parser';

const DIR = path.resolve(import.meta.dirname, '..', 'src', 'christmas');

const td = new TurndownService({ headingStyle: 'atx', emDelimiter: '*', strongDelimiter: '**', br: '\\' });
td.keep(['sup', 'sub']);
td.addRule('em-span', {
  filter: (n) => n.nodeName === 'SPAN' && /\bem\b/.test(n.getAttribute('class') ?? ''),
  replacement: (content) => `@@.em ${content}@@`,
});

const ascii = (s) =>
  s
    .replace(/[‘’‚′]/g, "'")
    .replace(/[“”„″]/g, '"')
    .replace(/—/g, '---')
    .replace(/–/g, '--')
    .replace(/…/g, '...')
    .replace(/ /g, '&nbsp;');

const md = (html) =>
  ascii(td.turndown(html))
    .replace(/\\\n/g, '\\\n') // keep explicit breaks
    .replace(/[ \t]+$/gm, '')
    .trim();

const decode = (html) => parse(`<div>${html}</div>`).firstChild.text;

function parseSource(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/\r\n?/g, '\n');
  const m = text.match(/^---\n([\s\S]*?)\n---\n/);
  const meta = {};
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^(\w+):\s*(.*)$/);
    if (kv) meta[kv[1]] = /^\d+$/.test(kv[2].trim()) ? Number(kv[2].trim()) : kv[2].trim();
  }
  return { meta, body: text.slice(m[0].length) };
}

function clipList(el) {
  const clips = el.querySelectorAll(':scope > .clip');
  if (!clips.length || el.childNodes.some((n) => n.nodeType === 1 && !n.classList.contains('clip'))) return null;
  return clips.map((clip) => {
    const a = clip.querySelector('a');
    const img = clip.querySelector('img');
    const cap = clip.querySelector('.caption');
    let caption = cap ? md(cap.innerHTML) : '';
    // whole-caption bold is the default style for photo captions
    const whole = caption.match(/^\*\*([^*]+)\*\*$/);
    if (whole) caption = whole[1];
    const pic = { src: img.getAttribute('src') };
    const href = a?.getAttribute('href');
    if (href && href !== pic.src) pic.full = href;
    if (caption) pic.caption = caption;
    return pic;
  });
}

function contacts(aside) {
  let s = aside.innerHTML
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/g, (_, t) => `\n\n## ${decode(t).trim()}\n\n`)
    .replace(/<a\s[^>]*href="mailto:[^"]*"[^>]*>([\s\S]*?)<\/a>/g, (_, t) => `<${decode(t).trim()}>`)
    .replace(/<\/?pre[^>]*>/g, '\n');
  // decode the rest, keeping the <email> autolinks
  s = s
    .split(/(<[^<>\s]+@[^<>\s]+>)/)
    .map((part, i) => (i % 2 ? part : decode(part.replace(/<[^>]+>/g, ''))))
    .join('');
  s = s
    .split('\n')
    .map((l) => l.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return `:::contacts\n${ascii(s)}\n:::`;
}

function rawBlock(el) {
  return ascii(
    el.outerHTML
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .join('\n')
  );
}

export function convert(year) {
  const { meta, body } = parseSource(path.join(DIR, `${year}.html`));
  const root = parse(`<body>${body}</body>`, { comment: false }).querySelector('body');
  const text = root.querySelector('#text');

  // ---- pictures
  const before = [];
  for (const n of root.childNodes) {
    if (n === text) break;
    if (n.nodeType === 1) before.push(n);
  }
  const pics = before.find((n) => n.id === 'pictures');
  const extra = before.find((n) => n.id === 'extra-pictures');
  const front = { ...meta };
  if (front.title === `Dick and Gee Sauvageau's ${year} Holiday Greeting`) delete front.title;
  const list = pics && before.length <= 2 && clipList(pics);
  const extraList = extra && clipList(extra);
  if (list && (!extra || extraList)) {
    front.pictures = list;
    if (extraList) front.extraPictures = extraList;
  } else {
    front.picturesHtml = before.map(rawBlock).join('\n') + '\n';
  }

  // ---- the letter
  const out = [];
  const wrapper = text.querySelector('#wrapper');
  if (wrapper) {
    const v = wrapper.querySelector('pre') ?? wrapper.querySelector('.card');
    const verse = decode(v.innerHTML.replace(/<br\s*\/?>\s*/g, '\n'))
      .split('\n')
      .map((l) => l.replace(/\s+$/, ''))
      .join('\n')
      .replace(/^\n+|\n+$/g, '');
    out.push(`@@@.verse${v.classList.contains('card') ? '.center' : ''}\n${ascii(verse)}\n@@@`);
  }
  const letter = text.querySelector('#letter');
  for (const n of letter.childNodes) {
    if (n.nodeType === 3) {
      if (n.text.trim()) out.push(ascii(n.text.trim()));
      continue;
    }
    if (n.nodeType !== 1) continue;
    const cls = n.classList;
    if (n.tagName === 'P' && cls.contains('blankline')) continue;
    const letterClasses = ['date', 'salutation', 'plain', 'love', 'signature', 'postscript'];
    if (n.tagName === 'P' && cls.value.every((c) => letterClasses.includes(c)) && !n.getAttribute('style')) {
      const para = md(n.innerHTML);
      // a right-aligned closing wish the automatic rule wouldn't recognise as one
      const flat = para.replace(/\s+/g, ' ');
      const looksLikeSignature = flat.length <= 40 && !/[,.!?:]$/.test(flat);
      const closing = cls.contains('signature') ? 'signature' : cls.contains('love') ? 'love' : null;
      if (closing && !looksLikeSignature && !/,$/.test(flat)) out.push(`@@@.${closing}\n${para}\n@@@`);
      else out.push(para);
    } else if (n.tagName === 'DIV' && cls.contains('aside') && !cls.contains('image')) out.push(contacts(n));
    else out.push(rawBlock(n));
  }

  const fm = yaml.dump(front, { lineWidth: -1, quotingType: '"' }).trim();
  return `---\n${fm}\n---\n\n${out.filter(Boolean).join('\n\n')}\n`;
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('html2md.mjs')) {
  const years = process.argv.slice(2).length
    ? process.argv.slice(2)
    : fs.readdirSync(DIR).filter((f) => /^\d{4}\.html$/.test(f)).map((f) => f.slice(0, 4));
  for (const y of years) {
    fs.writeFileSync(path.join(DIR, `${y}.md`), convert(y));
    console.log('wrote', `${y}.md`);
  }
}
