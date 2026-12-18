// Katalog aller Fähigkeitstypen (Angriffe, Supers, Gadgets, Star Powers, Passive).
// Die einzelnen Brawler kombinieren diese Bausteine (siehe brawlers.js).

export const ROLES = {
  tank: { label: 'Tank', hp: 1.6, spd: 0.9, dmg: 0.78, range: 0.9, icon: '🛡️' },
  fighter: { label: 'Nahkämpfer', hp: 1.25, spd: 1.0, dmg: 0.95, range: 0.92, icon: '⚔️' },
  assassin: { label: 'Assassine', hp: 0.78, spd: 1.16, dmg: 1.12, range: 0.9, icon: '🗡️' },
  sniper: { label: 'Scharfschütze', hp: 0.72, spd: 0.98, dmg: 1.15, range: 1.2, icon: '🎯' },
  thrower: { label: 'Werfer', hp: 0.85, spd: 0.97, dmg: 1.05, range: 1.1, icon: '💣' },
  support: { label: 'Unterstützer', hp: 0.95, spd: 1.0, dmg: 0.85, range: 1.0, icon: '💚' },
  controller: { label: 'Kontrolleur', hp: 0.95, spd: 1.0, dmg: 0.95, range: 1.0, icon: '🌀' },
  trapper: { label: 'Fallensteller', hp: 0.9, spd: 1.0, dmg: 0.95, range: 1.0, icon: '🪤' },
  gunner: { label: 'Schütze', hp: 1.0, spd: 1.0, dmg: 1.0, range: 1.05, icon: '🔫' },
  mage: { label: 'Magier', hp: 0.82, spd: 1.0, dmg: 1.12, range: 1.05, icon: '🔮' },
};

// Basiswerte Stufe 1 (vor Rollen-/Balance-Faktor)
export const BASE_HP = 5200;
export const BASE_SPEED = 4.0;

export const ATTACKS = {
  B: { kind: 'bullet', label: 'Geschoss', dmg: 1000, range: 9, speed: 18, r: 0.28, reload: 1.3, desc: 'Ein schnelles Geschoss in Zielrichtung.' },
  S: { kind: 'spread', label: 'Streuschuss', dmg: 330, n: 5, spread: 0.55, range: 5.6, speed: 17, r: 0.22, reload: 1.5, desc: 'Mehrere Kugeln im Fächer – im Nahbereich verheerend.' },
  U: { kind: 'burst', label: 'Salve', dmg: 400, n: 3, gap: 0.11, range: 8.5, speed: 19, r: 0.24, reload: 1.5, desc: 'Drei Schüsse hintereinander.' },
  L: { kind: 'lob', label: 'Wurfgeschoss', dmg: 1100, splash: 1.5, range: 9.5, speed: 10, reload: 1.7, desc: 'Fliegt über Wände und explodiert am Zielpunkt.' },
  Z: { kind: 'beam', label: 'Laserstrahl', dmg: 700, range: 8.5, width: 0.55, reload: 1.15, desc: 'Ein augenblicklicher Strahl, der alle Gegner in der Linie trifft.' },
  M: { kind: 'melee', label: 'Nahkampfschlag', dmg: 1450, range: 2.3, arc: 2.1, reload: 1.0, desc: 'Ein Schlag im Bogen – trifft mehrere Gegner.' },
  R: { kind: 'boomerang', label: 'Bumerang', dmg: 800, range: 7.5, speed: 14, r: 0.36, reload: 1.3, desc: 'Fliegt hinaus und kommt zurück – trifft zweimal.' },
  H: { kind: 'homing', label: 'Lenkgeschoss', dmg: 800, range: 9.5, speed: 12, r: 0.3, reload: 1.4, turn: 2.6, desc: 'Steuert selbstständig auf Gegner zu.' },
  C: { kind: 'ricochet', label: 'Querschläger', dmg: 900, range: 11, speed: 16, r: 0.28, bounces: 2, reload: 1.3, desc: 'Prallt zweimal von Wänden ab.' },
  F: { kind: 'flame', label: 'Flammenstrahl', dmg: 260, n: 4, range: 4.8, speed: 11, r: 0.5, reload: 0.95, burn: { dps: 220, t: 2 }, desc: 'Kurze, durchdringende Flammen, die Gegner anzünden.' },
  O: { kind: 'orb', label: 'Zauberkugel', dmg: 720, range: 8.5, speed: 9, r: 0.42, reload: 1.4, desc: 'Langsame Magiekugel mit Spezialeffekt.' },
};
export const ORB_EFFECTS = ['slow', 'burn', 'poison', 'stun'];

