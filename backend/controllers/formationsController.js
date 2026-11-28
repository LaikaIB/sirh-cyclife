const db = require('../db');
const { ROLES } = require('../middleware/auth');
const { ajouterMois } = require('../utils/dates');
const { creerDocument } = require('../services/documents');
const { derniereAptitude, formationsEnCours, echeanceRetenue, profilDosimetrique } = require('../services/ssr');

const LIBELLE_TRAME = { CA: "Carnet d'accès", TIH: "Titre individuel d'habilitation (TIH)" };
const today = () => new Date().toISOString().slice(0, 10);

// --- CATALOGUE DES FORMATIONS
const catalogue = async (req, res) => {
  try {
    return res.json((await db.query('SELECT * FROM formations_catalogue ORDER BY trame, code')).rows);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la lecture du catalogue.' });
  }
};

// --- MISE À JOUR DU CATALOGUE (RH et sécurité) ; les échéances sont recalculées
const updateCatalogue = async (req, res) => {
  const lignes = Array.isArray(req.body) ? req.body : [];
  try {
    await db.transaction(async (client) => {
      // eslint-disable-next-line no-restricted-syntax
      for (const l of lignes) {
        const validite = l.validite_mois === '' || l.validite_mois == null ? null : Math.max(1, parseInt(l.validite_mois, 10));
        // eslint-disable-next-line no-await-in-loop
        await client.query(
          `INSERT INTO formations_catalogue (code, libelle, trame, validite_mois, limitee_aptitude, variante, precision_requise, interne)
           VALUES ($1, $2, $3, $4, $5, $6, $7, COALESCE($8, FALSE))
           ON CONFLICT (code) DO UPDATE SET libelle = $2, trame = $3, validite_mois = $4, limitee_aptitude = $5, variante = $6, precision_requise = $7`,
          [String(l.code).toUpperCase(), l.libelle, l.trame, validite, !!l.limitee_aptitude, !!l.variante, !!l.precision_requise, l.interne]
        );
        // eslint-disable-next-line no-await-in-loop
        await client.query(
          `UPDATE formations_salaries SET date_fin_validite = CASE WHEN $2::int IS NULL THEN NULL ELSE date_realisation + make_interval(months => $2::int) END
            WHERE code = $1`,
          [String(l.code).toUpperCase(), validite]
        );
      }
    });
    return res.json({ message: 'Catalogue enregistré, échéances recalculées.' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de l\'enregistrement du catalogue.' });
  }
};

