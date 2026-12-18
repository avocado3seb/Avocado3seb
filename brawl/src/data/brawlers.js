// 100 Brawler: 5 Seltenheiten × 20. Jeder Brawler bekommt Angriff, Super, 2 Gadgets,
// 2 Star Powers, Passive, Hypercharge, Hintergrundgeschichte, Stimme und Partner (Team-Bonus).
import { RNG, hashStr, hslToHex } from '../util.js';
import { ROLES, ATTACKS, SUPERS, GADGETS, GADGET_KINDS, STARS, STAR_KINDS, PASSIVES, BASE_HP, BASE_SPEED, HYPER_SYMBOLS, HYPER_COLORS, ORB_EFFECTS } from './abilities.js';
import { BALANCE } from './balance.js';

export const RARITY = [
  { id: 0, name: 'Selten', color: '#6bdc6f', price: { coins: 1200, gems: 30 } },
  { id: 1, name: 'Besonders', color: '#4cc3ff', price: { coins: 3000, gems: 80 } },
  { id: 2, name: 'Episch', color: '#b266ff', price: { coins: 6500, gems: 170 } },
  { id: 3, name: 'Mythisch', color: '#ff4d5e', price: { coins: 14000, gems: 350 } },
  { id: 4, name: 'Legendär', color: '#ffd23c', price: { coins: 30000, gems: 700 } },
];

