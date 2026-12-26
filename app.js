import { SUPABASE_URL, SUPABASE_CLE } from './config.js';
import { COULEURS, STADES, normaliser, periode, stade } from './garde.js';
import { accord, styles, suggerer } from './accords.js';
import { lire, ecrire, vider } from './stockage.js';
import { chercher, reduire, telecharger } from './photos.js';

const $ = (s) => document.querySelector(s);
const app = $('#app');
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const aujourdhui = () => new Date().toLocaleDateString('sv');
const dateFr = (d) => new Date(`${d}T12:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const pluriel = (n, magnum) => `${n} ${magnum ? 'magnum' : 'bouteille'}${n > 1 ? 's' : ''}`;

const sb = SUPABASE_URL && window.supabase.createClient(SUPABASE_URL, SUPABASE_CLE, { auth: { storageKey: 'cave-a-vin-auth' } });

const VIDE = { user: null, cave: null, caves: [], membres: [], bouteilles: [], sorties: [], photos: {}, attente: [], tri: 'nom' };
let etat = structuredClone(VIDE);
let filtre = { texte: '', couleur: '', boire: '' }; // `boire` : couleur choisie dans l'onglet À boire
let saisie = {}; // ajout : { ouvert, manuel, choix, trouve, cherche, texte }, voir completer()
let photoForm; // photo choisie dans le formulaire : undefined = inchangée, null = retirée
let connexion = 'entrer';

/* ---------- Données ---------- */

const sauver = () => ecrire('etat', etat).catch(() => message("Le téléphone n'arrive pas à enregistrer. Vérifie l'espace libre."));

// Chaque changement est appliqué tout de suite ici, puis envoyé dès qu'il y a du réseau.
async function changer(...ops) {
  for (const o of ops) appliquer(o);
  etat.attente.push(...ops);
  await sauver();
  synchroniser();
}

function appliquer({ table, op, id, donnees }) {
  if (table === 'vin_photos') {
    if (op === 'ajout') etat.photos[donnees.id] = donnees.image; else delete etat.photos[id];
    return;
  }
  const cle = table.slice(4);
  if (op === 'ajout') etat[cle].push(donnees);
  if (op === 'modif') Object.assign(etat[cle].find((l) => l.id === id) || {}, donnees);
  if (table === 'vin_sorties') {
    const s = op === 'ajout' ? donnees : etat.sorties.find((l) => l.id === id);
    const b = s && etat.bouteilles.find((l) => l.id === s.bouteille_id);
    if (b) b.quantite = Math.max(0, b.quantite + (op === 'ajout' ? -1 : 1));
  }
  if (op === 'suppr') etat[cle] = etat[cle].filter((l) => l.id !== id);
}

function envoyer({ table, op, id, donnees }) {
  const t = sb.from(table);
  if (op === 'ajout') return t.upsert(donnees, { onConflict: 'id', ignoreDuplicates: true });
  if (op === 'modif') return t.update(donnees).eq('id', id);
  return t.delete().eq('id', id);
}

const verifier = ({ data, error }) => { if (error) throw error; return data; };

async function toutLire(table) {
  const lignes = [];
  for (;;) {
    const page = verifier(await sb.from(table).select('*').order('id').range(lignes.length, lignes.length + 999));
    lignes.push(...page);
    if (page.length < 1000) return lignes;
  }
}

let enCours = false;
let aRefaire = false;
async function synchroniser() {
  if (!sb || !etat.user) return;
  if (enCours) { aRefaire = true; return; }
  enCours = true;
  const moi = etat.user.id;
  try {
    do {
      aRefaire = false;
      // Sans session valide on ne touche à rien : la copie du téléphone reste la référence.
      const { data } = await sb.auth.getSession();
      if (data.session?.user.id !== moi) return;
      while (etat.attente.length) {
        const { error, status } = await envoyer(etat.attente[0]);
        if (etat.user?.id !== moi) return;
        if (error) {
          // Refus définitif du serveur : inutile de réessayer, et ça bloquerait la suite.
          if (![400, 403, 409].includes(status)) throw error;
          console.error('Modification refusée', etat.attente[0], error);
          message("Une modification a été refusée et n'a pas été enregistrée.");
        }
        etat.attente.shift();
        await sauver();
      }
      const maCave = verifier(await sb.rpc('vin_ma_cave'));
      const [caves, membres, bouteilles, sorties] = [
        verifier(await sb.from('vin_caves').select('*')), verifier(await sb.from('vin_membres').select('*')),
        await toutLire('vin_bouteilles'), await toutLire('vin_sorties'),
      ];
      const utiles = new Set(bouteilles.map((b) => b.photo).filter(Boolean));
      const manquantes = [...utiles].filter((id) => !etat.photos[id]);
      const recues = {};
      for (let i = 0; i < manquantes.length; i += 30) {
        const lot = verifier(await sb.from('vin_photos').select('id,image').in('id', manquantes.slice(i, i + 30)));
        for (const p of lot) recues[p.id] = p.image;
      }
      if (etat.user?.id !== moi) return;
      if (etat.attente.length) { aRefaire = true; continue; } // modifié entre-temps : on recommence
      const photos = Object.fromEntries(Object.entries({ ...etat.photos, ...recues }).filter(([id]) => utiles.has(id)));
      const cave = caves.some((c) => c.id === etat.cave) ? etat.cave : maCave;
      Object.assign(etat, { caves, membres, bouteilles, sorties, photos, cave });
      await sauver();
      // Ne pas effacer ce que la personne est en train de saisir.
      if (!app.querySelector('form') && !document.querySelector('dialog[open]')) afficher();
    } while (aRefaire);
  } catch (e) {
    console.warn('Synchronisation reportée', e);
  } finally {
    enCours = false;
    indicateur();
  }
}

/* ---------- Affichage ---------- */

let minuterie;
function message(texte, bouton, action) {
  const m = $('#message');
  m.innerHTML = `<span>${esc(texte)}</span>${bouton ? `<button type="button">${esc(bouton)}</button>` : ''}`;
  if (bouton) m.querySelector('button').onclick = () => { m.hidden = true; action(); };
  m.hidden = false;
  clearTimeout(minuterie);
  minuterie = setTimeout(() => { m.hidden = true; }, bouton ? 9000 : 5000);
}

function indicateur() {
  const i = $('#attente');
  if (!i) return;
  i.hidden = !etat.attente.length;
  i.textContent = 'Modifications gardées sur ce téléphone, envoyées dès que possible.';
}

const enCave = () => etat.bouteilles.filter((b) => b.cave_id === etat.cave && b.quantite > 0);
const compter = (l) => l.reduce((n, b) => n + b.quantite, 0);
const stadeDe = (b) => stade(periode(b));

// D'où vient la période affichée.
function provenance(p, b) {
  if (p.manuel) return 'Dates saisies à la main.';
  const base = p.source
    ? `Source : ${p.source}, durée moyenne pour ce type de vin.`
    : "Estimation générale, sans source précise. Mets l'appellation dans le nom du vin pour l'affiner.";
  const annee = p.petiteAnnee ? ` Durée raccourcie : ${b.millesime} est une petite année dans cette région.` : '';
  return `${base}${annee} Tu peux corriger les dates avec « Modifier ».`;
}

// Photo du vin, ou à défaut une vraie bouteille du même type.
const TYPES = ['rouge', 'blanc', 'rose', 'effervescent', 'liquoreux'];
const photoDe = (b) => etat.photos[b.photo] || `images/${TYPES.includes(b.couleur) ? b.couleur : 'rouge'}.jpg`;

function periodeTexte(p) {
  return p.de >= p.fin ? `à boire en ${p.fin}` : `à boire de ${p.de} à ${p.fin}`;
}

const tuile = (b, etape) => `<li><a href="#vin/${esc(b.id)}">
  <img src="${esc(photoDe(b))}" alt="" loading="lazy" width="480" height="480">
  <strong>${esc(b.nom)}</strong>
  <span>${b.millesime || 'Sans millésime'}</span><span class="nombre">${pluriel(b.quantite, b.magnum)}</span>${etape ? `<span>${etat.tri === 'lieu' ? esc(b.emplacement || 'Sans emplacement') : STADES[stadeDe(b)]}</span>` : ''}</a></li>`;
const TRIS = {
  nom: ['Nom', () => 0],
  boire: ['Date à boire', (a, b) => periode(a).fin - periode(b).fin],
  annee: ['Année', (a, b) => (a.millesime || 9999) - (b.millesime || 9999)],
  lieu: ['Emplacement', (a, b) => !a.emplacement - !b.emplacement || (a.emplacement || '').localeCompare(b.emplacement || '', 'fr', { numeric: true })],
};
const liste = (l, etape) => `<ul class="grille">${l.map((b) => tuile(b, etape)).join('')}</ul>`;

const ICONES = {
  boire: '<path d="M7 3h10l1 6a6 6 0 0 1-12 0zM12 15v6M8 21h8M6.5 9h11"/>',
  cave: '<path d="M4 4h16v16H4zM4 12h16M12 4v16"/>',
  ajouter: '<path d="M12 4v16M4 12h16"/>',
  compte: '<path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c1-4 4-5.500 7.5-5.5s6.5 1.5 7.5 5.5"/>',
  retour: '<path d="M15 5l-7 7 7 7"/>',
};
const icone = (n) => `<svg class="icone" viewBox="0 0 24 24" aria-hidden="true">${ICONES[n]}</svg>`;

// Les écrans sans onglet (fiche, modification, compte) ont un bouton de retour.
function page(onglet, titre, contenu, classe = '') {
  const lien = (h, t) => `<a href="#${h}"${onglet === h ? ' aria-current="page"' : ''}>${icone(h)}${t}</a>`;
  document.title = titre && titre !== 'Ma cave' ? `${titre} - Ma cave` : 'Ma cave';
  app.innerHTML = `<div class="ecran ${classe}"><header>${onglet ? '' : `<button class="rond" data-action="retour" aria-label="Retour">${icone('retour')}</button>`}
      ${titre ? `<h1>${titre}</h1>` : ''}<a class="rond" href="#compte" aria-label="Compte">${icone('compte')}</a></header>
    <p id="attente" hidden></p><main>${contenu}</main></div>
    <nav aria-label="Navigation">${lien('boire', 'À boire')}${lien('cave', 'Ma cave')}${lien('ajouter', 'Ajouter')}</nav>`;
  indicateur();
}

const puces = (action, couleurs, choix) => `<div class="puces">${[['', 'Tout'], ...couleurs].map(([v, t]) => `<button type="button" data-action="${action}" data-v="${v}" aria-pressed="${choix === v}">${t}</button>`).join('')}</div>`;

const VUES = {
  boire() {
    const tout = enCave().sort((a, b) => periode(a).fin - periode(b).fin);
    const couleurs = Object.entries(COULEURS).filter(([c]) => tout.some((b) => b.couleur === c));
    if (!couleurs.some(([c]) => c === filtre.boire)) filtre.boire = '';
    const l = tout.filter((b) => !filtre.boire || b.couleur === filtre.boire);
    const groupe = (s, titre) => {
      const g = l.filter((b) => stadeDe(b) === s);
      return g.length ? `<section><h2>${titre} <small>${compter(g)}</small></h2>${liste(g)}</section>` : '';
    };
    const pret = groupe('fin', 'À boire vite') + groupe('apogee', "À l'apogée")
      + groupe('declin', 'En déclin') + groupe('jeunesse', 'Déjà buvables');
    const jeunes = l.filter((b) => stadeDe(b) === 'jeune').length;
    page('boire', 'À boire', !l.length ? accueil()
      : `<p class="aide">${pluriel(compter(tout))} en cave</p>${couleurs.length > 1 ? puces('couleur-boire', couleurs, filtre.boire) : ''}
        ${pret || "<p class=\"rien\">Rien n'est prêt pour l'instant.</p>"}
        ${jeunes ? `<p class="aide">Les vins trop jeunes sont dans <a href="#cave">Ma cave</a>.</p>` : ''}`);
  },

  cave() {
    if (!enCave().length) return page('cave', 'Ma cave', accueil());
    page('cave', 'Ma cave', `<input type="search" id="recherche" aria-label="Rechercher" placeholder="Rechercher un vin, un lieu, une année" value="${esc(filtre.texte)}">
      ${puces('couleur', Object.entries(COULEURS), filtre.couleur)}
      <label class="tri">Trier par<select id="tri">${Object.entries(TRIS).map(([c, [t]]) => `<option value="${c}"${c === etat.tri ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
      <div id="resultats"></div>`);
    resultats();
  },

  vin(id) {
    const b = etat.bouteilles.find((x) => x.id === id);
    if (!b) { location.hash = 'cave'; return; }
    const p = periode(b);
    const s = stade(p);
    const un = b.magnum ? 'un magnum' : 'une bouteille';
    const debut = Math.min(p.de, new Date().getFullYear(), b.millesime || p.de);
    const total = Math.max(p.fin, new Date().getFullYear()) + 1 - debut;
    const x = (an) => `${((an - debut) / total) * 100}%`;
    const info = (t, v) => (v ? `<dt>${t}</dt><dd>${esc(v)}</dd>` : '');
    page('', '', `<div class="couverture"><img src="${esc(photoDe(b))}" alt="">
        <h1>${esc(b.nom)}</h1><p class="millesime">${b.millesime || 'Sans millésime'}</p>
        <p>${esc([COULEURS[b.couleur], b.appellation].filter(Boolean).join(' · '))}</p>
        <p class="stock">${b.quantite ? pluriel(b.quantite, b.magnum) : 'Plus en stock'}</p></div>
      <section class="moment"><h2>${periodeTexte(p).replace('à', 'À')}</h2><p>${STADES[s]}</p></section>
      <div class="${b.quantite ? 'deux' : 'seul'}">${b.quantite ? '<button class="grand" data-action="boire">J\'ai bu ' + un + '</button>' : ''}
        <button data-action="rajouter">Ajouter ${un}</button></div>
      <section class="garde"><h2>Garde</h2>
        <div class="frise" aria-hidden="true"><i class="buvable" style="left:${x(p.de)};width:calc(${x(p.fin + 1)} - ${x(p.de)})"></i>
          <i class="ideal" style="left:${x(p.apogeeDe)};width:calc(${x(p.apogeeA + 1)} - ${x(p.apogeeDe)})"></i>
          <i class="ici" style="left:${x(new Date().getFullYear() + 0.5)}"></i></div>
        <p>Apogée ${p.apogeeDe === p.apogeeA ? `en ${p.apogeeA}` : `de ${p.apogeeDe} à ${p.apogeeA}`}. Le trait blanc marque cette année.</p>
        <p class="aide">${provenance(p, b)}</p></section>
      ${aTable(b)}
      <dl>${info('En cave depuis', dateFr(b.entree))}${info('Emplacement', b.emplacement)}${info('Notes', b.notes)}</dl>
      ${etat.photos[b.photo] ? '' : `<p class="aide">Photo d'illustration. <a href="#modifier/${esc(b.id)}">Ajouter la vraie photo</a></p>`}
      <div class="deux"><a class="bouton" href="#modifier/${esc(b.id)}">Modifier</a><button data-action="supprimer">Supprimer</button></div>`, 'fiche');
  },

  ajouter() { formulaire({ quantite: 1, entree: aujourdhui() }); },
  modifier(id) {
    const b = etat.bouteilles.find((x) => x.id === id);
    if (b) formulaire(b); else location.hash = 'cave';
  },

  compte() {
    const cave = etat.caves.find((c) => c.id === etat.cave);
    const chef = cave?.proprietaire === etat.user.id;
    const autres = etat.membres.filter((m) => m.cave_id === etat.cave && m.user_id !== etat.user.id);
    const nomCave = (c) => (c.proprietaire === etat.user.id ? 'Ma cave'
      : `Cave de ${etat.membres.find((m) => m.cave_id === c.id && m.user_id === c.proprietaire)?.email || 'un proche'}`);
    const bues = etat.sorties.filter((s) => s.cave_id === etat.cave)
      .sort((a, b) => b.bue_le.localeCompare(a.bue_le) || String(b.cree_le).localeCompare(String(a.cree_le)));
    page('', 'Compte', `<p class="aide">Connecté avec ${esc(etat.user.email)}</p>
      ${etat.caves.length > 1 ? `<label>Cave affichée<select id="choix-cave">${etat.caves.map((c) => `<option value="${c.id}"${c.id === etat.cave ? ' selected' : ''}>${esc(nomCave(c))}</option>`).join('')}</select></label>` : ''}
      <section><h2>Bouteilles bues <small>${bues.length}</small></h2>
        ${bues.length ? `<ul class="bues">${bues.map((s) => `<li><strong>${esc(s.nom)} ${s.millesime || ''}</strong><span>${dateFr(s.bue_le)}${s.note ? ` · ${s.note}/5` : ''}</span>${s.commentaire ? `<span>${esc(s.commentaire)}</span>` : ''}</li>`).join('')}</ul>` : '<p class="aide">Aucune pour l\'instant.</p>'}</section>
      ${chef ? `<section><h2>Partager ma cave</h2><p class="aide">La personne doit déjà avoir un compte. Elle pourra voir et modifier ta cave.</p>
        ${autres.map((m) => `<p class="membre">${esc(m.email)} <button data-action="retirer" data-v="${m.user_id}">Retirer</button></p>`).join('')}
        <div class="partage"><input id="partage" type="email" aria-label="E-mail de la personne" placeholder="Son e-mail"><button data-action="partager">Partager</button></div></section>` : ''}
      <button data-action="sortir">Se déconnecter</button>
      <p class="aide">Photos des bouteilles : Open Food Facts (ODbL, images CC BY-SA, fond retouché). Repères de garde et millésimes : Guide Hachette des vins, iDealwine, La Compagnie des Bonnes Bouteilles (2024). Températures et cépages : Guide Hachette des vins.</p>`);
  },
};

const accueil = () => `<div class="rien"><p>Ta cave est vide.</p><a class="bouton grand" href="#ajouter">Ajouter une première bouteille</a></div>`;

function resultats() {
  const mots = normaliser(filtre.texte).split(' ').filter(Boolean);
  const l = enCave().filter((b) => (!filtre.couleur || b.couleur === filtre.couleur)
    && mots.every((m) => normaliser(`${b.nom} ${b.appellation || ''} ${b.millesime || ''} ${b.emplacement || ''}`).includes(m)))
    .sort((a, b) => TRIS[etat.tri][1](a, b) || a.nom.localeCompare(b.nom, 'fr') || (a.millesime || 0) - (b.millesime || 0));
  $('#resultats').innerHTML = l.length ? `<p class="aide">${pluriel(compter(l))}</p>${liste(l, true)}` : '<p class="rien">Aucun vin ne correspond.</p>';
}

function formulaire(b) {
  photoForm = undefined;
  saisie = { manuel: !!b.id };
  const propositions = '<div id="propositions"></div>';
  const v = (c) => esc(b[c]);
  const an = new Date().getFullYear();
  const lieux = {}; // emplacements de la cave, du plus utilisé au moins utilisé
  for (const { cave_id, emplacement } of etat.bouteilles) if (cave_id === etat.cave && emplacement) lieux[emplacement] = (lieux[emplacement] || 0) + 1;
  const choix = Object.keys(lieux).sort((x, y) => lieux[y] - lieux[x]).slice(0, 6);
  page(b.id ? '' : 'ajouter', b.id ? 'Modifier' : 'Ajouter', `<form id="vin" data-id="${v('id')}" novalidate>
    <div class="saisie"><label>Nom du vin<input name="nom" required maxlength="200" value="${v('nom')}" autocomplete="off"></label>
      <div id="noms" hidden></div></div>
    <p id="reconnu" class="reconnu" aria-live="polite" hidden></p>${b.id ? '' : propositions}
    <fieldset id="couleurs"><legend>Couleur</legend><div class="puces">${Object.entries(COULEURS).map(([c, t]) => `<label><input type="radio" name="couleur" value="${c}"${b.couleur === c ? ' checked' : ''}><span>${t}</span></label>`).join('')}</div></fieldset>
    <label id="domaine">Nom de domaine (facultatif)<input name="appellation" list="domaines" value="${v('appellation')}" autocomplete="off"></label>
    <datalist id="domaines">${[...new Set(etat.bouteilles.map((x) => x.appellation).filter(Boolean))].map((d) => `<option value="${esc(d)}">`).join('')}</datalist>
    <div class="deux"><label>Année du vin<input name="millesime" type="number" inputmode="numeric" min="1800" max="${an}" value="${v('millesime')}" placeholder="Vide si absente"></label>
      <label>Nombre<input name="quantite" type="number" inputmode="numeric" min="${b.id ? 0 : 1}" max="9999" required value="${v('quantite')}"></label></div>
    <fieldset><legend>Format</legend><div class="puces">${[['', 'Bouteille'], ['1', 'Magnum']].map(([f, t]) => `<label><input type="radio" name="magnum" value="${f}"${!!b.magnum === !!f ? ' checked' : ''}><span>${t}</span></label>`).join('')}</div></fieldset>
    <p id="apercu" class="apercu" aria-live="polite"></p>
    <label>En cave depuis<input name="entree" type="date" required max="${aujourdhui()}" value="${v('entree')}"></label>
    <div class="lieux"><label>Emplacement<input name="emplacement" value="${v('emplacement')}" placeholder="Ex. Étagère 2"></label>
      ${choix.map((l) => `<button type="button" data-action="lieu" data-v="${esc(l)}">${esc(l)}</button>`).join('')}</div>
    <fieldset class="photo"><legend>Photo</legend><div id="photo"></div>${b.id ? propositions : ''}
      <div class="deux"><label class="bouton">Prendre une photo<input type="file" id="fichier" accept="image/*"></label>
      <button type="button" data-action="chercher-photo">Autre recherche</button></div></fieldset>
    <details${b.boire_de || b.boire_jusqua || b.notes ? ' open' : ''}><summary>Corriger les dates, ajouter une note</summary>
      <div class="deux"><label>À boire à partir de<input name="boire_de" type="number" inputmode="numeric" min="1800" max="2300" value="${v('boire_de')}" placeholder="Année"></label>
      <label>À boire jusqu'en<input name="boire_jusqua" type="number" inputmode="numeric" min="1800" max="2300" value="${v('boire_jusqua')}" placeholder="Année"></label></div>
      <label>Notes<textarea name="notes" rows="3">${v('notes')}</textarea></label></details>
    <button class="grand">Enregistrer</button></form>`);
  completer();
  apercuPhoto(etat.photos[b.photo]);
  proposer($('#vin')); // un vin déjà enregistré sans photo reçoit aussi des propositions
}

function lireFormulaire() {
  const f = Object.fromEntries(new FormData($('#vin')));
  const n = (x) => (x === '' || x === undefined ? null : Number(x));
  return {
    nom: f.nom.trim(), couleur: f.couleur, appellation: f.appellation.trim() || null, millesime: n(f.millesime),
    quantite: n(f.quantite), magnum: !!f.magnum, entree: f.entree, emplacement: f.emplacement.trim() || null,
    boire_de: n(f.boire_de), boire_jusqua: n(f.boire_jusqua), notes: f.notes.trim() || null,
  };
}

function apercu() {
  const b = lireFormulaire();
  const pret = b.couleur && (b.nom || b.appellation) && (!b.millesime || b.millesime >= 1800);
  $('#apercu').hidden = !pret;
  $('#apercu').textContent = pret ? `${periode(b).manuel ? 'Tes dates' : 'Estimation'} : ${periodeTexte(periode(b))}` : '';
}

// Ajout : la couleur et le domaine viennent d'abord de la bouteille choisie, de la cave ou de l'appellation.
// On ne les demande que s'ils restent inconnus (`ouvert`) ou si la personne veut les corriger (`manuel`).
function completer() {
  const form = $('#vin');
  const nom = form.nom.value.trim();
  let couleurs = [];
  if (!saisie.manuel) {
    const connu = nom && etat.bouteilles.filter((x) => x.cave_id === etat.cave && normaliser(x.nom) === normaliser(nom)).at(-1);
    const deNom = styles(nom);
    const appellation = deNom.nom ? deNom : styles(saisie.choix?.vin || '');
    couleurs = [saisie.choix?.couleur || connu?.couleur].filter(Boolean);
    if (!couleurs.length) couleurs = appellation.couleurs;
    const enLigne = couleurs.length ? null : saisie.trouve;
    if (enLigne) couleurs = enLigne.couleurs;
    const domaine = saisie.choix?.domaine || connu?.appellation || enLigne?.domaine || '';
    if (couleurs.length || !saisie.ouvert) {
      form.appellation.value = domaine;
      const actuelle = form.couleur.value;
      for (const x of form.couleur) x.checked = couleurs.length === 1 ? x.value === couleurs[0] : x.value === actuelle && couleurs.includes(actuelle);
    }
    const texte = couleurs.length ? `<span>${esc(couleurs.length === 1
      ? [appellation.nom, COULEURS[couleurs[0]], domaine].filter(Boolean).join(' · ') : `${appellation.nom ? `${appellation.nom} : c` : 'C'}hoisis la couleur`)}</span><button type="button" data-action="manuel">Corriger</button>` : '';
    // Réécrire à l'identique ferait perdre un appui en cours sur « Corriger ».
    if (saisie.texte !== texte) { saisie.texte = texte; $('#reconnu').innerHTML = texte; }
  }
  const tout = saisie.manuel || (saisie.ouvert && !couleurs.length);
  $('#reconnu').hidden = saisie.manuel || !couleurs.length;
  $('#couleurs').hidden = !tout && couleurs.length < 2;
  $('#domaine').hidden = !tout;
  for (const x of form.couleur) x.closest('label').hidden = !tout && !couleurs.includes(x.value);
  apercu();
  return couleurs.length > 0;
}

// Appellations et vins déjà saisis, au fil de la frappe.
function apercuNoms() {
  const { debut, noms } = suggerer($('#vin').nom.value, [...new Set(etat.bouteilles.map((x) => x.nom))]);
  const zone = $('#noms');
  zone.hidden = !noms.length;
  zone.innerHTML = noms.map((n) => `<button type="button" data-action="nom" data-v="${esc(debut + n)}">${esc(n)}</button>`).join('');
  zone.scrollTop = 0;
}

function apercuPhoto(src) {
  $('#photo').innerHTML = src ? `<img src="${esc(src)}" alt="Photo de la bouteille"><button type="button" data-action="retirer-photo">Retirer</button>` : '';
}

// Cherche la bouteille dès que le nom est saisi, sans jamais en choisir une à la place de la personne.
async function proposer(form) {
  const nom = form.nom.value.trim();
  const ajout = !form.dataset.id;
  const zone = $('#propositions');
  if (ajout && nom && saisie.cherche === nom) return;
  saisie.cherche = nom;
  zone.innerHTML = '';
  const rien = () => { zone.innerHTML = ''; if (nom) { saisie.ouvert = true; completer(); } };
  if (nom.length < 4 || !navigator.onLine || $('#photo').innerHTML) return rien();
  const inconnu = ajout && !completer();
  zone.innerHTML = `<p>Recherche de la bouteille…</p>${inconnu ? '<button type="button" data-action="aucune">Remplir moi-même</button>' : ''}`;
  const photos = await chercher(nom, true).catch(() => []);
  // Le nom a changé ou la personne a déjà continué sans attendre.
  if (!zone.isConnected || form.nom.value.trim() !== nom || !zone.innerHTML) return;
  if (!photos.length) return rien();
  if (inconnu) {
    // Ce que toutes les bouteilles trouvées ont en commun est rempli sans rien demander.
    const domaines = [...new Set(photos.map((p) => p.domaine).filter(Boolean))];
    saisie.trouve = { couleurs: Object.keys(COULEURS).filter((c) => photos.some((p) => p.couleur === c)), domaine: domaines.length === 1 && !dejaDit(nom, domaines[0]) ? domaines[0] : '' };
    saisie.ouvert = true;
    completer();
  }
  if ($('#photo').innerHTML) { zone.innerHTML = ''; return; }
  zone.innerHTML = `<p>C'est l'une de ces bouteilles ?</p><div class="photos">${photos.slice(0, 6).map(vignette).join('')}</div>`;
}

const vignette = (p) => `<button type="button" data-image="${esc(p.image)}" data-couleur="${esc(p.couleur)}" data-domaine="${esc(p.domaine)}" data-vin="${esc(p.vin)}"><img src="${esc(p.vignette)}" alt=""><span>${esc(p.nom)}</span></button>`;

const dejaDit = (nom, domaine) => normaliser(nom).includes(normaliser(domaine)) || normaliser(domaine).includes(normaliser(nom));

async function choisirPhoto({ image: url, couleur, domaine, vin }) {
  const form = $('#vin');
  $('#propositions').innerHTML = '';
  if (!form.dataset.id) {
    if (!form.nom.value.trim()) form.nom.value = vin.slice(0, 200);
    saisie = { ...saisie, ouvert: true, manuel: false, choix: { couleur, vin, domaine: dejaDit(form.nom.value, domaine) ? '' : domaine } };
    if (!completer()) form.appellation.value ||= saisie.choix.domaine; // couleur inconnue : on la demande
  }
  const image = await telecharger(url);
  if ($('#vin') !== form) return;
  photoForm = image;
  apercuPhoto(photoForm);
}

async function enregistrer(form) {
  const b = lireFormulaire();
  if (!b.nom) { form.nom.focus(); return message('Il manque le nom du vin.'); }
  if (!b.couleur) { saisie.ouvert = true; completer(); $('#couleurs').scrollIntoView({ block: 'center' }); return message('Choisis la couleur.'); }
  const faux = [...form.elements].find((e) => e.willValidate && !e.checkValidity());
  if (faux) { faux.closest('details')?.setAttribute('open', ''); return faux.reportValidity(); }
  if (b.boire_de && b.boire_jusqua && b.boire_jusqua < b.boire_de) return message("La fin ne peut pas être avant le début.");
  if (!etat.cave) return message("Connecte-toi une première fois à Internet pour créer ta cave.");
  const ancien = etat.bouteilles.find((x) => x.id === form.dataset.id);
  const cave_id = ancien?.cave_id || etat.cave;
  const ops = [];
  if (photoForm !== undefined) {
    b.photo = photoForm ? crypto.randomUUID() : null;
    if (photoForm) ops.push({ table: 'vin_photos', op: 'ajout', donnees: { id: b.photo, cave_id, image: photoForm } });
    if (ancien?.photo) ops.push({ table: 'vin_photos', op: 'suppr', id: ancien.photo });
  }
  const id = ancien?.id || crypto.randomUUID();
  if (ancien) {
    // On n'envoie que ce qui change, pour ne pas écraser la modification d'un autre membre.
    const donnees = Object.fromEntries(Object.entries(b).filter(([c, val]) => (ancien[c] ?? (c === 'magnum' ? false : null)) !== val));
    if (Object.keys(donnees).length) ops.push({ table: 'vin_bouteilles', op: 'modif', id, donnees });
  } else ops.push({ table: 'vin_bouteilles', op: 'ajout', donnees: { id, cave_id, ...b } });
  await changer(...ops);
  if (ancien && avant === `#vin/${id}`) { // la fiche est juste derrière : on y revient, sans la mettre deux fois dans l'historique
    addEventListener('hashchange', () => message('Modifié.'), { once: true });
    return history.back();
  }
  message(ancien ? 'Modifié.' : 'Ajouté à la cave.');
  history.replaceState(null, '', `#vin/${id}`);
  afficher();
  scrollTo(0, 0);
}

function dialogue(html) {
  const d = document.createElement('dialog');
  d.innerHTML = html;
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', (e) => { if (e.target.closest('[data-fermer]')) d.close(); });
  document.body.append(d);
  d.showModal();
  return d;
}

function aTable(b) {
  const a = accord(b);
  const ligne = (t, v) => (v ? `<dt>${t}</dt><dd>${esc(v)}</dd>` : '');
  return `<section class="garde"><h2>À table</h2>
    ${a.gout ? `<p>${esc(a.gout)}.</p>` : ''}
    <dl>${ligne('Avec', a.plats[0].toUpperCase() + a.plats.slice(1))}${ligne('Servir à', `${a.temperature} °C`)}${ligne(a.cepages.includes(',') ? 'Cépages habituels' : 'Cépage habituel', a.cepages)}</dl>
    <p class="aide">${a.precis ? `Style habituel de l'appellation ${esc(a.nom)}.` : `Conseil général pour cette couleur${a.nom ? ` (${esc(a.nom)})` : ''}.`}${a.lien ? ` <a href="${a.lien}" target="_blank" rel="noopener">En savoir plus</a>` : ''}</p></section>`;
}

async function rajouter(b) {
  const changerNombre = async (n) => {
    // La synchronisation peut avoir remplacé la liste entre-temps : on relit la quantité.
    const actuel = etat.bouteilles.find((x) => x.id === b.id);
    if (!actuel) return;
    const quantite = Math.min(9999, Math.max(0, actuel.quantite + n));
    await changer({ table: 'vin_bouteilles', op: 'modif', id: b.id, donnees: { quantite } });
    afficher();
  };
  await changerNombre(1);
  message(b.magnum ? 'Magnum ajouté.' : 'Bouteille ajoutée.', 'Annuler', () => changerNombre(-1));
}

function boire(b) {
  const d = dialogue(`<form><h2>${b.magnum ? 'Magnum bu' : 'Bouteille bue'}</h2><p>${esc(b.nom)} ${b.millesime || ''}</p>
    <fieldset><legend>Ta note (facultatif)</legend><div class="puces">${[1, 2, 3, 4, 5].map((n) => `<label><input type="radio" name="note" value="${n}"><span>${n}</span></label>`).join('')}</div></fieldset>
    <label>Commentaire (facultatif)<textarea name="commentaire" rows="2"></textarea></label>
    <button class="grand">Valider</button><button type="button" data-fermer>Annuler</button></form>`);
  d.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    d.close();
    const id = crypto.randomUUID();
    await changer({ table: 'vin_sorties', op: 'ajout', donnees: {
      id, cave_id: b.cave_id, bouteille_id: b.id, nom: b.magnum ? `${b.nom} (magnum)` : b.nom, millesime: b.millesime ?? null, bue_le: aujourdhui(),
      note: Number(f.get('note')) || null, commentaire: f.get('commentaire').trim() || null, cree_le: new Date().toISOString(),
    } });
    afficher();
    message(b.magnum ? 'Magnum retiré de la cave.' : 'Bouteille retirée de la cave.', 'Annuler', async () => {
      await changer({ table: 'vin_sorties', op: 'suppr', id });
      afficher();
    });
  });
}

