const db = require('../db');
const { ROLES } = require('../middleware/auth');
const { ajouterJours, lundi, estOuvre } = require('../utils/dates');
const { lireConvention, FORFAIT } = require('../services/convention');

const JOURS = ['lun', 'mar', 'mer', 'jeu', 'ven'];
const ABSENCES_DECOMPTEES = ['CP', 'RTT', 'EVT', 'MAL'];

// --- Contrôles d'une feuille (mêmes règles que la maquette)
//   Horaire : référence de la convention (8 h par jour). Forfait jours : pas de contrôle horaire,
//   seuls les jours travaillés comptent (plafond annuel suivi dans les indicateurs RH).
const controler = (lignes, absences, employe, semaine, heuresJour = 8) => {
  const jours = JOURS.map((_, i) => ajouterJours(semaine, i));
  const parJour = Number(heuresJour);
  const travail = JOURS.map((j) => lignes.reduce((t, l) => t + Number(l[j] || 0), 0));
  const abs = jours.map((d) => {
    const a = absences.find((x) => x.debut <= d && x.fin >= d && ABSENCES_DECOMPTEES.includes(x.type));
    if (!a) return 0;
    return a.demi_journee ? parJour / 2 : parJour;
  });
  const attendu = jours.reduce((t, d) => t + (estOuvre(d) ? parJour : 0), 0);
  const total = travail.reduce((a, b) => a + b, 0) + abs.reduce((a, b) => a + b, 0);
  const bloquants = [];
  const alertes = [];
  lignes.forEach((l, i) => {
    if (!l.projet_id && JOURS.some((j) => Number(l[j]) > 0)) bloquants.push(`Ligne ${i + 1} : choisissez un projet ou une affaire.`);
  });
  jours.forEach((d, i) => {
    if (estOuvre(d) && travail[i] + abs[i] === 0) bloquants.push(`${d} : journée non renseignée.`);
    if (travail[i] > 10) alertes.push(`${d} : ${travail[i]} h, au-delà de 10 h par jour.`);
  });
  if (travail.reduce((a, b) => a + b, 0) > 48) alertes.push('Plus de 48 h travaillées dans la semaine.');
  let heuresSup = 0;
  if (employe.temps_travail !== FORFAIT) {
    if (total < attendu) bloquants.push(`Total ${total} h pour ${attendu} h attendues.`);
    if (total > attendu) heuresSup = total - attendu;
  }
  return { total, attendu, bloquants, alertes, heures_sup: heuresSup, absences_heures: abs };
};

const charger = async (employeId, semaine) => {
  const [emp, feuille, absences, convention] = await Promise.all([
    db.query('SELECT id, temps_travail, manager_id FROM employes WHERE id = $1', [employeId]),
    db.query('SELECT * FROM feuilles_temps WHERE employe_id = $1 AND semaine = $2', [employeId, semaine]),
    db.query(
      "SELECT type, debut, fin, demi_journee FROM absences WHERE employe_id = $1 AND statut IN ('validee', 'annulation') AND debut <= $3 AND fin >= $2",
      [employeId, semaine, ajouterJours(semaine, 4)]
    ),
    lireConvention(),
  ]);
  const f = feuille.rows[0];
  const lignes = f ? (await db.query('SELECT * FROM lignes_temps WHERE feuille_id = $1 ORDER BY id', [f.id])).rows : [];
  return { employe: emp.rows[0], feuille: f || null, lignes, absences: absences.rows, heuresJour: convention.heures_jour };
};

