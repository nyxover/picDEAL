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

  const bad = await post('/publier', { fiche: { titre: 'x'.repeat(81) } });
  assert.ok(bad.error, 'titre trop long refusé');

  const pol = await post('/politiques', {});
  assert.ok(pol.paymentPolicies.length === 1, 'politiques');

  server.close();
  console.log('OK — mock conforme au contrat PWA.');
})().catch((e) => { server.close(); console.error(e); process.exit(1); });
