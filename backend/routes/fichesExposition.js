const express = require('express');
const fichesController = require('../controllers/fichesExpositionController');
const { ROLES, requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();
const RH_SECU = [ROLES.RH, ROLES.SECURITE];

// État de toutes les fiches (à faire, à revoir, brouillon, en signature, signée)
router.get('/etat', requireRole(...RH_SECU), fichesController.etat);

// Historique des versions d'un salarié ("moi" pour l'utilisateur connecté)
router.get('/employe/:employeId', requireAuth, fichesController.historique);

// Une fiche (sécurité, RH, salarié, manager signataire)
router.get('/:id', requireAuth, fichesController.get);

// Création d'une version (brouillon) et modification : responsable sécurité
router.post('/', requireRole(ROLES.SECURITE), fichesController.create);
router.put('/:id', requireRole(ROLES.SECURITE), fichesController.update);

// Envoi pour vérification et signature (salarié puis manager)
router.post('/:id/envoyer', requireRole(ROLES.SECURITE), fichesController.send);

// Demande de correction par le signataire attendu
router.post('/:id/correction', requireAuth, fichesController.requestCorrection);

module.exports = router;
