# Ma cave : reprise du projet

PWA de cave à vin pour une famille (3 personnes environ, pas forcément à l'aise avec la technique). Voir `README.md` pour les fichiers et la mise en route.

## Décisions
- Interface en français, grands boutons, bordeaux en couleur principale, grille façon albums Spotify : photo, puis nom et année dessous.
- Comptes par e-mail et mot de passe, inscription ouverte, une cave par personne, partage possible.
- Hors ligne complet : la copie du téléphone reste affichée et les modifications partent au retour du réseau.
- HTML/CSS/JS sans compilation ni dépendance à installer.
- Inspiré de Cellarion pour les idées seulement : son code est sous AGPL, ne rien en copier.

## Supabase
- Projet partagé avec l'app musicale Spoty-Lolo (`ikkhvkgcxvlpqejvvuot`). Ne toucher qu'aux objets `vin_*` : `playlists`, `partitions` et les comptes appartiennent aussi à l'autre app.
- `supabase/schema.sql` est appliqué. Toute évolution se fait dans ce fichier, qui doit rester relançable sans danger.
- Les réglages d'authentification sont communs aux deux apps : demander avant de les changer.
- Aucun jeton ni clé secrète dans ce dépôt.

## Reste à faire
- Confirmation par e-mail encore active : sans SMTP configuré, les nouveaux comptes risquent de ne pas recevoir le lien. Décision en attente.
- Mise en ligne : pas encore faite. GitHub Pages demande un dépôt public avec l'offre gratuite.
- Pas de « mot de passe oublié ».
- Faire relire les durées de garde non marquées `[iD]` dans `garde.js`.