// --- FORMATIONS D'UN SALARIÉ avec échéance retenue (soi-même, RH, sécurité)
const ofEmploye = async (req, res) => {
  try {
    const id = req.params.id === 'moi' ? req.user.id : req.params.id;
    if (String(id) !== String(req.user.id) && ![ROLES.RH, ROLES.SECURITE].includes(req.user.role)) {
      return res.status(403).json({ error: 'Accès refusé.' });
    }
    const [formations, aptitude, enAttente, profil] = await Promise.all([
      formationsEnCours(db, id),
      derniereAptitude(db, id),
      db.query("SELECT f.*, c.libelle FROM formations_salaries f JOIN formations_catalogue c ON c.code = f.code WHERE f.employe_id = $1 AND f.statut = 'attente'", [id]),
      profilDosimetrique(db, id),
    ]);
    return res.json({
      formations: formations.map((f) => ({ ...f, echeance: echeanceRetenue(f, aptitude) })),
      en_attente: enAttente.rows,
      aptitude: aptitude ? { date_visite: aptitude.date_visite, date_fin_validite: aptitude.date_fin_validite } : null,
      profil,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la lecture des formations.' });
  }
};

// --- IMPORTER UNE ATTESTATION (RH et sécurité), fichier en multipart "attestation"
const importer = async (req, res) => {
  const { employe_id: employeId, code, date_realisation: date, organisme } = req.body;
  if (!req.file) return res.status(400).json({ error: 'Attestation obligatoire.' });
  if (!employeId || !code || !date || date > today()) return res.status(400).json({ error: 'Salarié, formation et date de réalisation (passée) obligatoires.' });
  try {
    const cat = (await db.query('SELECT * FROM formations_catalogue WHERE code = $1', [code])).rows[0];
    if (!cat || cat.interne) return res.status(400).json({ error: 'Formation inconnue ou à enregistrer par une session interne.' });
    const precision = String(req.body.precision || '').trim() || null;
    if (cat.precision_requise && !precision) return res.status(400).json({ error: 'Précisez la catégorie, les symboles ou l\'équipement.' });
    const variante = cat.variante ? (req.body.variante === 'Formation initiale' ? 'Formation initiale' : 'Recyclage') : null;
    const fin = cat.validite_mois ? ajouterMois(date, cat.validite_mois) : null;
    const libelle = `${cat.libelle}${precision ? ` – ${precision}` : ''}${variante ? ` (${variante.toLowerCase()})` : ''}`;
    const formation = await db.transaction(async (client) => {
      const doc = await creerDocument(client, {
        employeId, nom: `Attestation de formation · ${libelle}`, categorie: 'Attestation de formation',
        fichier: `formations/${req.file.filename}`, nomOrigine: req.file.originalname, auteurId: req.user.id, date,
      });
      return (await client.query(
        `INSERT INTO formations_salaries (employe_id, code, precision, variante, date_realisation, date_fin_validite, organisme, document_id, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
        [employeId, code, precision, variante, date, fin, organisme || null, doc.id, req.user.id]
      )).rows[0];
    });
    return res.status(201).json({ ...formation, a_regenerer: cat.trame });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de l\'import de l\'attestation.' });
  }
};

// --- SESSION DE FORMATION INTERNE RP (responsable sécurité) : un accusé de réception à signer par participant
const sessionInterne = async (req, res) => {
  const { date, participants, support } = req.body;
  if (!date || date > today() || !Array.isArray(participants) || !participants.length) {
    return res.status(400).json({ error: 'Date de session et participants obligatoires.' });
  }
  try {
    const cat = (await db.query('SELECT * FROM formations_catalogue WHERE interne LIMIT 1')).rows[0];
    if (!cat) return res.status(400).json({ error: 'Aucune formation interne dans le catalogue.' });
    await db.transaction(async (client) => {
      // eslint-disable-next-line no-restricted-syntax
      for (const employeId of participants) {
        // eslint-disable-next-line no-await-in-loop
        const f = (await client.query(
          `INSERT INTO formations_salaries (employe_id, code, date_realisation, date_fin_validite, organisme, statut, created_by)
           VALUES ($1, $2, $3, $4, 'Responsable sécurité', 'attente', $5) RETURNING id`,
          [employeId, cat.code, date, cat.validite_mois ? ajouterMois(date, cat.validite_mois) : null, req.user.id]
        )).rows[0];
        // eslint-disable-next-line no-await-in-loop
        const doc = await creerDocument(client, {
          employeId, nom: 'Accusé de réception · formation interne RP', categorie: 'Attestation de formation',
          mention: `Je reconnais avoir suivi la formation interne en radioprotection du ${date}, en avoir reçu le support « ${support || 'support de formation'} » et avoir réalisé le quiz d'évaluation.`,
          refType: 'formation_interne', refId: f.id, signataires: [employeId], auteurId: req.user.id, date,
        });
        // eslint-disable-next-line no-await-in-loop
        await client.query('UPDATE formations_salaries SET document_id = $1 WHERE id = $2', [doc.id, f.id]);
      }
    });
    return res.status(201).json({ message: `${participants.length} accusé(s) de réception envoyé(s) pour signature.` });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de l\'enregistrement de la session.' });
  }
};

