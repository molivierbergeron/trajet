# Métro ou REM ? 🚇

Une page pour téléphone qui dit, en un coup d'œil, quel trajet prendre le matin :
**métro** (bleue → orange → verte) ou **REM** (bleue → Édouard-Montpetit → REM).

```
Téléphone ──► Page (racine)  ──►  Relais Cloudflare (worker/)  ──┬─► STM (métro, clé secrète)
 GitHub Pages                                                    └─► rem.info (REM)
```

## Comment la page décide

```
Tout est normal ──────────────────────────────────► « Au choix »                (vert)
Bleue Fabre→Jean-Talon perturbée ─────────────────► « Ligne bleue perturbée »   (rouge foncé)
REM ou bleue après Jean-Talon perturbée ──────────► « Prends le métro »          (rouge)
   … et le métro aussi ──────────────────────────► « Les deux sont touchés »    (rouge foncé)
Orange ou verte perturbée (REM normal) ───────────► « Prends le REM »            (rouge)
Pas de données sur le REM (aucune panne) ─────────► « Préférence métro »         (mauve)
Pas de données sur le métro (REM normal) ─────────► « Préférence REM »           (mauve)
```

Règles : une source muette = « pas de données », jamais « normal » ; quand il manque des données sur un trajet, on recommande l'autre (celui qui fonctionne) ; si on ne peut pas départager, le métro.
Le fichier `worker/worker.js` (fonction `decide`) contient cette logique ; `npm test` la vérifie sur les 243 combinaisons possibles.

## Ce que tu peux changer toi-même

| Je veux changer… | Où | Quoi |
|---|---|---|
| mon adresse de départ | sur le téléphone | lien « Adresse de départ » en bas de la page (jamais dans le code : le site est public) |
| la destination des boutons Maps | `config.js` | `metroDestination`, `remDestination` |
| le compteur GoatCounter | `config.js` | `goatcounter: 'https://TONCODE.goatcounter.com/count'` |
| l'adresse du relais | `config.js` | `apiUrl` |
| ma clé STM | Cloudflare → ton Worker → Settings → Variables | `STM_API_KEY` (secret). **Jamais dans un fichier du dépôt.** |

## Mise en service (une seule fois)

### 1. Le relais (Cloudflare, gratuit)
1. Crée un compte gratuit sur cloudflare.com, puis **Workers & Pages → Create → Worker**, nomme-le `trajet-check`, **Deploy**.
2. **Edit code** : efface tout, colle le contenu de `worker/worker.js`, **Deploy**.
3. **Settings → Variables and Secrets** : ajoute
   - `STM_API_KEY` : type **Secret**, ta clé (le « Client ID » du portail STM) ;
   - `ALLOWED_ORIGIN` : `https://TONNOM.github.io` (optionnel, mais conseillé) ;
4. Note l'adresse du Worker (`https://trajet-check.XXXX.workers.dev`) et mets-la dans `config.js` (`apiUrl`).
5. Test : ouvre `https://…workers.dev/api/reco.txt` dans Safari : tu dois lire une phrase.

### 2. La page (GitHub Pages)
Dépôt GitHub → **Settings → Pages → Deploy from a branch → `main` / dossier `/` (racine)**.
L'adresse est `https://molivierbergeron.github.io/trajet/`.

### 3. Sur l'écran d'accueil de l'iPhone
1. Ouvre l'adresse dans **Safari**. 2. Touche **Partager** (carré avec une flèche). 3. **Sur l'écran d'accueil** → **Ajouter**.

## Comment la STM est lue
Appel : `api.stm.info/pub/od/i3/v2/messages/etatservice` (en-tête `apiKey`). Format vérifié sur une vraie réponse :
- chaque ligne a une alerte « Votre ligne » qui dit **« Service normal du métro »** (lignes : 1 = verte, 2 = orange, 5 = bleue) ;
- tout autre texte actif sur la ligne est traité comme une **perturbation** ;
- pas d'alerte « Service normal » pour une ligne = **inconnu** ; réponse de plus de 15 min = **inconnu** ;
- les alertes d'accès fermé (édicule, ascenseur…) sont ignorées ; une station du trajet « fermée » est une perturbation.
- **Limite connue :** la STM donne l'état par ligne, pas par tronçon. Une alerte sur la bleue la marque perturbée
  sur tout ton trajet bleu, même si elle concerne un autre bout de la ligne : c'est volontairement prudent.
- **À confirmer à la première vraie panne :** je n'ai vu que l'état normal ; le libellé d'une panne reste à valider.

## Tester des pannes simulées
```
npm run dev        # puis ouvrir http://localhost:8787/?api=http://localhost:8787&scenario=rem_en_panne
```
Scénarios : `normal`, `orange_inconnu`, `rem_en_panne`, `orange_en_panne`, `verte_en_panne`, `bleue_tronc_en_panne`,
`bleue_rem_en_panne`, `rem_inconnu`, `stm_inconnu`, `tout_inconnu`, `deux_options_touchees`.
Pour tester une panne simulée : voir `worker/test/` (les scénarios se testent avec `npm test`).

## Version 2 : notification iPhone (seulement quand ça ne va pas)

```
Raccourcis (automatisation, lun-ven, 8 h 15)
   └─► Obtenir le contenu de l'URL  …/api/reco.txt
         └─► Si le texte COMMENCE PAR « AU CHOIX » ──► ne rien faire (silence)
             Sinon (panne OU pas de données) ───────► Afficher la notification
```

Réglages importants : **Exécuter immédiatement** (pas « Demander avant d'exécuter »), notifications de Raccourcis autorisées.
Une source muette n'est jamais « normale » : « Préférence métro/REM » déclenche donc aussi la notification.

Raccourci à l'écran d'accueil : même raccourci, bouton **Partager → Sur l'écran d'accueil**. Un tap = données fraîches, affichées en notification.

Fraîcheur : iOS ne permet pas de rafraîchir en continu en arrière-plan. La page se met à jour à chaque ouverture (puis chaque minute tant qu'elle reste ouverte) ; la notification, à l'heure choisie. Ajoute une 2e automatisation (ex. 8 h 45) pour un 2e contrôle.

## Limites à connaître
- La page REM est lue comme une page web : si rem.info change de design, la page affichera « inconnu » (et recommandera le métro) jusqu'à ce qu'on ajuste `parseRem`.
- Google Maps ne permet pas d'imposer un parcours : les deux boutons visent la station McGill (métro) et la station REM McGill. Vérifie sur ton téléphone qu'ils ouvrent bien ce que tu attends.
