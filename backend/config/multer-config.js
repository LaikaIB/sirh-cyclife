const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

// Les fichiers sont rangés dans backend/uploads/<sous-dossier>/ (non versionné)
const UPLOAD_ROOT = path.join(__dirname, '..', 'uploads');

const TYPES_ACCEPTES = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
};

const upload = (sousDossier, tailleMaxMo = 10) => {
  const dossier = path.join(UPLOAD_ROOT, sousDossier);
  fs.mkdirSync(dossier, { recursive: true });

  return multer({
    storage: multer.diskStorage({
      destination: (req, file, cb) => cb(null, dossier),
      // Nom aléatoire : on ne réutilise jamais le nom d'origine sur le disque
      filename: (req, file, cb) => cb(null, crypto.randomUUID() + TYPES_ACCEPTES[file.mimetype]),
    }),
    limits: { fileSize: tailleMaxMo * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
      if (TYPES_ACCEPTES[file.mimetype]) return cb(null, true);
      const err = new Error('Seuls les fichiers PDF, JPG et PNG sont acceptés.');
      err.status = 400;
      return cb(err);
    },
  });
};

module.exports = { upload, UPLOAD_ROOT };
