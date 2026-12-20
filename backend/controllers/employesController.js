const bcrypt = require('bcrypt');
const db = require('../db');
const { ROLES } = require('../middleware/auth');
const { nirValide, nirCoherentNaissance, ibanValide, masquerIban, masquerNir } = require('../utils/controles');

// Colonnes visibles selon le profil (principe du moindre privilège)
const COLONNES = {
  // Responsable sécurité : identité, poste, NIR (enregistrement dosimétrique). Ni salaire, ni RIB, ni coordonnées.
  [ROLES.SECURITE]: ['id', 'matricule', 'civilite', 'prenom', 'nom', 'date_naissance', 'nir', 'photo', 'fonction', 'service_id', 'site_id', 'manager_id', 'contrat', 'date_entree', 'fin_cdd'],
  // Manager (sur son équipe directe) : poste et compétences
  [ROLES.MANAGER]: ['id', 'matricule', 'prenom', 'nom', 'photo', 'fonction', 'service_id', 'site_id', 'manager_id', 'contrat', 'date_entree', 'temps_travail', 'competences'],
};

// Champs modifiables par les RH, avec leur libellé pour l'historique
const CHAMPS_RH = {
  matricule: 'Matricule', civilite: 'Civilité', prenom: 'Prénom', nom: 'Nom', date_naissance: 'Date de naissance',
  nationalite: 'Nationalité', adresse: 'Adresse', telephone: 'Téléphone', email_perso: 'E-mail personnel',
  contact_urgence: "Contact d'urgence", iban: 'IBAN', bic: 'BIC', nir: 'N° de sécurité sociale',
  fonction: 'Fonction', service_id: 'Service', site_id: 'Site', manager_id: 'Manager', contrat: 'Contrat',
  date_entree: "Date d'entrée", date_sortie: 'Date de sortie', fin_cdd: 'Fin de CDD', temps_travail: 'Temps de travail',
  salaire_annuel: 'Salaire', email: 'E-mail professionnel', competences: 'Compétences', role: 'Profil',
};

const SELECT_BASE = `
  SELECT e.*, s.nom AS service, si.nom AS site, m.prenom || ' ' || m.nom AS manager
    FROM employes e
    LEFT JOIN services s ON s.id = e.service_id
    LEFT JOIN sites si ON si.id = e.site_id
    LEFT JOIN employes m ON m.id = e.manager_id`;

// --- Ne garde que les colonnes autorisées pour le profil connecté
const filtrer = (row, user) => {
  const { password, ...e } = row;
  if (user.role === ROLES.RH) return e;
  if (String(user.id) === String(e.id)) {
    // Le salarié voit sa fiche, mais ses données bancaires et son NIR restent masqués
    return { ...e, iban: masquerIban(e.iban), nir: masquerNir(e.nir), salaire_annuel: undefined };
  }
  const cols = COLONNES[user.role] || [];
  const out = { service: e.service, site: e.site, manager: e.manager };
  cols.forEach((c) => { out[c] = e[c]; });
  return out;
};

const journaliser = (employeId, auteurId, action) =>
  db.query('INSERT INTO journal_acces (employe_id, auteur_id, action) VALUES ($1, $2, $3)', [employeId, auteurId, action]);

// --- LISTE DES SALARIÉS (RH et sécurité : tous ; manager : son équipe)
const list = async (req, res) => {
  try {
    const { role, id } = req.user;
    let result;
    if (role === ROLES.RH || role === ROLES.SECURITE) {
      result = await db.query(`${SELECT_BASE} WHERE e.actif ORDER BY e.nom, e.prenom`);
    } else if (role === ROLES.MANAGER) {
      result = await db.query(`${SELECT_BASE} WHERE e.actif AND e.manager_id = $1 ORDER BY e.nom, e.prenom`, [id]);
    } else {
      return res.status(403).json({ error: 'Accès refusé.' });
    }
    return res.json(result.rows.map((r) => filtrer(r, req.user)));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la lecture des salariés.' });
  }
};

// --- FICHE D'UN SALARIÉ
const get = async (req, res) => {
  try {
    const result = await db.query(`${SELECT_BASE} WHERE e.id = $1`, [req.params.id]);
    const e = result.rows[0];
    if (!e) return res.status(404).json({ error: 'Salarié introuvable.' });
    const { role, id } = req.user;
    const autorise = role === ROLES.RH || role === ROLES.SECURITE || String(id) === String(e.id)
      || (role === ROLES.MANAGER && String(e.manager_id) === String(id));
    if (!autorise) return res.status(403).json({ error: 'Accès refusé.' });
    // Traçabilité des consultations de données sensibles
    if ((role === ROLES.RH || role === ROLES.SECURITE) && String(id) !== String(e.id)) {
      await journaliser(e.id, id, 'Consultation de la fiche');
    }
    const historique = role === ROLES.RH
      ? (await db.query(
        `SELECT h.created_at, h.champs, a.prenom || ' ' || a.nom AS auteur
           FROM historique_employes h LEFT JOIN employes a ON a.id = h.auteur_id
          WHERE h.employe_id = $1 ORDER BY h.created_at DESC LIMIT 50`,
        [e.id]
      )).rows
      : undefined;
    return res.json({ ...filtrer(e, req.user), historique });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la lecture de la fiche.' });
  }
};

