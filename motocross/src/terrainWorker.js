import { buildChunk, ensureWorld, chunkTransfer } from './chunkgen.js';
import { W, featInit, FeatureSet, PathSet } from './world.js';

self.onmessage = (e) => {
  const m = e.data;
  if (m.type === 'init') { ensureWorld(); self.postMessage({ type: 'ready' }); return; }
  if (m.type === 'dyn') { // dynamische Strecken (Editor) synchronisieren
    W.dyn.clear(); W.dynFeats.clear(); for (const p of m.paths) { p.x = Float32Array.from(p.x); p.z = Float32Array.from(p.z); p.h = Float32Array.from(p.h); p.hw = Float32Array.from(p.hw); p.bank = Float32Array.from(p.bank); p.curv = Float32Array.from(p.curv); p.s = Float32Array.from(p.s); p.ang = Float32Array.from(p.ang); W.dyn.add(p); }
    for (const f of m.feats) W.dynFeats.add(f);
    self.postMessage({ type: 'dynok', id: m.id }); return;
  }
  if (m.type === 'chunk') {
    const r = buildChunk(m.level, m.cx, m.cz); r.type = 'chunk'; r.id = m.id; r.gen = m.gen;
    self.postMessage(r, chunkTransfer(r));
  }
};
