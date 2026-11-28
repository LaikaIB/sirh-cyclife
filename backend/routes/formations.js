const express = require('express');
const formationsController = require('../controllers/formationsController');
const { ROLES, requireAuth, requireRole } = require('../middleware/auth');
const { upload } = require('../config/multer-config');

const router = express.Router();
const RH_SECU = [ROLES.RH, ROLES.SECURITE];

// Catalogue (lecture : tous ; modification : RH et sécurité)
router.get('/catalogue', requireAuth, formationsController.catalogue);
router.put('/catalogue', requireRole(...RH_SECU), formationsController.updateCatalogue);

// Formations, aptitude (dates) et profil d'un salarié ; "moi" pour l'utilisateur connecté
router.get('/employe/:id', requireAuth, formationsController.ofEmploye);
router.get('/employe/:id/titres', requireAuth, formationsController.titres);

// Import d'une attestation (multipart : champ "attestation")
router.post('/', requireRole(...RH_SECU), upload('formations').single('attestation'), formationsController.importer);

// Session de formation interne RP (responsable sécurité)
router.post('/session-interne', requireRole(ROLES.SECURITE), formationsController.sessionInterne);

// Génération du TIH ou du carnet d'accès
router.post('/titres', requireRole(...RH_SECU), formationsController.genererTitre);

module.exports = router;
