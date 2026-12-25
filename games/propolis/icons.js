// Stencil shapes: solid islands with bridges between them. 32×32.
const hex = (x, y, r) => 'M' + [0, 1, 2, 3, 4, 5].map((k) => `${(x + r * Math.sin(k * Math.PI / 3)).toFixed(1)} ${(y - r * Math.cos(k * Math.PI / 3)).toFixed(1)}`).join('L') + 'z';
const petal = (n, r0, r1, w, off = 0) => Array.from({ length: n }, (_, k) => { const a = off + k * 2 * Math.PI / n, c = Math.cos(a), s = Math.sin(a), p = (x, y) => `${(16 + x * c - y * s).toFixed(1)} ${(13 + x * s + y * c).toFixed(1)}`; return `M${p(r0, 0)}Q${p((r0 + r1) / 2, -w)} ${p(r1, 0)}Q${p((r0 + r1) / 2, w)} ${p(r0, 0)}z`; }).join('');
const stem = 'M15 24h2v7h-2zM18 28q4-5 7-4-1 4-7 5zM14 29q-4-5-7-4 1 4 7 5z';
export const ICON = {
  harvest: 'M1.5 27Q3 17 13 9.500L18.500 5l5.500 5.500L19 16Q12 24 1.500 27zM20 3.600l1.500-1.500 7.500 7.500L27.500 11zM24 2.300q2-2 4 0l1.800 1.800q2 2 0 4z',
  smoke: 'M4 15h11v15H4zM5 9.5L14 9l1 4H4zM15 8l5-5 2 2-6 6zM17 17l8 2v9l-8 2zM27 20h2v7h-2zM23 1.5q4-2 5 1t-3 3q-3 0-2-4zM27 8q3-1 3 2t-3 2q-3-1 0-4z',
  paint: 'M20 3l8 8-9 7-6-6zM12 13.5l5.5 5.5q0 6-6 6-5 0-8 4 0-13 8.500-15.500zM21 24a4 4 0 1 0 .1 0z',
  sheet: hex(9.6, 9, 5.4) + hex(20.4, 9, 5.4) + hex(15, 18.3, 5.4) + hex(25.800, 18.3, 5.4) + hex(4.200, 18.3, 5.4) + hex(9.6, 27.6, 5.4) + hex(20.4, 27.6, 5.4),
  lift: 'M5 2h2.500v13H5zM10 2h2.500v13H10zM15 2h2.500v13H15zM20 2h2.500v13H20zM25 2h2.500v13H25zM5 17h22.500l-4 5h-14.500zM14 24h4.500v7H14z',
  block: 'M2 7h28v5H2zM2 14h9v13H2zM21 14h9v13h-9zM13 19h2.500v8H13zM16.500 19H19v8h-2.500zM2 29h28v2H2z',
  trap: hex(16, 16, 14).replace('z', 'z') + 'M16 8.500a7.500 7.500 0 1 0 .1 0zM16 12a4 3 0 1 1-.1 0z',
  wrap: 'M16 1q3 0 4 3h-8q1-3 4-3zM10.500 6h11l2 4H8.500zM7.500 12h17l1.500 4H6zM5 18h22l1 4H4zM3.500 24h9v6h-9zM19.500 24h9v6h-9zM14 25h4v5h-4z',
  queen: 'M3 9a2 2 0 1 0 .1 0zM16 4a2 2 0 1 0 .1 0zM29 9a2 2 0 1 0 .1 0zM4 14l6.500 5L15 9.500V23H7zM28 14l-6.500 5L17 9.500V23h8zM7 25h18v4H7z',
  'sow:clover': 'M15 13q-7 1-9-3t3-7q5-1 6.500 8zM17 13q7 1 9-3t-3-7q-5-1-6.500 8zM16 15q-6 3-5 7 5 3 10 0 1-4-5-7zM15 25h2v6h-2z',
  'sow:borage': petal(5, 3, 12.5, 6.5, -Math.PI / 2) + 'M16 11a2 2 0 1 0 .1 0z' + 'M15 26h2v5h-2z',
  'sow:buckwheat': 'M16 1l5.500 9H10.500zM9 12l5.500 9H3.500zM23 12l5.500 9H17.500zM15 23h2v8h-2zM18 28q4-4 7-3-1 4-7 5z',
  'sow:lime': 'M16 2q9 3 9 10 0 6-8 8V9h-2v11q-8-2-8-8 0-7 9-10zM15 22h2v3h-2zM10 26a2.500 2.500 0 1 0 .1 0zM22 26a2.500 2.500 0 1 0 .1 0zM16 27a2.300 2.300 0 1 0 .1 0z',
  'sow:heather': Array.from({ length: 5 }, (_, k) => { const y = 3 + k * 4.4, w = 3 + k * 0.7; return `M${15 - w} ${y + 3}q${w - 1}-5 ${w - 0.5} 1.500zM${17 + w} ${y + 3}q-${w - 1}-5 -${w - 0.5} 1.500z`; }).join('') + 'M15.200 3h1.600v28h-1.600z',
  'sow:lavender': Array.from({ length: 6 }, (_, k) => { const y = 2 + k * 3.3, w = 2.2 + 2.4 * Math.sin((k + 1) * 0.5); return `M15.300 ${y + 2.6}q-${w} .4-${w + 1}-2.400q${w - 0.6}-1 ${w + 1} 1zM16.700 ${y + 2.6}q${w} .4 ${w + 1}-2.400q-${w - 0.6}-1-${w + 1} 1z`; }).join('') + 'M15.200 23h1.600v8h-1.600zM14 29q-1-6-6-7 0 5 6 7zM18 29q1-6 6-7 0 5-6 7z',
  'sow:willow': 'M6 30Q12 17 26 3l1.500 1.300Q14 18 8 30.500zM9 16q-5-3-4.500-9 6 2 6.500 7.500zM15 10q-3.500-4-1.500-8.500 5 3 4 7.500zM16 20q6 3 10.500 0-4.500-4.500-9-2zM22 13.500q5 2.500 8.500-.5-4-4-7.500-1.700zM12 26.500q4 4 9.500 2.500-3-5-8-4.800z',
  'sow:sunflower': petal(12, 6.2, 12.6, 3.2) + 'M16 8.200a4.800 4.800 0 1 0 .1 0zM15 26h2v5h-2z',
  'sow:ivy': 'M15.200 3L11 10 3 9.500 6 16 4 22.500 11.500 21.500 15.200 24zM16.800 3L21 10l8-.5L26 16l2 6.500-7.500-1L16.800 24zM15.200 25.500h1.600v5.500h-1.600z',
  pause: 'M4 3h8v26H4zM20 3h8v26h-8z', p1: 'M6 3l21 13L6 29z', p2: 'M2 4l13 12L2 28zM17 4l13 12L17 28z', p3: 'M1 6l9 10L1 26zM11.500 6l9 10-9 10zM22 6l9 10-9 10z',
  help: 'M9 10q0-8 7.500-8T24 9.500q0 5-6 8v3.500h-4v-6q5-2 5-5 0-3-2.800-3T13 10zM14 24h4v5h-4z',
};
export const svg = (id) => `<svg viewBox="0 0 32 32" aria-hidden="true"><path fill-rule="evenodd" d="${ICON[id]}"/></svg>`;
