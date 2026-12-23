// Estimation de la période de consommation d'un vin.
// Règle = [mots reconnus, [âge où il devient buvable, début de l'apogée, fin de l'apogée], source].
// H : « potentiel de garde » par appellation du Guide Hachette des vins (hachette-vins.com).
//     Hachette donne une fourchette : le début de l'apogée est placé en son milieu.
// I : tableaux « les trois âges des vins » rouges et blancs d'iDealwine (idealwine.net),
//     quand Hachette ne donne pas de fourchette, et pour l'Hermitage blanc, vin de longue garde.
// Sans source : ordre de grandeur, à ajuster librement ici.

export const COULEURS = {
  rouge: 'Rouge', blanc: 'Blanc', rose: 'Rosé', effervescent: 'Bulles', liquoreux: 'Doux',
};

export const STADES = {
  jeune: 'Trop jeune', jeunesse: 'Jeunesse', apogee: 'Apogée', fin: "Fin d'apogée", declin: 'En déclin',
};

export const normaliser = (t) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[-'’.]/g, ' ').replace(/\b1er\b/g, 'premier').replace(/\bst(e?)\b/g, 'saint$1')
  .replace(/\s+/g, ' ').trim();

const SOURCES = { H: 'Guide Hachette', I: 'iDealwine' };
const h = (re, a, b) => [re, [a, Math.round((a + b) / 2), b], 'H'];
const i = (re, ...ages) => [re, ages, 'I'];
const e = (re, ...ages) => [re, ages];
const JEUNE = [0, 0, 2]; // « à boire jeune »

// La première règle qui correspond l'emporte : les cas précis passent avant les généraux.
const REGLES = {
  rouge: [
    i(/cru classe/, 5, 16, 30),
    // Bordeaux
    h(/pauillac|margaux|saint estephe|saint julien/, 10, 20),
    h(/pessac/, 7, 20),
    h(/lalande de pomerol/, 5, 10),
    h(/pomerol/, 7, 20),
    h(/(montagne|lussac|puisseguin|saint georges) saint emilion/, 5, 10),
    h(/saint emilion grand cru/, 5, 20),
    h(/saint emilion/, 2, 6),
    h(/medoc|moulis|listrac/, 5, 15),
    h(/fronsac/, 5, 10),
    h(/castillon/, 4, 9),
    h(/blaye/, 3, 7),
    h(/\bbourg$|cotes de bourg\b/, 3, 8),
    e(/graves/, 4, 7, 14),
    h(/bordeaux superieur/, 3, 5),
    h(/bordeaux/, 1, 2),
    // Rhône
    h(/crozes/, 2, 5),
    h(/saint joseph/, 3, 10),
    h(/cote rotie|hermitage|cornas|chateauneuf du pape/, 5, 20),
    h(/gigondas/, 8, 10),
    h(/vacqueyras/, 3, 10),
    h(/rasteau/, 3, 6),
    h(/vinsobres|beaumes de venise/, 1, 5),
    h(/lirac|cairanne|rhone villages/, 2, 8),
    h(/cotes du rhone/, 2, 4),
    h(/ventoux/, 3, 5),
    h(/luberon|costieres/, 4, 5),
    h(/grignan/, 1, 3),
    e(/vivarais/, 1, 2, 5),
    // Beaujolais
    e(/nouveau|primeur/, 0, 0, 1),
    h(/morgon|moulin a vent/, 3, 10),
    h(/julienas/, 3, 7),
    h(/fleurie/, 2, 5),
    h(/brouilly/, 2, 3),
    h(/saint amour/, 1, 4),
    i(/chenas|chiroubles|regnie/, 4, 7, 12),
    h(/beaujolais villages/, 2, 4),
    h(/beaujolais/, 1, 2),
    // Provence, Corse
    h(/bandol|palette/, 10, 15),
    h(/varois/, 3, 5),
    h(/cotes de provence|coteaux d aix/, 5, 8),
    i(/provence/, 5, 9, 15),
    h(/patrimonio|ajaccio|corse/, 4, 5),
    // Bourgogne
    i(/premier cru/, 5, 10, 20),
    h(/hautes cotes de beaune/, 3, 5),
    h(/hautes cotes de nuits/, 3, 10),
    h(/gevrey/, 3, 15),
    h(/volnay/, 3, 8),
    h(/santenay|meursault|marsannay/, 5, 10),
    h(/puligny/, 4, 12),
    h(/mercurey/, 3, 6),
    h(/givry/, 5, 8),
    h(/rully/, 4, 5),
    h(/irancy/, 5, 12),
    h(/cote chalonnaise/, 3, 6),
    i(/morey|chambolle|vosne|nuits|pommard|beaune|aloxe|savigny|pernand|chassagne|monthelie|auxey|saint aubin|saint romain|fixin|maranges|ladoix|chorey|blagny/, 4, 8, 12),
    // après les villages, dont le nom contient souvent celui d'un grand cru (Gevrey-Chambertin)
    i(/chambertin|musigny|corton|echezeaux|richebourg|romanee|vougeot|clos de tart|clos de la roche|clos saint denis|lambrays|bonnes mares|grande rue|la tache|grand cru/, 5, 13, 25),
    h(/macon/, 3, 5),
    h(/bourgogne/, 2, 5),
    // Loire
    h(/saumur champigny/, 2, 10),
    h(/chinon|bourgueil/, 5, 10),
    h(/saumur/, 3, 5),
    h(/anjou/, 1, 3),
    h(/touraine/, 2, 4),
    h(/sancerre|menetou/, 1, 5),
    h(/reuilly/, 2, 4),
    h(/cheverny/, 2, 8),
    h(/roannaise|saint pourcain/, 1, 3),
    // Sud-Ouest
    h(/cahors/, 4, 8),
    h(/madiran/, 5, 10),
    h(/pecharmant/, 6, 7),
    h(/saint mont/, 4, 8),
    h(/cotes de bergerac/, 3, 7),
    h(/bergerac/, 2, 5),
    h(/gaillac|fronton/, 4, 5),
    h(/irouleguy/, 3, 6),
    // Languedoc, Roussillon
    h(/pic saint loup/, 4, 8),
    h(/fitou/, 3, 10),
    h(/roussillon villages/, 3, 8),
    h(/roussillon/, 1, 5),
    h(/faugeres|chinian/, 4, 5),
    h(/corbieres/, 2, 5),
    h(/minervois|languedoc/, 2, 4),
    h(/limoux/, 3, 6),
    // Est
    h(/alsace/, 2, 10),
    h(/savoie/, 2, 6),
    h(/arbois|jura/, 3, 5),
    // Ailleurs
    e(/barolo|barbaresco|brunello/, 5, 10, 20),
    e(/rioja|ribera|priorat/, 3, 6, 12),
    e(/^pays |\boc\b|igp|vin de france|mediterranee/, 0, 1, 3),
    e(/./, 2, 4, 8),
  ],
  blanc: [
    i(/chateau chalon|vin jaune/, 7, 16, 40),
    // Bourgogne
    h(/petit chablis/, 1, 2),
    h(/chablis grand cru/, 10, 15),
    h(/chablis premier cru|premier cru chablis/, 5, 10),
    h(/chablis/, 3, 5),
    h(/alsace grand cru/, 2, 10),
    i(/premier cru/, 5, 10, 15),
    h(/charlemagne/, 10, 30),
    h(/meursault/, 8, 15),
    h(/puligny/, 5, 15),
    h(/santenay/, 5, 10),
    i(/chassagne|saint aubin|saint romain|auxey|beaune|pernand|savigny|ladoix/, 3, 7, 12),
    i(/montrachet|corton|musigny/, 5, 11, 20),
    h(/pouilly fuisse/, 5, 10),
    h(/saint veran/, 5, 7),
    h(/vire/, 5, 6),
    h(/montagny|mercurey|givry/, 3, 6),
    h(/bouzeron/, 3, 5),
    h(/rully|marsannay/, 2, 3),
    h(/aligote/, 1, 3),
    h(/macon|cote chalonnaise/, 2, 4),
    h(/bourgogne/, 2, 5),
    // Rhône
    h(/condrieu/, 1, 5),
    h(/chateau grillet|saint peray/, 2, 10),
    h(/crozes/, 2, 5),
    i(/hermitage/, 4, 10, 20),
    h(/saint joseph/, 3, 10),
    h(/chateauneuf/, 1, 10),
    h(/rhone villages/, 1, 4),
    h(/cotes du rhone|lirac|luberon|grignan/, 1, 3),
    h(/vacqueyras|ventoux/, 1, 2),
    // Bordeaux, Sud-Ouest
    h(/pessac/, 2, 5),
    i(/graves/, 4, 9, 15),
    h(/blaye|cotes de bourg/, 2, 3),
    i(/jurancon|irouleguy/, 4, 9, 15),
    h(/bergerac|buzet/, 1, 3),
    // Loire
    h(/savennieres/, 10, 20),
    i(/vouvray|montlouis/, 5, 10, 20),
    h(/jasnieres/, 5, 10),
    h(/sancerre|pouilly fume|chinon/, 1, 5),
    h(/menetou|touraine|anjou/, 1, 3),
    h(/muscadet/, 2, 5),
    h(/cheverny/, 2, 4),
    h(/saint bris/, 5, 6),
    h(/quincy|reuilly|saumur/, 1, 2),
    // Alsace, Jura, Savoie
    h(/riesling|gewurztraminer/, 2, 10),
    h(/pinot gris/, 3, 10),
    h(/sylvaner/, 1, 3),
    h(/muscat|pinot blanc|klevner/, 1, 2),
    h(/roussette/, 2, 5),
    h(/arbois|jura/, 1, 3),
    h(/savoie|bugey/, 1, 2),
    // Sud
    h(/palette/, 5, 10),
    h(/cassis/, 2, 10),
    h(/bandol|corbieres|languedoc|picpoul/, 1, 3),
    h(/patrimonio|varois/, 2, 3),
    h(/ajaccio|corse/, 1, 2),
    h(/limoux/, 3, 6),
    e(/./, 0, 1, 4),
  ],
  rose: [
    h(/tavel/, 2, 3),
    h(/coteaux d aix/, 2, 5),
    h(/bandol|palette|gigondas/, 1, 3),
    i(/./, ...JEUNE),
  ],
  effervescent: [
    h(/champagne/, 4, 10),
    h(/cremant de bordeaux/, 1, 2),
    [/cremant|clairette|vouvray|montlouis|saumur|touraine|saint peray|bugey/, JEUNE, 'H'],
    e(/./, 0, 1, 3),
  ],
  liquoreux: [
    i(/sauternes|barsac/, 6, 16, 40),
    h(/cadillac|loupiac|cerons|sainte croix/, 2, 10),
    h(/monbazillac/, 3, 10),
    i(/jurancon/, 5, 13, 25),
    i(/vendanges? tardives?|grains nobles/, 5, 11, 25),
    h(/bonnezeaux|quarts? de chaume|aubance/, 5, 20),
    i(/layon|chaume|vouvray|montlouis|loire/, 5, 13, 40),
    h(/muscat/, 2, 10),
    h(/maury|banyuls|rivesaltes/, 2, 30),
    e(/rasteau|porto/, 2, 5, 20),
    e(/./, 2, 5, 15),
  ],
};

// Petites années : 12/20 ou moins au tableau des millésimes du Guide Hachette (1980 à 2023).
// 2024 : notes provisoires de La Compagnie des Bonnes Bouteilles, même seuil.
// La garde est alors raccourcie d'un quart (choix de l'app, à ajuster).
const PETITES_ANNEES = [
  ['', /alsace|riesling|gewurztraminer|sylvaner/, [1980, 1986, 1995, 1999, 2000, 2002, 2003, 2006, 2024]],
  ['rouge', /beaujolais|morgon|fleurie|moulin a vent|julienas|chenas|chiroubles|regnie|brouilly|saint amour/, [1980, 1982, 1984, 1992, 1993, 1999, 2000, 2001, 2002, 2004, 2006, 2024]],
  ['rouge', /bordeaux|medoc|pauillac|margaux|saint julien|saint estephe|pessac|graves|pomerol|saint emilion|moulis|listrac|fronsac|castillon|blaye|cotes de bourg/, [1992, 2013, 2024]],
  ['liquoreux', /sauternes|barsac|cadillac|loupiac|cerons|sainte croix/, [1987, 1992, 1993, 2000, 2004, 2012]],
  ['blanc', /bordeaux|pessac|graves|blaye|cotes de bourg/, [1984, 1986]],
  ['rouge', /bourgogne|gevrey|morey|chambolle|vosne|nuits|pommard|volnay|beaune|aloxe|savigny|pernand|santenay|chassagne|puligny|meursault|monthelie|auxey|chambertin|musigny|corton|mercurey|givry|rully|marsannay|fixin|maranges|irancy|macon/, [1980, 1986, 1987, 2000, 2007]],
  ['blanc', /bourgogne|chablis|meursault|montrachet|charlemagne|corton|pouilly fuisse|saint veran|macon|vire|rully|montagny|mercurey|givry|aligote|saint aubin|santenay/, [1980, 1987, 1999]],
  ['effervescent', /champagne/, [1984, 1986, 1987, 1991, 1992, 1993, 1994, 2001]],
  ['', /languedoc|roussillon|corbieres|minervois|fitou|faugeres|chinian|pic saint loup|collioure|limoux/, [1994, 2002]],
  ['rouge', /provence|bandol|palette|coteaux d aix|varois/, [1992, 1993, 1994, 2002, 2005, 2008]],
  ['rouge', /cahors|madiran|bergerac|pecharmant|gaillac|fronton|irouleguy|saint mont|buzet/, [1984, 1992, 2007]],
  ['blanc', /jurancon|bergerac|gaillac|irouleguy|buzet/, [1999, 2008, 2010]],
  ['rouge', /chinon|bourgueil|saumur|anjou|touraine|sancerre|menetou|cheverny/, [1982, 1984, 1991, 1999, 2006, 2007, 2024]],
  ['liquoreux', /layon|chaume|bonnezeaux|aubance|vouvray|montlouis/, [1991, 1993, 1994, 1999, 2002, 2004, 2006, 2008, 2012, 2024]],
  ['', /cote rotie|hermitage|cornas|saint joseph|condrieu|saint peray|chateau grillet/, [1992, 1993, 2002, 2004]],
  ['', /chateauneuf|gigondas|vacqueyras|cotes du rhone|rasteau|cairanne|vinsobres|lirac|ventoux|luberon/, [1987, 1994, 2001, 2002]],
];

// Renvoie les années { de, apogeeDe, apogeeA, fin, manuel, source, petiteAnnee }.
export function periode(b) {
  const texte = normaliser(`${b.appellation || ''} ${b.nom || ''}`).trim() || '-';
  const regles = REGLES[b.couleur] || REGLES.rouge;
  // L'appellation se lit dans le nom du vin (« Volnay »), sinon dans le domaine (champ « appellation »).
  const mention = /cru classe|premier cru/.exec(texte)?.[0] || '';
  const regle = (t) => regles.slice(0, -1).find(([re]) => re.test(t));
  const trouver = (t) => regle(normaliser(t)) && regle(`${normaliser(t)} ${mention}`.trim());
  const [, ages, source] = trouver(b.nom) || trouver(b.appellation) || regles.at(-1);
  let [de, a1, a2] = ages;
  let petiteAnnee = false;

  let base = b.millesime;
  if (!base) {
    // Sans millésime, le vin est vendu prêt à boire : on compte depuis l'entrée en cave.
    base = Number((b.entree || new Date().toISOString()).slice(0, 4));
    if (b.couleur === 'effervescent') [de, a1, a2] = [0, 0, 3];
    else { a2 = Math.max(1, a2 - a1); de = 0; a1 = 0; }
  } else if (PETITES_ANNEES.some(([c, re, ans]) => (!c || c === b.couleur) && re.test(texte) && ans.includes(base))) {
    petiteAnnee = true;
    [de, a1, a2] = [de, a1, a2].map((n) => Math.round(n * 0.75));
  }
  const p = {
    de: base + de, apogeeDe: base + a1, apogeeA: base + a2,
    fin: base + a2 + Math.max(1, Math.round(a2 * 0.25)), manuel: false,
    source: SOURCES[source] || null, petiteAnnee,
  };

  // Les dates saisies à la main passent toujours avant l'estimation.
  const { boire_de: md, boire_jusqua: mj } = b;
  if (md || mj) {
    p.manuel = true;
    if (md) p.de = p.apogeeDe = md;
    if (mj) p.apogeeA = p.fin = mj;
    if (!md) { p.de = Math.min(p.de, mj); p.apogeeDe = Math.min(p.apogeeDe, mj); }
    if (!mj) { p.apogeeA = Math.max(p.apogeeA, md); p.fin = Math.max(p.fin, md); }
  }
  return p;
}

export function stade(p, annee = new Date().getFullYear()) {
  if (annee < p.de) return 'jeune';
  if (annee < p.apogeeDe) return 'jeunesse';
  if (annee <= p.apogeeA) return 'apogee';
  if (annee <= p.fin) return 'fin';
  return 'declin';
}
