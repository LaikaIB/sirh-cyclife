const db = require('../db');

const CLES = ['contraintes_dose', 'alerte_jours', 'revision_fie_mois', 'reference_fie'];

// --- PARAMÈTRES SANTÉ, SÉCURITÉ, RADIOPROTECTION
const getSsr = async (req, res) => {
  try {
    const rows = (await db.query('SELECT cle, valeur FROM parametres_ssr')).rows;
    return res.json(Object.fromEntries(rows.map((r) => [r.cle, r.valeur])));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la lecture des paramètres.' });
  }
};

const updateSsr = async (req, res) => {
  try {
    await db.transaction(async (client) => {
      // eslint-disable-next-line no-restricted-syntax
      for (const cle of CLES) {
        if (req.body[cle] !== undefined) {
          // eslint-disable-next-line no-await-in-loop
          await client.query(
            'INSERT INTO parametres_ssr (cle, valeur) VALUES ($1, $2) ON CONFLICT (cle) DO UPDATE SET valeur = EXCLUDED.valeur',
            [cle, JSON.stringify(req.body[cle])]
          );
        }
      }
    });
    return res.json({ message: 'Paramètres enregistrés.' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de l\'enregistrement des paramètres.' });
  }
};

// --- RÉFÉRENTIELS (services, sites) pour les formulaires
const referentiels = async (req, res) => {
  try {
    const [services, sites] = await Promise.all([
      db.query('SELECT id, nom FROM services ORDER BY nom'),
      db.query('SELECT id, nom FROM sites ORDER BY nom'),
    ]);
    return res.json({ services: services.rows, sites: sites.rows });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la lecture des référentiels.' });
  }
};

module.exports = { getSsr, updateSsr, referentiels };
