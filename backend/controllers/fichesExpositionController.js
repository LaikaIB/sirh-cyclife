const db = require('../db');
const { ROLES } = require('../middleware/auth');
const { ajouterMois } = require('../utils/dates');
const { creerDocument, prochainSignataire } = require('../services/documents');

const CATEGORIES = ['A', 'B', 'N', 'P'];
const today = () => new Date().toISOString().slice(0, 10);

const lireParametre = async (cle, defaut) => {
  const r = await db.query('SELECT valeur FROM parametres_ssr WHERE cle = $1', [cle]);
  return r.rows[0] ? r.rows[0].valeur : defaut;
};

// --- ÉTAT DE TOUTES LES FICHES (sécurité et RH) : à faire, à revoir, brouillon, en signature, signée
const etat = async (req, res) => {
  try {
    const revision = Number(await lireParametre('revision_fie_mois', 12));
    const rows = (await db.query(
      `SELECT e.id AS employe_id, e.matricule, e.prenom, e.nom, e.fonction,
              cur.id AS fiche_en_cours_id, cur.statut AS statut_en_cours, cur.version AS version_en_cours, cur.correction_demandee,
              sig.id AS fiche_signee_id, sig.version AS version_signee, sig.categorie, sig.contrainte_dose, sig.date_signature,
              (SELECT COUNT(*) FROM fiches_exposition x WHERE x.employe_id = e.id)::int AS nb_versions
         FROM employes e
         LEFT JOIN fiches_exposition cur ON cur.employe_id = e.id AND cur.statut IN ('brouillon', 'en_signature')
         LEFT JOIN fiches_exposition sig ON sig.employe_id = e.id AND sig.statut = 'signee'
        WHERE e.actif ORDER BY e.nom, e.prenom`
    )).rows;
    const out = rows.map((r) => {
      let statut = 'a_faire';
      if (r.statut_en_cours) statut = r.statut_en_cours;
      else if (r.fiche_signee_id) statut = ajouterMois(r.date_signature, revision) <= today() ? 'a_revoir' : 'signee';
      return { ...r, statut, prochaine_revision: r.date_signature ? ajouterMois(r.date_signature, revision) : null };
    });
    return res.json(out);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la lecture des fiches.' });
  }
};

// --- HISTORIQUE DES VERSIONS D'UN SALARIÉ
const historique = async (req, res) => {
  const id = req.params.employeId === 'moi' ? req.user.id : req.params.employeId;
  if (String(id) !== String(req.user.id) && ![ROLES.RH, ROLES.SECURITE].includes(req.user.role)) return res.status(403).json({ error: 'Accès refusé.' });
  try {
    return res.json((await db.query('SELECT * FROM fiches_exposition WHERE employe_id = $1 ORDER BY version DESC', [id])).rows);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la lecture de l\'historique.' });
  }
};

// --- UNE FICHE (sécurité, RH, le salarié, son manager signataire)
const get = async (req, res) => {
  try {
    const f = (await db.query(
      `SELECT f.*, e.matricule, e.prenom, e.nom, e.date_naissance, e.nir, e.contrat AS contrat_actuel,
              ev.prenom || ' ' || ev.nom AS evaluateur, m.prenom || ' ' || m.nom AS manager
         FROM fiches_exposition f JOIN employes e ON e.id = f.employe_id
         LEFT JOIN employes ev ON ev.id = f.evaluateur_id LEFT JOIN employes m ON m.id = f.manager_id
        WHERE f.id = $1`,
      [req.params.id]
    )).rows[0];
    if (!f) return res.status(404).json({ error: 'Fiche introuvable.' });
    const autorise = [ROLES.RH, ROLES.SECURITE].includes(req.user.role)
      || String(f.employe_id) === String(req.user.id) || String(f.manager_id) === String(req.user.id);
    if (!autorise) return res.status(403).json({ error: 'Accès refusé.' });
    return res.json(f);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la lecture de la fiche.' });
  }
};

const valider = (body) => {
  const erreurs = [];
  if (!CATEGORIES.includes(body.categorie)) erreurs.push('Catégorie invalide (A, B, N ou P).');
  if (!(Number(body.contrainte_dose) > 0)) erreurs.push('Indiquez la contrainte de dose.');
  if (!body.donnees || typeof body.donnees !== 'object') erreurs.push('Contenu de la fiche manquant.');
  return erreurs;
};

