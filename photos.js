// Photos : appareil photo du téléphone, ou base ouverte Open Food Facts (ODbL, images CC BY-SA).
const CHAMPS = 'code,product_name,brands,image_front_url,image_front_small_url';

// Réduit une image à 480 px de haut en JPEG, soit quelques dizaines de Ko.
export async function reduire(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const e = Math.min(1, 480 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * e));
    c.height = Math.max(1, Math.round(img.naturalHeight * e));
    const x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.72);
  } finally { URL.revokeObjectURL(url); }
}

const json = async (url) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (r.status === 404) return {};
  if (!r.ok) throw new Error(`Open Food Facts ${r.status}`);
  return r.json();
};

// Cherche par code-barres (8 à 14 chiffres) ou par nom.
export async function chercher(texte) {
  const code = texte.replace(/\s/g, '');
  const produits = /^\d{8,14}$/.test(code)
    ? [(await json(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${CHAMPS}`)).product]
    : (await json(`https://search.openfoodfacts.org/search?page_size=24&q=${encodeURIComponent(texte)}`)).hits || [];
  const sur = (u) => typeof u === 'string' && u.startsWith('https://images.openfoodfacts.org/');
  return produits.filter((p) => p && sur(p.image_front_url)).slice(0, 9).map((p) => ({
    nom: [p.product_name, [].concat(p.brands || []).join(', ').replace(/xx:/g, '')].filter(Boolean).join(' · '),
    vignette: sur(p.image_front_small_url) ? p.image_front_small_url : p.image_front_url,
    image: p.image_front_url,
  }));
}

export async function telecharger(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('image indisponible');
  return reduire(await r.blob());
}
