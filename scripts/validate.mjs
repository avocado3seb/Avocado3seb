// Datenvalidierung: prüft Vollständigkeit und Konsistenz der Spieldaten
import { BRAWLERS } from '../brawl/src/data/brawlers.js';
import { ARENAS, EVENT_ARENAS, THEMES } from '../brawl/src/data/world.js';
import { MODES } from '../brawl/src/data/modes.js';
import { BOSSES } from '../brawl/src/data/bosses.js';
import { buildArena } from '../brawl/src/sim/arena.js';
import { ARENA_BY_ID } from '../brawl/src/data/world.js';

let bad = 0;
const check = (ok, msg) => { if (!ok) { bad++; console.log('FEHLER:', msg); } };
check(BRAWLERS.length === 100, `100 Brawler erwartet, ${BRAWLERS.length} gefunden`);
for (let r = 0; r < 5; r++) check(BRAWLERS.filter((b) => b.rarity === r).length === 20, `Seltenheit ${r}: 20 erwartet`);
const pairs = new Set(BRAWLERS.map((b) => b.atk.code + b.sup.code));
check(pairs.size === 100, 'Angriff/Super-Kombinationen nicht eindeutig');
check(new Set(BRAWLERS.map((b) => b.name)).size === 100, 'Brawler-Namen nicht eindeutig');
for (const b of BRAWLERS) {
  check(b.gadgets.length === 2 && b.stars.length === 2, `${b.name}: 2 Gadgets und 2 Star Powers`);
  check(b.hp > 1000 && b.atk.dmg > 100 && b.speed > 1, `${b.name}: unplausible Werte`);
  check(!!b.story && !!b.cry && !!b.passive && !!b.hyper, `${b.name}: Texte fehlen`);
}
check(ARENAS.length >= 200, `Mindestens 200 Arenen, ${ARENAS.length} gefunden`);
check(THEMES.length >= 20, 'Mindestens 20 Welten');
check(MODES.length >= 30, `Mindestens 30 Modi, ${MODES.length}`);
check(Object.keys(BOSSES).length === 10, '10 Bosse');
// Jede Arena muss erzeugbar und zusammenhängend sein
let n = 0;
for (const a of [...ARENAS, ...EVENT_ARENAS]) {
  try {
    const ar = buildArena({ ...a, kind: 'team' });
    check(ar.w > 10 && ar.spawnTeam[0].length > 0 && ar.spawnTeam[1].length > 0, `${a.id}: Startpunkte fehlen`);
    n++;
  } catch (e) { check(false, `${a.id}: ${e.message}`); }
}
console.log(`${BRAWLERS.length} Brawler, ${n} Arenen, ${MODES.length} Modi, ${THEMES.length} Welten geprüft – ${bad ? bad + ' Fehler' : 'alles in Ordnung'}`);
process.exit(bad ? 1 : 0);
