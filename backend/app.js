const express = require('express');
const cors = require('cors');

const app = express();

// CORS_ORIGIN (optionnel) : liste d'origines autorisées, séparées par des virgules.
app.use(cors(process.env.CORS_ORIGIN ? { origin: process.env.CORS_ORIGIN.split(',').map((o) => o.trim()) } : undefined));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

// Les fichiers déposés (justificatifs, attestations, bulletins...) ne sont PAS servis en statique :
// ils passent par GET /api/documents/:id/fichier, qui vérifie les droits.

// ---------------------------------------------------------------- //
//                      IMPORTATION DES ROUTES                      //
// ---------------------------------------------------------------- //
const authRouter = require('./routes/auth');
const employesRouter = require('./routes/employes');
const absencesRouter = require('./routes/absences');
const tempsRouter = require('./routes/temps');
const fraisRouter = require('./routes/frais');
const documentsRouter = require('./routes/documents');
const formationsRouter = require('./routes/formations');
const aptitudesRouter = require('./routes/aptitudes');
const fichesExpositionRouter = require('./routes/fichesExposition');
const actualitesRouter = require('./routes/actualites');
const parametresRouter = require('./routes/parametres');
const indicateursRouter = require('./routes/indicateurs');

// ---------------------------------------------------------------- //
//                      UTILISATION DES ROUTES                      //
// ---------------------------------------------------------------- //
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

app.use('/api/auth', authRouter);
app.use('/api/employes', employesRouter);
app.use('/api/absences', absencesRouter);
app.use('/api/temps', tempsRouter);
app.use('/api/frais', fraisRouter);
app.use('/api/documents', documentsRouter);
app.use('/api/formations', formationsRouter);
app.use('/api/aptitudes', aptitudesRouter);
app.use('/api/fiches-exposition', fichesExpositionRouter);
app.use('/api/actualites', actualitesRouter);
app.use('/api/parametres', parametresRouter);
app.use('/api/indicateurs', indicateursRouter);

// ---------------------------------------------------------------- //
//                      GESTION DES ERREURS                         //
// ---------------------------------------------------------------- //
app.use('/api', (req, res) => res.status(404).json({ error: 'Route inconnue.' }));

// Erreurs d'upload (type refusé, fichier trop lourd...) => 400, le reste => 500
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.name === 'MulterError' || err.status === 400) {
    return res.status(400).json({ error: err.message });
  }
  console.error(err);
  return res.status(500).json({ error: 'Erreur interne du serveur.' });
});

module.exports = app;
