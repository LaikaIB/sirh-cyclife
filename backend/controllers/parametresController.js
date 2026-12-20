const db = require('../db');
const { lireConvention, REGLES } = require('../services/convention');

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

// --- CONVENTION D'ENTREPRISE (lecture : tous, pour afficher plafonds et règles ; modification : RH)
const getConvention = async (req, res) => {
  try {
    return res.json(await lireConvention());
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la lecture de la convention.' });
  }
};

const LIBELLES = {
  heures_jour: 'Heures par jour',
  forfait_jours: 'Forfait annuel (jours)',
  tt_max_semaine: 'Télétravail maximal par semaine',
  repas_plafond_midi: 'Plafond déjeuner',
  repas_plafond_soir: 'Plafond dîner',
  cible_absenteisme_jours: "Cible d'absentéisme",
  types_absenteisme: "Absences comptées dans l'absentéisme",
};

const updateConvention = async (req, res) => {
  const valeurs = Object.keys(REGLES).filter((cle) => req.body[cle] !== undefined && req.body[cle] !== '');
  const invalides = valeurs.filter((cle) => !REGLES[cle](req.body[cle]));
  if (invalides.length) return res.status(400).json({ error: `Valeur invalide : ${invalides.map((c) => LIBELLES[c]).join(', ')}.` });
  try {
    await db.transaction(async (client) => {
      await Promise.all(valeurs.map((cle) => client.query(
        'INSERT INTO parametres_rh (cle, valeur) VALUES ($1, $2) ON CONFLICT (cle) DO UPDATE SET valeur = EXCLUDED.valeur',
        [cle, JSON.stringify(cle === 'types_absenteisme' ? req.body[cle] : Number(req.body[cle]))]
      )));
    });
    return res.json({ message: 'Paramètres enregistrés.', convention: await lireConvention() });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Erreur lors de l'enregistrement des paramètres." });
  }
};

module.exports = { getSsr, updateSsr, referentiels, getConvention, updateConvention };
