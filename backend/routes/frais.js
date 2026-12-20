const express = require('express');
const fraisController = require('../controllers/fraisController');
const { ROLES, requireAuth, requireRole } = require('../middleware/auth');
const { upload } = require('../config/multer-config');

const router = express.Router();

// Mes frais
router.get('/mine', requireAuth, fraisController.mine);

// Ajouter un frais (justificatif en multipart : champ "justificatif")
router.post('/', requireAuth, upload('frais', 5).single('justificatif'), fraisController.create);

// Supprimer un brouillon
router.delete('/:id', requireAuth, fraisController.remove);

// Soumettre tous mes brouillons au manager
router.put('/soumettre', requireAuth, fraisController.submit);

// Validation manager / contrôle RH
router.get('/a-traiter', requireRole(ROLES.MANAGER, ROLES.RH, ROLES.DIRECTION), fraisController.pending);
router.put('/:id/decision', requireRole(ROLES.MANAGER, ROLES.RH, ROLES.DIRECTION), fraisController.decide);

module.exports = router;
