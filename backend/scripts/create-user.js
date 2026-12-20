// Crée un compte (nécessaire pour le tout premier accès : la création de salariés est réservée aux RH).
//
// Usage : npm run create-user -- <matricule> <prenom> <nom> <role> <mot_de_passe>
//   role : salarie | manager | rh | securite | direction
// Exemple : npm run create-user -- SD151LY Sophie Durand rh "MotDePasse!2026"
require('dotenv').config();
const bcrypt = require('bcrypt');
const db = require('../db');

const [matricule, prenom, nom, role, password] = process.argv.slice(2);

if (!matricule || !prenom || !nom || !role || !password) {
  console.error('Usage : npm run create-user -- <matricule> <prenom> <nom> <role> <mot_de_passe>');
  process.exit(1);
}

(async () => {
  try {
    const hash = await bcrypt.hash(password, 10);
    await db.query(
      `INSERT INTO employes (matricule, prenom, nom, role, password, date_entree)
       VALUES ($1, $2, $3, $4, $5, CURRENT_DATE)`,
      [matricule.toUpperCase(), prenom, nom, role, hash]
    );
    console.log(`Compte "${matricule}" (${role}) créé.`);
  } catch (err) {
    if (err.code === '23505') console.error('Échec : ce matricule existe déjà.');
    else if (err.code === '23503') console.error('Échec : rôle inconnu (salarie, manager, rh, securite).');
    else console.error('Échec :', err.message);
    process.exitCode = 1;
  } finally {
    await db.end();
  }
})();
