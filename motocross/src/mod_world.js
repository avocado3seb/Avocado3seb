// Lebendige Open World: Gebäude-Streaming, POIs, Interaktion, versteckte Sprünge, Events, NPC-Fahrer, Weltkarte & Schnellreise
import * as THREE from 'three';
import { trackUnlocked, TIER_LABEL } from './tracks.js';
import { G } from './state.js';
import { h, drawMinimap } from './ui.js';
import { W, REGIONS, baseHeight, sampleHeight, groundHeight, regionAt } from './world.js';
import { makeObject, makeCrowd, crowdUni } from './props.js';
import { Entity } from './entity.js';
import { newOwned, BIKES } from './bikeData.js';
import { RNG, clamp, fmtMoney, fmtTime, TAU, smoothstep } from './util.js';
import { writeSave, activeBike } from './save.js';

const V3 = THREE.Vector3;
const REG_COL = [[116, 170, 80], [58, 100, 70], [222, 190, 120], [190, 100, 60], [225, 232, 240], [140, 140, 140], [210, 200, 150], [90, 120, 90], [60, 56, 56], [150, 160, 170]];

export function install() {
  const live = new Map(); const grp = new THREE.Group(); G.scene.add(grp); let streamT = 0; let nearPoi = null; const beacons = new Map(); let npcs = []; let npcT = 0; let evt = null; let mapImg = null;
  const hiddenSet = new Set(G.save.found.hidden);
  const MOD = G.modules.world = {
    onRideStart(sess) { streamT = 0; MOD.rebuildNPC(); },
    onRideStop() { for (const n of npcs) n.ent.dispose(); npcs = []; },
    update(dt, sess) {
      const p = G.player; if (!p) return; const b = p.bike; const px = b.p.x, pz = b.p.z;
      streamT -= dt; if (streamT <= 0) { streamT = 0.6; stream(px, pz); }
      for (const [id, g] of live) { }
      // POI-Annäherung
      let best = null, bd = 18 * 18; for (const o of W.objects) { if (!o.poi) continue; const d = (o.x - px) ** 2 + (o.z - pz) ** 2; if (d < bd) { bd = d; best = o; } }
      for (const po of W.pois) { if (po.type === 'editor' || po.type === 'train') { const d = (po.x - px) ** 2 + (po.z - pz) ** 2; if (d < 22 * 22 && d < bd) { bd = d; best = { poi: po.type === 'train' ? 'academy' : 'editor', n: po.name, x: po.x, z: po.z }; } } if (po.type === 'event') { const d = (po.x - px) ** 2 + (po.z - pz) ** 2; if (d < 12 * 12 && d < bd && !evt) { bd = d; best = { poi: 'event', n: po.name, x: po.x, z: po.z, ev: po.ev }; } } if (po.type === 'track') { const d = (po.x - px) ** 2 + (po.z - pz) ** 2; if (d < 14 * 14 && d < bd) { bd = d; best = { poi: 'track', n: po.name, x: po.x, z: po.z, circuit: po.circuit }; } } }
      nearPoi = best; const labels = { garage: 'Garage / Showroom', shop: 'Teile-Shop', gear: 'Fahrer-Ausstatter', sponsor: 'Sponsoren-Büro', race: 'Renn-Büro', dealer: 'Händler', wash: 'Waschplatz', academy: 'Rennakademie', editor: 'Streckeneditor', event: 'Event starten', track: 'Schnelles Rennen auf dieser Strecke' };
      G.ui.setPrompt(best && !evt && b.speed < 6 ? `<b>E</b> – ${labels[best.poi] || best.n}<br><span class="dim" style="font-size:12px">${best.n || ''}</span>` : (best && evt == null && b.speed >= 6 ? '' : null));
      if (G.input.pressed.has('KeyE') && best && !evt && b.speed < 6.5) interact(best);
      // versteckte Sprünge
      for (const hd of W.hidden) { if (hiddenSet.has(hd.id)) continue; const d = (hd.x - px) ** 2 + (hd.z - pz) ** 2; if (d < 14 * 14) { discover(hd); } }
      // Events
      if (evt) { if (evt.update(dt)) evt = null; }
      // NPC
      npcT -= dt; updateNPC(dt, px, pz);
      // Kamera/HUD für Event
      if (evt) { G.ui.E.obj.style.display = ''; } else if (!sess.o?.keepObj) { G.ui.E.obj.style.display = 'none'; }
    },
    rebuildNPC() { for (const n of npcs) n.ent.dispose(); npcs = []; },
    openMap() { openMap(); }, discover, interact,
    startEvent(id) { startEvent(id); },
  };
  G.modules.map = { open: openMap };
  // ------------------------------------------------------------ Streaming
  function stream(px, pz) {
    const near = 520, far = 720; for (const o of W.objects) { const d = Math.hypot(o.x - px, o.z - pz); const key = o; if (d < near && !live.has(key)) { const m = makeObject(o); grp.add(m); live.set(key, m); } else if (d > far && live.has(key)) { const m = live.get(key); grp.remove(m); m.traverse((x) => x.geometry?.dispose?.()); live.delete(key); } }
    // Passanten/Mechaniker in Camps und im HQ
    for (const po of W.pois) { if (po.type !== 'camp' && po.type !== 'hq') continue; const d = Math.hypot(po.x - px, po.z - pz); const key = 'crowd' + po.id; if (d < 400 && !beacons.has(key)) { const r = new RNG(po.x | 0); const pos = []; const n = po.type === 'hq' ? 22 : 8; for (let i = 0; i < n; i++) { const a = r.range(0, TAU), rr = r.range(6, po.type === 'hq' ? 40 : 18); const x = po.x + Math.cos(a) * rr, z = po.z + Math.sin(a) * rr; pos.push({ x, y: groundHeight(x, z), z, yaw: r.range(0, TAU) }); } const cm = makeCrowd(pos, po.x | 0); const at = cm.userData.exAttr; for (let i = 0; i < n; i++) at.array[i] = 0.05 + 0.08 * r.next(); at.needsUpdate = true; grp.add(cm); beacons.set(key, cm); } else if (d > 650 && beacons.has(key)) { const cm = beacons.get(key); grp.remove(cm); cm.geometry.dispose(); beacons.delete(key); } }
    // Marker für Events/Strecken in der Nähe
    for (const po of W.pois) { if (po.type !== 'event' && po.type !== 'track' && po.type !== 'train' && po.type !== 'editor' && po.type !== 'hq' && po.type !== 'camp') continue; const d = Math.hypot(po.x - px, po.z - pz); const has = beacons.has(po); if (d < 600 && !has) { const col = { event: 0xffffff, track: 0x44aaff, train: 0x3ddc84, editor: 0xcc66ff, hq: 0xff6a00, camp: 0xffd400 }[po.type]; const b = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 40, 10, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); b.position.set(po.x, sampleHeight(po.x, po.z) + 20, po.z); grp.add(b); beacons.set(po, b); } else if (d > 800 && has) { grp.remove(beacons.get(po)); beacons.delete(po); } }
  }
  function discover(hd) {
    if (hiddenSet.has(hd.id)) return; hiddenSet.add(hd.id); const s = G.save; s.found.hidden.push(hd.id); s.stats.hiddenFound = s.found.hidden.length; s.money += 150; s.xp += 60; s.fans += 2;
    G.ui.big('VERSTECKTER SPRUNG!', `${hd.name} entdeckt (${s.found.hidden.length}/${W.hidden.length}) · +${fmtMoney(150)}`, 3200); G.audio.ui('ok'); G.audio.cheer(0.3); writeSave();
  }
  // ------------------------------------------------------------ Interaktion
  function interact(o) {
    const p = G.player; G.audio.ui('click');
    switch (o.poi) {
      case 'garage': case 'dealer': G.modules.garage ? G.modules.garage.open(o.poi === 'dealer' ? 'showroom' : 'hall') : G.toast('Garage wird geladen …'); break;
      case 'shop': G.modules.garage?.openShop?.('parts'); break;
      case 'gear': G.modules.garage?.openShop?.('gear'); break;
      case 'wash': G.modules.garage?.openWash?.(); break;
      case 'sponsor': G.modules.career?.open('spons'); break;
      case 'race': G.modules.career?.open('cal'); break;
      case 'academy': G.modules.training?.open(); break;
      case 'editor': G.modules.editor?.open(); break;
      case 'event': startEvent(o.ev); break;
      case 'track': { const ci = W.circuits[o.circuit]; if (!ci) break; if (!trackUnlocked(ci)) { G.toast(ci.ultra ? '🔒 ULTRA SPEEDWAY: baue deine Garage bis zum ULTRA-Rennzentrum aus (Stufe 5)!' : `🔒 Strecke gesperrt – ${TIER_LABEL[ci.tier]}-Lizenz nötig`, 'bad', 4500); break; } G.modules.career?.quickRace({ circ: o.circuit, cls: G.save.cls, laps: ci.ultra ? 1 : 3, field: ci.ultra ? 14 : 12, weather: 'auto', time: 15, diff: 1 }); break; }
    }
  }
  // ------------------------------------------------------------ Events (Checkpoint-Läufe auf Trails)
  function startEvent(id) {
    const ev = W.events.find((e) => e.id === id); if (!ev) return; const P = W.trails.find((t) => t.id === ev.trail); if (!P) return; const p = G.player;
    const cps = []; for (let s = 90; s < P.len - 20; s += 110) { const i = Math.round(s / P.spacing); cps.push({ x: P.x[i], z: P.z[i], y: P.h[i] }); } const last = Math.round((P.len - 6) / P.spacing); cps.push({ x: P.x[last], z: P.z[last], y: P.h[last] });
    const par = ev.par * 1.0 + 8; const t = { n: 0, time: 0, cps, ring: null, started: false };
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.25, 8, 28), new THREE.MeshBasicMaterial({ color: 0xffd400, fog: false })); grp.add(ring); t.ring = ring; placeRing(t);
    p.spawnAt(P.x[0], P.z[0], P.ang[0]); G.deform.follow(P.x[0], P.z[0]); G.cam.init = false; G.ui.E.obj.style.display = ''; G.ui.big(ev.name, `Par-Zeit ${fmtTime(par, false)} · ${cps.length} Checkpoints`, 2600);
    evt = {
      update(dt) {
        const b = G.player.bike; t.time += dt; const c = cps[t.n]; const d = Math.hypot(c.x - b.p.x, c.z - b.p.z); G.ui.E.obj.textContent = `⏱ ${fmtTime(t.time, false)} / Par ${fmtTime(par, false)} · Checkpoint ${t.n + 1}/${cps.length} · ${Math.round(d)} m`;
        t.ring.rotation.y += dt * 2; if (d < 6) { t.n++; G.audio.tone(880 + t.n * 40, 0.15, 0.15, 'triangle'); if (t.n >= cps.length) { finish(); return true; } placeRing(t); }
        if (t.time > par * 2.5 || G.input.pressed.has('KeyBackspace')) { fail('Zeitlimit überschritten'); return true; } return false;
        function finish() { grp.remove(t.ring); const f = par / t.time; const tier = f >= 1.25 ? 3 : f >= 1.05 ? 2 : f >= 0.9 ? 1 : 0; const rw = [0, 0.5, 0.8, 1.2][tier] * ev.reward; G.save.money += rw; G.save.xp += Math.round(40 + rw / 8); G.save.found.events.push(id); G.ui.big(['Beendet', 'BRONZE', 'SILBER', 'GOLD'][tier], `${fmtTime(t.time, false)} · ${tier ? '+' + fmtMoney(rw) : 'kein Preisgeld'}`, 3200); G.ui.E.obj.style.display = 'none'; writeSave(); G.audio.cheer(0.5); }
        function fail(m) { grp.remove(t.ring); G.ui.toast('Event abgebrochen: ' + m, 'bad'); G.ui.E.obj.style.display = 'none'; }
      },
    };
  }
  function placeRing(t) { const c = t.cps[t.n]; t.ring.position.set(c.x, sampleHeight(c.x, c.z) + 3, c.z); const nx = t.cps[Math.min(t.n + 1, t.cps.length - 1)]; t.ring.lookAt(nx.x, t.ring.position.y, nx.z); }
  // ------------------------------------------------------------ NPC-Fahrer (kinematisch auf Trails)
  function updateNPC(dt, px, pz) {
    const cap = G.R?.q?.npc ?? 8; npcT -= 0; if (G.frame % 120 === 0 && npcs.length < cap) { const cand = W.trails.filter((t) => !t.secret && !t.train && Math.hypot(t.x[(t.n / 2) | 0] - px, t.z[(t.n / 2) | 0] - pz) < 700); if (cand.length) spawnNPC(cand[(Math.random() * cand.length) | 0]); }
    for (let i = npcs.length - 1; i >= 0; i--) {
      const n = npcs[i]; const P = n.P; n.s += n.v * dt * n.dir; if (n.s < 4 || n.s > P.len - 4) { n.dir *= -1; n.s = clamp(n.s, 4, P.len - 4); }
      const f = n.s / P.spacing; const k = Math.floor(f), t = f - k; const j = Math.min(P.n - 1, k + 1); const x = P.x[k] + (P.x[j] - P.x[k]) * t, z = P.z[k] + (P.z[j] - P.z[k]) * t; const y = sampleHeight(x, z); const ang = (P.ang[k] || 0) + (n.dir < 0 ? Math.PI : 0);
      const e = n.ent, b = e.bike; const kappa = (P.curv[k] || 0) * -n.dir; const lean = Math.atan(n.v * n.v * kappa / 9.81) * -1; const y2 = sampleHeight(x + Math.sin(ang) * 1.5, z + Math.cos(ang) * 1.5); const pitch = Math.atan2(y - y2, 1.5);
      b.p.set(x, y + 0.72, z); b.q.setFromEuler(new THREE.Euler(pitch, ang, -lean, 'YXZ')); b.v.set(Math.sin(ang) * n.v, 0, Math.cos(ang) * n.v); b.updateAxes(); b.front.omega = b.rear.omega = n.v / 0.33; b.delta = kappa * 1.2; b.lean = lean; b.speed = n.v; b.vFwd = n.v; b.grounded = 2; b.comOff.set(0, 0, 0);
      e.dist = Math.hypot(x - px, z - pz); e.model.sync(b, dt); e.rider.pose(b, b.c, dt, e.model.gripL, e.model.gripR, e.model.body); e.model.root.visible = e.dist < 380; if (e.dist > 480 || (G.frame % 60 === 0 && e.dist > 650)) { e.dispose(); npcs.splice(i, 1); }
      else if (e.dist < 90 && G.fx && G.frame % 3 === 0) { b.rear.contact = true; b.rear.P.set(x, y, z); b.rear.dust = 0.5; b.rear.surf = 1; b.rear.slipK = 0.05; G.fx.wheel(b.rear, b, dt * 3, G.fx.surfRef); b.rear.contact = false; }
    }
  }
  function spawnNPC(P) {
    const r = new RNG((Math.random() * 1e9) | 0); const ids = BIKES.filter((b) => b.tier <= 2).map((b) => b.id); const own = newOwned(r.pick(ids)); own.look.num = r.int(99) + 1; own.look.c1 = `hsl(${r.int(360)},70%,50%)`;
    const kit = { jersey: `hsl(${r.int(360)},70%,50%)`, pants: '#202020', helmet: '#eeeeee', gloves: '#222', boots: '#ddd', accent: '#fff', skin: r.pick(['#c9967a', '#e0b090', '#8d5a3c']) };
    const e = new Entity(G, own, { kind: 'npc', kit, low: true, name: 'NPC' }); e.noAudio = true; const i = G.ents.indexOf(e); if (i >= 0) G.ents.splice(i, 1);
    npcs.push({ ent: e, P, s: r.range(10, P.len - 10), v: r.range(9, 15), dir: r.chance(0.5) ? 1 : -1 });
  }
  // ------------------------------------------------------------ Weltkarte
  function buildMapImage(cb) {
    const N = 512, wsz = 8192; const img = new ImageData(N, N); const H = new Float32Array(N * N); let y = 0;
    const step = () => { const t0 = performance.now(); while (y < N && performance.now() - t0 < 12) { for (let x = 0; x < N; x++) { const wx = (x / N - 0.5) * wsz, wz = (y / N - 0.5) * wsz; H[y * N + x] = baseHeight(wx, wz); } y++; } cb && cb(y / N); if (y < N) setTimeout(step, 0); else done(); };
    const done = () => { for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const wx = (i / N - 0.5) * wsz, wz = (j / N - 0.5) * wsz; const hh = H[j * N + i]; const ri = regionAt(wx, wz); const c = REG_COL[ri]; const hl = H[j * N + Math.max(0, i - 1)], hr = H[j * N + Math.min(N - 1, i + 1)], hu = H[Math.max(0, j - 1) * N + i], hd = H[Math.min(N - 1, j + 1) * N + i]; const sh = clamp(0.8 + ((hl - hr) + (hu - hd)) * 0.012, 0.45, 1.35); const o = (j * N + i) * 4; if (hh < 0) { const dp = clamp(-hh / 30, 0, 1); img.data[o] = 28 - dp * 16; img.data[o + 1] = 76 - dp * 30; img.data[o + 2] = 120 - dp * 36; } else { const e = 0.8 + clamp(hh / 400, 0, 0.5); img.data[o] = clamp(c[0] * sh * e, 0, 255); img.data[o + 1] = clamp(c[1] * sh * e, 0, 255); img.data[o + 2] = clamp(c[2] * sh * e, 0, 255); } img.data[o + 3] = 255; } mapImg = img; };
    step();
  }
  function openMap() {
    G.input.enabled = false; const SZ = 720; const cv = h('canvas', { width: SZ, height: SZ }); const ctx = cv.getContext('2d'); let zoom = 1, cx = 0, cz = 0; let sel = null; const loading = h('div', { class: 'dim' }, 'Karte wird gezeichnet …');
    const px = G.player ? G.player.bike.p.x : 0, pz = G.player ? G.player.bike.p.z : 0; cx = px; cz = pz; zoom = 2;
    const found = G.save.found; const types = { city: ['#ff8fd0', 'Stadt'], hq: ['#ff6a00', 'HQ'], camp: ['#ffd400', 'Camp'], track: ['#44aaff', 'Strecke'], train: ['#3ddc84', 'Akademie'], editor: ['#cc66ff', 'Editor'], event: ['#ffffff', 'Event'], view: ['#88ccff', 'Aussicht'] };
    const filters = { trails: true, pois: true, hidden: true, events: true }; const info = h('div', { class: 'card', style: { minHeight: '70px' } }, 'Tippe auf einen Ort.');
    const toScr = (x, z) => [SZ / 2 + (x - cx) * (SZ / 8192) * zoom, SZ / 2 + (z - cz) * (SZ / 8192) * zoom]; const toWorld = (sx, sy) => [cx + (sx - SZ / 2) / ((SZ / 8192) * zoom), cz + (sy - SZ / 2) / ((SZ / 8192) * zoom)];
    const bg = document.createElement('canvas'); bg.width = bg.height = 512; let bgReady = false;
    const draw = () => {
      ctx.fillStyle = '#0b1420'; ctx.fillRect(0, 0, SZ, SZ); if (bgReady) { const s = (SZ / 8192) * zoom * 8192 / 512; ctx.imageSmoothingEnabled = true; const [ox, oy] = toScr(-4096, -4096); ctx.drawImage(bg, ox, oy, 512 * s, 512 * s); }
      if (filters.trails) { ctx.strokeStyle = 'rgba(255,230,160,0.55)'; ctx.lineWidth = Math.max(0.6, zoom * 0.5); for (const t of W.trails) { if (t.secret) continue; ctx.beginPath(); for (let i = 0; i < t.n; i += 3) { const [x, y] = toScr(t.x[i], t.z[i]); if (x < -50 || y < -50 || x > SZ + 50 || y > SZ + 50) { if (i === 0) ctx.moveTo(x, y); continue; } i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.stroke(); } }
      ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1.4, zoom * 0.9); for (const c of W.circuits) { ctx.beginPath(); for (let i = 0; i < c.n; i += 6) { const [x, y] = toScr(c.x[i], c.z[i]); i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.closePath(); ctx.stroke(); }
      for (const r of REGIONS) { const [x, y] = toScr(r.cx, r.cz); ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.font = `700 ${Math.round(11 + zoom * 2)}px system-ui`; ctx.textAlign = 'center'; ctx.shadowColor = '#000'; ctx.shadowBlur = 4; ctx.fillText(r.name.toUpperCase(), x, y); ctx.shadowBlur = 0; }
      if (filters.pois) for (const p of W.pois) { const t = types[p.type]; if (!t) continue; if (p.type === 'event' && !filters.events) continue; const [x, y] = toScr(p.x, p.z); if (x < 0 || y < 0 || x > SZ || y > SZ) continue; ctx.fillStyle = t[0]; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, p.type === 'hq' ? 8 : 5, 0, TAU); ctx.fill(); ctx.stroke(); }
      if (filters.hidden) for (const hd of W.hidden) if (found.hidden.includes(hd.id)) { const [x, y] = toScr(hd.x, hd.z); ctx.fillStyle = '#f0f'; ctx.beginPath(); ctx.moveTo(x, y - 5); ctx.lineTo(x + 4, y + 4); ctx.lineTo(x - 4, y + 4); ctx.fill(); }
      if (G.player) { const [x, y] = toScr(G.player.bike.p.x, G.player.bike.p.z); ctx.save(); ctx.translate(x, y); ctx.rotate(-G.player.bike.yaw + Math.PI); ctx.fillStyle = '#ff2a2a'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); }
      if (sel) { const [x, y] = toScr(sel.x, sel.z); ctx.strokeStyle = '#ff0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 11, 0, TAU); ctx.stroke(); }
    };
    const setSel = (p) => { sel = p; info.innerHTML = ''; if (!p) { info.textContent = 'Tippe auf einen Ort.'; return; } const disc = p.type === 'hq' || p.type === 'camp' || found.pois.includes(p.id); const can = (p.type === 'hq' || p.type === 'camp') && (p.type === 'hq' || found.pois.includes(p.id) || true); info.append(h('b', null, p.name), h('div', { class: 'dim' }, `${REGIONS[p.reg ?? 0]?.name || ''} · ${types[p.type]?.[1] || p.type}`), can ? h('button', { class: 'btn small', style: { marginTop: '6px' }, onclick: () => { G.ui.close(); G.input.enabled = true; G.teleport(p.x, p.z + 10); G.toast('Schnellreise: ' + p.name); } }, '⚡ Schnellreise') : null, p.type === 'track' ? h('div', { class: 'dim' }, `Länge ${(p.len / 1000).toFixed(2)} km · ${p.style}`) : null); draw(); };
    const pick = (ev) => { const r = cv.getBoundingClientRect(); const sx = (ev.clientX - r.left) * (SZ / r.width), sy = (ev.clientY - r.top) * (SZ / r.height); let best = null, bd = 18 * 18; for (const p of W.pois) { const [x, y] = toScr(p.x, p.z); const d = (x - sx) ** 2 + (y - sy) ** 2; if (d < bd) { bd = d; best = p; } } setSel(best); };
    let drag = null, moved = false; cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, cx, cz }; moved = false; cv.setPointerCapture(e.pointerId); }); cv.addEventListener('pointermove', (e) => { if (!drag) return; const r = cv.getBoundingClientRect(); const k = SZ / r.width; const dx = (e.clientX - drag.x) * k, dy = (e.clientY - drag.y) * k; if (Math.abs(dx) + Math.abs(dy) > 4) moved = true; cx = drag.cx - dx / ((SZ / 8192) * zoom); cz = drag.cz - dy / ((SZ / 8192) * zoom); draw(); }); cv.addEventListener('pointerup', (e) => { if (!moved) pick(e); drag = null; });
    cv.addEventListener('wheel', (e) => { e.preventDefault(); zoom = clamp(zoom * (e.deltaY < 0 ? 1.2 : 1 / 1.2), 0.8, 12); draw(); }, { passive: false });
    const chk = (k, l) => h('label', { style: { marginRight: '10px', fontSize: '13px' } }, h('input', { type: 'checkbox', checked: true, onchange: (e) => { filters[k] = e.target.checked; draw(); } }), ' ' + l);
    const body = h('div', { class: 'grid', style: { gridTemplateColumns: 'minmax(0,720px) 260px', gap: '14px' } }, h('div', { class: 'mapfull' }, cv, loading), h('div', null, info, h('div', { style: { margin: '10px 0' } }, chk('trails', 'Trails'), chk('pois', 'Orte'), chk('hidden', 'Entdeckt'), chk('events', 'Events')),
      h('div', { class: 'dim', style: { fontSize: '12px' } }, `Entdeckt: ${found.hidden.length}/${W.hidden.length} versteckte Sprünge · ${found.regions.length}/10 Regionen · ${W.trails.length} Trails`), h('div', { class: 'row', style: { marginTop: '8px' } }, h('button', { class: 'btn small ghost', onclick: () => { zoom = clamp(zoom * 1.4, 0.8, 12); draw(); } }, '＋'), h('button', { class: 'btn small ghost', onclick: () => { zoom = clamp(zoom / 1.4, 0.8, 12); draw(); } }, '－'), h('button', { class: 'btn small ghost', onclick: () => { if (G.player) { cx = G.player.bike.p.x; cz = G.player.bike.p.z; draw(); } } }, '◎ Ich'))));
    const el = G.ui.panel('Weltkarte', body, { cls: 'wide', onBack: () => { G.ui.close(); G.input.enabled = true; } }); G.ui.open(el, { hideHud: false }); G.ui.layer.style.pointerEvents = 'auto';
    const finish = () => { bg.getContext('2d').putImageData(mapImg, 0, 0); bgReady = true; loading.remove(); draw(); };
    if (mapImg) finish(); else { buildMapImage((p) => { loading.textContent = `Karte wird gezeichnet … ${Math.round(p * 100)} %`; }); const iv = setInterval(() => { if (mapImg) { clearInterval(iv); finish(); } }, 100); }
    draw();
  }
}
