// Création de documents et circuits de signature, partagés par plusieurs modules
// (aptitudes, fiches d'exposition, TIH / carnet d'accès, formation interne RP...).

// --- Crée un document et, si besoin, le circuit de signature (signataires dans l'ordre)
const creerDocument = async (client, { employeId, nom, categorie, fichier = null, nomOrigine = null, mention = null, refType = null, refId = null, signataires = [], auteurId = null, date = null }) => {
  const doc = (await client.query(
    `INSERT INTO documents (employe_id, nom, categorie, fichier, fichier_nom_origine, mention, ref_type, ref_id, statut, created_by, date_document)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, COALESCE($11, CURRENT_DATE)) RETURNING *`,
    [employeId, nom, categorie, fichier, nomOrigine, mention, refType, refId, signataires.length ? 'en_signature' : 'archive', auteurId, date]
  )).rows[0];
  // eslint-disable-next-line no-restricted-syntax
  for (const [i, signataireId] of signataires.entries()) {
    // eslint-disable-next-line no-await-in-loop
    await client.query('INSERT INTO signatures (document_id, signataire_id, ordre) VALUES ($1, $2, $3)', [doc.id, signataireId, i + 1]);
  }
  return doc;
};

// --- Signataire attendu (le premier, dans l'ordre, qui n'a pas encore signé)
const prochainSignataire = async (client, documentId) => {
  const r = await client.query(
    'SELECT signataire_id FROM signatures WHERE document_id = $1 AND signe_le IS NULL ORDER BY ordre LIMIT 1',
    [documentId]
  );
  return r.rows[0] ? r.rows[0].signataire_id : null;
};

// --- Actions métier déclenchées quand un document est entièrement signé
const apresSignatureComplete = async (client, doc) => {
  if (doc.ref_type === 'fiche_exposition') {
    const fiche = (await client.query('SELECT * FROM fiches_exposition WHERE id = $1', [doc.ref_id])).rows[0];
    // La version précédente signée devient « remplacée », la nouvelle devient la référence
    const anciennes = await client.query(
      "UPDATE fiches_exposition SET statut = 'remplacee' WHERE employe_id = $1 AND statut = 'signee' AND id <> $2 RETURNING document_id",
      [fiche.employe_id, fiche.id]
    );
    const ids = anciennes.rows.map((r) => r.document_id).filter(Boolean);
    if (ids.length) await client.query("UPDATE documents SET statut = 'remplace' WHERE id = ANY($1)", [ids]);
    await client.query("UPDATE fiches_exposition SET statut = 'signee', date_signature = CURRENT_DATE WHERE id = $1", [fiche.id]);
  }
  if (doc.ref_type === 'formation_interne') {
    // Formation interne RP : valide dès la signature de l'accusé de réception (quiz réalisé hors outil)
    await client.query("UPDATE formations_salaries SET statut = 'valide' WHERE id = $1", [doc.ref_id]);
  }
};

module.exports = { creerDocument, prochainSignataire, apresSignatureComplete };
