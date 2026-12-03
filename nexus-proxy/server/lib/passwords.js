// Einfache Passwort-Richtlinie (ohne Zwangs-Sonderzeichen – Länge zählt).
const COMMON = new Set([
  'password', 'password1', 'password12', 'password123', 'passwort123', '1234567890', '12345678910', 'qwertzuiop', 'qwertyuiop',
  'iloveyou123', 'letmein123', 'welcome123', 'admin12345', 'administrator', 'abcdefghij', 'abc1234567', '0123456789', '1q2w3e4r5t',
  'passwort12', 'changeme123', 'nexusproxy', 'nexusproxy1', 'nexusproxy123', 'monkey1234', 'dragon1234', 'football123', 'sunshine123',
]);

/** @returns {string|null} Fehlercode oder null, wenn akzeptabel */
export function checkPasswordPolicy(password, username = '') {
  const p = password.toLowerCase();
  if (COMMON.has(p)) return 'password_common';
  if (username && username.length >= 3 && p.includes(username.toLowerCase())) return 'password_contains_username';
  if (/^(.)\1+$/.test(password)) return 'password_weak';
  if (new Set(password).size < 5) return 'password_weak';
  return null;
}
