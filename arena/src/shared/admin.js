// Admin-Rechte: Ein geheimer Schlüssel (Server-Umgebungsvariable ADMIN_KEY) schaltet Moderationsrechte frei.
// Der Name „Avocado3seb“ ist reserviert – ohne gültigen Schlüssel wird er ersetzt.
export const ADMIN_NAME = 'Avocado3seb';
export const isReservedName = (n) => String(n || '').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase() === ADMIN_NAME.toLowerCase();

/** Vergleich ohne frühen Abbruch (gleiche Laufzeit unabhängig vom Treffer) */
export function safeEqual(a, b) {
  a = String(a); b = String(b); let d = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}
/** secret leer/undefined → Admin ist deaktiviert */
export function makeAdminCheck(secret) {
  const s = String(secret || ''); if (s.length < 12) return null;
  return (key) => typeof key === 'string' && key.length <= 200 && safeEqual(key, s);
}
