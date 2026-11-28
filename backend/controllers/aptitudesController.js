const db = require('../db');
const { ROLES } = require('../middleware/auth');
const { creerDocument } = require('../services/documents');

const TYPES = [
  "Avis d'aptitude (suivi individuel renforcé)",
  "Avis d'inaptitude (suivi individuel renforcé)",
  "Attestation de suivi individuel de l'état de santé",
];

// --- IMPORTER UN AVIS (RH uniquement), fichier en multipart "avis"
// Avis d'aptitude ou d'inaptitude : le salarié signe la mention « Je reconnais avoir bien reçu l'avis du ... »
// (modèles fixés par l'arrêté du 3 mars 2025, applicables depuis le 1er juillet 2025).
const create = async (req, res) => {
  const { employe_id: employeId, type_document: type, date_visite: visite, date_fin_validite: fin, conclusion } = req.body;
  if (!req.file) return res.status(400).json({ error: 'Document du service de prévention et de santé au travail obligatoire.' });
  if (!employeId || !TYPES.includes(type) || !visite || !fin) {
    return res.status(400).json({ error: 'Salarié, type de document, date de visite et date de fin de validité obligatoires.' });
  }
  if (fin <= visite) return res.status(400).json({ error: 'La fin de validité doit suivre la date de visite.' });
  const avis = type.startsWith('Avis');
  try {
    const result = await db.transaction(async (client) => {
      const apt = (await client.query(
        `INSERT INTO aptitudes (employe_id, type_document, date_visite, date_fin_validite, conclusion)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [employeId, type, visite, fin, avis ? (type.includes('inaptitude') ? 'Inapte' : conclusion || 'Apte') : null]
      )).rows[0];
      const doc = await creerDocument(client, {
        employeId, nom: type, categorie: 'Aptitude médicale', fichier: `aptitudes/${req.file.filename}`,
        nomOrigine: req.file.originalname, refType: 'aptitude', refId: apt.id, auteurId: req.user.id, date: visite,
        mention: avis ? `Je reconnais avoir bien reçu l'avis du ${visite.split('-').reverse().join('/')}.` : null,
        signataires: avis ? [employeId] : [],
      });
      await client.query('UPDATE aptitudes SET document_id = $1 WHERE id = $2', [doc.id, apt.id]);
      return apt;
    });
    return res.status(201).json(result);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de l\'import de l\'avis.' });
  }
};

// --- APTITUDES D'UN SALARIÉ : RH (tout) ; sécurité et salarié (dates uniquement, pas de conclusion)
const ofEmploye = async (req, res) => {
  const id = req.params.id === 'moi' ? req.user.id : req.params.id;
  const rh = req.user.role === ROLES.RH;
  if (!rh && req.user.role !== ROLES.SECURITE && String(id) !== String(req.user.id)) return res.status(403).json({ error: 'Accès refusé.' });
  try {
    const rows = (await db.query('SELECT * FROM aptitudes WHERE employe_id = $1 ORDER BY date_visite DESC', [id])).rows;
    return res.json(rh || String(id) === String(req.user.id)
      ? rows
      : rows.map(({ conclusion, document_id: documentId, ...r }) => r));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la lecture des aptitudes.' });
  }
};

module.exports = { create, ofEmploye, TYPES };
