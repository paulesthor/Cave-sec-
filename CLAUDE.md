# Ma cave : reprise du projet

PWA de cave à vin pour une famille (3 personnes environ, pas forcément à l'aise avec la technique). Voir `README.md` pour les fichiers et la mise en route.

## Décisions
- Interface en français, grands boutons, bordeaux en couleur principale, grille façon albums Spotify : photo, puis nom et année dessous. De vraies photos partout, pas de bouteilles dessinées.
- Style sobre voulu : aplats bordeaux, une seule police (Figtree), un seul arrondi, contenu centré (les champs de formulaire restent alignés à gauche). Pas de dégradé, d'ombre, d'étiquette colorée, de slogan ni de phrase de remplissage.
- Comptes par Google ou par e-mail et mot de passe, inscription ouverte, une cave par personne, partage possible.
- Le champ affiché « Nom de domaine » (facultatif) est stocké dans la colonne `appellation`. L'estimation lit d'abord l'appellation dans le nom du vin.
- Ajout d'un vin : le nom d'abord. Couleur et domaine sont remplis d'après la cave, l'appellation ou la bouteille choisie (Open Food Facts) ; ils ne sont demandés que si rien n'est trouvé.
- « À table » (`accords.js`) : textes écrits pour l'app. Ne jamais recopier ceux du Guide Hachette (reproduction interdite), seulement les faits et un lien.
- Hors ligne complet : la copie du téléphone reste affichée et les modifications partent au retour du réseau.
- HTML/CSS/JS sans compilation ni dépendance à installer.
- Inspiré de Cellarion pour les idées seulement : son code est sous AGPL, ne rien en copier.

## Mise en ligne
- https://paulesthor.github.io/Cave-sec-/ : GitHub Pages publie la branche par défaut à chaque push. Augmenter `CACHE` dans `sw.js` à chaque version.

## Supabase
- Projet partagé avec l'app musicale Spoty-Lolo (`ikkhvkgcxvlpqejvvuot`). Ne toucher qu'aux objets `vin_*` : `playlists`, `partitions` et les comptes appartiennent aussi à l'autre app.
- `supabase/schema.sql` est appliqué. Toute évolution se fait dans ce fichier, qui doit rester relançable sans danger.
- Les réglages d'authentification sont communs aux deux apps : demander avant de les changer.
- Confirmation par e-mail désactivée (choix assumé, vaut aussi pour Spoty-Lolo).
- Aucun jeton ni clé secrète dans ce dépôt.

## Reste à faire
- Pas de « mot de passe oublié ».
- Faire relire les règles de `garde.js` sans source (`e(...)`).
