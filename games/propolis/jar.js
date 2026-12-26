// A jar of honey with the light behind it.
const css = (c, a = 1) => `rgba(${c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255)).join(',')},${a})`;
const mul = (c, k) => c.map((v) => v * k), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), pow = (c, e) => c.map((v) => v ** e);

/** fill 0..1; label null for none */
export function drawJar(g, x, y, w, h, col, fill = 1, label = null) {
  g.save(); g.translate(x, y);
  const r = w * 0.17, neck = h * 0.17, body = () => { g.beginPath(); g.moveTo(w * 0.16, neck); g.bezierCurveTo(w * 0.02, neck + h * 0.04, 0, neck + h * 0.07, 0, neck + h * 0.15); g.lineTo(0, h - r); g.quadraticCurveTo(0, h, r, h); g.lineTo(w - r, h); g.quadraticCurveTo(w, h, w, h - r); g.lineTo(w, neck + h * 0.15); g.bezierCurveTo(w, neck + h * 0.07, w * 0.98, neck + h * 0.04, w * 0.84, neck); g.closePath(); };
  g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.ellipse(w * 0.5, h, w * 0.56, h * 0.035, 0, 0, 7); g.fill();
  body(); g.fillStyle = 'rgba(214,226,214,.14)'; g.fill();
  if (fill > 0.01) {
    g.save(); body(); g.clip();
    const top = h * 0.97 - (h * 0.76) * fill, deep = pow(col, 2.3), mid = pow(col, 1.25);
    const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, css(mul(deep, 0.55))); gr.addColorStop(0.16, css(mul(mid, 0.86))); gr.addColorStop(0.55, css(mix(col, [1, 0.96, 0.82], 0.22))); gr.addColorStop(0.86, css(mul(mid, 0.82))); gr.addColorStop(1, css(mul(deep, 0.5)));
    g.fillStyle = gr; g.fillRect(0, top, w, h);
    const v = g.createLinearGradient(0, top, 0, h); v.addColorStop(0, css(mix(col, [1, 1, 0.9], 0.45), 0.55)); v.addColorStop(0.12, css(col, 0)); v.addColorStop(0.75, css(mul(deep, 0.6), 0)); v.addColorStop(1, css(mul(deep, 0.4), 0.75));
    g.fillStyle = v; g.fillRect(0, top, w, h);
    g.fillStyle = css(mix(col, [1, 1, 0.92], 0.5), 0.85); g.beginPath(); g.ellipse(w / 2, top, w * 0.5, h * 0.016, 0, 0, 7); g.fill();
    g.restore();
  }
  if (label !== null) {
    const ly = h * 0.45, lh = h * 0.33; g.fillStyle = '#efe2c0'; g.fillRect(w * 0.1, ly, w * 0.8, lh);
    const s = g.createLinearGradient(w * 0.1, 0, w * 0.9, 0); s.addColorStop(0, 'rgba(60,30,8,.45)'); s.addColorStop(0.25, 'rgba(60,30,8,0)'); s.addColorStop(0.75, 'rgba(60,30,8,0)'); s.addColorStop(1, 'rgba(60,30,8,.5)'); g.fillStyle = s; g.fillRect(w * 0.1, ly, w * 0.8, lh);
    g.strokeStyle = 'rgba(92,52,18,.7)'; g.lineWidth = Math.max(0.5, w * 0.008); g.strokeRect(w * 0.14, ly + w * 0.04, w * 0.72, lh - w * 0.08);
    if (w > 50 && label) {
      g.fillStyle = '#3a2413'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const words = label.name.replace(/, /g, ',\n').replace(' & ', '\n& ').replace(' wildflower', '\nwildflower').replace('Pure ', 'Pure\n').split('\n'), n = words.length; let fs = w * (n > 2 ? 0.115 : 0.135);
      g.font = `${fs}px Radley, Georgia`; for (const t of words) { const m = g.measureText(t).width; if (m > w * 0.68) { fs *= (w * 0.68) / m; g.font = `${fs}px Radley, Georgia`; } }
      words.forEach((t, i) => g.fillText(t, w / 2, ly + lh * 0.40 + (i - (n - 1) / 2) * fs * 1.06));
      g.font = `italic ${w * 0.082}px Radley, Georgia`; g.fillText(label.sub, w / 2, ly + lh * 0.80);
    }
  }
  // glass: a tall soft window, a hard edge
  body(); g.save(); g.clip();
  g.fillStyle = 'rgba(255,255,255,.34)'; g.beginPath(); g.roundRect(w * 0.085, neck + h * 0.12, w * 0.055, h * 0.52, w * 0.03); g.fill();
  g.fillStyle = 'rgba(255,255,255,.13)'; g.beginPath(); g.roundRect(w * 0.84, neck + h * 0.16, w * 0.07, h * 0.56, w * 0.03); g.fill(); g.restore();
  body(); g.strokeStyle = 'rgba(255,240,210,.30)'; g.lineWidth = Math.max(0.6, w * 0.014); g.stroke();
  // lid
  const l = g.createLinearGradient(w * 0.1, 0, w * 0.9, 0); l.addColorStop(0, '#5d3b12'); l.addColorStop(0.2, '#d9a84a'); l.addColorStop(0.36, '#fff0b8'); l.addColorStop(0.5, '#c58f33'); l.addColorStop(0.85, '#8a5a1b'); l.addColorStop(1, '#3d2408');
  g.fillStyle = l; g.beginPath(); g.roundRect(w * 0.11, 0, w * 0.78, neck * 0.92, w * 0.03); g.fill(); g.fillStyle = 'rgba(50,25,5,.35)'; for (let k = 1; k < 4; k++) g.fillRect(w * 0.11, neck * (0.25 * k), w * 0.78, Math.max(0.4, h * 0.006));
  g.restore();
}
