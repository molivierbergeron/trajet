// =============================================================================
//  Relais « Métro ou REM ? »  (Cloudflare Worker, un seul fichier)
//
//  Rôle : interroger la STM (métro) et rem.info (REM), appliquer l'arbre de
//  décision, et répondre en JSON à la page. La clé STM reste ici, jamais dans
//  la page.
//
//  Réglages (dans Cloudflare → Worker → Settings → Variables) :
//    STM_API_KEY      (secret)  ta clé STM (« Client ID »)
//    ALLOWED_ORIGIN   ex. "https://TONNOM.github.io" (vide = tout le monde)
//    ALLOW_SCENARIOS  "1" seulement pour tester des pannes simulées
// =============================================================================

const STM_URL = 'https://api.stm.info/pub/od/i3/v2/messages/etatservice';
const REM_URL = 'https://rem.info/fr/se-deplacer/etat-du-service';
const CACHE_SECONDS = 60;      // on n'interroge pas STM/REM plus d'1 fois/min
const TIMEOUT_MS = 6000;

// Les 5 segments, dans l'ordre du trajet.
export const SEGMENTS = [
  { id: 'bleue_tronc', group: 'commun', label: 'Bleue : Fabre → Jean-Talon' },
  { id: 'orange',      group: 'metro',  label: 'Orange : Jean-Talon → Berri-UQAM' },
  { id: 'verte',       group: 'metro',  label: 'Verte : Berri-UQAM → McGill' },
  { id: 'bleue_rem',   group: 'rem',    label: 'Bleue : Jean-Talon → Édouard-Montpetit' },
  { id: 'rem',         group: 'rem',    label: 'REM : Édouard-Montpetit → McGill' },
];
const SHORT = {
  bleue_tronc: 'Bleue (Fabre → Jean-Talon)',
  orange: 'Orange',
  verte: 'Verte',
  bleue_rem: 'Bleue (Jean-Talon → Édouard-Montpetit)',
  rem: 'REM',
};

// ----------------------------------------------------------------------------
//  1. DÉCISION  (fonction pure : même entrée → même réponse, facile à tester)
//     st = { bleue_tronc:{state,detail}, orange:{…}, verte:{…}, bleue_rem:{…}, rem:{…} }
//     state ∈ 'ok' | 'disrupted' | 'unknown'
//
//  Résultat : { choice, level, headline, reason, details[] }
//    level  good   = tout est normal            → « Au choix »            (carte verte)
//           warn   = problème confirmé          → « Prends le X »         (carte rouge)
//           bad    = les deux trajets touchés   →                          (carte rouge foncé)
//           nodata = pas de données (≠ panne)   → « Préférence métro / REM » (carte mauve)
//  Pas de données sur un trajet → on recommande l'autre (celui qui fonctionne).
//  Si on ne peut pas départager (tout inconnu, ou seule la bleue commune), on recommande le MÉTRO.
// ----------------------------------------------------------------------------
const NAME = {   // « Pas de données sur … »
  bleue_tronc: 'la bleue (Fabre → Jean-Talon)',
  orange: 'l\'orange',
  verte: 'la verte',
  bleue_rem: 'la bleue (après Jean-Talon)',
  rem: 'le REM',
};

