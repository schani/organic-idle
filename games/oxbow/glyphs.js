// Map symbols, drawn once into an atlas of 8 × 4 cells. White on clear; the shader lends the ink.
export const CELL = 96, COLS = 8, ROWS = 4;
export const G = { tree: 0, treeN: 6, stub: 6, tuft: 8, tuftN: 3, willow: 11, willowN: 2, house: 13, church: 14, tent: 16, boat: 17, lodge: 18, wreck: 19, cross: 20, burnt: 21, dot: 22, bridge: 23, ring: 24, square: 25, hop: 26, reed: 27 };

export function atlas() {
  const c = document.createElement('canvas');
  c.width = CELL * COLS; c.height = CELL * ROWS;
  const g = c.getContext('2d');
  g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = g.lineJoin = 'round';
  let seed = 7;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647, j = (v) => (r() - 0.5) * 2 * v;
  const cell = (i, fn) => { g.save(); g.translate((i % COLS) * CELL + CELL / 2, Math.floor(i / COLS) * CELL + CELL / 2); g.beginPath(); g.rect(-CELL / 2 + 2, -CELL / 2 + 2, CELL - 4, CELL - 4); g.clip(); fn(); g.restore(); };
  const path = (w, pts, close) => { g.lineWidth = w; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (close) g.closePath(); g.stroke(); };

  // engraved broadleaf: a scalloped crown open to the light, shade strokes on the right, a short ground shadow
  for (let k = 0; k < G.treeN; k++) cell(G.tree + k, () => {
    const lobes = 5 + (k % 2), R = 21 + j(2), turn = j(0.3) - 0.5;
    for (let i = 0; i < lobes; i++) {
      const a = turn + (i / lobes) * Math.PI * 2, cx = Math.cos(a) * R * 0.86, cy = Math.sin(a) * R * 0.72 - 8, q = R * 0.62 + j(1.5), lit = Math.cos(a + 0.75); // the light comes from upper left
      g.lineWidth = 5 + 4.5 * Math.max(0, lit);
      g.beginPath(); g.arc(cx, cy, q, a - 1.05, a + 1.05); g.stroke();
    }
    g.lineWidth = 5; g.beginPath(); g.arc(6, -2, 9, -0.6, 1.7); g.stroke();
    path(6, [[0, 14], [0, 24]]); g.lineWidth = 5; path(5, [[-6, 25], [30, 25]]); path(4, [[2, 31], [22, 31]]);
  });
  for (let k = 0; k < 2; k++) cell(G.stub + k, () => { for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(j(24), j(20), 6 + j(1.5), 0, 7); g.fill(); } });
  for (let k = 0; k < G.tuftN; k++) cell(G.tuft + k, () => {
    path(4.5, [[-36, 16], [36, 16]]); path(4, [[-20 + j(6), 27], [22 + j(6), 27]]);
    for (let i = -2; i <= 2; i++) { g.lineWidth = 4.5; g.beginPath(); g.moveTo(i * 5, 13); g.quadraticCurveTo(i * 8, -6, i * 14 + j(3), -22 + Math.abs(i) * 7 + j(3)); g.stroke(); }
  });
  for (let k = 0; k < G.willowN; k++) cell(G.willow + k, () => {
    path(7, [[0, 38], [j(2), 8]]);
    for (let i = -2.5; i <= 2.5; i++) { // fronds hang from a rounded crown nearly to the ground
      const x = i * 13 + j(1), y = -34 + i * i * 3.4;
      g.lineWidth = i > 1 ? 6.5 : 4.6; g.beginPath(); g.moveTo(i * 2.5, -30 + Math.abs(i)); g.quadraticCurveTo(x, y - 2, x * 1.05, y + 16); g.lineTo(x * 1.08, (Math.abs(i) < 1 ? -2 : 24) - Math.abs(i) * 1.5 + j(5)); g.stroke();
    }
    path(4.5, [[-12, 39], [26, 39]]);
  });
  cell(G.house, () => g.fillRect(-30, -30, 60, 60));
  cell(G.church, () => { g.fillRect(-18, -2, 36, 36); g.fillRect(-4, -40, 8, 40); g.fillRect(-14, -31, 28, 8); });
  cell(G.tent, () => { g.lineWidth = 6; g.beginPath(); g.moveTo(-36, 26); g.lineTo(0, -26); g.lineTo(36, 26); g.closePath(); g.stroke(); g.beginPath(); g.moveTo(0, -22); g.lineTo(12, 26); g.lineTo(-8, 26); g.fill(); path(5, [[0, -26], [0, -40]]); g.fillRect(0, -40, 16, 9); });
  cell(G.boat, () => { // stern-wheeler, seen from the side as maps drew them
    g.beginPath(); g.moveTo(-40, 6); g.lineTo(38, 6); g.lineTo(30, 20); g.lineTo(-32, 20); g.fill(); g.fillRect(-24, -8, 44, 10); g.fillRect(-14, -18, 26, 7);
    g.fillRect(8, -38, 6, 22); g.lineWidth = 6; g.beginPath(); g.arc(-38, 8, 10, 0, 7); g.stroke();
  });
  cell(G.lodge, () => { g.lineWidth = 6; g.beginPath(); g.arc(0, 16, 26, Math.PI, 0); g.stroke(); path(5, [[-38, 17], [38, 17]]); path(5, [[-14, 12], [2, -6]]); path(5, [[-4, 14], [14, -2]]); path(5, [[10, 14], [0, 2]]); });
  cell(G.wreck, () => { g.save(); g.rotate(-0.35); g.lineWidth = 6; g.beginPath(); g.moveTo(-34, 0); g.quadraticCurveTo(0, 24, 34, 0); g.stroke(); path(5, [[-4, 10], [-10, -26]]); path(5, [[14, 8], [14, -14]]); g.restore(); path(5, [[-38, 24], [38, 24]]); });
  cell(G.cross, () => { path(8, [[-20, -20], [20, 20]]); path(8, [[-20, 20], [20, -20]]); });
  cell(G.burnt, () => { path(6, [[0, 28], [0, -22]]); path(5, [[0, -2], [14, -16]]); path(5, [[0, 8], [-12, -4]]); path(4, [[-14, 30], [14, 30]]); });
  cell(G.dot, () => { g.beginPath(); g.arc(0, 0, 26, 0, 7); g.fill(); });
  cell(G.bridge, () => { path(7, [[-42, -12], [42, -12]]); path(7, [[-42, 12], [42, 12]]); path(7, [[-42, -12], [-46, -26]]); path(7, [[42, -12], [46, -26]]); path(7, [[-42, 12], [-46, 26]]); path(7, [[42, 12], [46, 26]]); });
  cell(G.ring, () => { g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 30, 0, 7); g.stroke(); });
  cell(G.square, () => { g.lineWidth = 7; g.strokeRect(-26, -26, 52, 52); });
  cell(G.hop, () => { path(5, [[-30, 10], [-10, -10], [10, 10], [30, -10]]); });
  cell(G.reed, () => { for (let i = -1; i <= 1; i++) { path(4.5, [[i * 12, 28], [i * 14, -14]]); path(9, [[i * 14, -14], [i * 14.5, -26]]); } });
  return c;
}
