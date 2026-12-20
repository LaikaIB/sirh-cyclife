const jwt = require('jsonwebtoken');

// Rôles applicatifs (table "roles") :
//   salarie  : accès à ses propres données
//   manager  : + validations et planning de son équipe directe
//   rh       : administrateur RH, accès complet
//   securite : responsable sécurité, accès limité aux données utiles à la prévention
//   direction : valide les dérogations à la convention (télétravail, repas au-delà du plafond)
const ROLES = {
  SALARIE: 'salarie',
  MANAGER: 'manager',
  RH: 'rh',
  SECURITE: 'securite',
  DIRECTION: 'direction',
};

// --- Vérifie le token JWT envoyé dans l'en-tête "Authorization: Bearer <token>"
const requireAuth = (req, res, next) => {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Authentification requise.' });
  }
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Session invalide ou expirée.' });
  }
};

// --- Réservé à certains rôles : requireRole(ROLES.RH, ROLES.SECURITE)
const requireRole = (...roles) => [
  requireAuth,
  (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Accès refusé pour votre profil.' });
    }
    return next();
  },
];

// --- Le salarié concerné (paramètre d'URL) ou un des rôles indiqués
const requireSelfOr = (paramName, ...roles) => [
  requireAuth,
  (req, res, next) => {
    const isSelf = String(req.user.id) === String(req.params[paramName]);
    if (!isSelf && !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Accès refusé.' });
    }
    return next();
  },
];

module.exports = { ROLES, requireAuth, requireRole, requireSelfOr };