// Name|Titel|Rolle|Angriff|Super|Farbton|Körper/Hut/Rücken/Werkzeug|Geschichte|Schlachtruf
const TABLE = `
Rocko|Der Felsfaust|fighter|M|da|215|bulk/none/none/none|Rocko boxte früher gegen Felsen im Steinbruch – bis die Felsen aufgaben.|Kopf runter, Faust vor!
Bolt|Laser-Roboter|gunner|Z|sh|200|bot/ant/pack/gun|Bolt wurde in einer Garage gebaut, um Kaffee zu kochen. Der Laser war ein Versehen.|Zielerfassung abgeschlossen!
Rexi|Mini-Saurier|fighter|M|ju|105|dino/none/tail/none|Rexi schlüpfte aus einem Museums-Ei und hält seitdem jeden für Futter.|Rawr! ...Entschuldigung.
Buck|Revolverheld|gunner|B|pu|28|slim/cow/cape/gun|Buck verlor nie ein Duell – er vergaß nur jedes Mal, warum er es angefangen hatte.|Zieh, wenn du dich traust!
Tilda|Tortenwerferin|thrower|L|he|330|rnd/chef/none/pan|Tilda backt Torten, die man nicht essen, sondern ausweichen sollte.|Frisch aus dem Ofen!
Kaktus-Karl|Stachelwächter|tank|S|st|120|bulk/spike/none/none|Karl steht seit 40 Jahren in der Wüste und hat Gesellschaft satt.|Nicht anfassen. Wirklich.
Pip|Flinkes Küken|assassin|B|ha|55|blob/none/none/none|Pip ist klein, gelb und schneller als dein Schatten.|Piep-piep-peng!
Nelly|Feldschwester|support|O|he|170|rnd/cap/none/wand|Nelly verarztet jeden – auch, wenn er es gar nicht möchte.|Pflaster drauf, weiter geht's!
Hugo|Hausmeister|trapper|L|mi|240|bulk/cap/pack/wrench|Hugo kennt jede Falltür der Arena, weil er sie selbst eingebaut hat.|Vorsicht, frisch gewischt!
Zora|Zirkusflitzerin|assassin|U|ju|300|slim/top/none/none|Zora fiel vom Hochseil und beschloss, dass der Boden langweilig ist.|Applaus bitte!
Moss|Moosgolem|tank|M|sh|135|bulk/mush/none/none|Moss wächst, wenn es regnet. Heute regnet es.|Langsam, aber gründlich.
Toby|Briefbote|sniper|H|ha|20|slim/cap/pack/none|Toby hat noch nie ein Paket verloren – nur manchmal Ziele verwechselt.|Einschreiben für dich!
Lumi|Glühwürmchen|mage|O|iv|65|blob/ant/wing/none|Lumi leuchtet im Dunkeln – außer wenn sie sich versteckt.|Licht an, Licht aus!
Gordo|Pfannenmeister|tank|F|ra|8|bulk/chef/none/pan|Gordo kocht auf Stufe 'Vulkan' und serviert ausschließlich scharf.|Es brennt an!
Fritzi|Löschtrupp|support|Z|st|355|rnd/hard/pack/hose|Fritzi löschte schon Brände, die noch gar nicht begonnen hatten.|Wasser marsch!
Wuschel|Wollknäuel|tank|S|ra|45|blob/none/none/none|Wuschel ist flauschig. Das ist keine Schwäche, das ist eine Waffe.|Määäh-gaschlag!
Taro|Reisbauer|thrower|L|sm|85|rnd/turb/none/none|Taro wirft Reisbällchen mit einer Präzision, die Dörfer rettet.|Ernte-Zeit!
Vera|Leuchtfeuer|sniper|Z|mb|190|slim/cap/none/lamp|Vera bewacht den Leuchtturm und alles, was sich im Nebel bewegt.|Ich sehe dich.
Dusty|Staubteufel|controller|R|tw|35|ghost/none/none/none|Dusty ist ein kleiner Wirbelwind, der alles wieder zurückbringt – auch dich.|Wirbel, Wirbel!
Kiki|Windfee|mage|O|st|160|slim/flow/wing/wand|Kiki bläst Löwenzahn-Samen ... und manchmal ganze Gegner weg.|Pusteblume!
Kage|Schattenklinge|assassin|U|te|265|slim/nin/none/sword|Kage trainierte so lange im Dunkeln, dass er das Licht vergaß. Sein Tempo ist legendär.|Du hast mich nie gesehen.
Sir Gala|Eiserner Schwur|tank|M|rf|210|bulk/helm/cape/shield|Sir Gala schwor, jeden Drachen zu besiegen. Es gab nie einen. Er sucht weiter.|Für Ehre und Pudding!
Doc Quark|Atom-Tüftler|controller|O|ch|140|rnd/none/pack/orb|Doc Quark verwandelte sein Labor in eine Sternschnuppe – dabei sollte es Tee werden.|Für die Wissenschaft!
Vlad|Nachtfürst|assassin|M|pu|345|tall/none/cape/none|Vlad meidet Knoblauch, Sonne und Montage.|Ich beiße selten zweimal.
Mara|Marktkönigin|support|B|dc|50|rnd/turb/none/none|Mara handelt mit allem – besonders mit Doppelgängern.|Heute im Angebot: du!
Ollie|Otter-Wächter|fighter|C|vo|195|blob/none/tail/none|Ollie flippt Muscheln gegen Felsen – manchmal auch Gegner.|Prallt ab wie Wellen!
Lupe|Mondwölfin|assassin|S|da|230|slim/cat/tail/none|Lupe heult zum Mond, bis er antwortet.|Auwuuu!
Bryn|Bergzwerg|tank|L|tu|25|bulk/helm/none/wrench|Bryn gräbt nach Erz und findet stattdessen Ärger.|Tiefer graben, härter schlagen!
Samu|Klingenmeister|fighter|M|st|0|tall/hood/none/sword|Samu zog sein Schwert nie ... bis heute.|Eine Klinge. Ein Hieb.
Yuki|Schneehase|sniper|H|vo|200|rnd/bun/none/none|Yuki lässt sich nie fangen und trifft immer, was sie jagt.|Hüpf-hüpf-bumm!
Gizmo|Erfinder|trapper|L|ba|95|rnd/ant/pack/wrench|Gizmo baut aus Altmetall Dinge, die laut sind und manchmal explodieren.|Das ist KEIN Fehler, das ist ein Feature!
Cleo|Pharaonin|mage|Z|tw|45|slim/crown/none/wand|Cleo wacht über den Sand der Zeit. Und über deinen.|Die Zeit gehört mir.
Bruno|Bärenkoch|tank|F|fr|22|bulk/chef/none/pan|Bruno kocht Eintopf für Gäste und Grizzlys gleichermaßen.|Guten Appetit!
Lola|Discoqueen|support|O|vx|315|slim/none/none/none|Lola tanzt, bis das Licht ausgeht. Dann tanzt sie weiter.|Auf die Tanzfläche!
Hex|Hexenlehrling|mage|C|ch|280|slim/wiz/none/wand|Hex hat das Zauberbuch falsch herum gelesen – mit erstaunlichen Folgen.|Abra-irgendwas!
Otto|Mechaniker|trapper|B|tu|215|bulk/hard/pack/wrench|Otto schraubt an allem, was Räder hat – oder Waffen.|Festgezogen und scharf!
Silvi|Silberfuchs|assassin|U|ha|180|slim/cat/tail/none|Silvi stibitzt, was glänzt, und rennt, bevor du blinzelst.|Zu langsam!
Pico|Papagei-Pilot|gunner|R|vo|10|blob/cap/wing/none|Pico fliegt Schleifen und plappert jeden Funkspruch nach.|Achtung! Achtung! Pico!
Tomek|Eisenbahner|tank|S|sh|235|bulk/cap/none/none|Tomek hält den Fahrplan ein – auch auf Kollisionskurs.|Alles einsteigen!
Jin|Windmönch|fighter|M|vx|150|tall/none/none/none|Jin meditiert in Stürmen und bleibt dabei völlig ruhig.|Der Wind ist mein Atem.
Kapitän Kalle|Kanonenbart|thrower|L|bo|205|bulk/pir/none/none|Kalle segelte ohne Schiff, aber nie ohne Kanone.|Feuer frei, Landratten!
Nova|Sternenjägerin|gunner|C|mb|265|slim/helm/jet/gun|Nova jagt Kometen, weil sie schneller sind als der Alltag.|Zum Mond und weiter!
Marina|Tiefseetaucherin|support|O|sm|185|rnd/helm/pack/none|Marina tauchte tiefer als jeder zuvor und kam mit Perlen zurück.|Bubbles an Bord!
Gorgo|Steinblick|controller|Z|fr|110|tall/spike/none/none|Gorgo hat Schlangenhaare – und nie Freunde.|Nicht blinzeln!
Rune|Wikingerhäuptling|fighter|M|ra|215|bulk/horn/cape/sword|Rune segelte nach Westen und fand statt Gold nur Ärger. Er blieb.|Für Walhalla!
Dari|Lampengeist|mage|O|su|285|ghost/turb/none/lamp|Dari erfüllt drei Wünsche. Meistens falsch.|Dein Wunsch ist mein Befehl!
Hornet|Bienenkönigin|assassin|H|sh|50|slim/bee/wing/none|Hornet verteidigt ihren Stock gegen alles, was Honig will.|Stich-stich!
Panda-Pete|Bambuswächter|tank|S|vx|0|blob/none/none/none|Pete isst. Pete schläft. Pete haut zu.|Mmm, Bambus ... und Faust.
Zap|Blitzmeister|gunner|B|ch|55|slim/spike/none/none|Zap wurde vom Blitz getroffen und fand es großartig.|Strom frei!
Mumo|Wüstenmumie|fighter|F|su|35|tall/none/none/none|Mumo wacht auf, wann immer jemand 'Pharao' sagt.|Wickel dich ein!
Flint|Vulkanschmied|tank|L|ju|15|bulk/hard/none/wrench|Flint hämmert Funken in Lava und baut daraus Waffen.|Heiß geschmiedet!
Echo|Schalltechnikerin|controller|R|ch|325|slim/ant/pack/none|Echo wiederholt alles ... wirklich alles. Auch Schüsse.|Schüsse ... Schüsse ... Schüsse ...
Glimmer|Kristallhüterin|mage|C|tw|175|slim/ice/none/wand|Glimmer hütet Kristalle, die Zeit in sich tragen.|Glitzer-Glitzer!
Bonsai|Gartenmeister|support|H|he|110|blob/leaf/none/wand|Bonsai pflegt Pflanzen, die zurückschlagen.|Wachse, mein Freund!
Axel|Stuntfahrer|fighter|S|ju|18|rnd/helm/pack/none|Axel sprang über zwölf Busse – den dreizehnten sah er nicht.|Nicht nachmachen!
Rosalie|Rosenritterin|assassin|M|te|345|slim/flow/cape/sword|Rosalie kämpft mit Anmut und Dornen.|Dornen vor Rosen!
Tesla-Tim|Funkenkind|gunner|U|ch|205|slim/ant/none/none|Tim schläft mit Gummistiefeln. Aus Gründen.|Zzzzt!
Mondi|Mondkater|assassin|B|te|250|slim/cat/tail/none|Mondi schleicht nachts über die Dächer und vermisst nie den Tag.|Miau-ster Zug!
Greta|Gletscherjägerin|sniper|Z|iv|195|tall/hood/none/gun|Greta wartet geduldig im Eis – manchmal wochenlang.|Geduld ist eine Waffe.
Kobold Kurt|Schatzgräber|trapper|R|mi|105|blob/fez/pack/none|Kurt vergräbt Schätze – und Fallen für Schatzsucher.|Meins! Alles meins!
Frosta|Eisprinzessin|controller|O|fr|190|slim/ice/cape/wand|Frosta regiert ein Reich, in dem es nie taut – nicht mal ihre Laune.|Lass es gefrieren!
Phantom Phil|Spuk-Gentleman|assassin|U|iv|270|ghost/top/none/none|Phil spukt höflich und verlässt Räume stets durch die Wand.|Buh – ganz höflich.
Flora|Blütenhüterin|support|H|su|120|slim/flow/none/wand|Flora flüstert mit Pflanzen, die ihr Geheimnisse verraten.|Blühe auf!
Orion|Sternbild-Schütze|sniper|B|vo|230|tall/moon/cape/none|Orion folgt Sternen, bis sie ihm den Weg zeigen.|Mein Pfeil kennt den Weg.
Magma-Mo|Lavaläufer|tank|F|vx|12|bulk/flame/none/none|Mo badet in Lava, weil Wasser ihm zu kalt ist.|Schmelz dahin!
Selene|Meeressängerin|mage|O|mb|200|slim/fin/fin/none|Selene singt Lieder, bei denen Schiffe die Orientierung verlieren.|Hörst du das Meer?
Titan Tom|Stahlgigant|tank|M|tw|210|bulk/helm/none/none|Tom wurde gebaut, um Brücken zu halten – und tut es auch im Kampf.|Ich halte die Stellung.
Gaia|Erdmutter|support|L|su|95|rnd/leaf/none/wand|Gaia lässt Wurzeln sprießen, wo sie läuft – und Gegner stolpern.|Die Erde gehorcht!
Volta|Stromdompteurin|gunner|Z|ch|60|slim/spike/none/none|Volta führt Blitze an der Leine aus.|Spannung steigt!
Spuk|Kürbiskopf|trapper|L|st|28|rnd/top/none/lamp|Spuk war einst eine Vogelscheuche und ist nun sehr beleidigt.|Süßes oder Saures!
Lazarus|Untoter Gelehrter|mage|C|he|150|tall/hood/none/book|Lazarus liest, bis er stirbt – und liest dann weiter.|Noch ein Kapitel!
Mirage|Wüstenillusion|assassin|S|iv|40|slim/turb/none/none|Mirage ist da – oder auch nicht. Sie weiß es selbst nicht.|Bin ich hier? Bist du?
Quill|Federtänzer|assassin|R|su|300|slim/none/wing/none|Quill schreibt mit Federn Gedichte – und Gegner nieder.|Die Feder ist mächtiger!
Brambles|Dornenkönig|controller|C|vx|130|tall/crown/none/none|Brambles wächst durch Mauern und lässt Eindringlinge pieksen.|Dornenreich!
Cinder|Aschekrieger|fighter|F|da|20|bulk/horn/none/none|Cinder erhob sich aus der Asche – und wollte Frühstück.|Aus Asche, aus Feuer!
Zenit|Wolkenreiter|gunner|H|mb|205|slim/cap/jet/gun|Zenit lebt über den Wolken, wo die Luft dünn und die Ziele nah sind.|Himmel, ich komme!
Rhea|Sturmreiterin|fighter|M|dc|240|tall/helm/cape/sword|Rhea reitet Gewitter wie andere Fahrrad.|Sturm voraus!
Odyssee|Seefahrerin|thrower|L|fr|210|slim/pir/none/lamp|Odyssee segelt seit Jahren – nur nicht dorthin, wo sie hinwollte.|Wo geht's nach Hause?
Jaxx|Glitch-Hacker|assassin|U|dc|165|slim/hood/none/none|Jaxx ist ein Fehler im System – und stolz darauf.|404: Du nicht gefunden.
Morgana|Schleierhexe|mage|O|tw|290|tall/wiz/cape/staff|Morgana webt Schleier, die Zeit verschlucken.|Der Schleier fällt.
Ember|Drachenjungfrau|fighter|F|bo|10|slim/horn/wing/none|Ember ist die letzte ihres Drachenclans und hat Feuer im Blut.|Brenne!
Chrono|Zeitwanderer|assassin|U|tw|195|slim/top/pack/none|Chrono kam aus der Zukunft, um eine Sekunde zu retten. Er hat sie verloren.|Gerade war ich schon hier!
Merlo|Erzmagier|mage|C|ba|255|tall/wiz/cape/staff|Merlo ist der älteste Zauberer und kann sich nicht an sein Alter erinnern.|Magie ist nur Mathe mit Funken!
Aurora|Polarlicht|mage|Z|vx|170|slim/halo/cape/wand|Aurora tanzt über dem Nordpol – in allen Farben des Himmels.|Leuchte!
Apex|Sturmfalke|sniper|B|rf|45|slim/none/wing/none|Apex stürzt aus den Wolken und trifft nie daneben.|Von oben!
Nyx|Nachtkönigin|assassin|R|te|275|tall/crown/cape/none|Nyx herrscht über die Stunde, in der niemand schläft.|Die Nacht gehört mir.
Solaris|Sonnenkriegerin|fighter|F|rf|40|tall/halo/cape/sword|Solaris trägt ein Stück Sonne in ihrem Schild.|Das Licht siegt!
Krypt|Totenwächter|tank|S|su|140|bulk/none/cape/none|Krypt hütet Gräber und nimmt seinen Job persönlich.|Ruhe in Frieden. Oder nicht.
Hydra|Vielhaupt|controller|U|st|115|bulk/none/tail/none|Hydra schlägt zurück – mit mehr Köpfen, als du zählen kannst.|Köpfe hoch!
Warp|Dimensionsspringer|assassin|H|te|260|slim/none/none/none|Warp lebt in Zwischenräumen und bevorzugt Wände zum Durchlaufen.|Bin gleich da ... war schon da.
Zephyr|Sturmgott|gunner|C|ha|195|tall/none/cape/none|Zephyr trägt den Wind in der Tasche – und manchmal ein Gewitter.|Wind in den Segeln!
Titania|Feenkönigin|support|O|ra|315|slim/crown/wing/wand|Titania regiert ein Reich aus Glühwürmchen und Blüten.|Glitzerstaub-Segen!
Kaiju|Monsterjunge|tank|M|bo|105|dino/none/spike/none|Kaiju ist noch ein Junges – und trotzdem größer als dein Haus.|Stampf-stampf!
Prisma|Lichtbrecherin|gunner|Z|ba|330|slim/ice/none/none|Prisma bricht Licht in Regenbogen und Gegner in Stücke.|Alle Farben, alle Strahlen!
Oblivion|Leere|mage|L|vx|285|ghost/none/none/orb|Oblivion ist das Nichts, das zurückstarrt.|Verschwinde.
Mecha-Max|Kampfmech|gunner|U|bo|210|bot/helm/jet/gun|Max' Pilot schläft schon lange. Der Mech kämpft weiter.|Systeme online!
Atlas|Himmelsträger|tank|L|sh|50|bulk/halo/none/none|Atlas trug einst den Himmel. Jetzt trägt er Schilde – und Groll.|Ich trage die Welt.
Selkie|Robbenfrau|support|B|he|200|blob/none/none/none|Selkie tauscht Fell gegen Haut und heilt, wen die See verschont.|Das Meer vergibt.
Dr. Chaos|Gestörtes Genie|trapper|S|mi|120|rnd/ant/pack/orb|Dr. Chaos ordnete sein Labor um – und alles explodierte stilvoll.|Chaos ist nur unsortierte Ordnung!
Avalon|Lichtkönig|fighter|M|he|55|tall/crown/cape/sword|Avalon führt das Licht in die dunkelsten Winkel.|Das Licht kehrt zurück!`;

