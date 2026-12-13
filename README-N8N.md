# n8n — workflows picDeal

**Import direct** : `n8n/analyse.workflow.json`, `publier.workflow.json`, `politiques.workflow.json`
(Workflows → Import from File). Chaque workflow contient une note « À lire » avec les variables
d'environnement à définir (`PICDEAL_SECRET`, `ANTHROPIC_API_KEY`, `EBAY_*`). Deux `TODO` dans
`/publier` : adresse du compte (LocationBody) et téléversement des photos (InventaireBody).
Pour tester eBay sans risque : `EBAY_BASE_URL=https://api.sandbox.ebay.com`.

Trois webhooks, tous en `POST`, CORS limité à l'origine de la PWA, en-tête
`X-PicDeal-Secret: <secret>` vérifié en premier nœud Code (comparaison constante,
sinon réponse 401). Les photos ne sont **jamais stockées** : elles transitent en
mémoire jusqu'à l'appel Claude / eBay.

## 1. `/analyse` — Claude vision → JSON strict

Nœuds : `Webhook` → `Code (vérif secret)` → `Code (payload Claude)` → `HTTP Request Anthropic`
→ `Code (parse + fusion)` → `Respond to Webhook`.

**Payload Claude** (`POST https://api.anthropic.com/v1/messages`, headers
`x-api-key`, `anthropic-version: 2023-06-01`, `content-type: application/json`) :

```js
// Code "payload Claude" : $input = corps du webhook {photos:[dataURL], mode}
const imgs = $input.first().json.photos.map(u => ({
  type: 'image', source: { type: 'base64', media_type: u.match(/^data:([^;]+)/)[1], data: u.split(',')[1] }
}));
const consigne = `Tu es un rédacteur d'annonces de vente (FR). À partir des photos :
- titre ≤ 80 caractères, factuel, sans superlatif invérifiable ;
- n'affirme JAMAIS un état que tu ne vois pas : tout ce qui n'est pas visible va dans infos_manquantes ;
- défauts visibles uniquement si réellement visibles.
Réponds UNIQUEMENT avec ce JSON :
{"titre":"","description":"","categorie_ebay":"","etat":"neuf|tres-bon|bon|satisfaisant","marque":"","modele":"","taille":"","couleur":"","defauts_visibles":[""],"infos_manquantes":[""],"prix_suggere":0,"fourchette_prix":[0,0],"confiance":"faible|moyenne|bonne"}`;
return [{ json: { model: 'claude-sonnet-4-5', max_tokens: 1024,
  messages: [{ role: 'user', content: [{ type: 'text', text: consigne }, ...imgs] }] } }];
```

**Parse** : extraire `content[0].text`, `JSON.parse` (retirer d'éventuelles balises ``` ```),
ajouter `annonces_similaires` si tu appelles l'API Browse eBay
(`GET /buy/browse/v1/item_summary/search?q=<titre>&limit=5`, prix = champ `price.value`),
et `cout_estime` ≈ tokens × tarif modèle. Répondre `{fiche, cout_estime}`.

Clé Anthropic : credential n8n uniquement. Mode `volume` : même consigne + mention
« revente régulière » (la PWA envoie `mode`, libre à toi d'ajuster le prompt).

## 2. `/publier` — eBay Sell Inventory

Nœuds : `Webhook` → `Code (secret + titre ≤80 + prix >0)` → `Code (token)` →
séquence HTTP eBay → `Respond to Webhook`.

**OAuth (une fois)** : app sur developer.ebay.com → RuName → l'utilisateur autorise
(`https://auth.ebay.com/oauth2/authorize?client_id=…&response_type=code&redirect_uri=<RuName>&scope=https://api.ebay.com/oauth/api_scope/sell.inventory`),
`code` échangé contre `refresh_token` à `POST /identity/v1/oauth2/token`
(`grant_type=authorization_code`). Stocker le `refresh_token` dans un **credential/variable n8n**,
jamais dans la PWA. Chaque publication : `POST` même endpoint avec
`grant_type=refresh_token` (Basic auth client_id/secret) → `access_token` (~2 h).

**Séquence** (base `https://api.sandbox.ebay.com` en test, puis `https://api.ebay.com`) :

1. `PUT /sell/inventory/v1/location/{merchantLocationKey}` — si pas déjà créé
   (adresse fixe dans un nœud Set, propre au compte).
2. `PUT /sell/inventory/v1/inventory_item/{sku}` — `product:{title, aspects:{Brand,Model,Size,Color}, imageUrls}`.
   ⚠️ eBay exige des `imageUrls` **publiques** : n8n doit donc téléverser temporairement
   les photos vers l'hébergeur public **que tu configures** (ton propre stockage statique/S3…),
   puis peut supprimer après publication. C'est LE point à trancher à l'implémentation —
   aucun service payant ajouté par défaut.
3. `PUT /sell/inventory/v1/offer/{offerId}` — `{sku, marketplaceId:"EBAY_FR", format:"FIXED_PRICE",
   availableQuantity, categoryId, listingDescription, pricingSummary:{price:{value,prix EUR}},
   listingPolicies:{paymentPolicyId,returnPolicyId,fulfillmentPolicyId}}`
   (IDs depuis `politiques` du payload, sinon défauts du compte).
   `categoryId` : si `categorie_ebay` n'est pas numérique, résoudre via
   `GET /commerce/catalog/v1/category_suggestions?q=<nom>` (1er résultat).
4. `POST /sell/inventory/v1/offer/{offerId}/publish` `{}` → réponse contient `listingId`.
5. Répondre `{listingId, url:"https://www.ebay.fr/itm/"+listingId, compte_ebay}`.

**Multi-comptes (V2)** : la PWA envoie `compte_ebay` (défaut `principal`). Le nœud `ValideEtToken`
résout les identifiants du compte choisi, avec ce nommage de variables d'environnement :
pour un compte `boutique_1` → suffixe `BOUTIQUE_1` : `EBAY_BOUTIQUE_1_CLIENT_ID`,
`EBAY_BOUTIQUE_1_CLIENT_SECRET`, `EBAY_BOUTIQUE_1_REFRESH_TOKEN`, et en option
`EBAY_BOUTIQUE_1_LOCATION_KEY`, `EBAY_BOUTIQUE_1_PAYMENT_POLICY_ID` / `RETURN_POLICY_ID` /
`FULFILLMENT_POLICY_ID`. Sans suffixe (`EBAY_CLIENT_ID`…), ce sont les valeurs du compte par défaut (V1 inchangée).
`EBAY_COMPTE_DEFAUT` peut fixer le compte utilisé quand la PWA n'envoie rien. Un OAuth
(`refresh_token`) est nécessaire **par compte**.

Erreurs eBay : renvoyer `{error: <message eBay>}` en 502 — la PWA l'affiche telle quelle.

## 3. `/politiques` (optionnel)

La PWA envoie `{compte_ebay}` (V2) : le workflow utilise les identifiants du compte choisi
(mêmes variables que `/publier`).
`GET /sell/account/v1/payment_policy`, `return_policy`, `fulfillment_policy`
→ normaliser en `{paymentPolicies:[{id,name}],returnPolicies:[…],fulfillmentPolicies:[…]}`.
Sans ce webhook, la PWA laisse les politiques au défaut n8n.

## Sécurité

- Secret partagé + CORS restreint à l'origine PWA sur les 3 webhooks.
- Credentials Anthropic / eBay / refresh_token uniquement dans n8n.
- Photos : aucun stockage durable dans n8n (orga. temporaire eBay = §2.2).
