const db = require('../db');

const CATEGORIES = ['Séminaire', 'Info interne', 'RH', 'Sécurité', "Vie d'entreprise"];

// --- ACTUALITÉS VISIBLES PAR L'UTILISATEUR (publiées, datées du jour ou avant, destinées à lui)
const mine = async (req, res) => {
  try {
    const result = await db.query(
      `SELECT a.*, l.lu_le, l.accuse_le
         FROM actualites a
         JOIN employes e ON e.id = $1
         LEFT JOIN services s ON s.id = e.service_id
         LEFT JOIN sites si ON si.id = e.site_id
         LEFT JOIN actualites_lectures l ON l.actualite_id = a.id AND l.employe_id = e.id
        WHERE a.statut = 'publie' AND a.date_publication <= CURRENT_DATE
          AND (a.destinataires = 'Tous' OR a.destinataires = s.nom OR a.destinataires = si.nom)
        ORDER BY a.a_la_une DESC, a.date_publication DESC`,
      [req.user.id]
    );
    return res.json(result.rows);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la lecture des actualités.' });
  }
};

// --- MARQUER COMME LU (et, si demandé, accusé de lecture horodaté)
const read = async (req, res) => {
  try {
    await db.query(
      `INSERT INTO actualites_lectures (actualite_id, employe_id, accuse_le) VALUES ($1, $2, CASE WHEN $3 THEN NOW() END)
       ON CONFLICT (actualite_id, employe_id) DO UPDATE SET accuse_le = COALESCE(actualites_lectures.accuse_le, EXCLUDED.accuse_le)`,
      [req.params.id, req.user.id, req.body.accuse === true]
    );
    return res.json({ message: 'Lecture enregistrée.' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de l\'enregistrement de la lecture.' });
  }
};

// --- TOUTES LES ACTUALITÉS AVEC STATISTIQUES (RH)
const all = async (req, res) => {
  try {
    const result = await db.query(
      `SELECT a.*,
              (SELECT COUNT(*) FROM actualites_lectures l WHERE l.actualite_id = a.id)::int AS lectures,
              (SELECT COUNT(*) FROM actualites_lectures l WHERE l.actualite_id = a.id AND l.accuse_le IS NOT NULL)::int AS accuses,
              (SELECT COUNT(*) FROM employes e LEFT JOIN services s ON s.id = e.service_id LEFT JOIN sites si ON si.id = e.site_id
                WHERE e.actif AND (a.destinataires = 'Tous' OR a.destinataires = s.nom OR a.destinataires = si.nom))::int AS destinataires_nb
         FROM actualites a ORDER BY a.date_publication DESC`
    );
    return res.json(result.rows);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la lecture des actualités.' });
  }
};

const champs = (b) => [b.titre, b.categorie, b.destinataires || 'Tous', b.date_publication || null, b.chapeau, b.contenu, !!b.a_la_une, !!b.accuse_requis, b.statut === 'publie' ? 'publie' : 'brouillon'];
const valider = (b) => (!b.titre || !b.chapeau || !b.contenu || !CATEGORIES.includes(b.categorie) ? 'Titre, catégorie, chapeau et contenu obligatoires.' : null);

// --- CRÉER (RH) ; image en multipart "image"
const create = async (req, res) => {
  const erreur = valider(req.body);
  if (erreur) return res.status(400).json({ error: erreur });
  try {
    const r = await db.query(
      `INSERT INTO actualites (titre, categorie, destinataires, date_publication, chapeau, contenu, a_la_une, accuse_requis, statut, image, auteur_id)
       VALUES ($1, $2, $3, COALESCE($4, CURRENT_DATE), $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
      [...champs(req.body), req.file ? `actualites/${req.file.filename}` : null, req.user.id]
    );
    // TODO : notification e-mail / Teams aux destinataires à la publication
    return res.status(201).json(r.rows[0]);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la création de l\'article.' });
  }
};

// --- MODIFIER (RH)
const update = async (req, res) => {
  const erreur = valider(req.body);
  if (erreur) return res.status(400).json({ error: erreur });
  try {
    const r = await db.query(
      `UPDATE actualites SET titre = $1, categorie = $2, destinataires = $3, date_publication = COALESCE($4, date_publication),
              chapeau = $5, contenu = $6, a_la_une = $7, accuse_requis = $8, statut = $9, image = COALESCE($10, image)
        WHERE id = $11 RETURNING *`,
      [...champs(req.body), req.file ? `actualites/${req.file.filename}` : null, req.params.id]
    );
    if (!r.rows[0]) return res.status(404).json({ error: 'Article introuvable.' });
    return res.json(r.rows[0]);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la modification.' });
  }
};

// --- SUPPRIMER (RH)
const remove = async (req, res) => {
  try {
    await db.query('DELETE FROM actualites WHERE id = $1', [req.params.id]);
    return res.json({ message: 'Article supprimé.' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la suppression.' });
  }
};

module.exports = { mine, read, all, create, update, remove };