export const SUPERS = {
  da: { kind: 'dash', label: 'Sturmangriff', aim: 'dir', range: 6.5, mul: 1.3, speed: 20, desc: 'Stürmt nach vorn, schadet Gegnern und zerbricht Hindernisse.' },
  ju: { kind: 'jump', label: 'Riesensprung', aim: 'pos', range: 7, mul: 1.6, radius: 2.0, stun: 0.8, desc: 'Springt über Wände und betäubt Gegner bei der Landung.' },
  te: { kind: 'teleport', label: 'Teleport', aim: 'pos', range: 7.5, mul: 0.8, radius: 1.8, desc: 'Verschwindet und taucht am Zielpunkt wieder auf.' },
  he: { kind: 'healzone', label: 'Heilfeld', aim: 'pos', range: 6, radius: 2.4, dur: 4.5, heal: 0.1, desc: 'Ein Feld, das Verbündete über Zeit heilt.' },
  sh: { kind: 'shield', label: 'Schutzschild', aim: 'none', radius: 3.2, amount: 0.38, dur: 4.5, desc: 'Schild für dich und nahe Verbündete.' },
  tu: { kind: 'turret', label: 'Geschützturm', aim: 'pos', range: 6, dur: 11, mul: 0.5, desc: 'Stellt einen automatischen Turm auf.' },
  mi: { kind: 'mines', label: 'Minenfeld', aim: 'pos', range: 6, n: 5, mul: 1.4, radius: 1.5, desc: 'Verteilt Minen, die bei Berührung explodieren.' },
  bo: { kind: 'bomb', label: 'Megabombe', aim: 'pos', range: 9.5, mul: 2.3, radius: 3.0, desc: 'Gewaltige Explosion am Zielort.' },
  vo: { kind: 'volley', label: 'Salvenhagel', aim: 'dir', n: 13, mul: 0.62, desc: 'Ein Fächer aus vielen Geschossen.' },
  st: { kind: 'stunblast', label: 'Schockwelle', aim: 'none', radius: 3.4, mul: 1.0, stun: 1.6, desc: 'Betäubt und verletzt alle Gegner im Umkreis.' },
  ha: { kind: 'haste', label: 'Turbo-Ruf', aim: 'none', radius: 5, dur: 5, mul: 1.4, desc: 'Verbündete werden schneller und laden schneller nach.' },
  vx: { kind: 'vortex', label: 'Sog', aim: 'pos', range: 7, radius: 3.0, dur: 3.5, pull: 5, mul: 0.8, desc: 'Zieht Gegner ins Zentrum und schadet ihnen.' },
  mb: { kind: 'megabeam', label: 'Mega-Strahl', aim: 'dir', range: 12, width: 1.3, mul: 2.8, desc: 'Ein riesiger durchdringender Strahl.' },
  ra: { kind: 'rage', label: 'Raserei', aim: 'none', dur: 6, dmg: 1.4, spd: 1.2, heal: 0.2, desc: 'Mehr Schaden, mehr Tempo und etwas Heilung.' },
  iv: { kind: 'invis', label: 'Tarnung', aim: 'none', dur: 4.5, spd: 1.12, desc: 'Wird unsichtbar und schneller.' },
  su: { kind: 'summon', label: 'Helferlein', aim: 'pos', range: 5, n: 2, dur: 12, mul: 0.5, desc: 'Ruft zwei kämpfende Begleiter.' },
  fr: { kind: 'freeze', label: 'Frostnova', aim: 'pos', range: 7, radius: 3.2, dur: 3, slow: 0.6, stun: 0.6, mul: 0.6, desc: 'Friert Gegner ein und bremst sie stark.' },
  dc: { kind: 'decoy', label: 'Doppelgänger', aim: 'pos', range: 6, dur: 6, mul: 1.8, desc: 'Ein Lockvogel, der am Ende explodiert.' },
  ba: { kind: 'barrage', label: 'Bombardement', aim: 'pos', range: 9, radius: 3.6, n: 9, mul: 0.9, dur: 2.2, desc: 'Ein Raketenregen auf ein Gebiet.' },
  ch: { kind: 'chain', label: 'Kettenblitz', aim: 'none', radius: 6.5, n: 4, mul: 1.5, desc: 'Springt von Gegner zu Gegner.' },
  pu: { kind: 'pull', label: 'Fanghaken', aim: 'dir', range: 9, mul: 1.0, desc: 'Zieht den ersten getroffenen Gegner zu dir.' },
  rf: { kind: 'reflect', label: 'Spiegelschild', aim: 'none', dur: 2.5, radius: 2.0, desc: 'Wirft gegnerische Geschosse zurück.' },
  tw: { kind: 'timewarp', label: 'Zeitsprung', aim: 'none', radius: 4.2, slow: 0.55, dur: 2.2, desc: 'Springt zu Ort und Leben von vor 3 Sekunden zurück; Gegner werden gebremst.' },
  sm: { kind: 'smoke', label: 'Nebelbombe', aim: 'pos', range: 6, radius: 3.0, dur: 5.5, desc: 'Verbündete im Nebel sind unsichtbar.' },
};

