// Copie ces URLs n8n (webhooks de production). Ne mets JAMAIS de clé API ici.
window.PICDEAL_CONFIG = {
  analyseUrl: '',     // https://ton-n8n/webhook/analyse (test local : http://IP-DE-TON-PC:8787/analyse, voir mock-server.js)
  publierUrl: '',     // https://ton-n8n/webhook/publier
  politiquesUrl: '',  // https://ton-n8n/webhook/politiques (optionnel)
  secret: '',         // en-tête X-PicDeal-Secret partagé avec n8n
};