// --- CRÉER UNE NOUVELLE VERSION (brouillon). Sans "donnees", reprend la dernière version signée.
const create = async (req, res) => {
  const { employe_id: employeId } = req.body;
  try {
    const enCours = await db.query("SELECT id FROM fiches_exposition WHERE employe_id = $1 AND statut IN ('brouillon', 'en_signature')", [employeId]);
    if (enCours.rows.length) return res.status(409).json({ error: 'Une version est déjà en cours pour ce salarié.', id: enCours.rows[0].id });
    const derniere = (await db.query("SELECT * FROM fiches_exposition WHERE employe_id = $1 AND statut = 'signee'", [employeId])).rows[0];
    const emp = (await db.query('SELECT manager_id FROM employes WHERE id = $1', [employeId])).rows[0];
    if (!emp) return res.status(404).json({ error: 'Salarié introuvable.' });
    const doses = await lireParametre('contraintes_dose', {});
    const body = {
      categorie: req.body.categorie || (derniere && derniere.categorie) || 'N',
      donnees: req.body.donnees || (derniere && derniere.donnees) || {},
      sir: req.body.sir ?? (derniere ? derniere.sir : false),
    };
    body.contrainte_dose = req.body.contrainte_dose || (derniere && derniere.contrainte_dose) || doses[body.categorie] || 0.1;
    const erreurs = valider(body);
    if (erreurs.length) return res.status(400).json({ error: erreurs.join(' '), erreurs });
    const version = (await db.query('SELECT COALESCE(MAX(version), 0) + 1 AS v FROM fiches_exposition WHERE employe_id = $1', [employeId])).rows[0].v;
    const f = (await db.query(
      `INSERT INTO fiches_exposition (employe_id, version, categorie, contrainte_dose, sir, donnees, evaluateur_id, manager_id, date_evaluation)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, COALESCE($9, CURRENT_DATE)) RETURNING *`,
      [employeId, version, body.categorie, body.contrainte_dose, !!body.sir, JSON.stringify(body.donnees), req.user.id, emp.manager_id, req.body.date_evaluation || null]
    )).rows[0];
    return res.status(201).json(f);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la création de la fiche.' });
  }
};

// --- MODIFIER UN BROUILLON
const update = async (req, res) => {
  const erreurs = valider(req.body);
  if (erreurs.length) return res.status(400).json({ error: erreurs.join(' '), erreurs });
  try {
    const r = await db.query(
      `UPDATE fiches_exposition SET categorie = $1, contrainte_dose = $2, sir = $3, donnees = $4, evaluateur_id = $5,
              date_evaluation = COALESCE($6, date_evaluation), correction_demandee = NULL
        WHERE id = $7 AND statut = 'brouillon' RETURNING *`,
      [req.body.categorie, req.body.contrainte_dose, !!req.body.sir, JSON.stringify(req.body.donnees), req.user.id, req.body.date_evaluation || null, req.params.id]
    );
    if (!r.rows[0]) return res.status(404).json({ error: 'Brouillon introuvable.' });
    return res.json(r.rows[0]);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de l\'enregistrement de la fiche.' });
  }
};

// --- ENVOYER POUR VÉRIFICATION ET SIGNATURE : salarié, puis responsable hiérarchique
const send = async (req, res) => {
  try {
    const result = await db.transaction(async (client) => {
      const f = (await client.query(
        "SELECT f.*, e.manager_id AS manager_actuel FROM fiches_exposition f JOIN employes e ON e.id = f.employe_id WHERE f.id = $1 AND f.statut = 'brouillon' FOR UPDATE OF f",
        [req.params.id]
      )).rows[0];
      if (!f) throw Object.assign(new Error('Brouillon introuvable.'), { status: 404 });
      const managerId = f.manager_actuel || req.user.id;
      const doc = await creerDocument(client, {
        employeId: f.employe_id, nom: `Fiche individuelle d'évaluation des risques · version ${f.version}`,
        categorie: "Fiche d'exposition", refType: 'fiche_exposition', refId: f.id,
        signataires: [f.employe_id, managerId], auteurId: req.user.id,
      });
      await client.query("UPDATE fiches_exposition SET statut = 'en_signature', manager_id = $1, document_id = $2 WHERE id = $3", [managerId, doc.id, f.id]);
      // TODO : notification e-mail au salarié et au manager
      return { document_id: doc.id };
    });
    return res.json(result);
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de l\'envoi de la fiche.' });
  }
};

// --- DEMANDE DE CORRECTION par le signataire attendu : la fiche revient en brouillon
const requestCorrection = async (req, res) => {
  const motif = String(req.body.motif || '').trim();
  if (!motif) return res.status(400).json({ error: 'Indiquez ce qui doit être corrigé.' });
  try {
    await db.transaction(async (client) => {
      const f = (await client.query("SELECT * FROM fiches_exposition WHERE id = $1 AND statut = 'en_signature' FOR UPDATE", [req.params.id])).rows[0];
      if (!f) throw Object.assign(new Error('Fiche introuvable.'), { status: 404 });
      if (String(await prochainSignataire(client, f.document_id)) !== String(req.user.id)) throw Object.assign(new Error('Accès refusé.'), { status: 403 });
      const auteur = (await client.query("SELECT prenom || ' ' || nom AS nom FROM employes WHERE id = $1", [req.user.id])).rows[0].nom;
      await client.query("UPDATE fiches_exposition SET statut = 'brouillon', document_id = NULL, correction_demandee = $1 WHERE id = $2", [`${auteur} : ${motif}`, f.id]);
      await client.query('DELETE FROM documents WHERE id = $1', [f.document_id]);
    });
    return res.json({ message: 'Demande de correction envoyée au responsable sécurité.' });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la demande de correction.' });
  }
};

module.exports = { etat, historique, get, create, update, send, requestCorrection };
