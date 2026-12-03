// Führt Teil-Wörterbücher zusammen (tief), damit mehrere Dateien denselben Namensraum ergänzen können.
export function merge(...parts) {
  const out = {};
  for (const part of parts) {
    for (const [k, v] of Object.entries(part)) {
      if (v && typeof v === 'object' && !Array.isArray(v)) out[k] = merge(out[k] && typeof out[k] === 'object' ? out[k] : {}, v);
      else out[k] = v;
    }
  }
  return out;
}
