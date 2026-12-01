// Headless-Test ohne WebGL: KI-Fahrer fahren Runden auf mehreren Strecken.
// Fehlschlag (Exit-Code 1) bei Ausnahmen, ungültigen Zahlen oder wenn ein Fahrer keine Runde schafft.
const fs = require('fs'), path = require('path');
const src = path.join(__dirname, '..', 'src');
const files = ['00_core.js', '10_gfx.js', '20_data.js', '30_track.js', '31_terrain.js', '32_decor.js', '40_bikemodel.js', '41_bikephys.js', '42_ai.js'];
let code = files.map(f => fs.readFileSync(path.join(src, f), 'utf8')).join('\n');
code += `\nGFX.upload=()=>({n:0,bs:[0,0,0,0]}); GFX.freeMesh=()=>{};\nreturn {TRACKS,TRACK_BY_ID,World,BIKES,Bike,aiDrive,rng,Settings};`;
const G = new Function('window', 'document', 'localStorage', code)(undefined, undefined, undefined);
const ids = (process.argv[2] || 't0,t15,t30,t47,t57,t66,t69,t95').split(','), nb = +(process.argv[3] || 4);
let fail = 0;
(async () => {
  for (const tid of ids) {
    const def = G.TRACK_BY_ID[tid]; if (!def) { console.log('Unbekannte Strecke', tid); fail++; continue; }
    G.Settings.quality = 'low'; const w = new G.World(def); await w.build(() => { }); const trk = w.trk, r = G.rng(5), bikes = [];
    for (let i = 0; i < nb; i++) {
      const spec = G.BIKES[(i * 13 + 7) % G.BIKES.length], cfg = { c1: '#ff6a00', c2: '#111', c3: '#ffd000', pat: 0, stk: 0, seat: 0, num: String(i + 1), plate: 0, rim: 0, rimCol: 0, tire: 'std', tune: {} };
      const b = new G.Bike(spec, cfg, { name: 'B' + i, skill: 0.85 + 0.1 * r(), id: i }); b.paceVar = 0.97 + 0.05 * r();
      const s = trk.L - 6 - Math.floor(i / 2) * 2.7, off = (i % 2 ? 1 : -1) * 2.0, q = trk.at(s, {});
      b.place(w, q.x + q.nx * off, q.z + q.nz * off, q.psi, 0); b.s = s; b.prog = s - trk.L; b.progInit = true; b.laneBase = off * 0.8; b.launchRev = true; bikes.push(b);
    }
    const sess = { world: w, trk, state: 'racing', bikes, env: { wet: 0 } }, env = { wet: 0, windX: 0, windZ: 0 }, dt = 1 / 60, laps = bikes.map(() => 0), stuck = bikes.map(() => 0);
    let T = 0, crashes = 0; const maxT = trk.L / 8 + 90;
    while (T < maxT && laps.some(l => l < 1)) {
      T += dt;
      for (let i = 0; i < bikes.length; i++) {
        const b = bikes[i]; G.aiDrive(b, sess, dt);
        stuck[i] = !b.crashed && b.speed < 1.2 && T > 4 ? stuck[i] + dt : 0;
        if ((b.crashed && b.crashT > 2.5) || stuck[i] > 3.5) { const o = {}; trk.near(b.p[0], b.p[2], o); const q = trk.at(o.s, {}); b.place(w, q.x, q.z, q.psi, 0); b.hint = -1; b.s = o.s; b.progInit = true; if (b.crashed) crashes++; stuck[i] = 0; }
        try { b.update(dt, w, env, sess); } catch (e) { console.log('FEHLER', tid, e.stack); fail++; T = 1e9; break; }
        if (!isFinite(b.p[0] + b.p[1] + b.p[2] + b.speed)) { console.log('NaN', tid, b.name); fail++; T = 1e9; break; }
        if (Math.floor(b.prog / trk.L) > laps[i] && b.prog > 0) laps[i]++;
      }
    }
    const ok = laps.every(l => l >= 1); if (!ok) fail++;
    console.log((ok ? 'OK    ' : 'FEHLER') + ' ' + tid + ' ' + def.type + ' L=' + trk.L.toFixed(0) + ' Stürze=' + crashes + ' Runden=' + laps.join(','));
  }
  console.log(fail ? fail + ' Fehler' : 'Alle Tests bestanden'); process.exit(fail ? 1 : 0);
})();
