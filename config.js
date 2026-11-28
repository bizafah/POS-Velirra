/* ═══════════════════════════════════════════════
   VELIRRA POS — config.js
   Brand configuration file.

   HOW TO USE:
   1. Add your brands to the BRANDS array below.
   2. Each brand has its own Google Sheet, Apps Script
      URL, store name, currency, and receipt footer.
   3. The active brand is selected in the Settings tab
      inside the app and remembered across sessions.

   FIELD REFERENCE:
     id          → unique key, no spaces (e.g. "velirra")
     name        → display name shown in the app
     currency    → symbol shown on receipts (e.g. "Rs.", "$")
     receiptNote → footer line printed on every receipt
     sheetId     → Google Sheet ID (from the sheet URL)
     apiKey      → Google Cloud API key (read-only access)
     scriptUrl   → Apps Script Web App URL (write access)
                   Deploy code.js → New Deployment → Web App
                   Execute as: Me · Access: Anyone
═══════════════════════════════════════════════ */

var BRANDS = [
  {
    id:          'velirra',
    name:        'Velirra',
    currency:    'Rs.',
    receiptNote: 'Thank you for shopping at Velirra!',
    sheetId:     '',          // ← paste your Google Sheet ID here
    apiKey:      '',          // ← paste your Google API Key here
    scriptUrl:   'https://script.google.com/macros/s/AKfycbws2Qj0VRdqZxFWFnyEfd4UVwfLbuHgRNjF2VDoEssjvaXThTnokQKLKI5GvEw2CcdNjQ/exec',
  },
  {
    id:          'lumiere',
    name:        'Lumière',
    currency:    'Rs.',
    receiptNote: 'Thank you for shopping at Lumière!',
    sheetId:     '',
    apiKey:      '',
    scriptUrl:   '',
  },
  // ── Add more brands below this line ──────────
  // {
  //   id:          'mybrand',
  //   name:        'My Brand',
  //   currency:    'Rs.',
  //   receiptNote: 'Thank you!',
  //   sheetId:     '',
  //   apiKey:      '',
  //   scriptUrl:   '',
  // },
];

/*
  DEFAULT_BRAND_ID sets which brand is active when the
  app is opened for the very first time (before the user
  picks one in Settings).
*/
var DEFAULT_BRAND_ID = 'velirra';