function chercherPhoto() {
  const d = dialogue(`<form><h2>Chercher une photo</h2>
    <label>Nom du vin ou code-barres<input name="q" value="${esc($('#vin').nom.value)}"></label>
    ${'BarcodeDetector' in window ? '<label class="bouton">Photographier le code-barres<input type="file" accept="image/*" capture="environment"></label>' : ''}
    <button class="grand">Chercher</button><div class="photos"></div>
    <p class="aide">Surtout utile pour les vins de supermarché. Pour les autres, prends plutôt une photo.</p>
    <button type="button" data-fermer>Fermer</button></form>`);
  const zone = d.querySelector('.photos');
  const form = d.querySelector('form');
  d.querySelector('input[type=file]')?.addEventListener('change', async (e) => {
    try {
      const [c] = await new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a'] }).detect(await createImageBitmap(e.target.files[0]));
      if (!c) throw new Error('illisible');
      form.q.value = c.rawValue;
      form.requestSubmit();
    } catch { zone.innerHTML = '<p>Code-barres illisible. Tu peux taper les chiffres.</p>'; }
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!form.q.value.trim()) return;
    zone.innerHTML = '<p>Recherche…</p>';
    try {
      const l = await chercher(form.q.value.trim());
      zone.innerHTML = l.length ? l.map(vignette).join('')
        : '<p>Aucune photo trouvée.</p>';
    } catch { zone.innerHTML = '<p>Recherche impossible pour le moment. Vérifie la connexion.</p>'; }
  });
  zone.addEventListener('click', async (e) => {
    const choix = e.target.closest('[data-image]')?.dataset;
    if (!choix) return;
    try {
      await choisirPhoto(choix);
      d.close();
    } catch { zone.innerHTML = "<p>Cette photo n'a pas pu être téléchargée.</p>"; }
  });
}

