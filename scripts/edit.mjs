// The people-marking editor: npm run edit, then open http://localhost:8290/
//
// Local only. It lists every photo in the letters' front matter, lets you
// place, size, and rotate an ellipse for each person, and writes the result
// back into that letter's front matter (people: under the picture), then
// rebuilds the site so dickandgee.local shows it.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import * as yaml from 'js-yaml';

const PORT = Number(process.env.PORT ?? 8290);
const ROOT = path.resolve(import.meta.dirname, '..');
const LETTERS = path.join(ROOT, 'src', 'christmas');
const STATIC = path.join(ROOT, 'static');
const EDITOR = path.join(ROOT, 'scripts', 'editor.html');

const TYPES = { '.html': 'text/html; charset=utf-8', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif' };

function readLetter(year) {
  const file = path.join(LETTERS, `${year}.md`);
  const text = fs.readFileSync(file, 'utf8').replace(/\r\n?/g, '\n');
  const m = text.match(/^---\n([\s\S]*?)\n---\n/);
  return { file, meta: yaml.load(m[1]) ?? {}, body: text.slice(m[0].length) };
}

function listPhotos() {
  const out = [];
  for (const f of fs.readdirSync(LETTERS).filter((f) => /^\d{4}\.md$/.test(f)).sort().reverse()) {
    const year = f.slice(0, 4);
    const { meta } = readLetter(year);
    for (const list of ['pictures', 'extraPictures']) {
      (meta[list] ?? []).forEach((p, index) => out.push({ year, list, index, src: p.src, caption: p.caption ?? '', people: p.people ?? [] }));
    }
  }
  return out;
}

// people: one compact line each, in a fixed key order
function cleanPerson(p) {
  const r = (n) => Math.round(Number(n));
  const o = { name: String(p.name ?? '').trim() || 'Someone', x: r(p.x), y: r(p.y), rx: Math.max(3, r(p.rx)), ry: Math.max(3, r(p.ry)), angle: r(p.angle ?? 0) };
  if (p.row !== undefined && p.row !== '' && p.row !== null) o.row = Number.isFinite(Number(p.row)) ? Number(p.row) : p.row;
  return o;
}

function save({ year, list, index, people }) {
  const { file, meta, body } = readLetter(year);
  const pic = meta[list]?.[index];
  if (!pic) throw new Error(`no ${list}[${index}] in ${year}`);
  if (people.length) pic.people = people.map(cleanPerson);
  else delete pic.people;

  // Each person on one line, written by hand: js-yaml would quote the key y
  // (YAML 1.1 read a bare y as "yes"). Placeholders keep their places.
  const lists = [];
  for (const l of ['pictures', 'extraPictures']) {
    for (const p of meta[l] ?? []) {
      if (!p.people) continue;
      lists.push(p.people);
      p.people = `@@PEOPLE${lists.length - 1}@@`;
    }
  }
  const value = (v) => (typeof v === 'number' || /^[A-Za-z][\w .'&-]*$/.test(v) ? String(v) : JSON.stringify(v));
  const line = (p) => `{${Object.entries(p).map(([k, v]) => `${k}: ${value(v)}`).join(', ')}}`;
  let fm = yaml.dump(meta, { lineWidth: -1, quotingType: '"' }).trim();
  fm = fm.replace(/^( *)people: ["']?@@PEOPLE(\d+)@@["']?$/gm, (_, indent, n) =>
    `${indent}people:\n${lists[n].map((p) => `${indent}  - ${line(p)}`).join('\n')}`
  );
  fs.writeFileSync(file, `---\n${fm}\n---\n${body}`);
}

let building = null;
function rebuild() {
  if (building) return building;
  building = new Promise((resolve) => {
    const p = spawn(process.execPath, [path.join(ROOT, 'scripts', 'build.mjs')], { cwd: ROOT });
    let log = '';
    p.stdout.on('data', (d) => (log += d));
    p.stderr.on('data', (d) => (log += d));
    p.on('close', (code) => {
      building = null;
      resolve({ ok: code === 0, log: log.trim() });
    });
  });
  return building;
}

const send = (res, code, body, type = 'application/json') => {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};

http
  .createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (req.method === 'GET' && url.pathname === '/') return send(res, 200, fs.readFileSync(EDITOR), TYPES['.html']);
      if (req.method === 'GET' && url.pathname === '/api/photos') return send(res, 200, listPhotos());
      if (req.method === 'POST' && url.pathname === '/api/save') {
        let raw = '';
        for await (const chunk of req) raw += chunk;
        save(JSON.parse(raw));
        const build = await rebuild();
        return send(res, 200, build);
      }
      if (req.method === 'GET') {
        const file = path.join(STATIC, decodeURIComponent(url.pathname));
        if (file.startsWith(STATIC) && fs.existsSync(file) && fs.statSync(file).isFile()) {
          return send(res, 200, fs.readFileSync(file), TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream');
        }
      }
      send(res, 404, { error: 'not found' });
    } catch (e) {
      send(res, 500, { error: e.message });
    }
  })
  .listen(PORT, '127.0.0.1', () => console.log(`People editor: http://localhost:${PORT}/   (Ctrl+C to stop)`));
