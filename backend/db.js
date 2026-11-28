require('dotenv').config();
const { Pool, types } = require('pg');

// Les dates (type DATE) restent des chaînes AAAA-MM-JJ : évite les décalages de fuseau horaire
types.setTypeParser(1082, (v) => v);
// Les NUMERIC sont renvoyés en nombres (montants, heures, doses)
types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));

// Configuration via variables d'environnement (voir .env.example).
// DATABASE_URL est prioritaire sur les variables DB_* individuelles.
const ssl = process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined;

const db = new Pool(
  process.env.DATABASE_URL
    ? { connectionString: process.env.DATABASE_URL, ssl }
    : {
        host: process.env.DB_HOST || 'localhost',
        port: parseInt(process.env.DB_PORT || '5432', 10),
        user: process.env.DB_USER || 'postgres',
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME || 'bd_sirh_cyclife',
        ssl,
      }
);

// Une erreur sur un client inactif du pool ne doit pas faire planter le serveur
db.on('error', (err) => {
  console.error('Erreur inattendue sur un client inactif de la base :', err.message);
});

// Exécute plusieurs requêtes dans une transaction : fn reçoit un client dédié
db.transaction = async (fn) => {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

module.exports = db;
