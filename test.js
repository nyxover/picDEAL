'use strict';
// Self-check : node test.js — démarre le mock, vérifie analyse/publier/politiques.
const assert = require('node:assert');
const { server } = require('./mock-server.js');
(async () => {
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (p, b) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then((r) => r.json());

  const a = await post('/analyse', { photos: ['data:image/jpeg;base64,x'], mode: 'perso' });
  assert.ok(a.fiche.titre.length <= 80, 'titre ≤ 80');
  assert.ok(a.fiche.prix_suggere > 0 && a.cout_estime > 0, 'prix + coût');

  const p = await post('/publier', { fiche: a.fiche, photos: [] });
  assert.match(p.url, /^https:\/\/www\.ebay\.fr\/itm\//, 'url eBay');

  const p2 = await post('/publier', { fiche: a.fiche, photos: [], compte_ebay: 'boutique_2' });
  assert.equal(p2.compte_ebay, 'boutique_2', 'compte eBay V2 écho');

  const bad = await post('/publier', { fiche: { titre: 'x'.repeat(81) } });
  assert.ok(bad.error, 'titre trop long refusé');

  const pol = await post('/politiques', {});
  assert.ok(pol.paymentPolicies.length === 1, 'politiques');

  // Workflows n8n : JSON valides, connexions cohérentes
  const fs = require('node:fs');
  for (const f of ['analyse', 'publier', 'politiques']) {
    const wf = JSON.parse(fs.readFileSync(`n8n/${f}.workflow.json`, 'utf8'));
    const names = new Set(wf.nodes.map((n) => n.name));
    for (const [src, c] of Object.entries(wf.connections)) {
      assert.ok(names.has(src), `${f}: source ${src}`);
      assert.ok(names.has(c.main[0][0].node), `${f}: cible ${c.main[0][0].node}`);
    }
    console.log(`OK — ${f}.workflow.json (${wf.nodes.length} nœuds)`);
  }

  // V2 front : exécute les fonctions d'app.js dans un faux DOM (vente/DAC7/CSV/comptes)
  const vm = require('node:vm');
  const makeEl = () => ({ value: '', textContent: '', innerHTML: '', hidden: false, disabled: false, style: {}, dataset: {}, classList: { add() {}, remove() {} }, addEventListener() {}, appendChild() {}, remove() {}, scrollIntoView() {}, focus() {}, click() {} });
  const els = new Map();
  const store = new Map();
  const sandbox = {
    console,
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
    document: { getElementById: (id) => { if (!els.has(id)) els.set(id, makeEl()); return els.get(id); }, createElement: () => makeEl(), querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, body: { appendChild() {} } },
    navigator: { onLine: true }, location: { protocol: 'http:', hostname: 'localhost' },
    setTimeout, clearTimeout, addEventListener() {},
    window: { PICDEAL_CONFIG: {}, addEventListener() {}, scrollTo() {} },
  };
  vm.runInNewContext(
    fs.readFileSync('app.js', 'utf8') + '\n;globalThis.__picdealTest={saleOf,saleNet,salesSummary,buildSalesCsv,ebayAccounts};',
    sandbox, { filename: 'app.js' });
  const api = sandbox.__picdealTest;
  assert.deepEqual(api.ebayAccounts(), [{ id: 'principal', label: 'Compte principal' }], 'compte par défaut V1');
  const legacy = { statut: 'vendu', createdAt: '2026-01-02T00:00:00.000Z', updatedAt: '2026-02-03T00:00:00.000Z', fiche: { titre: 'Objet legacy', prix_suggere: 50 }, ebay: { url: 'https://www.ebay.fr/itm/1', compte_id: 'principal' } };
  const ls = api.saleOf(legacy);
  assert.equal(ls.plateforme, 'ebay'); assert.equal(ls.date_vente, '2026-02-03'); assert.equal(ls.prix_vente, 50);
  const sold = { ...legacy, fiche: { titre: 'Objet; test', prix_suggere: 50 }, vente: { plateforme: 'vinted', date_vente: '2026-03-04', prix_vente: 45, frais: 2.25, cout_achat: 10, compte_ebay: '' } };
  assert.equal(api.saleNet(api.saleOf(sold)), 32.75);
  const sum = api.salesSummary([legacy, sold], 2026);
  assert.equal(sum.count, 2); assert.equal(sum.revenue, 95); assert.equal(sum.net, 82.75); assert.equal(sum.seuil_dac7, false);
  assert.equal(api.salesSummary(Array.from({ length: 30 }, () => sold), 2026).seuil_dac7, true);
  const csv = api.buildSalesCsv([sold, legacy]);
  assert.ok(csv.startsWith('date_vente;')); assert.ok(csv.includes('"Objet; test"')); assert.ok(csv.includes('32,75')); assert.ok(csv.indexOf('2026-02-03') < csv.indexOf('2026-03-04'));
  console.log('OK — V2 (comptes, vente, DAC7, CSV)');

  server.close();
  console.log('OK — mock conforme au contrat PWA.');
})().catch((e) => { server.close(); console.error(e); process.exit(1); });