/* ---------- Connexion ---------- */

const GOOGLE = '<svg viewBox="0 0 48 48" width="24" height="24" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';

function ecranConnexion() {
  const nouveau = connexion === 'creer';
  app.innerHTML = `<main class="connexion"><div class="intro"><img src="icones/icone-192.png" alt="" width="96" height="96"><h1>Ma cave</h1></div>
    ${sb ? `<button class="google" data-action="google">${GOOGLE}Continuer avec Google</button><p class="ou">ou</p><form id="connexion"><label>E-mail<input name="email" type="email" required autocomplete="email"></label>
      <label>Mot de passe<input name="mdp" type="password" required minlength="6" autocomplete="${nouveau ? 'new-password' : 'current-password'}"></label>
      <button class="grand">${nouveau ? 'Créer mon compte' : 'Se connecter'}</button></form>
      <button data-action="basculer">${nouveau ? "J'ai déjà un compte" : 'Créer un compte'}</button>`
    : "<p>L'app n'est pas encore reliée à Supabase : remplis <code>config.js</code>.</p>"}</main>`;
}

async function connecter(form) {
  const bouton = form.querySelector('button');
  const identifiants = { email: form.email.value.trim(), password: form.mdp.value };
  bouton.disabled = true;
  try {
    const { data, error } = connexion === 'creer'
      ? await sb.auth.signUp({ ...identifiants, options: { emailRedirectTo: location.href.split('#')[0] } })
      : await sb.auth.signInWithPassword(identifiants);
    if (error) {
      message({
        invalid_credentials: 'E-mail ou mot de passe incorrect.',
        user_already_exists: 'Cet e-mail a déjà un compte. Connecte-toi.',
        weak_password: 'Mot de passe trop simple, choisis-en un plus long.',
        email_not_confirmed: "Confirme d'abord ton e-mail avec le lien reçu.",
        signup_disabled: 'La création de compte est désactivée dans Supabase.',
        over_email_send_rate_limit: "Trop d'e-mails envoyés. Réessaie plus tard.",
      }[error.code] || (error.status ? `Connexion refusée : ${error.message}` : 'Pas de connexion Internet.'));
    } else if (data.session) await ouvrir(data.session.user);
    else if (data.user?.identities?.length === 0) message('Cet e-mail a déjà un compte. Connecte-toi.');
    else message('Compte créé. Ouvre le lien reçu par e-mail pour le confirmer.');
  } finally { bouton.disabled = false; }
}

