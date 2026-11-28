const express = require('express');
const tempsController = require('../controllers/tempsController');
const { ROLES, requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

// Projets et affaires pour l'imputation
router.get('/projets', requireAuth, tempsController.projets);

// Ma feuille de la semaine : ?semaine=AAAA-MM-JJ
router.get('/semaine', requireAuth, tempsController.getWeek);

// Enregistrer ma feuille ({ semaine, lignes, soumettre })
router.put('/semaine', requireAuth, tempsController.saveWeek);

// Validations : manager (son équipe) et RH
router.get('/a-valider', requireRole(ROLES.MANAGER, ROLES.RH), tempsController.pending);
router.put('/:id/decision', requireRole(ROLES.MANAGER, ROLES.RH), tempsController.decide);

module.exports = router;
