/* Page « Métro ou REM ? » : affiche simplement la réponse du relais. */
(function () {
  'use strict';
  var C = window.CONFIG;
  var $ = function (id) { return document.getElementById(id); };

  // --- Réglages locaux ----------------------------------------------------
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  var qs = new URLSearchParams(location.search);

  // Adresse du relais. Pour les tests, ?api=http://localhost:8787 (localhost seulement).
  var api = C.apiUrl;
  var override = qs.get('api');
  if (override && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(override)) api = override;
  var configured = api && api.indexOf('REMPLACER') === -1;

  // --- Compteur GoatCounter (seulement si configuré) -----------------------
  if (C.goatcounter) {
    var gc = document.createElement('script');
    gc.async = true; gc.src = '//gc.zgo.at/count.js';
    gc.setAttribute('data-goatcounter', C.goatcounter);
    document.head.appendChild(gc);
  }

  // --- Boutons Google Maps -------------------------------------------------
  // L'adresse de départ reste sur CE téléphone (localStorage) ; elle n'est jamais dans le code public.
  function askHome() {
    var h = window.prompt('Adresse de départ (gardée seulement sur ce téléphone) :', store('home') || '');
    if (h && h.trim()) store('home', h.trim());
    return store('home') || '';
  }
  function mapsUrl(dest) {
    return 'https://www.google.com/maps/dir/?api=1&travelmode=transit' +
      '&origin=' + encodeURIComponent(store('home') || '') + '&destination=' + encodeURIComponent(dest);
  }
  [['map-metro', C.metroDestination], ['map-rem', C.remDestination]].forEach(function (x) {
    var a = $(x[0]);
    a.href = mapsUrl(x[1]);
    a.addEventListener('click', function (e) {
      if (!store('home') && !askHome()) { e.preventDefault(); return; }   // pas d'adresse : on ne part pas
      a.href = mapsUrl(x[1]);
    });
  });
  $('home-btn').addEventListener('click', function () { askHome(); });

  // --- Rendu ---------------------------------------------------------------
  var LEVEL_KICKER = { good: '', warn: 'Problème', bad: 'Problème', nodata: 'Pas de données', loading: 'Chargement…' };
  var STATE_TEXT = { ok: '✓ Normal', disrupted: '⚠ Perturbé', unknown: '? Pas de données' };
  var GROUPS = [
    ['commun', 'Tronc commun'],
    ['metro', 'Option 1 · Métro'],
    ['rem', 'Option 2 · REM'],
  ];

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function fmtTime(d) {
    var p = new Intl.DateTimeFormat('fr-CA', { hour: 'numeric', minute: '2-digit', hourCycle: 'h23', timeZone: 'America/Toronto' })
      .formatToParts(d);
    var get = function (t) { var x = p.filter(function (q) { return q.type === t; })[0]; return x ? x.value : ''; };
    return get('hour') + ' h ' + get('minute');
  }

  var last = null;
  function render(reco, failed) {
    last = reco;
    var a = reco.answer;
    var box = $('answer');
    box.className = 'answer level-' + a.level;
    var kick = LEVEL_KICKER[a.level] || '';
    $('kicker').textContent = kick; $('kicker').hidden = !kick;
    $('headline').textContent = a.headline;
    var why = a.level === 'good' ? '' : (a.reason || '');   // « Au choix » reste seul
    $('reason').textContent = why; $('reason').hidden = !why;
    var ul = $('details'); ul.textContent = '';
    (a.details || []).concat(a.notes || []).forEach(function (t) { ul.appendChild(el('li', null, t)); });

    var seg = $('segments'); seg.textContent = '';
    GROUPS.forEach(function (g) {
      var rows = reco.segments.filter(function (s) { return s.group === g[0]; });
      var wrap = el('div', 'group');
      wrap.appendChild(el('p', 'group-title', g[1]));
      rows.forEach(function (s) {
        var row = el('div', 'seg-row');
        var name = el('span', 'seg-name', s.label);
        if (s.detail) name.appendChild(el('span', 'seg-detail', s.detail));
        row.appendChild(name);
        row.appendChild(el('span', 'pill ' + s.state, STATE_TEXT[s.state]));
        wrap.appendChild(row);
      });
      seg.appendChild(wrap);
    });
    tick();
  }

  function tick() {
    var u = $('updated');
    if (!last) return;
    var t = new Date(last.generatedAt);
    var mins = Math.max(0, Math.round((Date.now() - t.getTime()) / 60000));
    var stale = mins >= (C.staleMinutes || 5) || last.offline;
    u.className = 'updated' + (stale ? ' stale' : '');
    u.textContent = '';
    if (last.offline) {
      u.appendChild(document.createTextNode('Aucune donnée reçue '));
      u.appendChild(el('span', 'age', '(essai à ' + fmtTime(t) + ')'));
      return;
    }
    u.appendChild(document.createTextNode('Mis à jour à ' + fmtTime(t) + ' '));
    u.appendChild(el('span', 'age', mins < 1 ? '(à l\'instant)' : '(il y a ' + mins + ' min)'));
    if (stale && !last.offline) u.appendChild(el('span', 'age', ' · données anciennes, actualise'));
  }

  // Quand le relais est injoignable : réponse prudente, tout « inconnu ».
  function offline(why) {
    var ids = [['bleue_tronc', 'commun', 'Bleue : Fabre → Jean-Talon'],
               ['orange', 'metro', 'Orange : Jean-Talon → Berri-UQAM'],
               ['verte', 'metro', 'Verte : Berri-UQAM → McGill'],
               ['bleue_rem', 'rem', 'Bleue : Jean-Talon → Édouard-Montpetit'],
               ['rem', 'rem', 'REM : Édouard-Montpetit → McGill']];
    render({
      generatedAt: new Date().toISOString(), offline: true,
      answer: { level: 'nodata', headline: 'Préférence métro', reason: 'Pas de données (réseau ou relais injoignable)', details: [why], notes: [] },
      segments: ids.map(function (i) { return { id: i[0], group: i[1], label: i[2], state: 'unknown', detail: 'aucune donnée' }; }),
    });
  }

  // --- Chargement ----------------------------------------------------------
  var busy = false;
  function load() {
    if (busy) return; busy = true;
    $('refresh').disabled = true;
    if (!configured) { offline('Le relais n\'est pas encore configuré (voir README).'); busy = false; $('refresh').disabled = false; return; }
    var url = api + '/api/reco';
    var sc = qs.get('scenario'); if (sc) url += '?scenario=' + encodeURIComponent(sc);
    var ctl = new AbortController();
    var timer = setTimeout(function () { ctl.abort(); }, 10000);
    fetch(url, { cache: 'no-store', signal: ctl.signal })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (j) { render(j); })
      .catch(function (e) { offline(e && e.name === 'AbortError' ? 'Le relais met trop de temps à répondre.' : 'Relais injoignable (pas de réseau ou relais arrêté).'); })
      .then(function () { clearTimeout(timer); busy = false; $('refresh').disabled = false; });
  }

  $('refresh').addEventListener('click', load);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) load(); });
  setInterval(function () { if (!document.hidden) { load(); } }, 60000);
  setInterval(tick, 30000);
  load();

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
})();
