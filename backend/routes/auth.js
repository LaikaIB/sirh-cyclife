const express = require('express');
const authController = require('../controllers/authController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// Connexion par matricule et mot de passe
router.post('/login', authController.login);

// Profil de l'utilisateur connecté
router.get('/me', requireAuth, authController.me);

// Changement de mot de passe
router.put('/password', requireAuth, authController.changePassword);

module.exports = router;
