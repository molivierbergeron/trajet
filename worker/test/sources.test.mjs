// Les liens « Sources de vérité » de la page correspondent aux sources que le relais lit vraiment.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const root = new URL('../../', import.meta.url);
const ctx = { window: {} };
vm.runInNewContext(readFileSync(new URL('config.js', root), 'utf8'), ctx);
const sources = ctx.window.CONFIG.sources;
const worker = readFileSync(new URL('worker/worker.js', root), 'utf8');

test('la page liste une source par source lue par le relais (STM et REM)', () => {
  assert.deepEqual([...sources.map((s) => s.name)].sort(), ['REM', 'STM']);
  for (const s of sources) assert.match(worker, new RegExp(`name: '${s.name}'`));
});
test('chaque source pointe vers une page officielle en https', () => {
  const hosts = { STM: 'www.stm.info', REM: 'rem.info' };
  for (const s of sources) {
    const u = new URL(s.url);
    assert.equal(u.protocol, 'https:');
    assert.equal(u.host, hosts[s.name]);
  }
});
test('le lien REM est la page même que le relais lit', () => {
  const rem = sources.find((s) => s.name === 'REM');
  assert.match(worker, new RegExp(`REM_URL = '${rem.url}'`));
});