export const GADGETS = {
  heal: { label: 'Heilung', names: ['Notfall-Kit', 'Erste Hilfe', 'Kräutertrunk', 'Reparaturset', 'Segensfunke'], amount: 0.3, desc: 'Heilt sofort 30 % deiner Leben.' },
  shield: { label: 'Schild', names: ['Schutzblase', 'Panzerhaut', 'Notschirm', 'Wallzauber', 'Eisenmantel'], amount: 0.3, dur: 3, desc: 'Gibt dir kurz ein Schild.' },
  speed: { label: 'Tempo', names: ['Turbostiefel', 'Düsenschub', 'Windlauf', 'Energiedrink', 'Flügelschuhe'], dur: 4, m: 1.35, desc: 'Du rennst 4 s schneller.' },
  blink: { label: 'Sprung', names: ['Blitzschritt', 'Kurzsprung', 'Phasenwechsel', 'Federsprung', 'Riss im Raum'], dist: 4.5, desc: 'Springt ein Stück in Laufrichtung.' },
  pulse: { label: 'Druckwelle', names: ['Schubser', 'Schockring', 'Windstoß', 'Donnerklatsch', 'Stoßwelle'], radius: 3, mul: 0.5, slow: 0.4, desc: 'Stößt Gegner zurück und bremst sie.' },
  mine: { label: 'Mine', names: ['Stolperdraht', 'Knallfrosch', 'Pilzmine', 'Fallgrube', 'Zeitzünder'], mul: 1.2, desc: 'Legt eine Mine unter dich.' },
  decoy: { label: 'Köder', names: ['Strohpuppe', 'Spiegelbild', 'Lockvogel', 'Schattenklon', 'Pappkamerad'], desc: 'Ein Köder lenkt Gegner ab.' },
  reload: { label: 'Nachladen', names: ['Munitionsgürtel', 'Schnelllader', 'Vorratskiste', 'Zauberfüllung', 'Magazinwechsel'], desc: 'Füllt sofort Munition auf.' },
  slowfield: { label: 'Bremsfeld', names: ['Klebpfütze', 'Frostfeld', 'Spinnennetz', 'Zeitblase', 'Schlammwurf'], radius: 3, dur: 4, slow: 0.45, desc: 'Bremst Gegner im Feld.' },
  invis: { label: 'Tarnung', names: ['Tarnumhang', 'Rauchschleier', 'Schleichmodus', 'Nebelhauch', 'Chamäleon'], dur: 2, desc: '2 s unsichtbar.' },
  rage: { label: 'Wut', names: ['Kampfschrei', 'Adrenalinstoß', 'Wutanfall', 'Feuerherz', 'Berserker'], dur: 4, m: 1.3, desc: '4 s lang 30 % mehr Schaden.' },
  dash: { label: 'Ausfallschritt', names: ['Hechtsprung', 'Rempler', 'Sturmlauf', 'Gleitflug', 'Schlitterfahrt'], dist: 4, desc: 'Ein kurzer, schneller Sprint.' },
  charge: { label: 'Aufladung', names: ['Superladung', 'Energiekern', 'Sternenstaub', 'Kraftquelle', 'Mana-Trank'], amount: 0.35, desc: 'Lädt den Super um 35 % auf.' },
  regenpad: { label: 'Heilfeld', names: ['Kräutergarten', 'Lagerfeuer', 'Wellnessmatte', 'Nanowolke', 'Quelle des Lebens'], radius: 2.5, dur: 4, heal: 0.08, desc: 'Ein kleines Heilfeld für Verbündete.' },
};
export const GADGET_KINDS = Object.keys(GADGETS);

