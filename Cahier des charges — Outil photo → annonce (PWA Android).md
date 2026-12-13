# Cahier des charges — Outil photo → annonce (PWA Android)

Pierre · 13 décembre 2026 · Version 1.0

## 1. Objectif

Créer une annonce de vente à partir de quelques photos d'un objet, puis la publier sur eBay et préparer une fiche prête à copier pour Vinted et Leboncoin. L'outil s'utilise depuis un téléphone Android, dans Chrome, installé comme une application sur l'écran d'accueil (PWA).

Usage : personnel, pour vider quelques objets, et revente régulière à volume. Les deux modes doivent être possibles dès la V1.

## 2. Périmètre

Inclus en V1 :

- prise de 1 à 4 photos avec l'appareil photo ou la galerie ;
- analyse par IA qui propose titre, description, état, marque, modèle, catégorie et prix indicatif ;
- écran de relecture et d'édition ;
- publication sur eBay via l'API officielle ;
- génération de fiches texte pour Vinted et Leboncoin ;
- historique des objets (brouillons, publiés) ;

* mode personnel et mode volume, disponibles dès la V1 ;
* prix : estimation de l'IA et comparaison avec des annonces similaires.

Exclu de la V1 :

- publication automatique sur Vinted et Leboncoin (pas d'API ouverte, CGU qui interdisent l'automatisation) ;
- gestion des commandes, des envois et des étiquettes ;
- application native (Play Store) ;
- multi-utilisateurs.

## 3. Parcours utilisateur

1. Accueil : un bouton « Nouvel objet ».
2. Capture : choix « Appareil photo » ou « Galerie », 1 à 4 photos. Les photos sont réduites dans le navigateur avant envoi (1600 px de côté maximum).
3. Analyse : indicateur de chargement, durée visée inférieure à 20 secondes.
4. Relecture : tous les champs sont modifiables, les photos sont réordonnables, la photo de couverture est choisie.
5. Action : « Publier sur eBay », « Copier fiche Vinted », « Copier fiche Leboncoin », ou « Enregistrer en brouillon ».
6. Confirmation : lien vers l'annonce eBay publiée, ou message de copie réussie.
7. Historique : liste des objets avec leur statut (brouillon, publié, vendu si saisi manuellement).

## 4. Exigences fonctionnelles

**FT-01 Capture** : accepter les images JPEG, PNG et HEIC. Refuser plus de 4 photos.

**FT-02 Analyse** : envoyer les photos à un webhook n8n, qui appelle l'API Claude avec les images et une consigne imposant une réponse en JSON strict. Le JSON contient : titre (80 caractères maximum), description, catégorie eBay suggérée, état (neuf, très bon, bon, satisfaisant), marque, modèle, taille, couleur, défauts visibles, prix suggéré, fourchette de prix, niveau de confiance et liste des informations manquantes.

**FT-03 Édition** : toute valeur renvoyée par l'IA est modifiable. Les champs « défauts visibles » et « informations manquantes » sont affichés en évidence avant publication.

**FT-04 Publication eBay** : via l'API Sell Inventory (création de l'emplacement si besoin, de l'article d'inventaire, de l'offre, puis publication de l'offre). Les politiques de paiement, de retour et de livraison doivent exister dans le compte vendeur ; l'outil les récupère et demande de choisir si plusieurs existent.

**FT-05 Fiches texte** : génération d'une version sans mise en forme, avec titre et description adaptés à chaque plateforme, copiable d'un bouton.

**FT-06 Historique** : chaque objet est enregistré localement avec ses photos, sa fiche, son statut et l'identifiant de l'annonce eBay.

**FT-07 PWA** : fichier manifest, icônes 192 et 512 px, service worker, installation possible depuis Chrome. L'historique reste consultable hors ligne ; l'analyse et la publication nécessitent le réseau.

**FT-08 Authentification eBay** : connexion OAuth une seule fois. Le jeton de rafraîchissement est stocké dans n8n, jamais dans le navigateur. Un seul compte vendeur eBay en V1 ; plusieurs comptes sont prévus en V2.

