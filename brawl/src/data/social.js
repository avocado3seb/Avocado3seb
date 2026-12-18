// Namen für Bots, Freunde, Clans (simulierte Community – es gibt keinen echten Server)
import { RNG, hashStr } from '../util.js';
const A = ['Blitz', 'Schatten', 'Funken', 'Neon', 'Turbo', 'Mega', 'Pixel', 'Frost', 'Glut', 'Wolken', 'Sternen', 'Donner', 'Eisen', 'Zucker', 'Krümel', 'Nebel', 'Mond', 'Lava', 'Samt', 'Rost', 'Kometen', 'Wirbel', 'Zauber', 'Dino', 'Ninja', 'Piraten', 'Robo', 'Geister', 'Kaktus', 'Pudding'];
const B = ['Fuchs', 'Held', 'Jäger', 'König', 'Zwerg', 'Meister', 'Kater', 'Drache', 'Wolf', 'Falke', 'Bär', 'Hase', 'Ritter', 'Pilot', 'Koch', 'Tänzer', 'Magier', 'Rowdy', 'Schreck', 'Profi', 'Kobold', 'Panda', 'Gnom', 'Bandit', 'Wächter'];
export const BOT_NAMES = [];
for (let i = 0; i < A.length; i++) for (let j = 0; j < 4; j++) BOT_NAMES.push(A[i] + B[(i * 7 + j * 5) % B.length] + ((i * 13 + j * 29) % 100 > 70 ? (i * 3 + j) % 99 : ''));
export const botName = (rng) => BOT_NAMES[rng.int(BOT_NAMES.length)];
export const CLAN_NAMES = ['Sternenwächter', 'Die Pixelbande', 'Lavakrieger', 'Frostklingen', 'Donnerfalken', 'Zuckerjäger', 'Nachteulen', 'Kaktus-Clan', 'Robo-Rebellen', 'Dino-Dynastie', 'Geisterjäger', 'Piratenbund', 'Ninja-Netzwerk', 'Wolkenreiter', 'Nebelfüchse', 'Mond-Magier'];
export function fakePlayer(i) {
  const r = new RNG(hashStr('p' + i));
  const trophies = Math.round(Math.pow(r.next(), 1.6) * 90000 + (i < 20 ? 40000 : 0));
  return { id: i, name: BOT_NAMES[(i * 31 + 7) % BOT_NAMES.length], trophies, level: 5 + Math.floor(Math.sqrt(trophies) / 3), brawler: r.int(100), tag: '#' + (hashStr('t' + i) % 0xfffff).toString(36).toUpperCase().padStart(4, '0') };
}
