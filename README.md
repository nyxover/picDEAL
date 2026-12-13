# picDeal — Photo → annonce (PWA Android)

Photo(s) d'un objet → fiche IA → publication eBay + fiches copiables Vinted / Leboncoin.
Front statique (aucun framework), backend n8n (webhooks), historique local.

## ▶️ Utilisation pas à pas (version simple, sans jargon)

**🔗 Lien direct : https://nyxover.github.io/picDEAL/** — à ouvrir dans **Chrome sur Android**.

### C'est quoi, picDeal ?
Tu prends des photos d'un objet que tu veux vendre. picDeal prépare l'annonce pour toi
(titre, description, état, prix…), tu relis et corriges, puis tu publies sur eBay
ou tu copies le texte dans Vinted / Leboncoin. Tout se fait depuis ton téléphone.

> **Mode test actuel** : tant que le « vrai robot » (n8n) n'est pas branché, c'est un
> robot d'entraînement local (le *mock*) qui répond. Les annonces sont donc **simulées** :
> si eBay affiche « page introuvable » après une publication, c'est normal, le numéro est faux.

Mini-glossaire : un **webhook** = l'adresse du robot qui reçoit tes photos et te renvoie la fiche ·
le **mock** = faux robot d'entraînement qui tourne sur ton PC · le **secret** = un mot de passe
partagé entre le téléphone et le robot, pour que personne d'autre ne l'utilise.

### Étape 1 — Ouvrir et installer sur l'écran d'accueil
1. Ouvre https://nyxover.github.io/picDEAL/ dans Chrome (Android).
2. Menu **⋮ → Installer l'application**.
3. Une icône 📸 **picDeal** apparaît sur ton écran d'accueil, comme une appli normale.

### Étape 2 — Configurer (une seule fois, ~2 minutes)
Au premier lancement, l'écran **⚙️ Configuration** s'ouvre tout seul. Il te dit ce qui manque
avec des ✅ et des ❌. Pour tester avec le mock sur ton PC :
1. Sur le PC, lance `node mock-server.js` puis `python -m http.server 8080` (laisse les fenêtres ouvertes).
2. Sur le téléphone, ouvre `http://IP-DU-PC:8080` (ex. `http://192.168.1.79:8080`, même Wi-Fi que le PC).
3. ⚙️ **Configuration → Pré-remplir le mock local → Tester la connexion → Enregistrer**.
   ✅ « joignable (HTTP 200) » = c'est branché. Le ❌ Secret et le ❌ HTTPS en mode test local
   sont **normaux** : le mock s'en fiche, et l'installation sur l'écran d'accueil se fait via la version HTTPS (étape 1).
   La configuration est propre à chaque adresse : celle-ci vaut pour l'adresse locale,
   celle de GitHub Pages se fera avec le vrai n8n plus tard.

### Étape 3 — Créer une annonce
1. **＋ Nouvel objet** → **📷 Appareil photo** ou **🖼️ Galerie** → 1 à 4 photos.
   ✂️ sert à recadrer (si une adresse, un visage… apparaît), ↑↓ change l'ordre, la 1ʳᵉ photo est la couverture.