const BOND_TEXT = [
  'sind alte Rivalen, die sich insgeheim respektieren',
  'wurden gemeinsam in einer Arena-Nacht verschüttet',
  'sind Meister und Schüler – wer wer ist, weiß keiner',
  'teilen sich ein Geheimnis, das keiner kennt',
  'gewannen einmal zusammen einen Pokal und streiten sich bis heute darum',
  'sind beste Freunde seit dem ersten Kampf',
  'waren Erzfeinde, bis sie dieselbe Pizza bestellten',
  'reisten zusammen durch fünf Welten',
  'sind ein eingespieltes Duo mit gemeinsamem Lied',
  'stammen aus derselben Stadt und vermissen sie beide',
];
const BOND_KINDS = [
  { k: 'hp', label: '+8 % Leben', desc: 'Beide haben 8 % mehr Leben.' },
  { k: 'dmg', label: '+6 % Schaden', desc: 'Beide richten 6 % mehr Schaden an.' },
  { k: 'spd', label: '+5 % Tempo', desc: 'Beide sind 5 % schneller.' },
  { k: 'reload', label: '8 % schneller laden', desc: 'Beide laden 8 % schneller nach.' },
  { k: 'super', label: '+15 % Super-Ladung', desc: 'Beide laden ihren Super 15 % schneller auf.' },
];

