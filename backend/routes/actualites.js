const express = require('express');
const actualitesController = require('../controllers/actualitesController');
const { ROLES, requireAuth, requireRole } = require('../middleware/auth');
const { upload } = require('../config/multer-config');

const router = express.Router();

// Fil d'actualités de l'utilisateur connecté
router.get('/', requireAuth, actualitesController.mine);

// Lecture / accusé de lecture ({ accuse: true })
router.post('/:id/lecture', requireAuth, actualitesController.read);

// Administration (RH) : liste avec statistiques, création, modification, suppression
router.get('/admin', requireRole(ROLES.RH), actualitesController.all);
router.post('/', requireRole(ROLES.RH), upload('actualites', 3).single('image'), actualitesController.create);
router.put('/:id', requireRole(ROLES.RH), upload('actualites', 3).single('image'), actualitesController.update);
router.delete('/:id', requireRole(ROLES.RH), actualitesController.remove);

module.exports = router;
