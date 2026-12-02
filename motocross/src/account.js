// Konten: Anmeldung mit Name + Passwort (lokal im Browser, Passwort wird mit Salt gehasht – PBKDF2/SHA-256, nie im Klartext gespeichert)
import { lsGet, lsSet } from './util.js';

const KEY = 'ultramx_accounts_v1', SES = 'ultramx_session_v1';
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
// Fallback ohne WebCrypto (z. B. http außerhalb von localhost): einfache SHA-256-Implementierung + Streckung
function sha256(bytes) {
  const K = new Uint32Array([0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
  const l = bytes.length, n = (((l + 9 + 63) >> 6) << 6); const m = new Uint8Array(n); m.set(bytes); m[l] = 0x80; const dv = new DataView(m.buffer); dv.setUint32(n - 4, (l * 8) >>> 0); dv.setUint32(n - 8, Math.floor((l * 8) / 4294967296));
  let h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]); const w = new Uint32Array(64); const rr = (x, k) => (x >>> k) | (x << (32 - k));
  for (let o = 0; o < n; o += 64) { for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4); for (let i = 16; i < 64; i++) { const s0 = rr(w[i - 15], 7) ^ rr(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = rr(w[i - 2], 17) ^ rr(w[i - 2], 19) ^ (w[i - 2] >>> 10); w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0; }
    let [a, b, c, d, e, f, g, hh] = h; for (let i = 0; i < 64; i++) { const S1 = rr(e, 6) ^ rr(e, 11) ^ rr(e, 25), ch = (e & f) ^ (~e & g), t1 = (hh + S1 + ch + K[i] + w[i]) | 0, S0 = rr(a, 2) ^ rr(a, 13) ^ rr(a, 22), mj = (a & b) ^ (a & c) ^ (b & c), t2 = (S0 + mj) | 0; hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0; }
    h = new Uint32Array([h[0] + a, h[1] + b, h[2] + c, h[3] + d, h[4] + e, h[5] + f, h[6] + g, h[7] + hh]); }
  const out = new Uint8Array(32); const od = new DataView(out.buffer); h.forEach((v, i) => od.setUint32(i * 4, v)); return out;
}
export async function hashPw(pw, saltHex) {
  const salt = new Uint8Array(saltHex.match(/../g).map((x) => parseInt(x, 16)));
  if (globalThis.crypto?.subtle) { const k = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']); return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' }, k, 256)); }
  let d = sha256(new Uint8Array([...salt, ...enc.encode(pw)])); for (let i = 0; i < 4000; i++) d = sha256(new Uint8Array([...d, ...salt])); return 'f' + hex(d);
}
const db = () => lsGet(KEY, null) || { v: 1, users: {} };
const nrm = (n) => n.trim().toLowerCase();
export const NAME_RE = /^[\p{L}\p{N}_\- ]{2,16}$/u;
export const listUsers = () => Object.values(db().users).map((u) => u.name);
export const currentUser = () => { const s = lsGet(SES, null); return s && db().users[nrm(s.name)] ? db().users[nrm(s.name)].name : null; };
export const saveKeyFor = (name) => 'ultramx_save_u_' + nrm(name).replace(/[^\p{L}\p{N}_-]+/gu, '_');
export async function register(name, pw, remember) {
  if (!NAME_RE.test(name.trim())) return { ok: false, err: 'Name: 2–16 Zeichen (Buchstaben, Zahlen, _ - Leerzeichen).' }; if ((pw || '').length < 5) return { ok: false, err: 'Passwort: mindestens 5 Zeichen.' };
  const d = db(); if (d.users[nrm(name)]) return { ok: false, err: 'Dieser Name ist schon vergeben.' };
  const salt = hex(crypto.getRandomValues ? crypto.getRandomValues(new Uint8Array(16)) : Uint8Array.from({ length: 16 }, () => Math.random() * 256)); d.users[nrm(name)] = { name: name.trim(), salt, hash: await hashPw(pw, salt), created: Date.now(), first: Object.keys(d.users).length === 0 }; lsSet(KEY, d); lsSet(SES, { name: name.trim(), remember: !!remember, t: Date.now() }); return { ok: true, name: name.trim(), first: d.users[nrm(name)].first };
}
export async function login(name, pw, remember) {
  const u = db().users[nrm(name)]; if (!u) return { ok: false, err: 'Unbekannter Name – bitte zuerst registrieren.' };
  if ((await hashPw(pw, u.salt)) !== u.hash) return { ok: false, err: 'Falsches Passwort.' }; lsSet(SES, { name: u.name, remember: !!remember, t: Date.now() }); return { ok: true, name: u.name };
}
export function logout() { try { localStorage.removeItem(SES); } catch { } }
export function deleteAccount(name) { const d = db(); delete d.users[nrm(name)]; lsSet(KEY, d); try { localStorage.removeItem(saveKeyFor(name)); } catch { } logout(); }
// Anmelde-Dialog; liefert den Benutzernamen. Auto-Login bei „Angemeldet bleiben“.
export function ensureLogin(h) {
  const cur = currentUser(); const ses = lsGet(SES, null); if (cur && ses?.remember) return Promise.resolve({ name: cur, first: false });
  return new Promise((resolve) => {
    let mode = db().users && Object.keys(db().users).length ? 'login' : 'register';
    const root = h('div', { class: 'loginscreen' }); document.getElementById('loading')?.style.setProperty('display', 'none'); document.body.append(root);
    const render = () => {
      root.innerHTML = ''; const err = h('div', { class: 'lerr' }); const name = h('input', { type: 'text', placeholder: 'Fahrername', maxlength: 16, autocomplete: 'username', value: mode === 'login' ? (cur || '') : '' }); const pw = h('input', { type: 'password', placeholder: 'Passwort', autocomplete: mode === 'login' ? 'current-password' : 'new-password' }); const pw2 = h('input', { type: 'password', placeholder: 'Passwort wiederholen', autocomplete: 'new-password' }); const rem = h('input', { type: 'checkbox', checked: true });
      const go = async () => { err.textContent = ''; if (mode === 'register' && pw.value !== pw2.value) { err.textContent = 'Die Passwörter stimmen nicht überein.'; return; } btn.disabled = true; const r = mode === 'login' ? await login(name.value, pw.value, rem.checked) : await register(name.value, pw.value, rem.checked); btn.disabled = false; if (!r.ok) { err.textContent = r.err; return; } root.remove(); document.getElementById('loading')?.style.removeProperty('display'); resolve({ name: r.name, first: r.first }); };
      const btn = h('button', { class: 'btn big', onclick: go }, mode === 'login' ? '▶ ANMELDEN' : '✔ KONTO ERSTELLEN');
      const users = listUsers();
      root.append(h('div', { class: 'lbox' }, h('div', { class: 'lt2' }, 'ULTRA ', h('b', null, 'MOTOCROSS')), h('div', { class: 'ls2' }, 'S I M U L A T O R'),
        h('div', { class: 'ltabs' }, h('div', { class: 'ltab' + (mode === 'login' ? ' on' : ''), onclick: () => { mode = 'login'; render(); } }, 'Anmelden'), h('div', { class: 'ltab' + (mode === 'register' ? ' on' : ''), onclick: () => { mode = 'register'; render(); } }, 'Registrieren')),
        name, pw, mode === 'register' ? pw2 : null, h('label', { class: 'lrem' }, rem, ' Angemeldet bleiben'), err, btn,
        users.length && mode === 'login' ? h('div', { class: 'lusers' }, 'Konten auf diesem Gerät: ', ...users.map((u) => h('a', { onclick: () => { name.value = u; pw.focus(); } }, u))) : null,
        h('div', { class: 'lnote' }, 'Dein Konto und dein Spielstand liegen verschlüsselt-gehasht lokal in diesem Browser. Der Name erscheint in Online-Lobbys.')));
      [name, pw, pw2].forEach((e) => e.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') go(); })); setTimeout(() => (name.value ? pw : name).focus(), 50);
    };
    render();
  });
}
