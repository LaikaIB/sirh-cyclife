const db = require('../db');
const { ROLES } = require('../middleware/auth');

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
  if (type === 'IK') {
    km = parseInt(req.body.km, 10);
    cv = Math.min(7, Math.max(3, parseInt(req.body.puissance_fiscale, 10) || 5));
    if (!(km > 0)) erreurs.push('Indiquez la distance.');
    ttc = 0;
    rembourse = arrondi(km * BAREME_IK[cv]);
  } else if (type === 'Transport') {
    rembourse = arrondi(ttc * PRISE_EN_CHARGE_TRANSPORT);
  }
  if (type !== 'IK' && !(ttc > 0)) erreurs.push('Indiquez un montant.');
  if (erreurs.length) return res.status(400).json({ error: erreurs.join(' '), erreurs });
  try {
    const result = await db.query(
      `INSERT INTO notes_frais (employe_id, type, date_frais, montant_ttc, montant_rembourse, km, puissance_fiscale, description, projet_id, justificatif)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
      [req.user.id, type, dateFrais, ttc, rembourse, km, cv, description || null, projetId || null, req.file ? `frais/${req.file.filename}` : null]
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

// --- FRAIS À TRAITER : manager (soumis par son équipe) ; RH (validés à contrôler + soumis par délégation)
const pending = async (req, res) => {
  try {
    const rh = req.user.role === ROLES.RH;
    const result = await db.query(
      `SELECT n.*, e.prenom, e.nom FROM notes_frais n JOIN employes e ON e.id = n.employe_id
        WHERE ${rh ? "n.statut IN ('soumise', 'validee') AND n.employe_id <> $1" : "n.statut = 'soumise' AND e.manager_id = $1"}
        ORDER BY e.nom, n.date_frais`,
      [req.user.id]
    );
    return res.json(result.rows);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la lecture des frais.' });
  }
};

// --- VALIDER (manager), CONTRÔLER (RH) OU REFUSER
const decide = async (req, res) => {
  const { decision, commentaire } = req.body;
  if (!['valider', 'refuser'].includes(decision)) return res.status(400).json({ error: 'Décision inconnue.' });
  if (decision === 'refuser' && !String(commentaire || '').trim()) return res.status(400).json({ error: 'Un commentaire est obligatoire en cas de refus.' });
  try {
    const n = (await db.query('SELECT n.*, e.manager_id FROM notes_frais n JOIN employes e ON e.id = n.employe_id WHERE n.id = $1', [req.params.id])).rows[0];
    if (!n || !['soumise', 'validee'].includes(n.statut)) return res.status(404).json({ error: 'Frais introuvable ou déjà traité.' });
    const rh = req.user.role === ROLES.RH;
    if (!rh && (String(n.manager_id) !== String(req.user.id) || n.statut !== 'soumise')) return res.status(403).json({ error: 'Accès refusé.' });
    let statut = 'refusee';
    if (decision === 'valider') statut = rh ? 'controlee' : 'validee';
    await db.query('UPDATE notes_frais SET statut = $1, commentaire = $2 WHERE id = $3', [statut, commentaire || null, n.id]);
    return res.json({ statut });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la décision.' });
  }
};

module.exports = { mine, create, remove, submit, pending, decide, BAREME_IK };
