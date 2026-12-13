'use strict';
// Mock n8n sans dépendances : node mock-server.js  →  http://localhost:8787/{analyse,publier,politiques}
// Sert à tester la PWA de bout en bout avant de brancher n8n + Claude + eBay.
const http = require('node:http');

const fiche = {
  titre: 'Paire de baskets Nike Air Max 42 très bon état',
  description: 'Baskets portées quelques fois, semelles en très bon état. Envoi soigné sous 48 h.',
  categorie_ebay: 'Basketball Shoes',
  etat: 'tres-bon', marque: 'Nike', modele: 'Air Max', taille: '42', couleur: 'Noir',
  defauts_visibles: ['Légère usure au talon droit'], infos_manquantes: ['Semelle intérieure d\'origine ?'],
  prix_suggere: 45, fourchette_prix: [35, 55], confiance: 'moyenne',
  annonces_similaires: [{ titre: 'Nike Air Max 42 noir', prix: 49, url: 'https://www.ebay.fr/sch/i.html?_nkw=nike+air+max+42' }],
};

function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type,X-PicDeal-Secret', 'Access-Control-Allow-Methods': 'POST,OPTIONS' });
  res.end(JSON.stringify(obj));
}
const server = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') return json(res, 204, {});
  if (req.method === 'GET' && req.url === '/health') return json(res, 200, { ok: true });
  if (req.method !== 'POST') return json(res, 404, { error: 'not found' });
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    let j = {}; try { j = JSON.parse(body || '{}'); } catch { return json(res, 400, { error: 'json invalide' }); }
    if (req.url === '/analyse') {
      if (!Array.isArray(j.photos) || !j.photos.length) return json(res, 400, { error: 'photos requises' });
      return json(res, 200, { fiche, cout_estime: 0.021 });
    }
    if (req.url === '/publier') {
      if (!j.fiche?.titre || j.fiche.titre.length > 80) return json(res, 400, { error: 'titre invalide' });
      return json(res, 200, { listingId: '110000000001', url: 'https://www.ebay.fr/itm/110000000001', compte_ebay: j.compte_ebay || 'principal' });
    }
    if (req.url === '/politiques') return json(res, 200, {
      paymentPolicies: [{ id: 'pay1', name: 'Paiement immédiat' }],
      returnPolicies: [{ id: 'ret1', name: 'Retours sous 30 jours' }],
      fulfillmentPolicies: [{ id: 'ship1', name: 'Envoi suivi 3,99 €' }],
    });
    return json(res, 404, { error: 'not found' });
  });
});
if (require.main === module) server.listen(8787, () => console.log('mock picDeal → http://localhost:8787'));
module.exports = { server, fiche };
