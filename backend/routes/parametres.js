const express = require('express');
const parametresController = require('../controllers/parametresController');
const { ROLES, requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

// Services et sites
router.get('/referentiels', requireAuth, parametresController.referentiels);

// Paramètres santé, sécurité, radioprotection (lecture : tous ; modification : RH et sécurité)
router.get('/ssr', requireAuth, parametresController.getSsr);
router.put('/ssr', requireRole(ROLES.RH, ROLES.SECURITE), parametresController.updateSsr);

// Convention d'entreprise : 8 h/jour, forfait jours, télétravail, plafonds de repas, cible d'absentéisme
router.get('/convention', requireAuth, parametresController.getConvention);
router.put('/convention', requireRole(ROLES.RH), parametresController.updateConvention);

module.exports = router;
