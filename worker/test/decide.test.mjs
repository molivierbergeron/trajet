// Lancer : node --test worker/test
import test from 'node:test';
import assert from 'node:assert/strict';
import { decide, parseRem, SEGMENTS, buildReco } from '../worker.js';

const ids = SEGMENTS.map((s) => s.id);
const ok = () => Object.fromEntries(ids.map((i) => [i, { state: 'ok' }]));
const with_ = (o) => ({ ...ok(), ...Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { state: v }])) });

// --- Les branches de l'arbre -------------------------------------------------
test('tout normal → « Au choix », sans texte en plus', () => {
  const a = decide(ok());
  assert.equal(a.choice, 'either'); assert.equal(a.level, 'good');
  assert.equal(a.headline, 'Au choix'); assert.equal(a.reason, '');
});
test('REM perturbé → « Prends le métro », problème (rouge)', () => {
  const a = decide(with_({ rem: 'disrupted' }));
  assert.equal(a.choice, 'metro'); assert.equal(a.level, 'warn'); assert.equal(a.headline, 'Prends le métro');
});
test('bleue après Jean-Talon perturbée → métro', () => {
  assert.equal(decide(with_({ bleue_rem: 'disrupted' })).choice, 'metro');
});
test('orange perturbée → « Prends le REM »', () => {
  const a = decide(with_({ orange: 'disrupted' }));
  assert.equal(a.choice, 'rem'); assert.equal(a.headline, 'Prends le REM'); assert.equal(a.level, 'warn');
});
test('verte perturbée → REM', () => {
  assert.equal(decide(with_({ verte: 'disrupted' })).choice, 'rem');
});
test('bleue Fabre→Jean-Talon perturbée → les deux touchés', () => {
  const a = decide(with_({ bleue_tronc: 'disrupted' }));
  assert.equal(a.choice, 'both'); assert.equal(a.level, 'bad');
});
test('pas de données sur le REM → métro, mauve, « pas une panne »', () => {
  const a = decide(with_({ rem: 'unknown' }));
  assert.equal(a.choice, 'metro'); assert.equal(a.level, 'nodata');
  assert.equal(a.reason, 'Pas de données sur le REM');
});
test('pas de données sur le métro (REM normal) → « Prends le REM », mauve', () => {
  const a = decide(with_({ orange: 'unknown' }));
  assert.equal(a.choice, 'rem'); assert.equal(a.level, 'nodata'); assert.equal(a.headline, 'Préférence REM');
  assert.equal(a.reason, "Pas de données sur l'orange");
});
test('pas de données sur la verte (REM normal) → REM, mauve', () => {
  const a = decide(with_({ verte: 'unknown' }));
  assert.equal(a.choice, 'rem'); assert.equal(a.level, 'nodata');
});
test('pas de données sur le REM → « Préférence métro » (celui qui fonctionne)', () => {
  const a = decide(with_({ bleue_rem: 'unknown' }));
  assert.equal(a.choice, 'metro'); assert.equal(a.level, 'nodata'); assert.equal(a.headline, 'Préférence métro');
});
test('mauve = « Préférence … », rouge = « Prends le … »', () => {
  const ids5 = SEGMENTS.map((x) => x.id);
  for (const o of [{ rem: 'unknown' }, { orange: 'unknown' }, { verte: 'unknown' }, { bleue_tronc: 'unknown' }])
    assert.match(decide(with_(o)).headline, /^Préférence (métro|REM)$/);
  for (const o of [{ rem: 'disrupted' }, { orange: 'disrupted' }])
    assert.match(decide(with_(o)).headline, /^Prends le (métro|REM)$/);
  assert.ok(ids5.length === 5);
});
test('pas de données sur la bleue commune → métro, mauve', () => {
  const a = decide(with_({ bleue_tronc: 'unknown' }));
  assert.equal(a.choice, 'metro'); assert.equal(a.level, 'nodata');
});
test('REM et orange perturbés → les deux touchés (rouge foncé)', () => {
  const a = decide(with_({ rem: 'disrupted', orange: 'disrupted' }));
  assert.equal(a.choice, 'both'); assert.equal(a.level, 'bad');
});
test('REM sans données + orange perturbée → attention, jamais « REM »', () => {
  const a = decide(with_({ rem: 'unknown', orange: 'disrupted' }));
  assert.equal(a.choice, 'both'); assert.equal(a.level, 'bad');
});
test('REM perturbé + orange sans données → métro (problème), pas mauve', () => {
  const a = decide(with_({ rem: 'disrupted', orange: 'unknown' }));
  assert.equal(a.choice, 'metro'); assert.equal(a.level, 'warn');
});
test('tout inconnu → métro, mauve', () => {
  const a = decide(Object.fromEntries(ids.map((i) => [i, { state: 'unknown' }])));
  assert.equal(a.choice, 'metro'); assert.equal(a.level, 'nodata');
});
test('le libellé ne dit jamais « Va prendre »', () => {
  for (const o of [{ rem: 'disrupted' }, { orange: 'disrupted' }, { rem: 'unknown' }])
    assert.doesNotMatch(decide(with_(o)).headline, /^Va /);
});

