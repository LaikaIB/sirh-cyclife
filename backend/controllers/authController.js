const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const db = require('../db');

// --- CONNEXION (matricule + mot de passe)
const login = async (req, res) => {
  const { matricule, password } = req.body;
  if (!matricule || !password) {
    return res.status(400).json({ error: 'Veuillez saisir votre matricule et votre mot de passe.' });
  }
  try {
    const result = await db.query(
      'SELECT id, matricule, prenom, nom, role, password FROM employes WHERE matricule = $1 AND actif = TRUE',
      [String(matricule).trim().toUpperCase()]
    );
    const user = result.rows[0];
    // Même message dans les deux cas : on ne révèle pas si le matricule existe
    if (!user || !user.password || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ error: 'Matricule ou mot de passe incorrect.' });
    }
    const token = jwt.sign(
      { id: user.id, role: user.role, prenom: user.prenom, nom: user.nom },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '10h' }
    );
    return res.json({ token, user: { id: user.id, matricule: user.matricule, prenom: user.prenom, nom: user.nom, role: user.role } });
  } catch (err) {
    console.error('Erreur de connexion :', err);
    return res.status(500).json({ error: 'Erreur lors de la connexion.' });
  }
};

// --- PROFIL DE L'UTILISATEUR CONNECTÉ
const me = async (req, res) => {
  try {
    const result = await db.query(
      `SELECT e.id, e.matricule, e.prenom, e.nom, e.role, e.fonction, e.photo, s.nom AS service, si.nom AS site,
              (SELECT COUNT(*) FROM employes x WHERE x.manager_id = e.id AND x.actif)::int AS nb_equipe
         FROM employes e
         LEFT JOIN services s ON s.id = e.service_id
         LEFT JOIN sites si ON si.id = e.site_id
        WHERE e.id = $1`,
      [req.user.id]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Compte introuvable.' });
    return res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la lecture du profil.' });
  }
};

// --- CHANGEMENT DE MOT DE PASSE
const changePassword = async (req, res) => {
  const { ancien, nouveau } = req.body;
  if (!ancien || !nouveau || nouveau.length < 12) {
    return res.status(400).json({ error: 'Le nouveau mot de passe doit contenir au moins 12 caractères.' });
  }
  try {
    const result = await db.query('SELECT password FROM employes WHERE id = $1', [req.user.id]);
    if (!result.rows[0] || !(await bcrypt.compare(ancien, result.rows[0].password || ''))) {
      return res.status(401).json({ error: 'Mot de passe actuel incorrect.' });
    }
    await db.query('UPDATE employes SET password = $1, updated_at = NOW() WHERE id = $2', [
      await bcrypt.hash(nouveau, 10),
      req.user.id,
    ]);
    return res.json({ message: 'Mot de passe modifié.' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors du changement de mot de passe.' });
  }
};

module.exports = { login, me, changePassword };
