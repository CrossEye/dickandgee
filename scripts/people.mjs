// Photos with people marked on them.
//
// In the front matter, a picture can list the people in it:
//
//   pictures:
//     - src: /images/2025_FamilyAtSebago.jpg
//       people:
//         - {name: Amy, x: 140, y: 345, rx: 42, ry: 55, angle: 0, row: 1}
//
// x, y, rx, ry are in the photo's own pixels (its centre and two radii); angle
// is in degrees. People are listed in caption order; `row` starts a new caption
// line when it changes, and the picture's optional `rowLabels: [Back, Front]`
// prefix those lines. Edit them with `npm run edit`.
//
// Hovering (or tapping, or tabbing to) a face or a name darkens the rest of
// the photo and highlights the name. That is all CSS: each person has a hidden
// "everything but this ellipse" layer, and a pair of :has() rules per person
// shows it and highlights the name. No script.

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const num = (n) => Math.round(Number(n) * 10) / 10;

export const slug = (name) =>
  String(name)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'person';

function ellipse(p, attrs = '') {
  const angle = num(p.angle ?? 0);
  const rot = angle ? ` transform="rotate(${angle} ${num(p.x)} ${num(p.y)})"` : '';
  return `<ellipse cx="${num(p.x)}" cy="${num(p.y)}" rx="${num(p.rx)}" ry="${num(p.ry)}"${rot}${attrs}/>`;
}

// The caption: one line per row, each name a target of its own.
// rowLabels (optional) prefix the lines in order: ["Back", "Front"] -> "Back: ...".
export function namesHtml(people, rowLabels = []) {
  const lines = [];
  let row;
  for (const p of people) {
    if (!lines.length || p.row !== row) lines.push([]);
    row = p.row;
    lines.at(-1).push(`<span class="who" data-p="${p.id}" tabindex="0">${esc(p.name)}</span>`);
  }
  return lines.map((l, i) => (rowLabels[i] ? `${esc(rowLabels[i])}: ` : '') + l.join(', ')).join('<br>\n');
}

/**
 * @param pic   the picture from the front matter, with .size = {width, height}
 * @param uid   unique id for this photo on the page
 * @param captionHtml  rendered caption text to show above the names (optional)
 * @returns {{html: string, css: string}}
 */
export function peoplePhoto(pic, uid, captionHtml = '') {
  const { width: W, height: H } = pic.size;
  const id = `photo-${uid}`;
  const seen = new Map();
  const people = pic.people.map((p) => {
    let s = slug(p.name);
    const n = (seen.get(s) ?? 0) + 1;
    seen.set(s, n);
    if (n > 1) s += `-${n}`;
    return { ...p, id: s };
  });
  const feather = Math.max(2, Math.round(W * 0.006));

  const masks = people
    .map(
      (p) => `<mask id="${id}-${p.id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}">` +
        `<rect width="${W}" height="${H}" fill="#fff"/>${ellipse(p, ` fill="#000" filter="url(#${id}-feather)"`)}</mask>`
    )
    .join('\n');
  const dims = people.map((p) => `<rect class="dim" data-p="${p.id}" width="${W}" height="${H}" mask="url(#${id}-${p.id})"/>`).join('\n');
  // biggest first, so a smaller ellipse inside a bigger one wins the hover
  const hits = [...people]
    .sort((a, b) => b.rx * b.ry - a.rx * a.ry)
    .map((p) => ellipse(p, ` class="hit" data-p="${p.id}" tabindex="0" aria-label="${esc(p.name)}"`).replace('/>', `><title>${esc(p.name)}</title></ellipse>`))
    .join('\n');

  const names = people.map((p) => p.name).join(', ');
  const html = `<figure class="people-photo" id="${id}">
<div class="frame">
<img src="${esc(pic.src)}" width="${W}" height="${H}" alt="${esc(pic.alt ?? `Photo: ${names}`)}">
<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
<defs><filter id="${id}-feather" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${feather}"/></filter>
${masks}</defs>
${dims}
${hits}
</svg>
<a class="enlarge" href="${esc(pic.full ?? pic.src)}" title="Full-size photo">&#x2922;</a>
</div>
<figcaption>${captionHtml ? `${captionHtml}<br>\n` : ''}${namesHtml(people, pic.rowLabels)}</figcaption>
</figure>`;

  // A hovered person wins; a focused (tapped or tabbed-to) one shows only when nothing is hovered.
  const css = people
    .map((p) => {
      const sel = `[data-p="${p.id}"]`;
      const on = `#${id}:has(${sel}:hover), #${id}:not(:has([data-p]:hover)):has(${sel}:focus)`;
      return `${on.split(', ').map((s) => `${s} .dim${sel}`).join(', ')} { opacity: 1 }\n` +
        `${on.split(', ').map((s) => `${s} .who${sel}`).join(', ')} { background: var(--who-highlight) }`;
    })
    .join('\n');

  return { html, css };
}