// Star Powers: Bausteine, die den Modifikatoren des Brawlers hinzugefügt werden
export const STARS = {
  lifesteal: { label: 'Lebensraub', names: ['Vampirbiss', 'Saugkraft', 'Blutdurst'], desc: 'Heilt 12 % des zugefügten Schadens.', mods: { lifesteal: 0.12 } },
  swift: { label: 'Flinke Füße', names: ['Rückenwind', 'Leichtfuß', 'Sprinter'], desc: '+10 % Lauftempo.', mods: { spd: 1.1 } },
  quickload: { label: 'Schnelllader', names: ['Fixfinger', 'Nachschub', 'Dauerfeuer'], desc: '12 % schnelleres Nachladen.', mods: { reload: 0.88 } },
  longshot: { label: 'Weitblick', names: ['Adlerauge', 'Fernsicht', 'Lange Leine'], desc: '+10 % Reichweite.', mods: { range: 1.1 } },
  heavy: { label: 'Schwergewicht', names: ['Wuchtschlag', 'Hammerhärte', 'Durchschlag'], desc: '+10 % Schaden.', mods: { dmg: 1.1 } },
  tough: { label: 'Zähigkeit', names: ['Dickes Fell', 'Eisenwille', 'Lebenskraft'], desc: '+12 % Leben.', mods: { hp: 1.12 } },
  superflow: { label: 'Superfluss', names: ['Energiestrom', 'Kraftfluss', 'Ladeschub'], desc: 'Der Super lädt 25 % schneller.', mods: { superGain: 1.25 } },
  burn: { label: 'Brandsatz', names: ['Funkenflug', 'Glutspur', 'Brandzauber'], desc: 'Treffer zünden Gegner an.', mods: { burn: 200 } },
  chill: { label: 'Kälteschock', names: ['Frostbiss', 'Eishauch', 'Klebriger Schlamm'], desc: 'Treffer bremsen Gegner um 25 %.', mods: { slow: 0.25 } },
  pierce: { label: 'Durchschlag', names: ['Spitzenmunition', 'Sturmkeil', 'Bohrer'], desc: 'Geschosse durchdringen einen Gegner mehr.', mods: { pierce: 1 } },
  thorns: { label: 'Dornenpanzer', names: ['Stachelhaut', 'Rückstoß', 'Giftdornen'], desc: 'Gegner im Nahbereich erleiden 15 % des erhaltenen Schadens.', mods: { thorns: 0.15 } },
  killheal: { label: 'Siegesrausch', names: ['Beutegier', 'Triumph', 'Trophäenjäger'], desc: 'Heilt 25 % Leben bei jedem Abschuss.', mods: { killHeal: 0.25 } },
  killammo: { label: 'Munitionsbeute', names: ['Plünderer', 'Sammelwut', 'Nachlese'], desc: 'Abschüsse füllen die Munition auf.', mods: { killAmmo: 3 } },
  lowhp: { label: 'Letzte Reserve', names: ['Überlebenswille', 'Zähnefletschen', 'Verzweiflung'], desc: '+25 % Schaden unter 40 % Leben.', mods: { lowHpDmg: 0.25 } },
  bush: { label: 'Buschgeist', names: ['Waldläufer', 'Gras-Ninja', 'Heckenschütze'], desc: 'In Büschen: +20 % Tempo und +10 % Schaden.', mods: { bushSpd: 0.2, bushDmg: 0.1 } },
  shieldsuper: { label: 'Superschild', names: ['Energiehülle', 'Schutzaura', 'Wehrkreis'], desc: 'Der Super gewährt ein Schild (20 % Leben).', mods: { shieldOnSuper: 0.2 } },
  healsuper: { label: 'Superheilung', names: ['Neuer Mut', 'Auftanken', 'Lebensquell'], desc: 'Der Super heilt dich um 20 %.', mods: { healOnSuper: 0.2 } },
  regen: { label: 'Regeneration', names: ['Selbstheilung', 'Zellerneuerung', 'Naturkraft'], desc: 'Regeneriert 4 % Leben pro Sekunde nach 3 s ohne Schaden.', mods: { regen: 0.04 } },
  crit: { label: 'Volltreffer', names: ['Glückstreffer', 'Scharfblick', 'Zielgenauigkeit'], desc: '15 % Chance auf 60 % Mehrschaden.', mods: { crit: 0.15 } },
  gadgetx: { label: 'Werkzeugkasten', names: ['Zusatzladung', 'Tüftlerglück', 'Vorratskammer'], desc: '+1 Gadget-Ladung.', mods: { gadgetUses: 1 } },
  hypergain: { label: 'Hyperfluss', names: ['Überladung', 'Kernschmelze', 'Resonanz'], desc: 'Hypercharge lädt 30 % schneller.', mods: { hyperGain: 1.3 } },
  lonely: { label: 'Einzelkämpfer', names: ['Einsamer Wolf', 'Solist', 'Alleingang'], desc: '+15 % Schaden, wenn kein Verbündeter in der Nähe ist.', mods: { lonely: 0.15 } },
  execute: { label: 'Gnadenstoß', names: ['Henkersglück', 'Nachsetzen', 'Raubtierinstinkt'], desc: '+20 % Schaden gegen Gegner unter 35 % Leben.', mods: { execute: 0.2 } },
  dodge: { label: 'Ausweichen', names: ['Katzenreflex', 'Tänzer', 'Schattenschritt'], desc: 'Weicht jedem 8. Treffer aus.', mods: { dodge: 0.125 } },
};
export const STAR_KINDS = Object.keys(STARS);

