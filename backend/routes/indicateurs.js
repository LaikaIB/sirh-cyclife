const express = require('express');
const indicateursController = require('../controllers/indicateursController');
const { ROLES, requireRole } = require('../middleware/auth');

const router = express.Router();

// Indicateurs RH : réservés à l'administration RH
router.get('/', requireRole(ROLES.RH), indicateursController.tableauDeBord);
router.put('/budgets', requireRole(ROLES.RH), indicateursController.majBudgets);
router.get('/parametres', requireRole(ROLES.RH), indicateursController.getParametres);
router.put('/parametres', requireRole(ROLES.RH), indicateursController.majParametres);

module.exports = router;