// --- Invariants sur les 3^5 = 243 combinaisons --------------------------------
test('invariants de sécurité sur toutes les combinaisons', () => {
  const states = ['ok', 'disrupted', 'unknown'];
  let n = 0;
  const rec = (i, cur) => {
    if (i === ids.length) {
      n++;
      const st = Object.fromEntries(Object.entries(cur).map(([k, v]) => [k, { state: v }]));
      const a = decide(st);
      const allOk = ids.every((x) => cur[x] === 'ok');
      const j = JSON.stringify(cur);
      if (a.choice === 'rem') {   // le REM n'est recommandé que s'il est vérifié normal ET que le métro est en panne ou sans données
        assert.equal(cur.rem, 'ok', j); assert.equal(cur.bleue_rem, 'ok', j);
        assert.notEqual(cur.bleue_tronc, 'disrupted', j);
        assert.ok(cur.orange !== 'ok' || cur.verte !== 'ok', j);   // le métro est en panne OU sans données
      }
      assert.equal(a.choice === 'either', allOk, j);          // « Au choix » seulement si TOUT est normal
      assert.equal(a.level === 'good', allOk, j);
      if (cur.bleue_tronc === 'disrupted') assert.equal(a.choice, 'both', j);
      if (cur.rem !== 'ok' || cur.bleue_rem !== 'ok') assert.notEqual(a.choice, 'rem', j);
      if (a.level === 'nodata') assert.ok(!Object.values(cur).includes('disrupted'), j);   // mauve = aucune panne confirmée
      if (Object.values(cur).includes('disrupted')) assert.notEqual(a.level, 'nodata', j);
      assert.ok(a.headline, j);
      if (!allOk) assert.ok(a.reason, j);
    }
    else for (const s of states) rec(i + 1, { ...cur, [ids[i]]: s });
  };
  rec(0, {});
  assert.equal(n, 243);
});

// --- Lecture REM ---------------------------------------------------------------
const remPage = (label, extra = '') => `
  <a href="#tab-service" class="live-network-status__tab-link"><span class="live-network-status__tab-title">Réseau</span>
      <span aria-label="${label}"></span></a>${extra}`;
test('REM : « service normal » → ok', () => {
  assert.equal(parseRem(remPage('service normal')).state, 'ok');
});
test('REM : libellé de panne → perturbé', () => {
  assert.equal(parseRem(remPage('service perturbé')).state, 'disrupted');
  assert.equal(parseRem(remPage('interruption de service')).state, 'disrupted');
});
test('REM : libellé inattendu ou page changée → inconnu (jamais ok)', () => {
  assert.equal(parseRem(remPage('bonjour')).state, 'unknown');
  assert.equal(parseRem('<html>autre design</html>').state, 'unknown');
  assert.equal(parseRem('').state, 'unknown');
});
test('REM : ascenseur McGill hors service → simple note', () => {
  const html = remPage('service normal',
    '<div class="live-network-status__alert-content elevator" id="x"><h4>McGill</h4></div>');
  const r = parseRem(html);
  assert.equal(r.state, 'ok');
  assert.deepEqual(r.notes, ['Ascenseur hors service à McGill']);
});

// --- Sans clé STM, tout le métro est « inconnu » ---------------------------------
test('sans clé STM : voie REM sans données (bleue) → métro recommandé (mauve)', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(remPage('service normal'), { status: 200 });
  try {
    const r = await buildReco({}, undefined, {});
    assert.equal(r.answer.choice, 'metro');
    assert.equal(r.answer.level, 'nodata');
    assert.equal(r.segments.find((s) => s.id === 'rem').state, 'ok');
    assert.equal(r.segments.find((s) => s.id === 'orange').state, 'unknown');
  } finally { globalThis.fetch = realFetch; }
});
test('REM injoignable : inconnu', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('réseau coupé'); };
  try {
    const r = await buildReco({}, undefined, {});
    assert.equal(r.segments.find((s) => s.id === 'rem').state, 'unknown');
  } finally { globalThis.fetch = realFetch; }
});