// --- Contrôles communs création / modification
const controler = (data) => {
  const erreurs = [];
  if (data.iban && !ibanValide(data.iban)) erreurs.push('IBAN invalide : format ou clé de contrôle incorrects.');
  if (data.nir && !nirValide(data.nir)) erreurs.push('N° de sécurité sociale invalide (15 caractères et clé de contrôle).');
  if (data.nir && nirValide(data.nir) && !nirCoherentNaissance(data.nir, data.date_naissance)) {
    erreurs.push("Le n° de sécurité sociale ne correspond pas à l'année et au mois de naissance.");
  }
  return erreurs;
};

const normaliser = (body) => {
  const data = {};
  Object.keys(CHAMPS_RH).forEach((k) => {
    if (body[k] !== undefined) data[k] = body[k] === '' ? null : body[k];
  });
  if (data.iban) data.iban = String(data.iban).replace(/\s/g, '').toUpperCase();
  if (data.nir) data.nir = String(data.nir).replace(/\s/g, '').toUpperCase();
  if (data.matricule) data.matricule = String(data.matricule).trim().toUpperCase();
  if (data.competences) data.competences = JSON.stringify(data.competences);
  return data;
};

// --- CRÉATION (RH)
const create = async (req, res) => {
  const data = normaliser(req.body);
  if (!data.matricule || !data.prenom || !data.nom || !data.date_entree) {
    return res.status(400).json({ error: 'Matricule, prénom, nom et date d\'entrée sont obligatoires.' });
  }
  const erreurs = controler(data);
  if (erreurs.length) return res.status(400).json({ error: erreurs.join(' '), erreurs });
  try {
    if (req.body.password) data.password = await bcrypt.hash(req.body.password, 10);
    const cols = Object.keys(data);
    const result = await db.query(
      `INSERT INTO employes (${cols.join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING id`,
      cols.map((c) => data[c])
    );
    await db.query('INSERT INTO historique_employes (employe_id, auteur_id, champs) VALUES ($1, $2, $3)', [
      result.rows[0].id, req.user.id, 'Création de la fiche',
    ]);
    return res.status(201).json({ id: result.rows[0].id });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Ce matricule ou cet e-mail existe déjà.' });
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la création du salarié.' });
  }
};

// --- MODIFICATION (RH), avec historique des champs modifiés
const update = async (req, res) => {
  const data = normaliser(req.body);
  try {
    const avant = (await db.query('SELECT * FROM employes WHERE id = $1', [req.params.id])).rows[0];
    if (!avant) return res.status(404).json({ error: 'Salarié introuvable.' });
    const erreurs = controler({ ...avant, ...data, date_naissance: data.date_naissance ?? avant.date_naissance });
    if (erreurs.length) return res.status(400).json({ error: erreurs.join(' '), erreurs });
    const modifies = Object.keys(data).filter((k) => JSON.stringify(avant[k] ?? null) !== JSON.stringify(
      k === 'competences' ? JSON.parse(data[k]) : data[k]
    ));
    if (!modifies.length) return res.json({ message: 'Aucune modification.' });
    await db.transaction(async (client) => {
      await client.query(
        `UPDATE employes SET ${modifies.map((k, i) => `${k} = $${i + 1}`).join(', ')}, updated_at = NOW() WHERE id = $${modifies.length + 1}`,
        [...modifies.map((k) => data[k]), req.params.id]
      );
      await client.query('INSERT INTO historique_employes (employe_id, auteur_id, champs) VALUES ($1, $2, $3)', [
        req.params.id, req.user.id, modifies.map((k) => CHAMPS_RH[k]).join(', '),
      ]);
    });
    return res.json({ message: 'Fiche enregistrée.', modifies });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Ce matricule ou cet e-mail existe déjà.' });
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la modification.' });
  }
};

// --- PHOTO (RH) : fichier image déposé via multer
const updatePhoto = async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Aucun fichier reçu.' });
  try {
    await db.query('UPDATE employes SET photo = $1, updated_at = NOW() WHERE id = $2', [`photos/${req.file.filename}`, req.params.id]);
    await db.query('INSERT INTO historique_employes (employe_id, auteur_id, champs) VALUES ($1, $2, $3)', [req.params.id, req.user.id, 'Photo']);
    return res.json({ photo: `photos/${req.file.filename}` });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de l\'enregistrement de la photo.' });
  }
};

module.exports = { list, get, create, update, updatePhoto };
