# picDeal — Photo → annonce (PWA Android)

Photo(s) d'un objet → fiche IA → publication eBay + fiches copiables Vinted / Leboncoin.
Front statique (aucun framework), backend n8n (webhooks), historique local.

## Tester en 1 minute (sans n8n)

```powershell
node mock-server.js     # mock des 3 webhooks sur :8787
node test.js            # self-check du contrat
```
Puis sers le dossier en local (`npx serve .` ou `python -m http.server 8080`),
remplis `config.js` avec `http://localhost:8787/analyse` etc. et ouvre sur le téléphone.

## Configurer

**Assistant intégré (recommandé)** : ouvre la PWA → ⚙️ Configuration. Il détecte ce qui manque
(URLs, secret, HTTPS, réseau), teste la connexion webhook, peut pré-remplir le mock local,
et sauvegarde sur l'appareil. Au premier lancement, il s'ouvre automatiquement.

**Alternative fichier** : `config.js` dans le dépôt (valeurs par défaut, surchargées par l'assistant).

| Clé | Valeur |
|---|---|
| `analyseUrl` | webhook n8n `/analyse` |
| `publierUrl` | webhook n8n `/publier` |
| `politiquesUrl` | webhook n8n `/politiques` (optionnel) |
| `secret` | même valeur que l'en-tête attendu par n8n (`X-PicDeal-Secret`) |

Aucune clé API (Anthropic, eBay) ne va jamais dans ce fichier.

## Brancher n8n

Voir **[README-N8N.md](README-N8N.md)** : workflows `/analyse` (Claude), `/publier`
(eBay Sell Inventory), `/politiques`, OAuth eBay une seule fois.

## Installation PWA (critère d'acceptation)

1. Héberger sur un domaine **HTTPS** dédié (distinct de tools.nyxover.ovh), fichiers à la racine.
2. Ouvrir dans Chrome Android → « Installer l'application » (icône écran d'accueil).
3. Vérifier : prendre 2 photos → fiche en < 20 s → modifier titre/prix → publier (sandbox d'abord).

## Contrat avec n8n

- `POST /analyse` `{photos:[dataURL jpeg ≤1600px ×1-4], mode}` →
  `{fiche:{titre(≤80),description,categorie_ebay,etat,marque,modele,taille,couleur,defauts_visibles,infos_manquantes,prix_suggere,fourchette_prix,confiance,annonces_similaires[]}, cout_estime}`
- `POST /publier` `{fiche, photos, politiques:{paiement,retours,livraison}}` → `{listingId, url}`
- `POST /politiques` `{}` → `{paymentPolicies[],returnPolicies[],fulfillmentPolicies[]}` (id+name)

Limites connues (V1) : historique en `localStorage` (~quelques objets, photos réduites) ;
HEIC non décodable par Chrome envoyé tel quel ; recadrage = pourcentages simples.

Vérifié : `node test.js` OK. Non vérifié ici : workflow n8n réel, sandbox eBay, installation sur ton Android.
