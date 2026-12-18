// Einstellungen: Steuerung, Fadenkreuz, Grafik, Audio, Spiel, Eingabegeräte, Netzwerk
import { store } from '../client/store.js';
import { defaultSettings, DEFAULT_KEYS, KEY_LABELS } from '../meta/profile.js';
import { audio } from '../client/audio.js';
import { drawXhair } from '../client/hud.js';
import { QUALITY } from '../client/gfx.js';
import { ui, esc, $, $$, tabs } from './core.js';
import { app } from './app.js';

const S = { tab: 'controls', capture: null };
const keyName = (c) => String(c).replace('Key', '').replace('Digit', '').replace('Arrow', '↔').replace('Left', 'L-').replace('Right', 'R-').replace('Space', 'Leertaste').replace('Control', 'Strg').replace('Backquote', '`').replace('Mouse', 'Maus ');
const rng = (k, label, min, max, step, o = {}) => { const S2 = store.settings; const val = o.get ? o.get(S2) : S2[k]; return `<div class="sw"><span>${label}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${val}" data-inp="setRange" data-k="${k}" data-unit="${o.unit || ''}" ${o.path ? `data-path="${o.path}"` : ''} style="width:200px"><b style="min-width:48px;text-align:right" id="v_${k}">${val}${o.unit || ''}</b></div>`; };
const chk = (k, label, o = {}) => { const v = o.path ? store.settings[o.path][k] : store.settings[k]; return `<div class="sw"><span>${label}${o.hint ? `<br><span class="dim sm">${o.hint}</span>` : ''}</span><input type="checkbox" data-chg="setChk" data-k="${k}" ${o.path ? `data-path="${o.path}"` : ''} ${v ? 'checked' : ''}></div>`; };
const slct = (k, label, list, o = {}) => { const v = o.path ? store.settings[o.path][k] : store.settings[k]; return `<div class="sw"><span>${label}</span><select data-chg="setSel" data-k="${k}" ${o.path ? `data-path="${o.path}"` : ''} style="width:200px">${list.map(([a, b]) => `<option value="${a}" ${String(a) === String(v) ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select></div>`; };

ui.register('settings', {
  render() {
    const t = S.tab; const s = store.settings; let body = '';
    if (t === 'controls') {
      body = `<div class="grid g2"><div class="card">${rng('sens', 'Empfindlichkeit', 0.1, 4, 0.05)}${rng('adsSens', 'Zielen-Empfindlichkeit', 0.2, 1.5, 0.05)}${chk('invertY', 'Y-Achse invertieren')}${chk('toggleCrouch', 'Ducken umschalten (statt halten)')}${chk('toggleAds', 'Zielen umschalten (statt halten)')}${chk('autoSprint', 'Automatisch sprinten')}</div>
<div class="card"><h3 style="margin-bottom:6px">Tastenbelegung</h3><div class="muted sm" style="margin-bottom:8px">Klicke eine Taste und drücke die neue Taste. Maus: Feuern = links, Zielen = rechts, Wechsel = Mausrad.</div>${Object.keys(DEFAULT_KEYS).map((a) => `<div class="sw"><span>${KEY_LABELS[a]}</span><span class="kbd ${S.capture === a ? 'cap' : ''}" data-act="rebind" data-a="${a}">${S.capture === a ? 'Taste drücken …' : esc(keyName(s.keys[a]))}</span></div>`).join('')}<div style="margin-top:10px"><button class="btn s" data-act="resetKeys">Standard wiederherstellen</button></div></div></div>`;
    } else if (t === 'crosshair') {
      const c = s.crosshair;
      body = `<div class="grid g2"><div class="card">${slct('style', 'Form', [['cross', 'Kreuz'], ['tee', 'T-Form'], ['dot', 'Punkt'], ['circle', 'Kreis'], ['square', 'Quadrat'], ['chevron', 'Winkel']], { path: 'crosshair' })}${rng('size', 'Länge', 2, 30, 1, { path: 'crosshair', get: () => c.size })}${rng('thick', 'Dicke', 1, 8, 1, { path: 'crosshair', get: () => c.thick })}${rng('gap', 'Abstand', 0, 20, 1, { path: 'crosshair', get: () => c.gap })}${rng('opacity', 'Deckkraft', 0.2, 1, 0.05, { path: 'crosshair', get: () => c.opacity })}<div class="sw"><span>Farbe</span><input type="color" value="${c.color}" data-inp="xhairColor" style="width:60px;height:34px;padding:2px"></div>${chk('outline', 'Umrandung', { path: 'crosshair' })}${chk('dot', 'Mittelpunkt', { path: 'crosshair' })}${chk('dynamic', 'Streuung anzeigen (dynamisch)', { path: 'crosshair' })}</div>
<div class="card c"><h3>Vorschau</h3><canvas id="xhprev" width="120" height="120" style="background:linear-gradient(135deg,#556,#334);border-radius:12px;margin-top:10px;width:240px;height:240px"></canvas><div class="row" style="justify-content:center;margin-top:8px"><button class="btn s" data-act="xhSpread">Streuung testen</button></div></div></div>`;
    } else if (t === 'graphics') {
      body = `<div class="card">${slct('quality', 'Grafikqualität', [['auto', 'Automatisch'], ...Object.entries(QUALITY).map(([k, v]) => [k, v.name])])}${rng('renderScale', 'Render-Auflösung', 0.5, 1.5, 0.05, { unit: '×' })}${slct('fpsLimit', 'FPS-Limit', [[0, 'Unbegrenzt'], [30, '30'], [60, '60'], [90, '90'], [120, '120'], [144, '144']])}${rng('fov', 'Sichtfeld (FOV)', 70, 120, 1, { unit: '°' })}${chk('shadows', 'Schatten')}${chk('bloom', 'Leuchteffekt (Bloom)', { hint: 'nur ab Qualität „Hoch“' })}${chk('particles', 'Partikel & Einschlageffekte')}${chk('weather', 'Wettereffekte (Regen, Schnee, Staub)')}${chk('camShake', 'Kamerawackeln')}${chk('viewBob', 'Waffenwippen')}${slct('tod', 'Tageszeit (Karten)', [['default', 'Kartenstandard'], ['day', 'Tag'], ['dusk', 'Dämmerung'], ['night', 'Nacht']])}${chk('showFps', 'FPS anzeigen')}${chk('showPing', 'Ping anzeigen')}<div class="muted sm" style="margin-top:8px">Qualitätsänderungen gelten ab dem nächsten Match. Im Modus „Automatisch“ senkt das Spiel die Qualität bei dauerhaft niedriger Bildrate selbst.</div><div class="row" style="margin-top:10px"><button class="btn" data-act="fullscreen">⛶ Vollbild</button></div></div>`;
    } else if (t === 'audio') {
      body = `<div class="card">${rng('master', 'Gesamt', 0, 1, 0.05, { path: 'vol', get: () => s.vol.master })}${rng('sfx', 'Effekte', 0, 1, 0.05, { path: 'vol', get: () => s.vol.sfx })}${rng('music', 'Musik', 0, 1, 0.05, { path: 'vol', get: () => s.vol.music })}${rng('ui', 'Oberfläche', 0, 1, 0.05, { path: 'vol', get: () => s.vol.ui })}${chk('music', 'Musik abspielen')}${chk('hitSound', 'Treffer-Geräusch')}<div class="row" style="margin-top:10px"><button class="btn" data-act="testSound">🔊 Test</button></div><div class="muted sm" style="margin-top:8px">Alle Klänge werden live erzeugt (kein Download). Raumklang: Schüsse und Schritte anderer Spieler sind links/rechts und nach Entfernung hörbar.</div></div>`;
    } else if (t === 'hud') {
      body = `<div class="card">${rng('hudScale', 'HUD-Größe', 0.7, 1.4, 0.05, { unit: '×' })}${chk('minimap', 'Minimap')}${chk('chat', 'Chat anzeigen')}${chk('damageNumbers', 'Schadenszahlen')}</div>`;
    } else if (t === 'devices') {
      body = `<div class="grid g2"><div class="card"><h3>Controller</h3><div class="muted sm" style="margin-bottom:6px">Wird automatisch erkannt (Taste drücken). Linker Stick: Bewegen · Rechter Stick: Umsehen · RT: Feuern · LT: Zielen · A: Springen · B: Ducken · X: Nachladen · Y: Waffe wechseln · LB/RB: Waffen · L3: Sprinten · R3: Nahkampf · D-Pad oben: Ping, rechts: Emote.</div><div class="alert" id="padstat">Kein Controller erkannt.</div>${rng('sens', 'Stick-Empfindlichkeit', 0.3, 3, 0.05, { path: 'pad', get: () => s.pad.sens })}${rng('dead', 'Totzone', 0, 0.4, 0.01, { path: 'pad', get: () => s.pad.dead })}${chk('invertY', 'Y-Achse invertieren', { path: 'pad' })}</div>
<div class="card"><h3>Touch-Steuerung</h3>${slct('touch', 'Touch-Bedienung', [['auto', 'Automatisch (auf Touch-Geräten)'], ['on', 'Immer an'], ['off', 'Aus']])}<div class="muted sm">Links: virtueller Stick (weit ziehen = sprinten). Rechts: Blickfläche. Tasten: Feuer, Zielen, Springen, Ducken/Rutschen, Nachladen, Waffe wechseln, Punktetafel, Pause.</div></div></div>`;
    } else if (t === 'network') {
      body = `<div class="card"><h3>Server</h3><div class="muted sm" style="margin-bottom:8px">Trage hier eigene Avocado-Arena-Server ein (siehe README zum Starten, z. B. <code>ws://localhost:8787</code> oder <code>wss://dein-server</code>).</div>${s.servers.map((x, i) => `<div class="lobbyp" style="margin-top:6px"><b>${esc(x.name)}</b><span class="dim sm">${esc(x.url)}</span><span class="grow"></span><span class="sm" id="ping${i}"></span><button class="btn s" data-act="testServer" data-i="${i}">Ping</button><button class="btn s d" data-act="delServer" data-i="${i}">✕</button></div>`).join('') || '<div class="empty">Kein Server eingetragen.</div>'}<div class="row" style="margin-top:12px"><input type="text" id="srvname" placeholder="Name" style="max-width:180px" maxlength="24"><input type="text" id="srvurl" placeholder="wss://…" ><button class="btn p" data-act="addServer">Hinzufügen</button></div></div>
<div class="card" style="margin-top:12px"><h3>🛡 Admin</h3><div class="muted sm" style="margin-bottom:8px">Der Name „Avocado3seb“ ist reserviert. Admin-Rechte gibt es nur mit dem geheimen Server-Schlüssel (wird nur an den offiziellen Server und localhost gesendet, nie an andere Server oder P2P-Hosts).</div><div class="row"><input type="password" id="admkey" placeholder="Admin-Schlüssel" value="${esc(s.adminKey || '')}" autocomplete="off"><button class="btn p" data-act="setAdminKey">Speichern</button>${s.adminKey ? '<button class="btn" data-act="admConsole">Server-Konsole</button>' : ''}</div></div>`;
    }
    return `<div class="row"><h2 style="margin:0">Einstellungen</h2><div class="grow"></div><button class="btn s" data-act="resetSettings">Alles zurücksetzen</button></div><div class="sub">Änderungen werden sofort gespeichert.</div>${tabs([['controls', 'Steuerung'], ['crosshair', 'Fadenkreuz'], ['graphics', 'Grafik'], ['audio', 'Audio'], ['hud', 'HUD'], ['devices', 'Controller & Touch'], ['network', 'Netzwerk']], t, 'setTab')}${body}`;
  },
  after(_, root) {
    const cv = $('#xhprev', root); if (cv) this.drawPrev(cv, 0);
    if ($('#padstat', root)) this.padTimer = setInterval(() => { const el = $('#padstat'); if (!el) { clearInterval(this.padTimer); return; } const p = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find((x) => x); el.textContent = p ? `Erkannt: ${p.id}` : 'Kein Controller erkannt (Taste am Controller drücken).'; }, 700);
  },
  drawPrev(cv, spread) { drawXhair(cv.getContext('2d'), store.settings.crosshair, spread, 0); },
});
export const applyHooks = { apply: null };
const changed = () => { store.touch(); store.save(); applyHooks.apply && applyHooks.apply(); const cv = $('#xhprev'); if (cv) drawXhair(cv.getContext('2d'), store.settings.crosshair, 0, 0); };
ui.act('setTab', (el) => { S.tab = el.dataset.id; ui.render(); });
const target = (el) => (el.dataset.path ? store.settings[el.dataset.path] : store.settings);
ui.act('setRange', (el) => { const v = +el.value; target(el)[el.dataset.k] = v; const lab = $('#v_' + el.dataset.k); if (lab) lab.textContent = v + (el.dataset.unit || ''); changed(); });
ui.act('setChk', (el) => { target(el)[el.dataset.k] = el.checked; changed(); });
ui.act('setSel', (el) => { let v = el.value; if (!isNaN(+v) && v !== '') v = +v; target(el)[el.dataset.k] = v; changed(); ui.render(); });
ui.act('xhairColor', (el) => { store.settings.crosshair.color = el.value; changed(); });
ui.act('xhSpread', () => { const cv = $('#xhprev'); let k = 0; const t = setInterval(() => { k += 0.15; if (k > 6.3) { clearInterval(t); k = 0; } drawXhair(cv.getContext('2d'), store.settings.crosshair, Math.abs(Math.sin(k)) * 6, 0); }, 30); });
ui.act('rebind', (el) => {
  const a = el.dataset.a; S.capture = a; ui.render(); app.input.captureKey = (code) => {
    S.capture = null; if (code === 'Escape') { ui.render(); return; } const keys = store.settings.keys; for (const k of Object.keys(keys)) if (keys[k] === code && k !== a) keys[k] = keys[a]; keys[a] = code; app.input.refresh(); changed(); ui.render();
  };
});
ui.act('resetKeys', () => { store.settings.keys = { ...DEFAULT_KEYS }; app.input.refresh(); changed(); ui.render(); });
ui.act('resetSettings', async () => { if (await ui.confirm('Einstellungen zurücksetzen?', 'Alle Einstellungen werden auf den Standard gesetzt (Profile bleiben).', 'Zurücksetzen')) { store.data.settings = defaultSettings(); app.input.refresh(); changed(); ui.render(); } });
ui.act('testSound', () => { audio.resume(); audio.setVolumes(store.settings.vol); audio.shot({ slot: 'primary', cls: 'ar', energy: false }, { p: -0.6, g: 1 }); setTimeout(() => audio.shot({ slot: 'primary', cls: 'sniper', energy: false }, { p: 0.6, g: 1 }), 350); setTimeout(() => audio.kill(), 800); });
ui.act('fullscreen', () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => ui.toast('Vollbild nicht möglich', 'bad')); });
ui.act('addServer', () => { const n = ($('#srvname').value || '').trim() || 'Server'; let u = ($('#srvurl').value || '').trim(); if (!/^wss?:\/\//.test(u)) return ui.toast('Adresse muss mit ws:// oder wss:// beginnen', 'bad'); if (location.protocol === 'https:' && u.startsWith('ws://') && !/localhost|127\.0\.0\.1/.test(u)) ui.toast('Hinweis: https-Seiten können nur wss://-Server erreichen', 'bad'); store.settings.servers.push({ name: n, url: u }); changed(); ui.render(); });
ui.act('delServer', (el) => { store.settings.servers.splice(+el.dataset.i, 1); changed(); ui.render(); });
ui.act('testServer', (el) => {
  const i = +el.dataset.i, u = store.settings.servers[i].url, out = $('#ping' + i); out.textContent = '…'; let done = false; const t0 = performance.now(); let ws; try { ws = new WebSocket(u); } catch { out.textContent = 'ungültig'; return; }
  const fin = (txt) => { if (done) return; done = true; out.textContent = txt; try { ws.close(); } catch { /* */ } }; ws.onopen = () => ws.send(JSON.stringify({ k: 'ping', t: performance.now() })); ws.onmessage = () => fin(`${Math.round(performance.now() - t0)} ms ✔`); ws.onerror = () => fin('nicht erreichbar'); setTimeout(() => fin('Zeitüberschreitung'), 4000);
});
void QUALITY;