export function decide(st) {
  const S = (id) => st[id]?.state ?? 'unknown';
  const bad = (id) => S(id) === 'disrupted';
  const unk = (id) => S(id) === 'unknown';
  const ids = SEGMENTS.map((x) => x.id);
  const cause = (id) => `${SHORT[id]} : ${st[id]?.detail || 'perturbation'}`;
  const noData = (list) => 'Pas de données sur ' + list.map((id) => NAME[id]).join(' ni sur ');
  const why = (list) => list.map((id) => bad(id) ? cause(id) : `${SHORT[id]} : pas de données`);

  const MET = ['orange', 'verte'];
  const REM = ['bleue_rem', 'rem'];
  const metBad = MET.filter(bad);
  const remBad = REM.filter(bad);
  const remUnk = REM.filter(unk);
  const metUnk = MET.filter(unk);

  // A. Bleue entre Fabre et Jean-Talon perturbée : les deux trajets sont touchés.
  if (bad('bleue_tronc')) {
    const rest = decide({ ...st, bleue_tronc: { state: 'ok' } });
    const tip = rest.choice === 'rem' ? 'le REM' : rest.choice === 'metro' ? 'le métro' : null;
    return {
      choice: 'both', level: 'bad', headline: 'Ligne bleue perturbée',
      reason: cause('bleue_tronc'),
      details: [...(tip ? [`Si tu pars quand même, ${tip} est le choix le moins risqué.`] : []),
        'Les deux trajets passent par la bleue entre Fabre et Jean-Talon.'],
      advice: rest.choice,
    };
  }
  // B. Problème sur la voie REM → métro (mais les deux touchés si le métro l'est aussi).
  if (remBad.length) {
    if (metBad.length) {
      return { choice: 'both', level: 'bad', headline: 'Les deux sont touchés',
        reason: cause(remBad[0]), details: why([...remBad, ...metBad]) };
    }
    return { choice: 'metro', level: 'warn', headline: 'Prends le métro',
      reason: cause(remBad[0]), details: why([...remBad, ...metUnk]) };
  }
  // C. Pas de données sur le REM → métro par prudence (sauf si le métro est en panne).
  if (remUnk.length) {
    if (metBad.length) {
      return { choice: 'both', level: 'bad', headline: 'Attention',
        reason: `${cause(metBad[0])}. ${noData(remUnk)}.`, details: why([...metBad, ...remUnk]) };
    }
    return { choice: 'metro', level: 'nodata', headline: 'Préférence métro',
      reason: noData(remUnk), details: why([...remUnk, ...metUnk]) };
  }
  // D. La voie REM est vérifiée normale. Le métro est en panne → REM.
  if (metBad.length) {
    return { choice: 'rem', level: 'warn', headline: 'Prends le REM',
      reason: cause(metBad[0]), details: why([...metBad, ...metUnk]) };
  }
  // E. Pas de données (rien en panne confirmée) → on recommande le trajet qui FONCTIONNE.
  //    Ici la voie REM est vérifiée normale : si c'est le métro qui manque de données → REM.
  const missing = [...metUnk, ...(unk('bleue_tronc') ? ['bleue_tronc'] : [])];
  if (metUnk.length) {
    return { choice: 'rem', level: 'nodata', headline: 'Préférence REM',
      reason: noData(missing), details: why(missing) };
  }
  //    Seule la bleue commune manque : les deux trajets sont touchés pareil → métro par défaut.
  if (missing.length) {
    return { choice: 'metro', level: 'nodata', headline: 'Préférence métro',
      reason: noData(missing), details: why(missing) };
  }
  // F. Tout est normal.
  return { choice: 'either', level: 'good', headline: 'Au choix', reason: '', details: [] };
}

// ----------------------------------------------------------------------------
//  2. LECTURE DES SOURCES
// ----------------------------------------------------------------------------