async function ouvrir(user) {
  if (etat.user?.id === user.id) return;
  etat = { ...structuredClone(VIDE), user: { id: user.id, email: user.email } };
  await sauver();
  if (!location.hash) history.replaceState(null, '', '#boire');
  afficher();
  await synchroniser();
  if (!etat.cave) message("La cave n'a pas pu être chargée. Vérifie la connexion.");
}

async function sortir() {
  if (etat.attente.length && !confirm("Des modifications ne sont pas encore envoyées et seront perdues. Se déconnecter quand même ?")) return;
  etat = structuredClone(VIDE);
  await vider();
  connexion = 'entrer';
  history.replaceState(null, '', location.pathname);
  afficher();
  await sb.auth.signOut({ scope: 'local' });
}

/* ---------- Actions ---------- */

const courant = () => etat.bouteilles.find((b) => b.id === location.hash.split('/')[1]);

const ACTIONS = {
  retour() { if (aNavigue) history.back(); else location.hash = 'cave'; },
  async google() {
    if (!navigator.onLine) return message('Pas de connexion Internet.');
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } },
    });
    if (error) message('Connexion avec Google impossible pour le moment.');
  },
  basculer() { connexion = connexion === 'creer' ? 'entrer' : 'creer'; ecranConnexion(); },
  couleur(v, bouton) {
    filtre.couleur = v;
    bouton.parentNode.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === bouton));
    resultats();
  },
  'couleur-boire'(v) { filtre.boire = v; afficher(); },
  boire() { boire(courant()); },
  rajouter() { rajouter(courant()); },
  async supprimer() {
    const b = courant();
    if (!confirm(`Supprimer « ${b.nom} » de la cave ? Si tu l'as bue, utilise plutôt « J'ai bu une bouteille ».`)) return;
    await changer(...(b.photo ? [{ table: 'vin_photos', op: 'suppr', id: b.photo }] : []), { table: 'vin_bouteilles', op: 'suppr', id: b.id });
    location.hash = 'cave';
  },
  nom(v) {
    const form = $('#vin');
    form.nom.value = v;
    $('#noms').hidden = true;
    delete saisie.choix;
    delete saisie.trouve;
    completer();
    proposer(form);
  },
  lieu(v) { $('#vin').emplacement.value = v; },
  manuel() { saisie.manuel = true; completer(); },
  aucune() { $('#propositions').innerHTML = ''; saisie.ouvert = true; completer(); },
  'chercher-photo': chercherPhoto,
  'retirer-photo'() { photoForm = null; apercuPhoto(); },
  async partager() {
    const email = $('#partage').value.trim();
    if (!email) return;
    const { data, error } = await sb.rpc('vin_partager', { adresse: email });
    if (error) return message('Partage impossible pour le moment. Vérifie la connexion.');
    message(data ? 'Cave partagée.' : "Aucun compte avec cet e-mail. La personne doit d'abord créer le sien.");
    synchroniser();
  },
  async retirer(id) {
    const { error } = await sb.from('vin_membres').delete().eq('cave_id', etat.cave).eq('user_id', id);
    if (error) return message('Impossible pour le moment. Vérifie la connexion.');
    synchroniser();
  },
  sortir,
};

