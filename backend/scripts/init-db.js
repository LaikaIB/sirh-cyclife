// Crée les tables puis insère les données de référence.
// ATTENTION : efface les données existantes.
//
// Usage : npm run db:init
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const db = require('../db');

(async () => {
  try {
    for (const fichier of ['schema.sql', 'seed.sql']) {
      const sql = fs.readFileSync(path.join(__dirname, '..', 'database', fichier), 'utf8');
      // eslint-disable-next-line no-await-in-loop
      await db.query(sql);
      console.log(`${fichier} exécuté.`);
    }
    console.log('Base initialisée. Créez ensuite le premier compte RH : npm run create-user -- ...');
  } catch (err) {
    console.error('Échec de l\'initialisation :', err.message);
    process.exitCode = 1;
  } finally {
    await db.end();
  }
})();
