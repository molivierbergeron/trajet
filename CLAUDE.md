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

## Tableau de bord (Umbrella)

Ce repo a une fiche de statut : `status.json` à la racine. Elle alimente le tableau de bord
https://claude.ai/artifact/SgaTqQ5jkk6jEK5jBbjA7h (identifiant du produit : `trajet`).
Format et exemple : `dashboard-lab/app/data/trajet.json` dans le repo `molivierbergeron/Umbrella`.

**En début de session** : lis `status.json`, dis-moi en deux lignes où on en est et quelle est
la prochaine action proposée.

**À chaque commit que tu pousses**, dans le même commit :

1. Mets à jour `status.json` si quelque chose a changé pour l'utilisateur : une initiative
   terminée (statut `fait`, `done_on`, `result` en une phrase), une nouvelle initiative, un
   blocage, une décision prise ou nouvelle, la prochaine action (`next`), le cap (`posture`)
   ou la phrase « où on en est » (`headline`). Écris en français simple, sans jargon.
   Incrémente `plan.version`, mets `plan.updated_at` à l'heure actuelle et ajoute une ligne
   à `plan.changes`.
2. Régénère `history` à partir de `git log` (date, titre, numéro de PR ; sans les commits
   de robots ni les fusions) et `git.last_human_commit`.
   Commande : `python3 .claude/clarity/fiche.py .`
3. Après le push, écris la fiche dans la base du tableau de bord avec l'outil `ArtifactData` :
   `action: "set"`, `url` ci-dessus, `collection: "products"`, `doc_id: "trajet"`,
   `file_path: status.json`, en ajoutant le champ `synced_at` (heure actuelle, ISO 8601).
   Si l'outil n'est pas disponible (autre agent, session hors ligne), ne fais que l'étape 1 et 2 :
   la prochaine session Claude synchronisera.

Ne touche jamais aux priorités marquées `priorities_validated: true` sans me le demander.
