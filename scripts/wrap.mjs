// Hard-wraps the letters' paragraphs at 80 columns.
//
//   npm run wrap [-- YYYY ...]       (default: every letter)
//
// Leaves alone: front matter, :::contacts boxes, @@@.verse, raw HTML blocks,
// headings, and the @@@/::: fence lines themselves. Keeps "\" line breaks.
// Never starts a line with something markdown would read as a new block
// ("- ", "+ ", "* ", "> ", "#", "1.", "<div" ...); that word moves up a line.

import fs from 'node:fs';
import path from 'node:path';

const WIDTH = 80;
const DIR = path.resolve(import.meta.dirname, '..', 'src', 'christmas');

// a word that must not begin a line inside a paragraph
const risky = (w) => /^([-+*>]|#{1,6}|1[.)]|[-=_]{2,}|@@@.*|:::.*|<.*)$/.test(w);

function wrapSegment(text) {
  const words = text.trim().split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    if (line && (line + ' ' + w).length > WIDTH && !risky(w)) {
      lines.push(line);
      line = w;
    } else {
      line = line ? line + ' ' + w : w;
    }
  }
  if (line) lines.push(line);
  return lines.join('\n');
}

function wrapParagraph(lines) {
  // split at hard breaks (a line ending in "\")
  const segments = [];
  let cur = [];
  for (const l of lines) {
    if (/\\$/.test(l)) {
      cur.push(l.slice(0, -1));
      segments.push(cur.join(' '));
      cur = [];
    } else cur.push(l);
  }
  if (cur.length) segments.push(cur.join(' '));
  return segments.map(wrapSegment).join('\\\n');
}

export function wrap(text) {
  const m = text.match(/^---\n[\s\S]*?\n---\n/);
  const front = m ? m[0] : '';
  const out = [];
  let para = [];
  let mode = null; // 'contacts' | 'verse' | 'html'
  const flush = () => {
    if (para.length) out.push(wrapParagraph(para));
    para = [];
  };

  for (const line of text.slice(front.length).split('\n')) {
    if (mode === 'contacts' || mode === 'verse') {
      out.push(line);
      if (/^(:::|@@@)\s*$/.test(line)) mode = null;
      continue;
    }
    if (mode === 'html') {
      out.push(line);
      if (!line.trim()) mode = null;
      continue;
    }
    if (!line.trim()) {
      flush();
      out.push(line);
    } else if (/^:::contacts\b/.test(line)) {
      flush();
      out.push(line);
      mode = 'contacts';
    } else if (/^@@@\.verse\b/.test(line)) {
      flush();
      out.push(line);
      mode = 'verse';
    } else if (/^(@@@|:::)/.test(line) || /^#{1,6}\s/.test(line)) {
      flush();
      out.push(line);
    } else if (!para.length && /^</.test(line)) {
      out.push(line);
      mode = 'html';
    } else {
      para.push(line);
    }
  }
  flush();
  return front + out.join('\n');
}

const args = process.argv.slice(2);
const files = args.length
  ? args.map((y) => `${y}.md`)
  : fs.readdirSync(DIR).filter((f) => /^\d{4}\.md$/.test(f));
let changed = 0;
for (const f of files) {
  const file = path.join(DIR, f);
  const before = fs.readFileSync(file, 'utf8');
  const after = wrap(before);
  if (after !== before) {
    fs.writeFileSync(file, after);
    changed++;
  }
}
console.log(`wrapped ${changed} of ${files.length} letters`);
