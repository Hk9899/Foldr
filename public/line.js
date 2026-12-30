// Draws an order as clothes on a line: one picture for each piece, as many as fit, and a card for the rest.
import { esc } from './rules.js';
const INK = 'var(--ink)';
// colour, width, outline, the lines inside
const SHAPE = {
  shirt: ['#fff', 90, 'M30 6 8 17 0 42l15 6 4-9v55h52V39l4 9 15-6-8-25L60 6c-4 9-26 9-30 0Z', 'M45 17v77M30 6l8 14 7-7 7 7 8-14'],
  pant: ['#6f93c4', 66, 'M8 6h50l8 90H42l-9-58-9 58H0Z', 'M7 16h52'],
  saree: ['#ffc83d', 84, 'M4 6h76v84H4Z', 'M4 74h76M4 80h76M24 6v68M44 6v68M64 6v68'],
  chudi: ['#b79be0', 84, 'M28 6 8 15 0 38l14 5 5-8-7 61h60l-7-61 5 8 14-5-8-23-20-9c-4 11-24 11-28 0Z', 'M42 15v26M14 86h56'],
  kg: ['#fff3d6', 84, 'M20 6h44c4 14 20 26 20 52 0 26-14 36-42 36S0 84 0 58C0 32 16 20 20 6Z', 'M18 22h48'],
  other: ['#8fd3b0', 70, 'M4 6h62v78H4Z', 'M4 20h62M4 27h62'],
  rest: ['#fff', 78, 'M4 10h70v52H4Z', ''],
};
const shape = (k, x, y, s, text, fresh) => { const [c, w, d, l] = SHAPE[k]; return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s})"><g${fresh ? ' class="hang"' : ''}><path d="${d}" fill="${c}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/><path d="${l}" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>${text ? `<text x="${w / 2}" y="${k == 'rest' ? 45 : 64}" text-anchor="middle" font-size="${text.length > 5 ? 19 : 24}" font-weight="700" fill="${INK}">${esc(text)}</text>` : ''}${[-12, 6].map(p => `<rect x="${w / 2 + p}" y="-9" width="7" height="21" rx="2" fill="var(--brand)" stroke="${INK}" stroke-width="1.6"/>`).join('')}</g></g>`; };
// list: [{ k: 'shirt', n: 8 }, { k: 'kg', n: 1, text: '2.5 kg' }]. fresh: the kind that was just added and drops on the line
export function clothesLine(list, { rows = 1, fresh } = {}) {
  const all = list.reduce((t, x) => t + x.n, 0), most = rows == 1 ? 5 : 12, room = all > most ? most - 1 : most, show = list.slice(0, room).map(x => ({ ...x, on: 1 }));
  // every kind is seen once, then the biggest heaps fill the line
  for (let left = Math.min(all, room) - show.length; left > 0; left--) show.reduce((a, b) => b.n - b.on > a.n - a.on ? b : a).on++;
  const pieces = show.flatMap(x => Array.from({ length: x.on }, (_, i) => ({ ...x, fresh: x.k == fresh && i == x.on - 1 }))); if (all > most) pieces.push({ k: 'rest', text: '+' + (all - room) });
  const two = rows == 2 && pieces.length > 5, half = Math.ceil(pieces.length / 2), lines = two ? [pieces.slice(0, half), pieces.slice(half)] : [pieces], h = rows == 2 ? 164 : 132;
  return `<svg class="line" viewBox="0 0 390 ${h}" aria-hidden="true">${lines.map((l, n) => {
    const wide = l.reduce((t, p) => t + SHAPE[p.k][1], 0), s = two ? .62 : Math.min(1.1, 350 / wide), gap = Math.min(16, (390 - wide * s) / (l.length + 1)), y = 16 + n * 80;
    let x = (390 - wide * s - gap * (l.length - 1)) / 2;
    return `<path d="M-2000 ${y - 3}H0Q195 ${y + 9} 390 ${y - 3}H2400" fill="none" stroke="${INK}" stroke-width="2.6"/>` + l.map(p => { const w = SHAPE[p.k][1] * s, at = shape(p.k, x, y + 3 - ((x + w / 2 - 195) / 195) ** 2 * 5, s, p.text, p.fresh); x += w + gap; return at; }).join('');
  }).join('')}</svg>`;
}