// --- MA FEUILLE D'UNE SEMAINE : ?semaine=AAAA-MM-JJ (ramenée au lundi)
const getWeek = async (req, res) => {
  const semaine = lundi(req.query.semaine || new Date().toISOString().slice(0, 10));
  try {
    const d = await charger(req.user.id, semaine);
    return res.json({
      semaine,
      statut: d.feuille ? d.feuille.statut : 'brouillon',
      commentaire: d.feuille ? d.feuille.commentaire : null,
      lignes: d.lignes,
      absences: d.absences,
      controles: controler(d.lignes, d.absences, d.employe, semaine, d.heuresJour),
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la lecture de la feuille de temps.' });
  }
};

// --- ENREGISTRER (et éventuellement SOUMETTRE) MA FEUILLE
const saveWeek = async (req, res) => {
  const semaine = lundi(req.body.semaine || '');
  const lignes = Array.isArray(req.body.lignes) ? req.body.lignes : [];
  const soumettre = req.body.soumettre === true;
  if (!semaine || Number.isNaN(Date.parse(semaine))) return res.status(400).json({ error: 'Semaine invalide.' });
  const propres = lignes.map((l) => {
    const out = { projet_id: l.projet_id || null, activite: l.activite || 'Études' };
    JOURS.forEach((j) => { out[j] = Math.max(0, Math.min(24, Number(l[j]) || 0)); });
    return out;
  });
  try {
    const d = await charger(req.user.id, semaine);
    if (d.feuille && !['brouillon', 'refusee'].includes(d.feuille.statut)) {
      return res.status(400).json({ error: 'Cette feuille est déjà soumise ou validée.' });
    }
    const controles = controler(propres, d.absences, d.employe, semaine, d.heuresJour);
    if (soumettre && controles.bloquants.length) {
      return res.status(400).json({ error: 'La feuille contient des erreurs bloquantes.', controles });
    }
    await db.transaction(async (client) => {
      const f = (await client.query(
        `INSERT INTO feuilles_temps (employe_id, semaine, statut) VALUES ($1, $2, $3)
         ON CONFLICT (employe_id, semaine) DO UPDATE SET statut = EXCLUDED.statut, commentaire = NULL
         RETURNING id`,
        [req.user.id, semaine, soumettre ? 'soumise' : 'brouillon']
      )).rows[0];
      await client.query('DELETE FROM lignes_temps WHERE feuille_id = $1', [f.id]);
      // eslint-disable-next-line no-restricted-syntax
      for (const l of propres) {
        // eslint-disable-next-line no-await-in-loop
        await client.query(
          'INSERT INTO lignes_temps (feuille_id, projet_id, activite, lun, mar, mer, jeu, ven) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
          [f.id, l.projet_id, l.activite, l.lun, l.mar, l.mer, l.jeu, l.ven]
        );
      }
    });
    return res.json({ statut: soumettre ? 'soumise' : 'brouillon', controles });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de l\'enregistrement de la feuille.' });
  }
};

// --- FEUILLES À VALIDER (manager : son équipe ; RH : tout le monde)
const pending = async (req, res) => {
  try {
    const params = [];
    let filtre = '';
    if (req.user.role !== ROLES.RH) {
      params.push(req.user.id);
      filtre = 'AND e.manager_id = $1';
    }
    const feuilles = (await db.query(
      `SELECT f.*, e.prenom, e.nom FROM feuilles_temps f JOIN employes e ON e.id = f.employe_id
        WHERE f.statut = 'soumise' ${filtre} ORDER BY f.semaine`,
      params
    )).rows;
    const out = await Promise.all(feuilles.map(async (f) => {
      const d = await charger(f.employe_id, f.semaine);
      return { ...f, lignes: d.lignes, controles: controler(d.lignes, d.absences, d.employe, f.semaine, d.heuresJour) };
    }));
    return res.json(out);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la lecture des feuilles.' });
  }
};

// --- VALIDATION OU REFUS
const decide = async (req, res) => {
  const { decision, commentaire } = req.body;
  if (!['valider', 'refuser'].includes(decision)) return res.status(400).json({ error: 'Décision inconnue.' });
  if (decision === 'refuser' && !String(commentaire || '').trim()) return res.status(400).json({ error: 'Un commentaire est obligatoire en cas de refus.' });
  try {
    const f = (await db.query('SELECT f.*, e.manager_id FROM feuilles_temps f JOIN employes e ON e.id = f.employe_id WHERE f.id = $1', [req.params.id])).rows[0];
    if (!f || f.statut !== 'soumise') return res.status(404).json({ error: 'Feuille introuvable ou déjà traitée.' });
    if (req.user.role !== ROLES.RH && String(f.manager_id) !== String(req.user.id)) return res.status(403).json({ error: 'Cette feuille ne relève pas de votre équipe.' });
    await db.query(
      'UPDATE feuilles_temps SET statut = $1, commentaire = $2, valide_par = $3, valide_le = NOW() WHERE id = $4',
      [decision === 'valider' ? 'validee' : 'refusee', commentaire || null, req.user.id, f.id]
    );
    return res.json({ statut: decision === 'valider' ? 'validee' : 'refusee' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la décision.' });
  }
};

// --- PROJETS ACTIFS (pour les listes déroulantes)
const projets = async (req, res) => {
  try {
    return res.json((await db.query('SELECT id, code, libelle FROM projets WHERE actif ORDER BY code')).rows);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la lecture des projets.' });
  }
};

module.exports = { getWeek, saveWeek, pending, decide, projets };
