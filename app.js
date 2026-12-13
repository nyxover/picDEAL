'use strict';
// config.js (dépôt) surchargée par la configuration guidée sauvegardée sur l'appareil
let savedCfg = {};
try { savedCfg = JSON.parse(localStorage.getItem('picdeal_config_v1')) || {}; } catch { /* première utilisation */ }
const CFG = { ...(window.PICDEAL_CONFIG || {}), ...savedCfg };
const $ = (id) => document.getElementById(id);
const LS_KEY = 'picdeal_items_v1';
const MAX_PHOTOS = 4, MAX_SIZE = 1600;

let photos = [];        // dataURLs jpeg réduites
let fiche = null;       // fiche courante (éditée)
let currentId = null;   // item historique en cours
let cropIdx = null;
let deferredInstall = null;

const toast = (m) => { const t = $('toast'); t.textContent = m; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 3200); };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- historique (localStorage) ----------
// shortcut: localStorage (~5 Mo) suffit pour quelques objets ; passer à IndexedDB si l'historique grandit.
const loadItems = () => { try { return JSON.parse(localStorage.getItem(LS_KEY)) || []; } catch { return []; } };
const saveItems = (items) => {
  try { localStorage.setItem(LS_KEY, JSON.stringify(items)); }
  catch { toast('Stockage plein : supprime un ancien objet.'); throw new Error('quota'); }
};
function upsert(item) {
  const items = loadItems();
  const i = items.findIndex((x) => x.id === item.id);
  item.updatedAt = new Date().toISOString();
  if (i >= 0) items[i] = item; else items.unshift(item);
  saveItems(items);
}
function renderHistory() {
  const items = loadItems();
  $('hist-empty').hidden = items.length > 0;
  $('hist-list').innerHTML = items.map((it) => `
    <div class="hist-item">
      ${it.photos[0] ? `<img src="${it.photos[0]}" alt="">` : ''}
      <strong>${esc(it.fiche.titre || '(sans titre)')}</strong>
      <span class="status ${it.statut}">${{ brouillon: 'Brouillon', publie: 'Publié', vendu: 'Vendu' }[it.statut] || it.statut}</span>
      <div class="muted">${esc(it.fiche.prix_suggere ?? '')}€ · ${esc(it.fiche.marque || '')} ${esc(it.fiche.modele || '')}
      ${it.cout_estime ? ` · coût ≈ ${it.cout_estime} €` : ''} · ${new Date(it.createdAt).toLocaleDateString('fr-FR')}</div>
      ${it.ebay?.url ? `<div><a href="${esc(it.ebay.url)}" target="_blank" rel="noopener">Voir l'annonce eBay</a></div>` : ''}
      <div class="row2">
        <button data-act="open" data-id="${it.id}">Ouvrir</button>
        ${it.statut === 'publie' ? `<button data-act="sold" data-id="${it.id}">Marquer vendu</button>` : ''}
        <button data-act="del" data-id="${it.id}">Supprimer</button>
        <span></span>
      </div>
    </div>`).join('');
}

// ---------- navigation ----------
function show(view) {
  ['home', 'capture', 'edit', 'config'].forEach((v) => { $('view-' + v).hidden = v !== view; });
  window.scrollTo(0, 0);
}

// ---------- photos ----------
async function resizeToDataUrl(file) {
  // shortcut: HEIC non décodable par Chrome = envoyé tel quel, n8n/Claude devra le transcoder ou l'utilisateur retente en JPEG.
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIZE / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close?.();
    return c.toDataURL('image/jpeg', 0.85);
  } catch {
    return await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
  }
}
async function addPhotos(fileList) {
  const files = [...fileList];
  if (photos.length + files.length > MAX_PHOTOS) { toast(`Maximum ${MAX_PHOTOS} photos.`); return; }
  for (const f of files) photos.push(await resizeToDataUrl(f));
  renderPreviews();
}
function renderPreviews() {
  $('photo-count').textContent = `(${photos.length}/${MAX_PHOTOS})`;
  $('btn-analyse').disabled = photos.length === 0;
  $('btn-manual').disabled = photos.length === 0;
  const html = (p, i, acts) => `
    <div class="card"><img src="${p}" alt="Photo ${i + 1}">
      ${i === 0 ? '<span class="badge">Couverture</span>' : ''}
      ${acts ? `<div class="acts">
        <button data-pact="up" data-i="${i}" title="Monter">↑</button>
        <button data-pact="down" data-i="${i}" title="Descendre">↓</button>
        <button data-pact="crop" data-i="${i}" title="Recadrer">✂️</button>
        <button data-pact="del" data-i="${i}" title="Supprimer">🗑️</button>
      </div>` : ''}
    </div>`;
  $('preview').innerHTML = photos.map((p, i) => html(p, i, true)).join('');
  $('preview-edit').innerHTML = photos.map((p, i) => html(p, i, false)).join('');
}

// recadrage simple par % (haut/droite/bas/gauche)
function openCrop(i) {
  cropIdx = i;
  ['t', 'r', 'b', 'l'].forEach((k) => { $('crop-' + k).value = 0; });
  $('crop-img').src = photos[i];
  applyCropPreview();
  $('modal-crop').hidden = false;
}
function applyCropPreview() {
  $('crop-img').style.clipPath = `inset(${$('crop-t').value}% ${$('crop-r').value}% ${$('crop-b').value}% ${$('crop-l').value}%)`;
}
async function applyCrop() {
  const [t, r, b, l] = ['t', 'r', 'b', 'l'].map((k) => +$('crop-' + k).value / 100);
  const img = new Image(); img.src = photos[cropIdx];
  await img.decode();
  const sx = img.width * l, sy = img.height * t, sw = img.width * (1 - l - r), sh = img.height * (1 - t - b);
  if (sw <= 0 || sh <= 0) { toast('Recadrage invalide.'); return; }
  const scale = Math.min(1, MAX_SIZE / Math.max(sw, sh));
  const c = document.createElement('canvas');
  c.width = Math.round(sw * scale); c.height = Math.round(sh * scale);
  c.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
  photos[cropIdx] = c.toDataURL('image/jpeg', 0.85);
  $('modal-crop').hidden = true;
  renderPreviews();
}

// ---------- fiche ----------
const blankFiche = () => ({
  titre: '', description: '', categorie_ebay: '', etat: 'bon', marque: '', modele: '',
  taille: '', couleur: '', defauts_visibles: '', prix_suggere: '', fourchette_prix: '',
  confiance: '', infos_manquantes: '', annonces_similaires: [], quantite: 1,
});

// accepte les clés FR du cahier des charges et les alias EN éventuels de Claude
function normalizeFiche(j = {}) {
  const f = { ...blankFiche(), ...j };
  f.titre = (j.titre || j.title || '').slice(0, 80);
  f.description = j.description || '';
  f.categorie_ebay = j.categorie_ebay || j.category || j.categorie || '';
  f.etat = ({ 'très bon': 'tres-bon', 'very good': 'tres-bon', good: 'bon', 'like new': 'tres-bon', new: 'neuf' }[String(j.etat || j.condition || '').toLowerCase()] || j.etat || j.condition || 'bon');
  f.marque = j.marque || j.brand || '';
  f.modele = j.modele || j.model || '';
  f.taille = j.taille || j.size || '';
  f.couleur = j.couleur || j.color || '';
  f.defauts_visibles = [j.defauts_visibles, j.defauts, j.flaws].flat().filter(Boolean).join('\n');
  f.infos_manquantes = [j.infos_manquantes, j.missing_info].flat().filter(Boolean).join('\n');
  f.prix_suggere = j.prix_suggere ?? j.prix ?? j.price ?? '';
  f.fourchette_prix = [j.fourchette_prix, j.price_range].flat().filter(Boolean).join(' – ');
  f.confiance = j.confiance ?? j.confidence ?? '';
  f.annonces_similaires = j.annonces_similaires || j.similar || [];
  return f;
}
function fillForm() {
  const set = (id, v) => { $(id).value = v ?? ''; };
  set('f-titre', fiche.titre); set('f-description', fiche.description);
  set('f-categorie', fiche.categorie_ebay); $('f-etat').value = fiche.etat || 'bon';
  set('f-marque', fiche.marque); set('f-modele', fiche.modele);
  set('f-taille', fiche.taille); set('f-couleur', fiche.couleur);
  set('f-prix', fiche.prix_suggere); set('f-qty', fiche.quantite || 1);
  $('f-fourchette').textContent = fiche.fourchette_prix ? `Fourchette IA : ${fiche.fourchette_prix} €` : '';
  $('f-confiance').textContent = fiche.confiance !== '' ? `Confiance IA : ${fiche.confiance}` : '';
  $('alert-defauts').hidden = !fiche.defauts_visibles; $('defauts-txt').textContent = fiche.defauts_visibles || '';
  $('alert-manquantes').hidden = !fiche.infos_manquantes; $('manquantes-txt').textContent = fiche.infos_manquantes || '';
  $('similaires-wrap').hidden = !fiche.annonces_similaires?.length;
  $('similaires').innerHTML = (fiche.annonces_similaires || []).map((a) =>
    `<div class="hist-item">${esc(a.titre || a.title || '')} — <strong>${esc(a.prix ?? a.price ?? '')} €</strong> ${a.url ? `<a href="${esc(a.url)}" target="_blank" rel="noopener">voir</a>` : ''}</div>`).join('');
  updateTitreCount();
}
function readForm() {
  fiche.titre = $('f-titre').value.trim().slice(0, 80);
  fiche.description = $('f-description').value.trim();
  fiche.categorie_ebay = $('f-categorie').value.trim();
  fiche.etat = $('f-etat').value;
  fiche.marque = $('f-marque').value.trim(); fiche.modele = $('f-modele').value.trim();
  fiche.taille = $('f-taille').value.trim(); fiche.couleur = $('f-couleur').value.trim();
  fiche.prix_suggere = $('f-prix').value === '' ? '' : +$('f-prix').value;
  fiche.quantite = +$('f-qty').value || 1;
  return fiche;
}
const updateTitreCount = () => { $('titre-count').textContent = `(${$('f-titre').value.length}/80)`; };

// ---------- appels n8n ----------
async function callWebhook(url, body) {
  if (!url) throw new Error('Webhook non configuré (config.js)');
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-PicDeal-Secret': CFG.secret || '' },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`n8n HTTP ${r.status}`);
  return r.json();
}
async function analyse() {
  if (!CFG.analyseUrl) { openConfig('Configure d\'abord l\'URL d\'analyse (étape 1).'); return; }
  $('loading').hidden = false;
  try {
    const mode = document.querySelector('input[name=mode]:checked')?.value || 'perso';
    const j = await callWebhook(CFG.analyseUrl, { photos, mode });
    fiche = normalizeFiche(j.fiche || j);
    if (j.cout_estime != null) fiche._cout = j.cout_estime;
    fillForm(); renderPreviews(); show('edit');
    toast('Fiche générée — vérifie-la avant publication.');
  } catch (e) {
    toast('Analyse impossible : ' + e.message);
  } finally { $('loading').hidden = true; }
}
function currentItem(statut, extra = {}) {
  readForm();
  return {
    id: currentId || uid(), createdAt: currentId ? (loadItems().find((x) => x.id === currentId)?.createdAt || new Date().toISOString()) : new Date().toISOString(),
    statut, mode: document.querySelector('input[name=mode]:checked')?.value || 'perso',
    photos: [...photos], fiche: { ...fiche }, cout_estime: fiche._cout || '', ...extra,
  };
}
function saveDraft() {
  try {
    const prev = loadItems().find((x) => x.id === currentId);
    const it = currentItem(prev?.statut === 'publie' ? 'publie' : 'brouillon', { ebay: prev?.ebay });
    currentId = it.id; upsert(it); toast('Brouillon enregistré.');
  } catch { /* quota déjà signalé */ }
}
async function publish() {
  if (!CFG.publierUrl) { openConfig('Configure d\'abord l\'URL de publication (étape 1).'); return; }
  readForm();
  if (!fiche.titre || fiche.titre.length > 80) { toast('Titre requis, 80 caractères max.'); return; }
  if (!(+fiche.prix_suggere > 0)) { toast('Prix invalide.'); return; }
  $('loading').hidden = false;
  try {
    const j = await callWebhook(CFG.publierUrl, {
      fiche, photos,
      politiques: { paiement: $('pol-pay').value, retours: $('pol-ret').value, livraison: $('pol-ship').value },
    });
    const ebay = { listingId: j.listingId || j.listing_id || '', url: j.url || j.listingUrl || '' };
    const it = currentItem('publie', { ebay });
    currentId = it.id; upsert(it);
    toast(ebay.url ? 'Publié sur eBay 🎉' : 'Publié sur eBay 🎉');
    if (ebay.url) window.open(ebay.url, '_blank', 'noopener');
    show('home'); renderHistory();
  } catch (e) {
    toast('Publication impossible : ' + e.message);
  } finally { $('loading').hidden = true; }
}
async function loadPolicies() {
  try {
    const j = await callWebhook(CFG.politiquesUrl, {});
    const fill = (id, list) => { $(id).innerHTML = '<option value="">(défaut n8n)</option>' + (list || []).map((p) => `<option value="${esc(p.id)}">${esc(p.name || p.id)}</option>`).join(''); };
    fill('pol-pay', j.paymentPolicies || j.paiement); fill('pol-ret', j.returnPolicies || j.retours); fill('pol-ship', j.fulfillmentPolicies || j.livraison);
    toast('Politiques chargées.');
  } catch (e) { toast('Politiques indisponibles : ' + e.message); }
}

// ---------- fiches texte ----------
function ficheTexte(plateforme) {
  readForm();
  const lignes = [
    fiche.titre,
    '',
    fiche.description,
    '',
    `État : ${$('f-etat').selectedOptions[0]?.textContent || fiche.etat}`,
    fiche.marque && `Marque : ${fiche.marque}`,
    fiche.modele && `Modèle : ${fiche.modele}`,
    fiche.taille && `Taille : ${fiche.taille}`,
    fiche.couleur && `Couleur : ${fiche.couleur}`,
    fiche.defauts_visibles && `\nDéfauts : ${fiche.defauts_visibles}`,
    '',
    plateforme === 'leboncoin' ? `Prix : ${fiche.prix_suggere} €` : `Prix : ${fiche.prix_suggere} € — envoi possible, contactez-moi !`,
  ].filter((l) => l !== false && l != null);
  return lignes.join('\n');
}
async function copyTexte(txt, label) {
  try { await navigator.clipboard.writeText(txt); }
  catch {
    const ta = document.createElement('textarea');
    ta.value = txt; document.body.appendChild(ta); ta.select();
    document.execCommand('copy'); ta.remove();
  }
  toast(`Fiche ${label} copiée — colle-la dans l'appli.`);
}

// ---------- événements ----------
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-pact]');
  if (b) {
    const i = +b.dataset.i, act = b.dataset.pact;
    if (act === 'del') photos.splice(i, 1);
    if (act === 'up' && i > 0) [photos[i - 1], photos[i]] = [photos[i], photos[i - 1]];
    if (act === 'down' && i < photos.length - 1) [photos[i + 1], photos[i]] = [photos[i], photos[i + 1]];
    if (act === 'crop') openCrop(i);
    renderPreviews();
    return;
  }
  const h = e.target.closest('[data-act]');
  if (h) {
    const items = loadItems(); const it = items.find((x) => x.id === h.dataset.id);
    if (!it) return;
    if (h.dataset.act === 'del') { saveItems(items.filter((x) => x.id !== it.id)); renderHistory(); toast('Objet supprimé.'); }
    if (h.dataset.act === 'sold') { it.statut = 'vendu'; upsert(it); renderHistory(); }
    if (h.dataset.act === 'open') {
      currentId = it.id; photos = [...it.photos]; fiche = { ...blankFiche(), ...it.fiche };
      document.querySelector(`input[name=mode][value=${it.mode || 'perso'}]`)?.click();
      fillForm(); renderPreviews(); show('edit');
    }
  }
});
$('input-camera').addEventListener('change', (e) => { addPhotos(e.target.files); e.target.value = ''; });
$('input-gallery').addEventListener('change', (e) => { addPhotos(e.target.files); e.target.value = ''; });
['t', 'r', 'b', 'l'].forEach((k) => $('crop-' + k).addEventListener('input', applyCropPreview));
$('btn-crop-cancel').onclick = () => { $('modal-crop').hidden = true; };
$('btn-crop-apply').onclick = applyCrop;
$('btn-new').onclick = () => { photos = []; fiche = blankFiche(); currentId = null; renderPreviews(); show('capture'); };
$('btn-capture-back').onclick = () => show('home');
$('btn-edit-back').onclick = () => show('capture');
$('btn-analyse').onclick = analyse;
$('btn-manual').onclick = () => { fiche = blankFiche(); fillForm(); renderPreviews(); show('edit'); };
$('btn-draft').onclick = saveDraft;
$('btn-policies').onclick = loadPolicies;
$('btn-copy-vinted').onclick = () => copyTexte(ficheTexte('vinted'), 'Vinted');
$('btn-copy-leboncoin').onclick = () => copyTexte(ficheTexte('leboncoin'), 'Leboncoin');
$('f-titre').addEventListener('input', updateTitreCount);
$('btn-publish').onclick = () => {
  document.querySelectorAll('.chk').forEach((c) => { c.checked = false; });
  $('btn-confirm-go').disabled = true;
  $('modal-confirm').hidden = false;
};
document.querySelectorAll('.chk').forEach((c) => c.addEventListener('change', () => {
  $('btn-confirm-go').disabled = ![...document.querySelectorAll('.chk')].every((x) => x.checked);
}));
$('btn-confirm-cancel').onclick = () => { $('modal-confirm').hidden = true; };
$('btn-confirm-go').onclick = () => { $('modal-confirm').hidden = true; publish(); };
document.querySelectorAll('input[name=mode]').forEach((r) => r.addEventListener('change', () => {
  $('wrap-qty').hidden = r.value !== 'volume' || !r.checked;
}));
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); deferredInstall = e; $('btn-install').hidden = false;
});
$('btn-install').onclick = async () => { deferredInstall?.prompt(); deferredInstall = null; $('btn-install').hidden = true; };

