const path = require('path');
const crypto = require('crypto');
const db = require('../db');
const { ROLES } = require('../middleware/auth');
const { UPLOAD_ROOT } = require('../config/multer-config');
const { creerDocument, prochainSignataire, apresSignatureComplete } = require('../services/documents');

// Catégories que le responsable sécurité peut consulter (rien de médical, rien de paie)
const CATEGORIES_SECURITE = ["Fiche d'exposition", 'Attestation de formation', "Carnet d'accès", 'Titre individuel d\'habilitation (TIH)'];

// Codes de signature à usage unique (en mémoire : à remplacer par le prestataire eIDAS en production)
const codes = new Map();
const DUREE_CODE_MS = 10 * 60 * 1000;

const peutVoir = (doc, user, estSignataire) => {
  if (String(doc.employe_id) === String(user.id) || estSignataire) return true;
  if (user.role === ROLES.RH) return true;
  if (user.role === ROLES.SECURITE) return CATEGORIES_SECURITE.includes(doc.categorie);
  return false;
};

// --- MES DOCUMENTS (+ ceux que je dois signer pour d'autres, ex. fiche d'exposition de mon équipe)
const mine = async (req, res) => {
  try {
    const result = await db.query(
      `SELECT d.*, e.prenom || ' ' || e.nom AS salarie,
              (SELECT json_agg(json_build_object('signataire_id', s.signataire_id, 'nom', x.prenom || ' ' || x.nom, 'ordre', s.ordre, 'signe_le', s.signe_le) ORDER BY s.ordre)
                 FROM signatures s JOIN employes x ON x.id = s.signataire_id WHERE s.document_id = d.id) AS signatures
         FROM documents d JOIN employes e ON e.id = d.employe_id
        WHERE d.employe_id = $1 OR d.id IN (SELECT document_id FROM signatures WHERE signataire_id = $1)
        ORDER BY d.date_document DESC, d.id DESC`,
      [req.user.id]
    );
    const docs = result.rows.map((d) => {
      const attendu = (d.signatures || []).find((s) => !s.signe_le);
      return { ...d, a_signer: !!attendu && String(attendu.signataire_id) === String(req.user.id) };
    });
    return res.json(docs);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la lecture des documents.' });
  }
};

// --- DOCUMENTS D'UN SALARIÉ (RH ; sécurité pour ses catégories)
const ofEmploye = async (req, res) => {
  try {
    const params = [req.params.id];
    let filtre = '';
    if (req.user.role === ROLES.SECURITE) {
      params.push(CATEGORIES_SECURITE);
      filtre = 'AND d.categorie = ANY($2)';
    }
    const result = await db.query(`SELECT d.* FROM documents d WHERE d.employe_id = $1 ${filtre} ORDER BY d.date_document DESC`, params);
    return res.json(result.rows);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la lecture des documents.' });
  }
};

// --- TÉLÉCHARGER LE FICHIER D'UN DOCUMENT (contrôle des droits)
const file = async (req, res) => {
  try {
    const doc = (await db.query('SELECT * FROM documents WHERE id = $1', [req.params.id])).rows[0];
    if (!doc || !doc.fichier) return res.status(404).json({ error: 'Fichier introuvable.' });
    const signataire = (await db.query('SELECT 1 FROM signatures WHERE document_id = $1 AND signataire_id = $2', [doc.id, req.user.id])).rowCount > 0;
    if (!peutVoir(doc, req.user, signataire)) return res.status(403).json({ error: 'Accès refusé.' });
    const chemin = path.join(UPLOAD_ROOT, doc.fichier);
    if (!chemin.startsWith(UPLOAD_ROOT)) return res.status(400).json({ error: 'Chemin invalide.' });
    return res.download(chemin, doc.fichier_nom_origine || path.basename(chemin));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors du téléchargement.' });
  }
};

// --- IMPORTER UN DOCUMENT DANS LE DOSSIER D'UN SALARIÉ (RH)
const upload = async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Aucun fichier reçu.' });
  const { employe_id: employeId, categorie, nom } = req.body;
  if (!employeId || !categorie) return res.status(400).json({ error: 'Salarié et catégorie obligatoires.' });
  try {
    const doc = await db.transaction((client) => creerDocument(client, {
      employeId,
      nom: nom || req.file.originalname,
      categorie,
      fichier: `documents/${req.file.filename}`,
      nomOrigine: req.file.originalname,
      auteurId: req.user.id,
    }));
    return res.status(201).json(doc);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de l\'import du document.' });
  }
};

// --- DEMANDER UN CODE DE SIGNATURE (envoyé par SMS par le prestataire en production)
const requestCode = async (req, res) => {
  try {
    const attendu = await prochainSignataire(db, req.params.id);
    if (String(attendu) !== String(req.user.id)) return res.status(403).json({ error: 'Ce document n\'attend pas votre signature.' });
    const code = String(crypto.randomInt(100000, 1000000));
    codes.set(`${req.params.id}:${req.user.id}`, { code, expire: Date.now() + DUREE_CODE_MS, essais: 0 });
    // TODO production : appeler le prestataire de signature eIDAS (envoi du SMS, création de la transaction)
    const dev = process.env.NODE_ENV !== 'production';
    return res.json({ message: 'Code envoyé par SMS.', ...(dev ? { code_demo: code } : {}) });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de l\'envoi du code.' });
  }
};

// --- SIGNER AVEC LE CODE REÇU
const sign = async (req, res) => {
  const cle = `${req.params.id}:${req.user.id}`;
  const attenteCode = codes.get(cle);
  if (!req.body.approuve) return res.status(400).json({ error: 'Vous devez approuver le document.' });
  if (!attenteCode || attenteCode.expire < Date.now()) return res.status(400).json({ error: 'Code expiré : demandez un nouveau code.' });
  if (attenteCode.essais >= 5) {
    codes.delete(cle);
    return res.status(429).json({ error: 'Trop d\'essais : demandez un nouveau code.' });
  }
  if (String(req.body.code || '').trim() !== attenteCode.code) {
    attenteCode.essais += 1;
    return res.status(400).json({ error: 'Code incorrect.' });
  }
  try {
    const statut = await db.transaction(async (client) => {
      const attendu = await prochainSignataire(client, req.params.id);
      if (String(attendu) !== String(req.user.id)) throw Object.assign(new Error('Ce document n\'attend pas votre signature.'), { status: 403 });
      await client.query(
        'UPDATE signatures SET signe_le = NOW(), preuve = $1 WHERE document_id = $2 AND signataire_id = $3',
        [`OTP-${crypto.randomUUID()}`, req.params.id, req.user.id]
      );
      if (await prochainSignataire(client, req.params.id)) return 'en_signature';
      const doc = (await client.query("UPDATE documents SET statut = 'signe' WHERE id = $1 RETURNING *", [req.params.id])).rows[0];
      await apresSignatureComplete(client, doc);
      return 'signe';
    });
    codes.delete(cle);
    return res.json({ statut });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la signature.' });
  }
};

module.exports = { mine, ofEmploye, file, upload, requestCode, sign };
