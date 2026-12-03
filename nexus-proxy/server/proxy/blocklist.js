// Blockliste für Werbe-, Tracking- und bekannte Malware-Domains.
// Sie greift zusätzlich zur Whitelist (z. B. für Ressourcen, die von freigegebenen Seiten
// nachgeladen werden) und lässt sich durch eine eigene Datei erweitern.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_BLOCKLIST_FILE = path.join(__dirname, '..', 'config', 'blocklist.txt');

export class Blocklist {
  constructor(entries = []) {
    this.set = new Set(entries.map((e) => e.trim().toLowerCase()).filter(Boolean));
  }

  static fromFile(file = DEFAULT_BLOCKLIST_FILE) {
    try {
      const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
      return new Blocklist(lines.map((l) => l.replace(/#.*$/, '').trim()).filter(Boolean));
    } catch {
      return new Blocklist();
    }
  }

  isBlocked(hostname) {
    const labels = String(hostname || '').toLowerCase().replace(/\.$/, '').split('.');
    for (let i = 0; i < labels.length - 1; i++) {
      if (this.set.has(labels.slice(i).join('.'))) return true;
    }
    return false;
  }

  get size() {
    return this.set.size;
  }
}