## 5. Architecture

**Front** : une page statique (HTML, CSS, JavaScript léger), sans framework lourd, pour rester minimal. Hébergement sur un domaine dédié, distinct de tools.nyxover.ovh. Le nom de l'outil reste à choisir.

**Back** : un workflow n8n avec trois webhooks :

- /analyse : reçoit les photos, appelle Claude, renvoie le JSON ;
- /publier : reçoit la fiche validée, crée les objets eBay, renvoie l'identifiant et le lien ;
- /historique (optionnel) : synchronisation des annonces publiées.

**Sécurité** :

- clé API Anthropic, identifiants eBay et jeton de rafraîchissement uniquement dans les identifiants n8n ;
- en-tête secret partagé entre la PWA et les webhooks, pour empêcher des tiers d'utiliser ton crédit API ;
- CORS limité à l'origine de la PWA.

## 6. Règles métier

- Titre eBay limité à 80 caractères ; le contrôle est fait avant envoi.
- L'IA ne doit jamais affirmer un état qu'elle ne voit pas : tout défaut non visible est listé dans « informations manquantes ».
- Le prix suggéré est indicatif. Dès la V1 : estimation de l'IA et comparaison avec des annonces similaires, validée par l'utilisateur. Les données de ventes eBay sont soumises à un accès restreint ; si l'accès est refusé, la comparaison se fera sur les annonces actives (à vérifier).
- Le nombre d'images par annonce suit la limite de l'API eBay (à vérifier pendant le développement).
- Avant publication, afficher un rappel : vérifier le prix, les photos et la fiche.

## 7. Données personnelles et photos

- Les photos peuvent révéler des informations personnelles (adresse sur un courrier, visage, plaque). L'outil propose un recadrage avant envoi.
- Le workflow n8n n'enregistre pas les photos : elles ne servent qu'à l'appel à l'API.
- Bouton « Supprimer l'objet » dans l'historique, qui efface la fiche et les photos locales.

## 8. Conformité

- Aucune publication automatisée sur Vinted ou Leboncoin : les fiches sont copiées et publiées à la main.
- Pas de contournement de limitations de l'API eBay.

## 9. Exigences non fonctionnelles

- Android : Chrome récent, écrans de 360 px et plus, utilisation à une main, boutons d'au moins 48 px.
- Performance : analyse en moins de 20 secondes hors latence de l'API ; photos réduites côté client.
- Coût : estimer le coût par annonce (appel vision et tokens) et l'afficher dans l'historique.
- Langue : interface et fiches en français.
- Aucun service payant supplémentaire en V1.

## 10. Critères d'acceptation V1

- Installer la PWA sur Android depuis Chrome, avec une icône sur l'écran d'accueil.
- Prendre 2 photos et obtenir une fiche en moins de 20 secondes.
- Modifier le titre et le prix, publier dans l'environnement sandbox eBay, vérifier l'annonce.
- Passer en production et publier un objet réel.
- Copier la fiche Vinted et la coller dans l'appli Vinted sans perte de mise en forme.
- Après rechargement de la page, l'historique affiche l'objet avec son statut.

## 11. Roadmap

**V2** : suivi des ventes (prix, frais, plateforme, coût d'achat), export CSV pour la déclaration, plusieurs comptes eBay.

**V3** : notifications de vente et de message, relance d'annonces, import de photos en lot depuis la galerie.

Pour la V2, le suivi des ventes doit tenir compte des seuils DAC7 (à partir de 30 transactions ou 2 000 € de revenus annuels selon les règles en vigueur). À vérifier auprès de l'administration ou d'un conseiller.

## 12. Décisions et points ouverts

- Usage : personnel pour vider quelques objets, et revente régulière à volume. Les deux modes sont possibles dès la V1.
- Compte eBay : un seul compte vendeur en V1.
- Prix : estimation de l'IA et comparaison avec des annonces dès la V1.
- Hébergement : domaine distinct de tools.nyxover.ovh, pas encore choisi.
- Nom de l'outil : pas encore choisi.
