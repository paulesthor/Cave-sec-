# Ma cave

PWA de gestion de cave à vin : stock, date d'entrée, photos et estimation de la période à boire. Fonctionne hors ligne.

## Mise en route

1. **Base** : dans Supabase, *SQL Editor*, coller et exécuter `supabase/schema.sql`. Il ne crée que des objets `vin_*`.
2. **Clés** : dans `config.js`, mettre l'URL du projet et la clé **publique** (`publishable` ou `anon`). Jamais la clé `secret` ou `service_role`.
3. **Comptes** : si *Authentication > Sign In / Providers > Email > Confirm email* est activé, ajouter l'adresse de l'app dans *Authentication > URL Configuration > Redirect URLs*.
4. **Hébergement** : fichiers statiques, sans compilation, à servir en HTTPS.

## Fichiers

- `garde.js` : règles de garde par appellation et couleur, à ajuster librement
- `accords.js` : goût, plats, température par appellation, et noms proposés à la saisie
- `app.js` : écrans et synchronisation ; `stockage.js` : copie sur le téléphone ; `photos.js` : photos
- `images/` : photos d'illustration des vins sans photo ; `polices/` : Newsreader et Figtree (licence OFL)
- `sw.js` : fonctionnement hors ligne (ajouter tout nouveau fichier à la liste `FICHIERS`)

Tests : `npm test`

## Sources

- `images/cave.jpg` : StockSnap, CC0
- Bouteilles types de `images/` : Open Food Facts, CC BY-SA, détourées sur un fond uni. Produits 3175529644909 (rouge), 3250390052814 (blanc), 3256220584401 (rosé), 3256223411223 (champagne), 3245390059499 (doux)
- Photos en ligne : Open Food Facts, ODbL, images CC BY-SA
- Durées de garde (`garde.js`) : Guide Hachette des vins par appellation (`H`), tableaux « les trois âges » d'iDealwine (`I`) ; les règles sans source sont des ordres de grandeur
- « À table » (`accords.js`) : descriptions rédigées pour l'app ; températures et cépages d'après les fiches du Guide Hachette, avec un lien vers chacune
- Petites années : tableau des millésimes du Guide Hachette ; 2024 : La Compagnie des Bonnes Bouteilles
