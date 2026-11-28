const express = require('express');
const employesController = require('../controllers/employesController');
const { ROLES, requireAuth, requireRole } = require('../middleware/auth');
const { upload } = require('../config/multer-config');

const router = express.Router();

// Liste des salariés (RH et sécurité : tous, manager : son équipe ; colonnes filtrées par profil)
router.get('/', requireAuth, employesController.list);

// Fiche d'un salarié (contrôle d'accès dans le contrôleur)
router.get('/:id', requireAuth, employesController.get);

// Création et modification : RH uniquement
router.post('/', requireRole(ROLES.RH), employesController.create);
router.put('/:id', requireRole(ROLES.RH), employesController.update);

// Photo du salarié : RH uniquement (2 Mo max)
router.put('/:id/photo', requireRole(ROLES.RH), upload('photos', 2).single('photo'), employesController.updatePhoto);

module.exports = router;