document.addEventListener('click', (e) => {
  if ($('#noms') && !e.target.closest('.saisie')) $('#noms').hidden = true;
  const b = e.target.closest('[data-action]');
  if (b) ACTIONS[b.dataset.action](b.dataset.v, b);
  const photo = e.target.closest('#propositions [data-image]');
  if (photo) choisirPhoto(photo.dataset).catch(() => message("Cette photo n'a pas pu être téléchargée."));
});
app.addEventListener('submit', (e) => {
  e.preventDefault();
  if (e.target.id === 'vin') enregistrer(e.target);
  if (e.target.id === 'connexion') connecter(e.target);
});
let pause; // attend la fin de la frappe avant de chercher
app.addEventListener('input', (e) => {
  if (e.target.id === 'recherche') { filtre.texte = e.target.value; resultats(); }
  if (e.target.form?.id === 'vin') apercu();
  if (e.target.name === 'nom' && e.target.form?.id === 'vin') {
    const form = e.target.form;
    apercuNoms();
    delete saisie.choix;
    delete saisie.trouve;
    completer();
    clearTimeout(pause);
    if (!form.dataset.id) pause = setTimeout(() => { if (form.isConnected) proposer(form); }, 900);
  }
  // Champs remplis à la main : ils ne sont plus modifiés automatiquement.
  if (/^(couleur|appellation)$/.test(e.target.name) && !$('#domaine').hidden) saisie.manuel = true;
});
app.addEventListener('focusin', (e) => {
  if ($('#noms') && !e.target.closest('.saisie')) $('#noms').hidden = true;
});
app.addEventListener('change', async (e) => {
  if (e.target.name === 'nom' && e.target.form?.id === 'vin') proposer(e.target.form);
  if (e.target.id === 'tri') { etat.tri = e.target.value; resultats(); sauver(); }
  if (e.target.id === 'choix-cave') { etat.cave = e.target.value; await sauver(); afficher(); }
  if (e.target.id === 'fichier' && e.target.files[0]) {
    try { photoForm = await reduire(e.target.files[0]); apercuPhoto(photoForm); $('#propositions').innerHTML = ''; } catch { message("Cette image n'a pas pu être lue."); }
  }
});