// ---------- configuration guidée ----------
function openConfig(msg) {
  fillConfigForm(); renderChecks(); show('config');
  if (msg) toast(msg);
}
function fillConfigForm() {
  $('c-analyse').value = CFG.analyseUrl || '';
  $('c-publier').value = CFG.publierUrl || '';
  $('c-politiques').value = CFG.politiquesUrl || '';
  $('c-secret').value = CFG.secret || '';
}
const readConfigForm = () => ({
  analyseUrl: $('c-analyse').value.trim(),
  publierUrl: $('c-publier').value.trim(),
  politiquesUrl: $('c-politiques').value.trim(),
  secret: $('c-secret').value.trim(),
});
function refreshConfigUI() {
  const manque = !CFG.analyseUrl || !CFG.publierUrl; // le secret n'est requis qu'avec n8n, pas pour le mock
  $('banner-config').hidden = !manque;
  $('btn-config').textContent = manque ? '⚙️ Configuration (incomplète)' : '⚙️ Configuration ✅';
}
function renderChecks(test) {
  const httpsOk = location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname);
  const ligne = (ok, txt) => `<div>${ok ? '✅' : '❌'} ${txt}</div>`;
  const warn = (txt) => `<div>⚠️ ${txt}</div>`;
  $('checks-list').innerHTML = [
    ligne(!!CFG.analyseUrl, 'URL d\'analyse (webhook /analyse)'),
    ligne(!!CFG.publierUrl, 'URL de publication (webhook /publier)'),
    CFG.secret ? ligne(true, 'Secret partagé avec n8n') : warn('Secret partagé vide — OK pour le mock local, requis avec ton vrai n8n'),
    ligne(httpsOk, httpsOk ? 'HTTPS : PWA installable sur l\'écran d\'accueil' : 'HTTPS requis pour installer la PWA — utilise la version GitHub Pages'),
    ligne(navigator.onLine, 'Connexion réseau'),
    test ? ligne(test.ok, 'Test webhook : ' + test.txt) : '<div>⏳ Test webhook : bouton « Tester la connexion » ci-dessous</div>',
  ].join('');
}
async function testWebhook() {
  const url = CFG.politiquesUrl || CFG.analyseUrl;
  if (!url) { renderChecks({ ok: false, txt: 'URL manquante' }); return; }
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-PicDeal-Secret': CFG.secret || '' }, body: '{}' });
    renderChecks({ ok: true, txt: `joignable (HTTP ${r.status})` });
  } catch {
    renderChecks({ ok: false, txt: 'injoignable — mock/n8n éteint ? URL fausse ?' });
  }
}
$('btn-config').onclick = () => openConfig();
$('banner-config').onclick = () => openConfig();
$('btn-config-back').onclick = () => show('home');
$('btn-config-test').onclick = async () => { Object.assign(CFG, readConfigForm()); await testWebhook(); };
$('btn-config-save').onclick = () => {
  const v = readConfigForm();
  try { localStorage.setItem('picdeal_config_v1', JSON.stringify(v)); } catch { toast('Stockage indisponible sur cet appareil.'); return; }
  Object.assign(CFG, v); refreshConfigUI(); renderChecks();
  toast('Configuration enregistrée ✅');
};
$('btn-config-mock').onclick = () => {
  if (location.hostname.endsWith('github.io')) {
    toast('Version HTTPS : le mock local en HTTP sera bloqué par Chrome. Pour tester le mock, ouvre http://IP-DE-TON-PC:8080 sur le téléphone.');
    return;
  }
  const base = `http://${location.hostname}:8787`;
  $('c-analyse').value = base + '/analyse';
  $('c-publier').value = base + '/publier';
  $('c-politiques').value = base + '/politiques';
  toast('Mock local pré-rempli — corrige l\'IP au besoin, puis Teste + Enregistre.');
};
$('btn-config-reset').onclick = () => {
  localStorage.removeItem('picdeal_config_v1');
  Object.assign(CFG, { analyseUrl: '', publierUrl: '', politiquesUrl: '', secret: '' });
  fillConfigForm(); refreshConfigUI(); renderChecks();
  toast('Configuration réinitialisée.');
};

// ---------- init ----------
refreshConfigUI();
const net = () => { $('netstat').textContent = navigator.onLine ? '🟢 en ligne' : '🔴 hors ligne'; };
addEventListener('online', net); addEventListener('offline', net); net();
renderHistory(); renderPreviews();
// premier lancement sans rien de configuré : on ouvre directement l'assistant
if (!CFG.analyseUrl && !loadItems().length) openConfig('Bienvenue 👋 Commence par la configuration guidée.');
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
