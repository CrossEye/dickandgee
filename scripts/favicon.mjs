// The site icon: an interlaced D (upper left) and G (lower right).
// The G's top arc passes over the D's bowl, then back under it.
// Each stroke has a halo in the tile colour, so a crossing shows a gap.

export const VARIANTS = {
  christmas: { d: '#b3121b', g: '#137a2e', tile: '#fffaf0' },
  portal: { d: '#1b3a5c', g: '#b07d12', tile: '#fffaf0' },
  trips: { d: '#0b6e8a', g: '#d0661b', tile: '#fffaf0' },
};

const D = 'M12 8 V38 M12 8 H19 C31 8 36 15 36 23 C36 31 31 38 19 38 H12';
const G = 'M52.9 34 A15.5 15.5 0 1 0 56.5 46 H46';
const W = 7; // stroke width
const H = 3; // halo on each side

export function svg(name = 'portal') {
  const { d, g, tile } = VARIANTS[name];
  const stroke = (path, color, extra = '') =>
    `<path d="${path}" fill="none" stroke="${tile}" stroke-width="${W + 2 * H}" stroke-linecap="round" stroke-linejoin="round"${extra}/>` +
    `<path d="${path}" fill="none" stroke="${color}" stroke-width="${W}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<rect width="64" height="64" rx="12" fill="${tile}"/>
<defs><clipPath id="under"><circle cx="26.5" cy="37.5" r="5.5"/></clipPath></defs>
${stroke(D, d)}
${stroke(G, g)}
${stroke(D, d, ' clip-path="url(#under)"')}
</svg>
`;
}