// REM : on lit la page publique rem.info. Repère stable observé :
//   <span class="live-network-status__tab-title">Réseau</span>
//   <span aria-label="service normal"></span>
// Seul le libellé exact « service normal » donne « ok ». Tout ce qui ressemble à
// un problème donne « perturbé ». Tout le reste (page changée…) donne « inconnu ».
export function parseRem(html) {
  const notes = [];
  const re = /<div class="live-network-status__alert-content elevator"[\s\S]*?<h4>([^<]+)<\/h4>/g;
  let m;
  while ((m = re.exec(html))) {
    const station = m[1].trim();
    if (/mcgill|douard-montpetit/i.test(station)) notes.push(`Ascenseur hors service à ${station}`);
  }
  const tab = html.match(
    /live-network-status__tab-title">\s*R(?:é|&eacute;|e)seau\s*<\/span>\s*<span[^>]*aria-label="([^"]*)"/i);
  if (!tab) return { state: 'unknown', detail: 'page REM non reconnue', notes };
  const label = tab[1].trim();
  if (/^service normal$/i.test(label)) return { state: 'ok', notes };
  if (/perturb|interromp|interrupt|ralent|panne|arr[êe]t|incident|ferm|retard|suspend/i.test(label))
    return { state: 'disrupted', detail: label, notes };
  return { state: 'unknown', detail: `libellé REM inattendu : « ${label.slice(0, 60)} »`, notes };
}

// STM : API i3 v2 /etatservice (format observé sur une vraie réponse, 13 déc. 2026).
//   { header:{timestamp}, alerts:[ { active_periods:{start,end}, informed_entities:[…],
//     header_texts:[{language,text}], description_texts:[{language,text}] } ] }
// - Métro : lignes 1 = verte, 2 = orange, 4 = jaune, 5 = bleue (les autobus ont d'autres numéros).
// - Alerte « de ligne » : entités = { route_short_name } sans stop_code ; texte « Service normal du métro »
//   quand tout va bien. Tout autre texte actif sur la ligne est traité comme une perturbation.
// - Alerte « d'arrêt » : route_short_name + stop_code (ex. accès fermé). On ne s'en sert que si le texte
//   dit que la station elle-même est fermée / le service interrompu.
// Règle d'or : pas d'alerte « Service normal » pour la ligne = « inconnu », jamais « normal ».
const STM_LINES = {
  bleue_tronc: { line: '5', stops: ['10552', '10272'] },                                   // Fabre, Jean-Talon
  bleue_rem:   { line: '5', stops: ['10272', '10546', '10544', '10542', '10540', '10538'] }, // Jean-Talon … Édouard-Montpetit
  orange:      { line: '2', stops: ['10272', '10270', '10268', '10266', '10264', '10262', '10146'] }, // Jean-Talon … Berri-UQAM
  verte:       { line: '1', stops: ['10146', '10144', '10142', '10140'] },                  // Berri-UQAM … McGill
};
const STM_MAX_AGE_S = 15 * 60;

const stripHtml = (t) => String(t).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const frText = (arr) => stripHtml((arr?.find((x) => x.language === 'fr') ?? arr?.[0])?.text ?? '');
const fmtSince = (startSec, nowSec) => {
  const d = new Date(startSec * 1000);
  const opts = { timeZone: 'America/Toronto', hourCycle: 'h23' };
  const parts = new Intl.DateTimeFormat('fr-CA', { ...opts, hour: 'numeric', minute: '2-digit' }).formatToParts(d);
  const g = (t) => parts.find((x) => x.type === t)?.value ?? '';
  const hm = `${g('hour')} h ${g('minute')}`;
  if (nowSec - startSec < 20 * 3600) return `depuis ${hm}`;
  return `depuis le ${new Intl.DateTimeFormat('fr-CA', { ...opts, day: 'numeric', month: 'short' }).format(d)}, ${hm}`;
};
const STATION_CLOSED = /(station|service).{0,40}(ferm|interromp|suspend)|(ferm|interromp|suspend).{0,40}(station|service)/i;
const ACCESS_ONLY = /acc[èe]s|[ée]dicule|ascenseur|escalier/i;

export function parseStm(json, nowSec = Date.now() / 1000) {
  if (!json || !Array.isArray(json.alerts)) throw new Error('format de réponse STM non reconnu');
  const ts = Number(json.header?.timestamp);
  if (!ts) throw new Error('réponse STM sans horodatage');
  if (nowSec - ts > STM_MAX_AGE_S) throw new Error('données STM trop vieilles');

  const active = json.alerts.filter((a) => {
    const p = a.active_periods ?? {};
    return (p.start == null || p.start <= nowSec + 60) && (p.end == null || p.end >= nowSec);
  }).map((a) => ({
    a,
    routes: new Set((a.informed_entities ?? []).map((e) => e.route_short_name).filter(Boolean)),
    stops: new Set((a.informed_entities ?? []).map((e) => e.stop_code).filter(Boolean)),
    text: frText(a.description_texts),
    start: a.active_periods?.start,
  }));

  const states = {};
  for (const [id, { line, stops }] of Object.entries(STM_LINES)) {
    const lineAlerts = active.filter((x) => x.routes.has(line) && x.stops.size === 0);
    const stationClosed = active.filter((x) => x.routes.has(line)
      && [...x.stops].some((c) => stops.includes(c))
      && STATION_CLOSED.test(x.text) && !ACCESS_ONLY.test(x.text));
    const abnormal = [...lineAlerts.filter((x) => !/^service normal/i.test(x.text)), ...stationClosed];
    if (abnormal.length) {
      const x = abnormal[0];
      const since = x.start ? ` ${fmtSince(x.start, nowSec)}` : '';
      states[id] = { state: 'disrupted', detail: `${x.text.slice(0, 90)}${x.text.length > 90 ? '…' : ''}${since ? ' —' + since : ''}` };
    } else if (lineAlerts.some((x) => /^service normal/i.test(x.text))) {
      states[id] = { state: 'ok' };
    } else {
      states[id] = { state: 'unknown', detail: 'aucune alerte de ligne reçue' };
    }
  }
  return { states, asOf: new Date(ts * 1000).toISOString() };
}

// ----------------------------------------------------------------------------
//  3. RÉSEAU
// ----------------------------------------------------------------------------
async function fetchT(url, init = {}) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try { return await fetch(url, { ...init, signal: ctl.signal }); }
  finally { clearTimeout(t); }
}

async function cachedText(url, init, ctx) {
  const cache = globalThis.caches?.default;
  const key = new Request(url);
  if (cache) {
    const hit = await cache.match(key);
    if (hit) return { text: await hit.text(), fetchedAt: hit.headers.get('x-fetched-at') };
  }
  const res = await fetchT(url, init);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const text = await res.text();
  const fetchedAt = new Date().toISOString();
  if (cache && ctx?.waitUntil) {
    ctx.waitUntil(cache.put(key, new Response(text, {
      headers: { 'cache-control': `max-age=${CACHE_SECONDS}`, 'x-fetched-at': fetchedAt },
    })));
  }
  return { text, fetchedAt };
}

const UNKNOWN = (detail) => ({ state: 'unknown', detail });

async function loadStm(env, ctx) {
  const states = {};
  const src = { name: 'STM', ok: false };
  try {
    if (!env.STM_API_KEY) throw new Error('clé STM absente');
    const { text, fetchedAt } = await cachedText(STM_URL,
      { headers: { accept: 'application/json', apiKey: env.STM_API_KEY } }, ctx);
    src.fetchedAt = fetchedAt;
    const parsed = parseStm(JSON.parse(text));
    Object.assign(states, parsed.states);
    src.asOf = parsed.asOf;
    src.ok = true;
  } catch (e) {
    src.error = String(e.message || e);
    for (const id of ['bleue_tronc', 'orange', 'verte', 'bleue_rem']) states[id] = UNKNOWN('source STM indisponible');
  }
  return { states, src };
}

async function loadRem(ctx) {
  const src = { name: 'REM', ok: false };
  try {
    const { text, fetchedAt } = await cachedText(REM_URL, { headers: { accept: 'text/html' } }, ctx);
    src.fetchedAt = fetchedAt;
    const r = parseRem(text);
    src.ok = r.state !== 'unknown';
    if (!src.ok) src.error = r.detail;
    return { state: { state: r.state, detail: r.detail }, notes: r.notes, src };
  } catch (e) {
    src.error = String(e.message || e);
    return { state: UNKNOWN('source REM indisponible'), notes: [], src };
  }
}

// ----------------------------------------------------------------------------
//  4. PANNES SIMULÉES (pour tester ; actif seulement si ALLOW_SCENARIOS=1)
// ----------------------------------------------------------------------------
const OK = { state: 'ok' };
const BASE = { bleue_tronc: OK, orange: OK, verte: OK, bleue_rem: OK, rem: OK };
export const SCENARIOS = {
  normal: {},
  rem_en_panne: { rem: { state: 'disrupted', detail: 'ralentissement depuis 8 h 12' } },
  orange_en_panne: { orange: { state: 'disrupted', detail: 'arrêt de service depuis 8 h 05' } },
  verte_en_panne: { verte: { state: 'disrupted', detail: 'retards depuis 8 h 20' } },
  bleue_tronc_en_panne: { bleue_tronc: { state: 'disrupted', detail: 'incident voyageur depuis 8 h 31' } },
  bleue_rem_en_panne: { bleue_rem: { state: 'disrupted', detail: 'ralentissement depuis 8 h 40' } },
  orange_inconnu: { orange: { state: 'unknown', detail: 'source STM indisponible' } },
  rem_inconnu: { rem: { state: 'unknown', detail: 'source REM indisponible' } },
  stm_inconnu: Object.fromEntries(['bleue_tronc', 'orange', 'verte', 'bleue_rem']
    .map((id) => [id, { state: 'unknown', detail: 'source STM indisponible' }])),
  tout_inconnu: Object.fromEntries(SEGMENTS.map((s) => [s.id, { state: 'unknown', detail: 'source indisponible' }])),
  deux_options_touchees: {
    rem: { state: 'disrupted', detail: 'panne depuis 8 h 12' },
    orange: { state: 'disrupted', detail: 'arrêt de service depuis 8 h 05' },
  },
};

// ----------------------------------------------------------------------------
//  5. RÉPONSE HTTP
// ----------------------------------------------------------------------------
const oneLine = (a) =>
  a.choice === 'either' ? 'AU CHOIX'
    : `${a.headline.toUpperCase()}${a.reason ? ' — ' + a.reason : ''}`;

export async function buildReco(env, ctx, { scenario } = {}) {
  let states, sources, notes = [];
  if (scenario && env.ALLOW_SCENARIOS === '1' && SCENARIOS[scenario]) {
    states = { ...BASE, ...SCENARIOS[scenario] };
    sources = [{ name: 'SIMULATION', ok: true, fetchedAt: new Date().toISOString(), scenario }];
  } else {
    const [stm, rem] = await Promise.all([loadStm(env, ctx), loadRem(ctx)]);
    states = { ...stm.states, rem: rem.state };
    sources = [stm.src, rem.src];
    notes = rem.notes;
  }
  const answer = decide(states);
  answer.notes = notes;
  return {
    generatedAt: new Date().toISOString(),
    answer,
    segments: SEGMENTS.map((s) => ({ ...s, ...(states[s.id] ?? UNKNOWN()) })),
    sources,
    line: oneLine(answer),
  };
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const cors = {
      'access-control-allow-origin': env.ALLOWED_ORIGIN || '*',
      'access-control-allow-methods': 'GET, OPTIONS',
      'vary': 'Origin',
    };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (url.pathname === '/api/reco' || url.pathname === '/api/reco.txt') {
      const reco = await buildReco(env, ctx, {
        scenario: url.searchParams.get('scenario'),
      });
      const noStore = { 'cache-control': 'no-store' };
      if (url.pathname.endsWith('.txt'))
        return new Response(reco.line, { headers: { ...cors, ...noStore, 'content-type': 'text/plain; charset=utf-8' } });
      return new Response(JSON.stringify(reco), {
        headers: { ...cors, ...noStore, 'content-type': 'application/json; charset=utf-8' } });
    }
    return new Response('Relais « Métro ou REM ? » : utilise /api/reco', { status: 404, headers: cors });
  },
};