// --- Lecture STM (vraie réponse du 13 déc. 2026, abrégée) -----------------------
import { readFileSync } from 'node:fs';
import { parseStm } from '../worker.js';
const sample = () => JSON.parse(readFileSync(new URL('./fixtures/stm-sample.json', import.meta.url)));
const NOW = sample().header.timestamp + 60;
const lineAlert = (route, text, start = NOW - 600) => ({
  active_periods: { start, end: null }, cause: null, effect: null,
  informed_entities: [{ route_short_name: route }],
  header_texts: [{ language: 'fr', text: 'Votre ligne' }],
  description_texts: [{ language: 'fr', text }],
});
const withAlert = (a, drop = () => false) => {
  const j = sample(); j.alerts = j.alerts.filter((x) => !drop(x)).concat(a); return j;
};
const isLineNormal = (route) => (x) => x.informed_entities.length === 1 &&
  x.informed_entities[0].route_short_name === route && /service normal/i.test(x.description_texts[0].text);

test('STM : vraie réponse → bleue, orange, verte normales (les accès fermés ne comptent pas)', () => {
  const r = parseStm(sample(), NOW);
  for (const id of ['bleue_tronc', 'bleue_rem', 'orange', 'verte']) assert.equal(r.states[id].state, 'ok', id);
});
test('STM : alerte de ligne orange non normale → orange perturbée (et seulement elle)', () => {
  const j = withAlert(lineAlert('2', 'Service interrompu entre Jean-Talon et Berri-UQAM'), isLineNormal('2'));
  const r = parseStm(j, NOW);
  assert.equal(r.states.orange.state, 'disrupted');
  assert.match(r.states.orange.detail, /Service interrompu/);
  assert.equal(r.states.verte.state, 'ok');
  assert.equal(r.states.bleue_rem.state, 'ok');
});
test('STM : ligne bleue non normale → les deux tronçons bleus perturbés', () => {
  const j = withAlert(lineAlert('5', 'Ralentissement de service'), isLineNormal('5'));
  const r = parseStm(j, NOW);
  assert.equal(r.states.bleue_tronc.state, 'disrupted');
  assert.equal(r.states.bleue_rem.state, 'disrupted');
});
test('STM : pas d’alerte « service normal » pour la verte → inconnu, jamais ok', () => {
  const r = parseStm(withAlert([], isLineNormal('1')), NOW);
  assert.equal(r.states.verte.state, 'unknown');
  assert.equal(r.states.orange.state, 'ok');
});
test('STM : alerte de ligne terminée (end passé) ne compte pas', () => {
  const old = lineAlert('2', 'Service interrompu'); old.active_periods = { start: NOW - 9000, end: NOW - 100 };
  assert.equal(parseStm(withAlert(old), NOW).states.orange.state, 'ok');
});
test('STM : station de la bleue fermée → perturbé ; accès fermé → ignoré', () => {
  const closed = { active_periods: { start: NOW - 300, end: null }, informed_entities: [{ route_short_name: '5' }, { stop_code: '10552' }],
    description_texts: [{ language: 'fr', text: 'La station Fabre est fermée.' }], header_texts: [] };
  const r = parseStm(withAlert(closed), NOW);
  assert.equal(r.states.bleue_tronc.state, 'disrupted');
  assert.equal(r.states.bleue_rem.state, 'ok');
});
test('STM : réponse trop vieille ou illisible → erreur (donc « inconnu » côté relais)', () => {
  assert.throws(() => parseStm(sample(), NOW + 3600), /vieilles/);
  assert.throws(() => parseStm({ alerts: 'x' }, NOW), /non reconnu/);
  assert.throws(() => parseStm({}, NOW), /non reconnu/);
});
test('STM + REM bout à bout : tout normal, préférence respectée', async () => {
  const realFetch = globalThis.fetch;
  const fresh = sample(); fresh.header.timestamp = Math.floor(Date.now() / 1000);
  globalThis.fetch = async (u) => String(u).includes('stm.info')
    ? new Response(JSON.stringify(fresh), { status: 200 })
    : new Response(remPage('service normal'), { status: 200 });
  try {
    const r = await buildReco({ STM_API_KEY: 'x' }, undefined, {});
    assert.equal(r.answer.level, 'good');
    assert.equal(r.answer.choice, 'either');
    assert.equal(r.line, 'AU CHOIX');
  } finally { globalThis.fetch = realFetch; }
});