function afficher() {
  if (!etat.user) return ecranConnexion();
  const [vue, id] = location.hash.slice(1).split('/');
  (Object.hasOwn(VUES, vue) ? VUES[vue] : VUES.boire)(id);
}

let aNavigue = false;
let avant = ''; // écran précédent
const places = {}; // où on en était dans chaque liste
history.scrollRestoration = 'manual';
window.addEventListener('hashchange', (e) => {
  aNavigue = true;
  avant = new URL(e.oldURL).hash;
  places[avant || '#boire'] = scrollY;
  $('#message').hidden = true;
  document.querySelector('dialog[open]')?.close();
  afficher();
  // En quittant une fiche, on retrouve la liste là où on l'avait laissée.
  scrollTo(0, (/^#(vin|modifier)\//.test(avant) && /^#(cave|boire)?$/.test(location.hash) && places[location.hash || '#boire']) || 0);
});
window.addEventListener('online', synchroniser);
document.addEventListener('visibilitychange', () => { if (!document.hidden) synchroniser(); });

const retourGoogle = new URLSearchParams(location.hash.slice(1) || location.search);
etat = { ...structuredClone(VIDE), ...(await lire('etat').catch(() => null)) };
afficher();
if (retourGoogle.has('error')) {
  history.replaceState(null, '', location.pathname);
  message("La connexion avec Google n'a pas abouti. Réessaie.");
}
// Le retour de Google arrive ici avec une session déjà ouverte.
sb?.auth.onAuthStateChange((type, session) => { if (session && !etat.user) setTimeout(() => ouvrir(session.user)); });
synchroniser();
navigator.serviceWorker?.register('sw.js');
navigator.storage?.persist?.();
