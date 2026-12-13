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

  server.close();
  console.log('OK — mock conforme au contrat PWA.');
})().catch((e) => { server.close(); console.error(e); process.exit(1); });
