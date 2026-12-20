const express = require('express');
const absencesController = require('../controllers/absencesController');
const { ROLES, requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

// Mes demandes et mes compteurs CP / RTT
router.get('/mine', requireAuth, absencesController.mine);

// Planning du mois : ?mois=AAAA-MM (&equipe=1 pour manager et RH)
router.get('/planning', requireAuth, absencesController.planning);

// Nouvelle demande (congés, RTT, télétravail, déplacement, absence autorisée)
router.post('/', requireAuth, absencesController.create);

// Annulation d'une de mes demandes
router.put('/:id/annuler', requireAuth, absencesController.cancel);

// Validations : manager (son équipe) et RH (délégation)
router.get('/a-valider', requireRole(ROLES.MANAGER, ROLES.RH, ROLES.DIRECTION), absencesController.pending);
router.put('/:id/decision', requireRole(ROLES.MANAGER, ROLES.RH, ROLES.DIRECTION), absencesController.decide);

module.exports = router;
