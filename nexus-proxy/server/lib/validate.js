// Eingabevalidierung mit zod. Fehlermeldungen sind Codes, die der Client übersetzt.
import { z } from 'zod';
import { AppError } from './errors.js';

export { z };

/** Validiert und gibt die bereinigten Daten zurück oder wirft einen 400-Fehler. */
export function parse(schema, data) {
  const result = schema.safeParse(data ?? {});
  if (result.success) return result.data;
  const fields = {};
  for (const issue of result.error.issues) {
    const key = issue.path.join('.') || '_';
    if (!fields[key]) fields[key] = typeof issue.message === 'string' && /^[a-z_]+$/.test(issue.message) ? issue.message : 'invalid';
  }
  throw new AppError(400, 'VALIDATION', 'Ungültige Eingabe.', { fields });
}

const noControl = (s) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(s);

/** Bereinigter Text: getrimmt, ohne Steuerzeichen, Längenlimits mit Fehlercodes. */
export const text = (min, max) => z.string('invalid').trim().min(min, min <= 1 ? 'required' : 'too_short').max(max, 'too_long').refine(noControl, 'invalid');
export const optionalText = (max) => z.string('invalid').trim().max(max, 'too_long').refine(noControl, 'invalid');

export const username = z.string('invalid').trim().min(3, 'too_short').max(24, 'too_long').regex(/^[A-Za-z0-9][A-Za-z0-9_.-]*$/, 'invalid');
export const password = z.string('invalid').min(10, 'too_short').max(128, 'too_long');

/** Web-Adresse (http/https) für Favoriten, Verlauf etc. */
export const webUrl = z.string('invalid').trim().max(2048, 'too_long').refine((v) => {
  try {
    const u = new URL(v);
    return (u.protocol === 'http:' || u.protocol === 'https:') && !u.username && !u.password;
  } catch {
    return false;
  }
}, 'invalid_url');

export const id = z.coerce.number('invalid').int('invalid').positive('invalid');
export const hexColor = z.string('invalid').regex(/^#[0-9a-fA-F]{6}$/, 'invalid');
