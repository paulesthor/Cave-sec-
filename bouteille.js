// Bouteilles dessinées, affichées quand un vin n'a pas de photo.
const BORDEAUX = 'M42 8h16v32c0 9 13 10 13 25v63a6 6 0 0 1-6 6H35a6 6 0 0 1-6-6V65c0-15 13-16 13-25z';
const BOURGOGNE = 'M43 8h14v28c0 15 19 23 19 43v49a6 6 0 0 1-6 6H30a6 6 0 0 1-6-6V79c0-20 19-28 19-43z';
const FORMES = { rouge: BORDEAUX, blanc: BOURGOGNE, rose: BORDEAUX, effervescent: BOURGOGNE, liquoreux: BORDEAUX };

export function dessin(couleur, millesime) {
  const c = FORMES[couleur] ? couleur : 'rouge';
  const large = FORMES[c] === BOURGOGNE;
  const coiffe = c === 'effervescent' ? 'M42 6h16v30l5 12H37l5-12z' : 'M41 6h18v22H41z';
  return `<svg class="flacon dessin ${c}" viewBox="0 0 100 140" aria-hidden="true">
    <path class="verre" d="${FORMES[c]}"/><path class="coiffe" d="${coiffe}"/>
    <path class="etiquette" d="M${large ? 24 : 29} 82h${large ? 52 : 42}v36h-${large ? 52 : 42}z"/>
    <path class="filet" d="M${large ? 30 : 34} 88h${large ? 40 : 32}M${large ? 30 : 34} 112h${large ? 40 : 32}"/>
    <text x="50" y="105" text-anchor="middle">${Number(millesime) || 'NM'}</text></svg>`;
}
