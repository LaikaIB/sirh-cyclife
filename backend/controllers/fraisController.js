const db = require('../db');
const { ROLES } = require('../middleware/auth');
const { lireConvention, plafondRepas } = require('../services/convention');

// Barème kilométrique fiscal (taux jusqu'à 5 000 km/an) : à mettre à jour chaque année
const BAREME_IK = { 3: 0.529, 4: 0.606, 5: 0.636, 6: 0.665, 7: 0.697 };
const PRISE_EN_CHARGE_TRANSPORT = 0.5; // 50 % minimum légal de l'abonnement
const TYPES = ['Transport', 'IK', 'Repas', 'Hôtel', 'Train', 'Taxi', 'Autre'];

const arrondi = (n) => Math.round(n * 100) / 100;

// --- MES FRAIS
const mine = async (req, res) => {
  try {
    const result = await db.query('SELECT * FROM notes_frais WHERE employe_id = $1 ORDER BY date_frais DESC', [req.user.id]);
    return res.json(result.rows);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la lecture des frais.' });
  }
};

// --- AJOUTER UN FRAIS (brouillon), justificatif en multipart "justificatif"
const create = async (req, res) => {
  const { type, date_frais: dateFrais, description, projet_id: projetId } = req.body;
  const erreurs = [];
  if (!TYPES.includes(type)) erreurs.push('Type de frais inconnu.');
  if (!dateFrais || dateFrais > new Date().toISOString().slice(0, 10)) erreurs.push('Date invalide ou dans le futur.');
  if (type !== 'IK' && !req.file) erreurs.push('Joignez un justificatif (photo ou PDF).');
  let ttc = Number(req.body.montant_ttc) || 0;
  let rembourse = ttc;
  let km = null;
  let cv = null;
  let repas = null;
  let plafond = null;
  let validation = 'manager';
  if (type === 'IK') {
    km = parseInt(req.body.km, 10);
    cv = Math.min(7, Math.max(3, parseInt(req.body.puissance_fiscale, 10) || 5));
    if (!(km > 0)) erreurs.push('Indiquez la distance.');
    ttc = 0;
    rembourse = arrondi(km * BAREME_IK[cv]);
  } else if (type === 'Transport') {
    rembourse = arrondi(ttc * PRISE_EN_CHARGE_TRANSPORT);
  } else if (type === 'Repas') {
    repas = req.body.repas;
    if (!['midi', 'soir'].includes(repas)) erreurs.push('Précisez s\'il s\'agit d\'un déjeuner ou d\'un dîner.');
  }
  if (type !== 'IK' && !(ttc > 0)) erreurs.push('Indiquez un montant.');
  if (erreurs.length) return res.status(400).json({ error: erreurs.join(' '), erreurs });
  try {
    // Repas : remboursé jusqu'au plafond de la convention ; au-delà, la Direction décide (motif obligatoire)
    if (type === 'Repas') {
      plafond = plafondRepas(await lireConvention(), repas);
      if (ttc > plafond) {
        if (!String(description || '').trim()) {
          return res.status(400).json({ error: `Montant supérieur au plafond de ${plafond} € : précisez le motif (invités, déplacement...). La Direction décidera du remboursement.` });
        }
        validation = 'direction';
        rembourse = plafond; // montant retenu tant que la Direction n'a pas accordé le dépassement
      }
    }
    const result = await db.query(
      `INSERT INTO notes_frais (employe_id, type, date_frais, montant_ttc, montant_rembourse, repas, plafond, validation, km, puissance_fiscale, description, projet_id, justificatif)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING *`,
      [req.user.id, type, dateFrais, ttc, rembourse, repas, plafond, validation, km, cv, description || null, projetId || null, req.file ? `frais/${req.file.filename}` : null]
    );
    return res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de l\'enregistrement du frais.' });
  }
};

