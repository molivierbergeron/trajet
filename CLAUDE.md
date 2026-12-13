# Règles de travail pour ce projet (« Métro ou REM ? »)

Le propriétaire n'est pas développeur et ne lit pas le code. Il est très visuel.

- Répondre en français, **conclusion d'abord**, puis le raisonnement.
- Montrer les structures et logiques en **schéma ou tableau**, pas en paragraphe.
- Sollicite-le seulement pour les décisions produit qui comptent, avec options, compromis et effort. Le reste : trancher et le dire.
- **Design : toujours proposer trois options visuelles (maquettes) avant d'appliquer un changement de design**
  (couleurs, mise en page, formulation de la réponse principale). Ajouté à sa demande le 13 déc. 2026.
- Ne jamais présumer que tout va bien : source muette = « pas de données », jamais « normal ».
- Aucune clé secrète dans le dépôt ; la clé STM vit seulement dans le Worker Cloudflare.
- Tests : `npm test`.
- Ce dépôt (`trajet`, public) est la source de vérité : site à la racine (GitHub Pages), relais dans `worker/`. L'adresse personnelle ne doit jamais y figurer (elle se saisit sur le téléphone). L'ancien dépôt privé `transit` est archivé.