const poss = (n) => (/[sxzß]$/i.test(n) ? n + '’' : n + 's');
const MODEL_CODES = { bodies: ['rnd', 'tall', 'bulk', 'bot', 'blob', 'ghost', 'dino', 'fish', 'slim'] };
export const lvlMul = (lvl) => 1 + 0.07 * (Math.max(1, lvl) - 1);

function build(line, i) {
  const [name, title, role, atkc, supc, hue, mdl, story, cry] = line.split('|');
  const rng = new RNG(hashStr(name));
  const R = ROLES[role];
  const A = ATTACKS[atkc];
  const jit = () => rng.range(0.95, 1.05);
  const hpF = R.hp * jit(), spdF = R.spd * jit(), rngF = R.range * jit(), dmgF = R.dmg * jit();
  const comp = 1 / (Math.pow(hpF, 0.55) * Math.pow(spdF, 0.45) * Math.pow(rngF, 0.4));
  const bal = BALANCE[i] || { hp: 1, dmg: 1 };
  const atk = { ...A, code: atkc };
  atk.dmg = Math.round(A.dmg * dmgF * comp * bal.dmg);
  atk.range = +(A.range * (A.kind === 'melee' ? Math.min(1.1, rngF) : rngF)).toFixed(2);
  atk.reload = +(A.reload * rng.range(0.95, 1.07)).toFixed(2);
  atk.cd = Math.max(0.28, A.kind === 'burst' ? 0.55 : 0.4);
  if (A.kind === 'orb') atk.eff = ORB_EFFECTS[i % ORB_EFFECTS.length];
  if (A.kind === 'lob') atk.minRange = 1.6;
  const S = SUPERS[supc];
  const sup = { ...S, code: supc, mul: +(S.mul * rng.range(0.94, 1.08)).toFixed(2) };
  const gi = (i * 3 + rng.int(5)) % GADGET_KINDS.length;
  let gj = (i * 5 + 7 + rng.int(4)) % GADGET_KINDS.length;
  if (gj === gi) gj = (gj + 1) % GADGET_KINDS.length;
  const short = name.split(' ')[0].replace(/-.*/, '');
  const gadgets = [gi, gj].map((g, n) => {
    const kind = GADGET_KINDS[g]; const G = GADGETS[kind];
    return { id: `g${i}_${n}`, kind, label: G.label, name: `${poss(short)} ${G.names[(i + n * 2) % G.names.length]}`, desc: G.desc, ...G };
  });
  const si = (i * 7 + rng.int(6)) % STAR_KINDS.length;
  let sj = (i * 11 + 5 + rng.int(6)) % STAR_KINDS.length;
  if (sj === si) sj = (sj + 3) % STAR_KINDS.length;
  const stars = [si, sj].map((s, n) => {
    const kind = STAR_KINDS[s]; const P = STARS[kind];
    return { id: `s${i}_${n}`, kind, name: `${poss(short)} ${P.names[(i + n) % P.names.length]}`, label: P.label, desc: P.desc, mods: P.mods };
  });
  const [body, hat, back, tool] = mdl.split('/');
  const h = +hue;
  const partner = i ^ 1;
  const bondIdx = i >> 1;
  const a = TABLE_NAMES[i & ~1], b = TABLE_NAMES[i | 1];
  return {
    id: i, key: name.toLowerCase().replace(/[^a-z0-9äöüß]+/g, '-'), name, short, title, role, rarity: Math.floor(i / 20), story, cry,
    colors: { c1: hslToHex(h, 72, 56), c2: hslToHex(h + 38, 68, 44), c3: hslToHex(h + 180, 80, 62), hue: h },
    model: { body, hat, back, tool },
    hp: Math.round(BASE_HP * hpF * bal.hp),
    speed: +(BASE_SPEED * spdF).toFixed(2),
    atk, sup, superHits: 5 + (i % 3), gadgets, stars,
    passive: PASSIVES[(i * 7 + 3) % PASSIVES.length],
    hyper: { symbol: HYPER_SYMBOLS[i % HYPER_SYMBOLS.length], color: HYPER_COLORS[(i * 3 + Math.floor(i / 25)) % HYPER_COLORS.length], name: 'Hyper-' + S.label },
    bond: { partner, text: `${a.split('|')[0]} und ${b.split('|')[0]} ${BOND_TEXT[bondIdx % BOND_TEXT.length]}.`, kind: BOND_KINDS[bondIdx % BOND_KINDS.length] },
    voice: { pitch: +(0.7 + (hashStr(name) % 70) / 100).toFixed(2), wave: ['sine', 'square', 'triangle', 'sawtooth'][i % 4] },
    winPose: i % 8,
    price: RARITY[Math.floor(i / 20)].price,
    startOwned: i < 6,
  };
}
const TABLE_ROWS = TABLE.trim().split('\n');
const TABLE_NAMES = TABLE_ROWS.map((r) => r);
export const BRAWLERS = TABLE_ROWS.map(build);
export const BRAWLER_BY_KEY = Object.fromEntries(BRAWLERS.map((b) => [b.key, b]));

