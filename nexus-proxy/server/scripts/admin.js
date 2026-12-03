#!/usr/bin/env node
// Verwaltung per Kommandozeile (läuft direkt auf der Datenbank, z. B. im Docker-Container):
//   npm run admin -- create <benutzername> [passwort]   Admin-Konto anlegen (Passwort wird sonst erzeugt)
//   npm run admin -- create-user <benutzername> [pw]    normales Benutzerkonto anlegen (auch bei geschlossener Registrierung)
//   npm run admin -- promote <benutzername>             Benutzer zum Admin machen
//   npm run admin -- demote <benutzername>              Admin-Rechte entziehen
//   npm run admin -- reset-password <benutzername>      Neues, zufälliges Passwort setzen
//   npm run admin -- list                               Benutzer auflisten
import crypto from 'node:crypto';
import path from 'node:path';
import { loadDotEnv, buildConfig } from '../config.js';
import { Db } from '../db/index.js';
import { hashPassword } from '../lib/crypto.js';
import { checkPasswordPolicy } from '../lib/passwords.js';
import { defaultSettings } from '../lib/settings.js';

loadDotEnv();
const config = buildConfig();
const db = new Db(path.join(config.dataDir, 'nexus.sqlite'));
const [cmd, name, pw] = process.argv.slice(2);

const randomPassword = () => crypto.randomBytes(15).toString('base64url');
const fail = (m) => {
  console.error(`Fehler: ${m}`);
  process.exit(1);
};
const need = (n) => (n ? n : fail('Benutzername fehlt.'));

try {
  switch (cmd) {
    case 'create':
    case 'create-user': {
      need(name);
      const role = cmd === 'create' ? 'admin' : 'user';
      if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{2,23}$/.test(name)) fail('Benutzername: 3–24 Zeichen (Buchstaben, Ziffern, _ . -).');
      if (db.get('SELECT 1 AS x FROM users WHERE username = ?', name)) fail('Benutzername existiert bereits (nutze "promote").');
      const password = pw || randomPassword();
      const policy = checkPasswordPolicy(password, name);
      if (password.length < 10 || policy) fail('Passwort zu schwach (mind. 10 Zeichen).');
      db.run("INSERT INTO users (username, display_name, password_hash, role, settings, created_at) VALUES (?,?,?,?,?,?)", name, name, await hashPassword(password), role, JSON.stringify(defaultSettings()), Date.now());
      console.log(`${role === 'admin' ? 'Admin' : 'Benutzer'} "${name}" angelegt.${pw ? '' : `\nPasswort (nur jetzt sichtbar): ${password}`}`);
      break;
    }
    case 'promote':
    case 'demote': {
      need(name);
      const { changes } = db.run('UPDATE users SET role = ? WHERE username = ?', cmd === 'promote' ? 'admin' : 'user', name);
      if (!changes) fail('Benutzer nicht gefunden.');
      console.log(`"${name}" ist jetzt ${cmd === 'promote' ? 'Administrator' : 'normaler Benutzer'}.`);
      break;
    }
    case 'reset-password': {
      need(name);
      const password = pw || randomPassword();
      const { changes } = db.run('UPDATE users SET password_hash = ? WHERE username = ?', await hashPassword(password), name);
      if (!changes) fail('Benutzer nicht gefunden.');
      db.run('DELETE FROM sessions WHERE user_id = (SELECT id FROM users WHERE username = ?)', name);
      console.log(`Passwort für "${name}" gesetzt.${pw ? '' : `\nNeues Passwort (nur jetzt sichtbar): ${password}`}\nAlle Sitzungen wurden beendet.`);
      break;
    }
    case 'list': {
      for (const u of db.all('SELECT username, role, status, created_at FROM users ORDER BY id')) {
        console.log(`${u.username.padEnd(24)} ${u.role.padEnd(6)} ${u.status.padEnd(9)} ${new Date(u.created_at).toISOString()}`);
      }
      break;
    }
    default:
      console.log('Verwendung: npm run admin -- <create|create-user|promote|demote|reset-password|list> [benutzername] [passwort]');
      process.exitCode = cmd ? 1 : 0;
  }
} finally {
  db.close();
}
