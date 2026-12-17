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
  // Destination du bouton « Voir les trajets ». Google Maps ne permet pas d'imposer métro ou REM :
  // il propose lui-même les meilleurs trajets en direct. (Essayé le 13 déc. : deux destinations
  // McGill donnaient exactement les mêmes trajets, d'où un seul bouton.)
  destination: 'Station de métro McGill, Montréal, QC',

  // Compteur GoatCounter : l'adresse complète de ton compteur,
  // ex. 'https://TONCODE.goatcounter.com/count'. Vide = pas de compteur.
  goatcounter: 'https://mobergeron.goatcounter.com/count',

  // Au-delà de ce nombre de minutes, on avertit que les données sont vieilles.
  staleMinutes: 5,

  // Sources de vérité : les pages officielles d'état du service que le relais lit.
  // `name` doit correspondre au nom que le relais donne à la source (« STM », « REM »).
  sources: [
    { name: 'STM', label: 'STM · métro', covers: 'Lignes bleue, orange et verte',
      url: 'https://www.stm.info/etat-du-service' },
    { name: 'REM', label: 'REM', covers: 'Édouard-Montpetit → McGill',
      url: 'https://rem.info/fr/se-deplacer/etat-du-service' },
  ],
};
