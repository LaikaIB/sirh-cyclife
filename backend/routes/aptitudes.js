const express = require('express');
const aptitudesController = require('../controllers/aptitudesController');
const { ROLES, requireAuth, requireRole } = require('../middleware/auth');
const { upload } = require('../config/multer-config');

const router = express.Router();

// Import d'un avis d'aptitude / d'inaptitude ou d'une attestation de suivi (RH ; multipart : champ "avis")
router.post('/', requireRole(ROLES.RH), upload('aptitudes').single('avis'), aptitudesController.create);

// Aptitudes d'un salarié ("moi" pour l'utilisateur connecté)
router.get('/employe/:id', requireAuth, aptitudesController.ofEmploye);

module.exports = router;