export const PASSIVES = [
  { id: 'regen', label: 'Zäher Überlebenskünstler', desc: 'Regeneriert 3 % Leben/s, wenn 4 s lang kein Schaden entstand.', mods: { regen: 0.03, regenDelay: 4 } },
  { id: 'bush', label: 'Buschmeister', desc: 'In Büschen +15 % Tempo und schnelleres Nachladen.', mods: { bushSpd: 0.15, bushReload: 0.85 } },
  { id: 'iron', label: 'Eisenhaut', desc: 'Erleidet 8 % weniger Schaden.', mods: { dr: 0.92 } },
  { id: 'scav', label: 'Aasfresser', desc: 'Abschüsse laden 1 Munition auf.', mods: { killAmmo: 1 } },
  { id: 'adren', label: 'Adrenalin', desc: '+15 % Tempo unter 40 % Leben.', mods: { lowHpSpd: 0.15 } },
  { id: 'reach', label: 'Lange Arme', desc: '+8 % Reichweite.', mods: { range: 1.08 } },
  { id: 'lucky', label: 'Glückskind', desc: '10 % Volltreffer-Chance.', mods: { crit: 0.1 } },
  { id: 'vamp', label: 'Blutsauger', desc: 'Heilt 8 % des Schadens, wenn unter 50 % Leben.', mods: { lowLifesteal: 0.08 } },
  { id: 'static', label: 'Statische Ladung', desc: 'Super lädt 10 % schneller.', mods: { superGain: 1.1 } },
  { id: 'stead', label: 'Standhaft', desc: 'Kaum Rückstoß, 5 % weniger Schaden.', mods: { kbRes: 0.7, dr: 0.95 } },
  { id: 'sprint', label: 'Sprinter', desc: '+8 % Tempo.', mods: { spd: 1.08 } },
  { id: 'ghost', label: 'Schemen', desc: 'Entdeckung in Büschen nur noch aus 1,6 Feldern.', mods: { stealth: 0.4 } },
  { id: 'coll', label: 'Sammler', desc: '+25 % Leben aus Heilitems, schnellere Gem-Aufnahme.', mods: { collector: 1.25 } },
];

export const HYPER_SYMBOLS = ['⚡', '🔥', '❄️', '☀️', '🌙', '⭐', '💎', '🌪️', '☠️', '🌸', '🌊', '🍀', '🔮', '⚙️', '🦅', '🐉', '👁️', '🎵', '🧬', '🪐', '🗡️', '🛡️', '💥', '🌈', '🕸️'];
export const HYPER_COLORS = ['#ff4d6d', '#ffb703', '#4cc9f0', '#80ed99', '#c77dff', '#ff7b00', '#00f5d4', '#f15bb5'];
