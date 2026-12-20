const db = require('../db');

// Paramètres de la convention d'entreprise et des indicateurs (table parametres_rh).
// Les valeurs ci-dessous servent si une clé manque en base.
const DEFAUTS = {
  heures_jour: 8, // référence horaire d'une journée de travail
  forfait_jours: 209, // forfait annuel des cadres (jours travaillés)
  tt_max_semaine: 2, // télétravail : au-delà, validation par la Direction
  repas_plafond_midi: 25, // remboursement maximal d'un déjeuner (€)
  repas_plafond_soir: 35, // remboursement maximal d'un dîner (€)
  cible_absenteisme_jours: 4,
  types_absenteisme: ['MAL'],
};

// Règles de saisie de chaque paramètre modifiable
const REGLES = {
  heures_jour: (v) => Number(v) > 0 && Number(v) <= 12,
  forfait_jours: (v) => Number.isInteger(Number(v)) && Number(v) > 0 && Number(v) <= 218,
  tt_max_semaine: (v) => Number(v) >= 0 && Number(v) <= 5 && Number(v) * 2 === Math.round(Number(v) * 2),
  repas_plafond_midi: (v) => Number(v) >= 0,
  repas_plafond_soir: (v) => Number(v) >= 0,
  cible_absenteisme_jours: (v) => Number(v) > 0,
  types_absenteisme: (v) => Array.isArray(v) && v.length > 0 && v.every((t) => ['CP', 'RTT', 'TT', 'DEP', 'EVT', 'MAL'].includes(t)),
};

const FORFAIT = 'Forfait jours';

const lireConvention = async (client = db) => {
  const rows = (await client.query('SELECT cle, valeur FROM parametres_rh')).rows;
  return { ...DEFAUTS, ...Object.fromEntries(rows.map((r) => [r.cle, r.valeur])) };
};

const plafondRepas = (conv, repas) => Number(repas === 'soir' ? conv.repas_plafond_soir : conv.repas_plafond_midi);

module.exports = { DEFAUTS, REGLES, FORFAIT, lireConvention, plafondRepas };