// --- SUPPRIMER UN BROUILLON
const remove = async (req, res) => {
  try {
    const r = await db.query("DELETE FROM notes_frais WHERE id = $1 AND employe_id = $2 AND statut = 'brouillon'", [req.params.id, req.user.id]);
    if (!r.rowCount) return res.status(404).json({ error: 'Brouillon introuvable.' });
    return res.json({ message: 'Frais supprimé.' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la suppression.' });
  }
};

// --- SOUMETTRE TOUS MES BROUILLONS
const submit = async (req, res) => {
  try {
    const r = await db.query("UPDATE notes_frais SET statut = 'soumise' WHERE employe_id = $1 AND statut = 'brouillon'", [req.user.id]);
    return res.json({ soumis: r.rowCount });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la soumission.' });
  }
};

// --- FRAIS À TRAITER
//   manager : soumis par son équipe ; Direction : repas au-delà du plafond ;
//   RH : validés à contrôler + soumis par délégation (hors dérogations)
const pending = async (req, res) => {
  const filtres = {
    [ROLES.RH]: "((n.statut = 'soumise' AND n.validation = 'manager') OR n.statut = 'validee') AND n.employe_id <> $1",
    [ROLES.DIRECTION]: "n.statut = 'soumise' AND n.validation = 'direction' AND n.employe_id <> $1",
    [ROLES.MANAGER]: "n.statut = 'soumise' AND n.validation = 'manager' AND e.manager_id = $1",
  };
  try {
    const result = await db.query(
      `SELECT n.*, e.prenom, e.nom FROM notes_frais n JOIN employes e ON e.id = n.employe_id
        WHERE ${filtres[req.user.role]} ORDER BY e.nom, n.date_frais`,
      [req.user.id]
    );
    return res.json(result.rows);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la lecture des frais.' });
  }
};

// --- VALIDER (manager ou Direction), CONTRÔLER (RH) OU REFUSER
//   Direction, repas au-delà du plafond : "valider" rembourse le montant réel, "plafonner" s'en tient au plafond
const decide = async (req, res) => {
  const { decision, commentaire } = req.body;
  if (!['valider', 'plafonner', 'refuser'].includes(decision)) return res.status(400).json({ error: 'Décision inconnue.' });
  if (decision === 'refuser' && !String(commentaire || '').trim()) return res.status(400).json({ error: 'Un commentaire est obligatoire en cas de refus.' });
  try {
    const n = (await db.query('SELECT n.*, e.manager_id FROM notes_frais n JOIN employes e ON e.id = n.employe_id WHERE n.id = $1', [req.params.id])).rows[0];
    if (!n || !['soumise', 'validee'].includes(n.statut)) return res.status(404).json({ error: 'Frais introuvable ou déjà traité.' });
    if (String(n.employe_id) === String(req.user.id)) return res.status(403).json({ error: 'Vous ne pouvez pas valider vos propres frais.' });
    const { role } = req.user;
    const derogation = n.statut === 'soumise' && n.validation === 'direction';
    if (derogation && role !== ROLES.DIRECTION) return res.status(403).json({ error: 'Repas au-delà du plafond : seule la Direction peut valider ce frais.' });
    if (!derogation && role === ROLES.DIRECTION) return res.status(403).json({ error: 'Ce frais ne relève pas de la Direction.' });
    if (role === ROLES.MANAGER && (String(n.manager_id) !== String(req.user.id) || n.statut !== 'soumise')) return res.status(403).json({ error: 'Accès refusé.' });
    if (decision === 'plafonner' && !derogation) return res.status(400).json({ error: 'Décision réservée aux repas au-delà du plafond.' });

    let statut = 'refusee';
    let rembourse = n.montant_rembourse;
    if (decision !== 'refuser') {
      statut = role === ROLES.RH && n.statut === 'validee' ? 'controlee' : 'validee';
      if (role === ROLES.RH && n.statut === 'soumise') statut = 'controlee'; // délégation : validation et contrôle en une fois
      if (derogation) rembourse = decision === 'valider' ? n.montant_ttc : n.plafond;
    }
    await db.query('UPDATE notes_frais SET statut = $1, commentaire = $2, montant_rembourse = $3 WHERE id = $4', [statut, commentaire || null, rembourse, n.id]);
    return res.json({ statut, montant_rembourse: rembourse });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la décision.' });
  }
};

module.exports = { mine, create, remove, submit, pending, decide, BAREME_IK };
