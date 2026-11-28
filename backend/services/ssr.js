// Règles santé, sécurité, radioprotection partagées (mêmes règles que la maquette)

// --- Dernière aptitude médicale d'un salarié
const derniereAptitude = async (client, employeId) => (await client.query(
  'SELECT * FROM aptitudes WHERE employe_id = $1 ORDER BY date_visite DESC LIMIT 1',
  [employeId]
)).rows[0] || null;

// --- Formations valides en cours : la plus récente par formation + précision (ex. plusieurs CACES)
const formationsEnCours = async (client, employeId) => (await client.query(
  `SELECT DISTINCT ON (f.code, COALESCE(f.precision, '')) f.*, c.libelle, c.trame, c.limitee_aptitude, c.validite_mois
     FROM formations_salaries f JOIN formations_catalogue c ON c.code = f.code
    WHERE f.employe_id = $1 AND f.statut = 'valide'
    ORDER BY f.code, COALESCE(f.precision, ''), f.date_realisation DESC`,
  [employeId]
)).rows;

// --- Échéance retenue : la plus proche entre la fin de validité de la formation
//     et, si la formation est liée à l'aptitude, la fin de validité de l'aptitude médicale
const echeanceRetenue = (formation, aptitude) => {
  let aptDate = null;
  if (formation.limitee_aptitude && aptitude) {
    aptDate = aptitude.conclusion === 'Inapte' ? aptitude.date_visite : aptitude.date_fin_validite;
  }
  const dates = [formation.date_fin_validite, aptDate].filter(Boolean).sort();
  return {
    date: dates[0] || null,
    limitee_par: aptDate && dates[0] === aptDate && aptDate !== formation.date_fin_validite ? 'aptitude' : 'formation',
  };
};

// --- Profil dosimétrique : celui de la dernière fiche d'exposition signée
const profilDosimetrique = async (client, employeId) => (await client.query(
  "SELECT categorie, contrainte_dose, sir, donnees->>'radon' AS radon FROM fiches_exposition WHERE employe_id = $1 AND statut = 'signee' LIMIT 1",
  [employeId]
)).rows[0] || null;

module.exports = { derniereAptitude, formationsEnCours, echeanceRetenue, profilDosimetrique };
