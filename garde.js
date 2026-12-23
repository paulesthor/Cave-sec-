// Estimation de la période de consommation d'un vin.
// Règle = [âge où il devient buvable, début de l'apogée, fin de l'apogée], en années.
// [iD] : tableau « les trois âges des vins rouges » d'iDealwine (bons millésimes, bonne cave).
// Les autres valeurs sont des ordres de grandeur, à ajuster librement ici.

export const COULEURS = {
  rouge: 'Rouge', blanc: 'Blanc', rose: 'Rosé', effervescent: 'Bulles', liquoreux: 'Doux',
};

export const STADES = {
  jeune: 'Trop jeune', jeunesse: 'Jeunesse', apogee: 'Apogée', fin: "Fin d'apogée", declin: 'En déclin',
};

export const normaliser = (t) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[-'’.]/g, ' ').replace(/\b1er\b/g, 'premier').replace(/\bst(e?)\b/g, 'saint$1')
  .replace(/\s+/g, ' ').trim();

// La première règle qui correspond l'emporte : les cas précis passent avant les généraux.
const REGLES = {
  rouge: [
    [/cru classe/, [5, 16, 30]], // [iD]
    [/pauillac|margaux|saint julien|saint estephe|pessac|^pomerol|saint emilion grand cru/, [5, 10, 20]], // [iD]
    [/medoc|moulis|listrac|graves|fronsac|pomerol|saint emilion|castillon/, [4, 7, 14]],
    [/bordeaux|blaye|bourg$|cotes de bourg/, [1, 3, 7]],
    [/crozes|saint joseph/, [4, 8, 12]], // [iD]
    [/cote rotie|hermitage|cornas/, [5, 13, 25]], // [iD]
    [/chateauneuf du pape/, [5, 11, 25]], // [iD]
    [/gigondas|vacqueyras|rasteau|cairanne|vinsobres|beaumes|lirac/, [5, 10, 15]], // [iD]
    [/rhone villages/, [2, 4, 8]],
    [/cotes du rhone|ventoux|luberon|grignan|costieres|vivarais/, [1, 2, 5]],
    [/nouveau|primeur/, [0, 0, 1]],
    [/morgon|fleurie|moulin a vent|julienas|chenas|chiroubles|regnie|brouilly|saint amour/, [4, 7, 12]], // [iD]
    [/beaujolais/, [0, 1, 3]],
    [/bandol/, [5, 11, 25]], // [iD]
    [/provence|palette|aix/, [5, 9, 15]], // [iD]
    [/cahors|madiran/, [5, 11, 20]], // [iD]
    [/premier cru/, [5, 10, 20]], // [iD] Bourgogne premier cru
    [/gevrey|morey|chambolle|vosne|nuits|pommard|volnay|beaune|aloxe|savigny|pernand|santenay|chassagne|meursault|monthelie|auxey|saint aubin|saint romain|mercurey|givry|rully|marsannay|fixin|maranges|ladoix|chorey|irancy|blagny/, [4, 8, 12]], // [iD]
    [/chambertin|musigny|corton|echezeaux|richebourg|romanee|vougeot|clos de tart|clos de la roche|clos saint denis|lambrays|bonnes mares|grande rue|la tache|grand cru/, [5, 13, 25]], // [iD]
    [/bourgogne|macon/, [2, 3, 6]],
    [/chinon|bourgueil|saumur|anjou|touraine/, [2, 4, 9]],
    [/pic saint loup|larzac|faugeres|chinian|corbieres|minervois|fitou|collioure|roussillon|languedoc|liviniere/, [2, 4, 10]],
    [/barolo|barbaresco|brunello/, [5, 10, 20]],
    [/rioja|ribera|priorat/, [3, 6, 12]],
    [/^pays |\boc\b|igp|vin de france|mediterranee/, [0, 1, 3]],
    [/./, [2, 4, 8]],
  ],
  blanc: [
    [/chateau chalon|vin jaune/, [6, 15, 50]],
    [/petit chablis/, [0, 1, 3]],
    [/alsace grand cru/, [3, 7, 15]],
    [/premier cru/, [3, 6, 12]],
    [/chassagne|puligny|meursault|saint aubin/, [3, 5, 10]],
    [/montrachet|charlemagne|corton|grand cru$|chablis grand cru/, [4, 8, 18]],
    [/chablis|pouilly fuisse|saint veran|vire|rully|montagny|mercurey|givry/, [1, 3, 7]],
    [/bourgogne|macon/, [1, 2, 4]],
    [/crozes|condrieu|saint joseph/, [1, 2, 6]],
    [/hermitage/, [3, 8, 20]],
    [/chateauneuf/, [1, 3, 8]],
    [/pessac|graves/, [2, 5, 12]],
    [/savennieres|vouvray|montlouis|jasnieres/, [2, 5, 15]],
    [/sancerre|pouilly fume|menetou|alsace|riesling/, [1, 2, 6]],
    [/./, [0, 1, 4]],
  ],
  rose: [[/bandol|tavel/, [0, 1, 4]], [/./, [0, 0, 2]]],
  effervescent: [[/champagne/, [2, 6, 15]], [/./, [0, 1, 3]]],
  liquoreux: [
    [/sauternes|barsac/, [4, 10, 35]],
    [/muscat/, [0, 1, 3]],
    [/vendanges tardives|grains nobles|layon|chaume|bonnezeaux|vouvray|montlouis|aubance/, [3, 8, 25]],
    [/maury|banyuls|rivesaltes|porto|rasteau/, [2, 5, 20]],
    [/./, [2, 5, 15]],
  ],
};

// Petits millésimes : la garde est raccourcie d'un quart.
const PETITS_MILLESIMES = [
  [/bordeaux|medoc|pauillac|margaux|saint julien|saint estephe|pessac|graves|pomerol|saint emilion|moulis|listrac|fronsac|sauternes|barsac/, [1997, 2007, 2013, 2021, 2024]],
  [/bourgogne|gevrey|morey|chambolle|vosne|nuits|pommard|volnay|beaune|meursault|montrachet|chambertin|musigny|corton|chablis|mercurey|givry|rully|santenay/, [2004, 2007, 2011, 2021, 2024]],
  [/rhone|rotie|hermitage|cornas|saint joseph|chateauneuf|gigondas|vacqueyras/, [2002, 2008, 2014, 2021]],
  [/chinon|bourgueil|saumur|anjou|touraine|vouvray|sancerre|layon/, [2007, 2012, 2013, 2021, 2024]],
];

// Renvoie les années { de, apogeeDe, apogeeA, fin, manuel }.
export function periode(b) {
  const texte = normaliser(`${b.appellation || ''} ${b.nom || ''}`).trim() || '-';
  const appellation = normaliser(b.appellation) || texte;
  const regles = REGLES[b.couleur] || REGLES.rouge;
  // « Cru classé » ou « premier cru » est souvent écrit dans le nom plutôt que dans l'appellation.
  const mention = /cru classe|premier cru/.exec(texte);
  const cible = mention && !appellation.includes(mention[0]) ? `${appellation} ${mention[0]}` : appellation;
  let [de, a1, a2] = regles.find(([re]) => re.test(cible))[1];

  let base = b.millesime;
  if (!base) {
    // Sans millésime, le vin est vendu prêt à boire : on compte depuis l'entrée en cave.
    base = Number((b.entree || new Date().toISOString()).slice(0, 4));
    if (b.couleur === 'effervescent') [de, a1, a2] = [0, 0, 3];
    else { a2 = Math.max(1, a2 - a1); de = 0; a1 = 0; }
  } else if (PETITS_MILLESIMES.some(([re, ans]) => re.test(cible) && ans.includes(base))) {
    [de, a1, a2] = [de, a1, a2].map((n) => Math.round(n * 0.75));
  }
  const p = {
    de: base + de, apogeeDe: base + a1, apogeeA: base + a2,
    fin: base + a2 + Math.max(1, Math.round(a2 * 0.25)), manuel: false,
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
