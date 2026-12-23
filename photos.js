// Photos : appareil photo du téléphone, ou base ouverte Open Food Facts (ODbL, images CC BY-SA).
const CHAMPS = 'code,product_name,brands,image_front_url,image_front_small_url,categories_tags';

// Réduit une image à 480 px de haut en JPEG, soit quelques dizaines de Ko.
export async function reduire(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const e = Math.min(1, 480 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    const l = Math.max(1, Math.round(img.naturalWidth * e));
    const h = Math.max(1, Math.round(img.naturalHeight * e));
    const etroite = h > l * 1.5; // bouteille seule : on la garde entière, centrée dans un carré
    c.width = etroite ? h : l;
    c.height = h;
    const x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    if (etroite) {
      // Fond flou : les bords de la photo réduits à quelques pixels puis étirés.
      const f = document.createElement('canvas');
      f.width = 2; f.height = 6;
      const y = f.getContext('2d');
      const b = img.naturalWidth * 0.06;
      y.drawImage(img, 0, 0, b, img.naturalHeight, 0, 0, 1, 6);
      y.drawImage(img, img.naturalWidth - b, 0, b, img.naturalHeight, 1, 0, 1, 6);
      x.imageSmoothingQuality = 'high';
      x.drawImage(f, 0, 0, c.width, h);
    }
    x.drawImage(img, (c.width - l) / 2, 0, l, h);
    return c.toDataURL('image/jpeg', 0.72);
  } finally { URL.revokeObjectURL(url); }
}

const json = async (url) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (r.status === 404) return {};
  if (!r.ok) throw new Error(`Open Food Facts ${r.status}`);
  return r.json();
};

const simple = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// La base contient tous les aliments : « Condrieu » y est aussi un fromage.
const estVin = (p) => { const c = [].concat(p?.categories || []); return !c.length || c.some((x) => /(^|[:-])(wines?|vins?|champagnes?|alcoholic)\b/i.test(x)); };

// Couleur d'après les catégories du produit, vide si elles ne la donnent pas.
const TEINTES = [['effervescent', /sparkling|champagne|cremant|petillant|mousseux|effervescent/], ['liquoreux', /sweet|liquoreux|moelleux|vins?-doux|fortified/],
  ['rose', /rose-wine|rosee?-from|vins?-roses?/], ['rouge', /red-wine|vins?-rouges?/], ['blanc', /white-wine|vins?-blancs?/]];
const teinte = (p) => {
  const c = simple([...[].concat(p.categories_tags || p.categories || []), p.product_name || ''].join(' ')).replace(/\b(vins?) (rouges?|blancs?|roses?|doux)\b/g, '$1-$2').replace(/\bnon-sparkling\S*/g, '');
  return TEINTES.find(([, re]) => re.test(c))?.[0] || '';
};

// Première marque, remise au propre (« xx:vignobles-chiriat » donne « Vignobles Chiriat »). Un cépage n'est pas un domaine.
const marque = (p) => {
  const m = String([].concat(p.brands || [])[0] || '').split(',')[0].replace(/^xx:/, '').trim();
  if (/^(chardonnay|merlot|syrah|pinot.*|cabernet.*|sauvignon.*|gamay|viognier|grenache|riesling)$/i.test(m)) return '';
  return /^[a-z0-9-]+$/.test(m) ? m.split('-').map((x) => (/^(de|du|des|d|la|le|les|et)$/.test(x) ? x : x.charAt(0).toUpperCase() + x.slice(1))).join(' ') : m;
};

// Cherche par code-barres (8 à 14 chiffres) ou par nom.
// En mode strict, ne garde que les produits qui contiennent tous les mots importants du nom.
export async function chercher(texte, strict = false) {
  const code = texte.replace(/\s/g, '');
  const produits = /^\d{8,14}$/.test(code)
    ? [(await json(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${CHAMPS}`)).product]
    : ((await json(`https://search.openfoodfacts.org/search?langs=fr,en&page_size=50&q=${encodeURIComponent(texte)}`)).hits || []).filter(estVin);
  const sur = (u) => typeof u === 'string' && u.startsWith('https://images.openfoodfacts.org/');
  const mots = simple(texte).split(/[^a-z0-9]+/).filter((m) => m.length > 2 && !/^(chateau|domaine|les|des|vin|\d+)$/.test(m));
  const colle = (p) => mots.length && mots.every((m) => simple(`${p.product_name} ${p.brands}`).includes(m));
  const photos = produits.filter((p) => p && sur(p.image_front_url) && (!strict || colle(p))).slice(0, 18).map((p) => ({
    nom: [p.product_name, [].concat(p.brands || []).join(', ').replace(/xx:/g, '')].filter(Boolean).join(' · '),
    vin: p.product_name || '',
    domaine: marque(p),
    couleur: teinte(p),
    vignette: sur(p.image_front_small_url) ? p.image_front_small_url : p.image_front_url.replace('.400.', '.200.'),
    image: p.image_front_url,
    exact: colle(p) ? 1 : 0,
  }));
  const notes = await Promise.all(photos.map((p) => qualite(p.vignette).catch(() => 0)));
  return photos.map((p, n) => ({ ...p, note: notes[n] }))
    .sort((a, b) => b.exact - a.exact || b.note - a.note).slice(0, 9);
}

// Note une vignette de 0 à 3 : bouteille entière (image haute et étroite) sur fond clair et uni.
async function qualite(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (!r.ok) return 0;
  const lien = URL.createObjectURL(await r.blob());
  try {
    const img = new Image();
    img.src = lien;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = 20; c.height = 40;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, 20, 40);
    const { data } = x.getImageData(0, 0, 20, 40);
    // De chaque côté du goulot, on doit voir le fond et non la bouteille.
    let clairs = 0;
    for (let l = 0; l < 10; l++) for (const k of [0, 1, 2, 17, 18, 19]) {
      const p = (l * 20 + k) * 4;
      if (Math.min(data[p], data[p + 1], data[p + 2]) > 215) clairs++;
    }
    const forme = Math.min(1, Math.max(0, (img.naturalHeight / img.naturalWidth - 1) / 1.5));
    return (clairs / 60) * 2 + forme;
  } finally { URL.revokeObjectURL(lien); }
}

export async function telecharger(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('image indisponible');
  return reduire(await r.blob());
}
