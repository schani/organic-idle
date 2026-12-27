// Instances that come and go lie at the front of their buffers; only those are drawn and sent.
export function send(geo, names, n) {
  geo.instanceCount = n; if (!n) return;
  for (const k of names) { const a = geo.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
}