// Themen-Brawler laut Konzept (zur schnellen Referenz in Menüs und Story)
export const FEATURED = { robot: 'Bolt', ninja: 'Kage', pirate: 'Kapitän Kalle', dragon: 'Ember', ice: 'Frosta', space: 'Nova', wizard: 'Merlo', dino: 'Rexi', cowboy: 'Buck', knight: 'Sir Gala', ghost: 'Phantom Phil', plant: 'Flora', sea: 'Marina', scientist: 'Doc Quark', time: 'Chrono' };

export const MASTERY_TITLES = ['Neuling', 'Lehrling', 'Kämpfer', 'Veteran', 'Experte', 'Meister', 'Großmeister', 'Champion', 'Legende', 'Mythos'];
export const masteryNeed = (lvl) => 100 + lvl * lvl * 60; // XP bis zur nächsten Stufe
export function masteryLevel(xp) { let l = 0; while (l < 10 && xp >= masteryNeed(l)) { xp -= masteryNeed(l); l++; } return { level: l, into: xp, need: l < 10 ? masteryNeed(l) : 1 }; }

// Gespräche (Charakter-Dialoge)
const ROLE_LINES = {
  tank: ['Ich halte die Stellung.', 'Das kitzelt nur.', 'Hinter mir ist es sicher.'],
  fighter: ['Komm näher!', 'Nahkampf ist der ehrlichste Kampf.', 'Das war erst die Aufwärmrunde.'],
  assassin: ['Zu langsam.', 'Du hast mich nicht kommen sehen.', 'Ein Atemzug – ein Treffer.'],
  sniper: ['Ruhig bleiben ... und Feuer.', 'Distanz ist ein Freund.', 'Ich habe dich im Visier.'],
  thrower: ['Kopf einziehen!', 'Treffer über die Mauer!', 'Boom, wo du stehst!'],
  support: ['Ich bin hinter dir.', 'Niemand bleibt liegen!', 'Alles wird gut.'],
  controller: ['Alles nach Plan.', 'Du bewegst dich genau, wie ich will.', 'Kontrolle ist Macht.'],
  trapper: ['Stell dich ruhig dorthin ...', 'Schau mal, was ich hier habe.', 'Fallen sind nur Überraschungen.'],
  gunner: ['Feuer frei!', 'Magazin voll.', 'Der Nächste bitte!'],
  mage: ['Magie wirkt.', 'Spürst du das Kribbeln?', 'Das war nur ein kleiner Zauber.'],
};
export function dialogFor(b) {
  const L = ROLE_LINES[b.role];
  return { select: b.cry, attack: L[0], kill: L[1], win: L[2], lose: 'Das nächste Mal klappt es.', emote: b.cry };
}
export function bondDialog(a, b) {
  return [
    [a.name, `„${a.cry}“`], [b.name, `„${b.cry}“`],
    [a.name, `${b.short}, ${a.bond.kind.label}, wie immer!`], [b.name, 'Dann los – zusammen sind wir unschlagbar.'],
  ];
}

export const statsAt = (b, lvl) => ({
  hp: Math.round(b.hp * lvlMul(lvl)), dmg: Math.round(b.atk.dmg * lvlMul(lvl)), speed: b.speed, range: b.atk.range,
  reload: b.atk.reload, superDmg: Math.round(b.atk.dmg * b.sup.mul * lvlMul(lvl)),
});
