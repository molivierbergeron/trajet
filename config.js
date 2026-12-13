// ============================================================================
//  RÉGLAGES — c'est ici que tu changes une adresse, le relais ou le compteur.
//  (Ne mets JAMAIS de clé secrète dans ce fichier : il est public.)
// ============================================================================
window.CONFIG = {
  // Adresse du relais Cloudflare (celle que Cloudflare te donne après le déploiement).
  // Tant qu'elle contient « REMPLACER », la page affiche « inconnu » partout.
  apiUrl: 'https://trajet-check.mo-bergeron.workers.dev',

  // Adresse de départ : PAS dans ce fichier (il est public). Elle se saisit une fois sur le téléphone
  // (lien « Adresse de départ » en bas de la page) et reste sur ce téléphone seulement.
  // Option 1 : on vise la station de métro McGill ; option 2 : la station REM McGill.
  // (Google Maps ne permet pas d'imposer un parcours ; viser la bonne station
  //  est le meilleur moyen de le forcer. À vérifier une fois sur ton téléphone.)
  metroDestination: 'Station de métro McGill, Montréal, QC',
  remDestination: 'Station REM McGill, Montréal, QC',

  // Compteur GoatCounter : l'adresse complète de ton compteur,
  // ex. 'https://TONCODE.goatcounter.com/count'. Vide = pas de compteur.
  goatcounter: 'https://mobergeron.goatcounter.com/count',

  // Au-delà de ce nombre de minutes, on avertit que les données sont vieilles.
  staleMinutes: 5,
};
