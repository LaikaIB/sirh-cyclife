const express = require('express');
const documentsController = require('../controllers/documentsController');
const { ROLES, requireAuth, requireRole } = require('../middleware/auth');
const { upload } = require('../config/multer-config');

const router = express.Router();

// Mes documents (bulletins, contrats, attestations, aptitudes, TIH, carnet d'accès, fiches d'exposition...)
router.get('/mine', requireAuth, documentsController.mine);

// Documents d'un salarié : RH (tous) ; sécurité (catégories prévention uniquement)
router.get('/employe/:id', requireRole(ROLES.RH, ROLES.SECURITE), documentsController.ofEmploye);

// Fichier d'un document (droits vérifiés dans le contrôleur)
router.get('/:id/fichier', requireAuth, documentsController.file);

// Import d'un document dans le dossier d'un salarié (RH)
router.post('/', requireRole(ROLES.RH), upload('documents').single('fichier'), documentsController.upload);

// Signature électronique : demande de code, puis signature
router.post('/:id/code', requireAuth, documentsController.requestCode);
router.post('/:id/signer', requireAuth, documentsController.sign);

module.exports = router;