// --- GÉNÉRER UN TIH OU UN CARNET D'ACCÈS (RH et sécurité)
const genererTitre = async (req, res) => {
  const { employe_id: employeId, trame, observations } = req.body;
  const date = req.body.date || today();
  if (!employeId || !['CA', 'TIH'].includes(trame)) return res.status(400).json({ error: 'Salarié et trame (CA ou TIH) obligatoires.' });
  try {
    const doc = await db.transaction(async (client) => {
      const aptitude = await derniereAptitude(client, employeId);
      const profil = await profilDosimetrique(client, employeId);
      const toutes = (await formationsEnCours(client, employeId)).filter((f) => f.trame === trame && f.date_realisation <= date)
        .map((f) => ({ code: f.code, libelle: f.libelle, precision: f.precision, variante: f.variante, date: f.date_realisation, echeance: echeanceRetenue(f, aptitude).date }));
      const elements = toutes.filter((f) => !f.echeance || f.echeance >= date);
      if (!elements.length) throw Object.assign(new Error('Aucune formation valide à reprendre sur ce document.'), { status: 400 });
      // Carnet d'accès d'un travailleur classé A ou B : aptitude valide obligatoire
      if (trame === 'CA' && profil && ['A', 'B'].includes(profil.categorie)
        && (!aptitude || aptitude.conclusion === 'Inapte' || aptitude.date_fin_validite < date)) {
        throw Object.assign(new Error('Travailleur classé : aptitude médicale valide obligatoire.'), { status: 400 });
      }
      const valable = elements.map((e) => e.echeance).filter(Boolean).sort()[0] || null;
      // L'ancienne version est remplacée mais reste archivée
      const anciens = await client.query("UPDATE titres SET statut = 'remplace' WHERE employe_id = $1 AND trame = $2 AND statut = 'actif' RETURNING document_id", [employeId, trame]);
      const ids = anciens.rows.map((r) => r.document_id).filter(Boolean);
      if (ids.length) await client.query("UPDATE documents SET statut = 'remplace' WHERE id = ANY($1)", [ids]);
      const titre = (await client.query(
        `INSERT INTO titres (employe_id, trame, date_delivrance, valable_jusqu_au, elements, profil, aptitude, observations, emetteur_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
        [employeId, trame, date, valable, JSON.stringify({ repris: elements, exclus: toutes.filter((f) => !elements.includes(f)) }),
          trame === 'CA' && profil ? JSON.stringify(profil) : null,
          aptitude ? JSON.stringify({ date_visite: aptitude.date_visite, date_fin_validite: aptitude.date_fin_validite }) : null,
          observations || null, req.user.id]
      )).rows[0];
      const d = await creerDocument(client, {
        employeId, nom: LIBELLE_TRAME[trame], categorie: LIBELLE_TRAME[trame], refType: 'titre', refId: titre.id,
        signataires: [req.user.id, employeId], auteurId: req.user.id, date,
      });
      await client.query('UPDATE titres SET document_id = $1 WHERE id = $2', [d.id, titre.id]);
      return d;
    });
    // Le document n'a pas de fichier : le PDF / Word est produit à la demande (à brancher, voir README)
    return res.status(201).json(doc);
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la génération du document.' });
  }
};

// --- TITRES D'UN SALARIÉ (soi-même, RH, sécurité)
const titres = async (req, res) => {
  try {
    const id = req.params.id === 'moi' ? req.user.id : req.params.id;
    if (String(id) !== String(req.user.id) && ![ROLES.RH, ROLES.SECURITE].includes(req.user.role)) return res.status(403).json({ error: 'Accès refusé.' });
    return res.json((await db.query('SELECT * FROM titres WHERE employe_id = $1 ORDER BY date_delivrance DESC', [id])).rows);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la lecture des titres.' });
  }
};

module.exports = { catalogue, updateCatalogue, ofEmploye, importer, sessionInterne, genererTitre, titres };