2. **Analyser avec l'IA** → attends quelques secondes, la fiche se remplit toute seule.
   (Pas envie d'attendre ? Le bouton « Remplir la fiche à la main » fait la même chose, à la main.)

### Étape 4 — Relire (très important)
Tout est modifiable : titre (80 caractères max), description, état, marque, prix…
Les encadrés orange **⚠️ Défauts visibles** et **ℹ️ Informations manquantes** disent ce que
l'IA n'a pas pu voir ou a repéré : vérifie-les avant de publier. Le prix proposé est une
estimation, pas une vérité — ajuste-le.

### Étape 5 — Publier ou copier
- **🚀 Publier sur eBay** : coche les 3 cases de vérification, puis Publier. Le lien vers l'annonce s'ouvre.
- **Copier fiche Vinted / Leboncoin** : le texte de l'annonce part dans ton presse-papier.
  Colle-le dans l'appli Vinted ou Leboncoin, puis ajoute les photos à la main.
  (picDeal ne publie jamais tout seul sur Vinted/Leboncoin : c'est interdit par leurs règles.)
- **Enregistrer en brouillon** : pour finir plus tard.
- **Plusieurs comptes eBay (V2)** : dans ⚙️ Configuration, ajoute un libellé par compte vendeur
  et choisis le compte par défaut. Dans la fiche, le menu « Compte eBay » permet d'en changer pour cet objet.
  Les mots de passe/clés restent dans n8n : le téléphone envoie seulement le nom du compte choisi.

### Étape 6 — L'historique
Sur l'écran d'accueil, tous tes objets sont listés avec leur statut (brouillon / publié / vendu).
Ouvre-en un pour le modifier, marque-le vendu quand il part, ou supprime-le (🗑️) —
la fiche et les photos sont alors effacées du téléphone.

**💶 Suivi des ventes (V2)** : quand un objet est vendu, touche « Saisir la vente » puis remplis
le bloc « Suivi de vente » de la fiche : plateforme (eBay, Vinted, Leboncoin…), date, prix de vente,
frais et coût d'achat → picDeal calcule le **résultat net** (prix − frais − coût d'achat).
Sur l'écran d'accueil, le compteur de l'année (ventes, revenus, net) s'actualise, avec une alerte
si le seuil DAC7 est atteint (30 ventes ou 2 000 € sur l'année — vérifie alors tes obligations,
c'est indicatif, pas un avis juridique). Le bouton **Exporter les ventes (CSV)** télécharge un
fichier tableur (une ligne par vente) pour ta déclaration ou ton comptable.

### 🛠️ Si ça ne marche pas
- **La page ne charge pas sur le téléphone** : même Wi-Fi que le PC ? Bonne IP ? Windows a-t-il
  autorisé Python/Node sur le réseau privé (fenêtre du pare-feu au premier lancement) ?
- **« Test webhook : injoignable »** : la fenêtre `node mock-server.js` est fermée sur le PC → relance-la.
  Vérifie aussi l'IP dans ⚙️ Configuration.
- **L'analyse refuse de démarrer** : configuration pas enregistrée (étape 2) ou pas de réseau.
- **« Page eBay introuvable » après publication** : normal en mode test (voir l'encadré plus haut).
- **Rien ne change après une mise à jour** : ferme l'onglet et rouvre-le (cache du navigateur).
  Si ça persiste : Chrome ⋮ → Paramètres → Confidentialité → « Effacer les données de navigation »
  → coche « Images et fichiers en cache » → rouvre la page.

## Tester en 1 minute (sans n8n)

```powershell
node mock-server.js     # mock des 3 webhooks sur :8787
node test.js            # self-check du contrat
```
Puis sers le dossier en local (`npx serve .` ou `python -m http.server 8080`),
ouvre-le sur le téléphone et configure via ⚙️ Configuration (étape 2 ci-dessus).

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

1. **Fait** : hébergé en HTTPS sur GitHub Pages — https://nyxover.github.io/picDEAL/
   (chaque push sur `main` redéploie tout seul). Un domaine dédié pourra remplacer ça plus tard.
2. Ouvrir dans Chrome Android → « Installer l'application » (icône écran d'accueil).
3. Vérifier : prendre 2 photos → fiche en < 20 s → modifier titre/prix → publier (sandbox d'abord).

## Contrat avec n8n

- `POST /analyse` `{photos:[dataURL jpeg ≤1600px ×1-4], mode}` →
  `{fiche:{titre(≤80),description,categorie_ebay,etat,marque,modele,taille,couleur,defauts_visibles,infos_manquantes,prix_suggere,fourchette_prix,confiance,annonces_similaires[]}, cout_estime}`
- `POST /publier` `{fiche, photos, compte_ebay, politiques:{paiement,retours,livraison}}` → `{listingId, url, compte_ebay}`
- `POST /politiques` `{compte_ebay}` → `{paymentPolicies[],returnPolicies[],fulfillmentPolicies[]}` (id+name)

**V2** : suivi de vente par objet (`vente:{plateforme,date_vente,prix_vente,frais,cout_achat,compte_ebay}`,
saisi manuellement dans la fiche), résumé annuel + alerte seuil DAC7 (30 ventes ou 2 000 €),
export CSV des ventes vendues, comptes eBay multiples côté PWA (libellés + défaut, identifiants
par compte dans n8n, voir README-N8N).

Limites connues : historique en `localStorage` (~quelques objets, photos réduites) ;
HEIC non décodable par Chrome envoyé tel quel ; recadrage = pourcentages simples ;
pas de synchronisation automatique des ventes eBay (saisie manuelle pour l'instant).

Vérifié : `node test.js` OK (mock, workflows, fonctions V2 vente/CSV/DAC7/comptes).
Non vérifié ici : workflow n8n réel, sandbox eBay multi-comptes, installation sur ton Android.
