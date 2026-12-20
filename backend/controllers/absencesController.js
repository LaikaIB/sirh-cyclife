const db = require('../db');
const { ROLES } = require('../middleware/auth');
const { joursOuvres, lundi, ajouterJours, estOuvre, finDeMois } = require('../utils/dates');
const { lireConvention } = require('../services/convention');

const TYPES = ['CP', 'RTT', 'TT', 'DEP', 'EVT'];
const nbJours = (a) => (a.demi_journee ? 0.5 : joursOuvres(a.debut, a.fin));

// Période de référence des congés payés : du 1er juin au 31 mai
const periodeCP = (iso) => {
  const y = Number(iso.slice(0, 4));
  return iso.slice(5) >= '06-01' ? `${y}-${y + 1}` : `${y - 1}-${y}`;
};

// --- Compteurs CP et RTT d'un salarié à une date
const calculerCompteurs = async (employeId, aujourdhui) => {
  const periode = periodeCP(aujourdhui);
  const annee = aujourdhui.slice(0, 4);
  const [cpts, abs] = await Promise.all([
    db.query('SELECT type, periode, acquis, report FROM compteurs WHERE employe_id = $1 AND periode IN ($2, $3)', [employeId, periode, annee]),
    db.query("SELECT * FROM absences WHERE employe_id = $1 AND type IN ('CP', 'RTT') AND statut IN ('attente', 'validee', 'annulation')", [employeId]),
  ]);
  const res = {};
  [['CP', periode, `${periode.slice(0, 4)}-06-01`], ['RTT', annee, `${annee}-01-01`]].forEach(([type, per, depuis]) => {
    const c = cpts.rows.find((x) => x.type === type && x.periode === per) || { acquis: 0, report: 0 };
    const mes = abs.rows.filter((a) => a.type === type && a.debut >= depuis);
    const somme = (f) => mes.filter(f).reduce((t, a) => t + nbJours(a), 0);
    const pris = somme((a) => a.statut !== 'attente' && a.debut <= aujourdhui);
    const aVenir = somme((a) => a.statut !== 'attente' && a.debut > aujourdhui);
    const enAttente = somme((a) => a.statut === 'attente');
    res[type] = { periode: per, acquis: c.acquis, report: c.report, pris, a_venir: aVenir, en_attente: enAttente, solde: c.acquis + c.report - pris - aVenir };
  });
  return res;
};

// --- MES DEMANDES + COMPTEURS
const mine = async (req, res) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const [demandes, compteurs] = await Promise.all([
      db.query('SELECT * FROM absences WHERE employe_id = $1 ORDER BY debut DESC', [req.user.id]),
      calculerCompteurs(req.user.id, today),
    ]);
    return res.json({ demandes: demandes.rows.map((a) => ({ ...a, jours: nbJours(a) })), compteurs });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la lecture des absences.' });
  }
};

// --- NOUVELLE DEMANDE
const create = async (req, res) => {
  const { type, debut, motif } = req.body;
  const fin = req.body.fin || debut;
  const demi = debut === fin && ['AM', 'PM'].includes(req.body.demi_journee) ? req.body.demi_journee : null;
  const erreurs = [];
  if (!TYPES.includes(type)) erreurs.push('Type de demande inconnu.');
  if (!debut || fin < debut) erreurs.push('Dates invalides.');
  if (type === 'DEP' && !String(motif || '').trim()) erreurs.push('Indiquez le lieu et le motif du déplacement.');
  if (erreurs.length) return res.status(400).json({ error: erreurs.join(' '), erreurs });
  const demande = { debut, fin, demi_journee: demi };
  const jours = nbJours(demande);
  if (!jours) return res.status(400).json({ error: 'Aucun jour ouvré sur cette période.' });

  try {
    // Chevauchement avec une autre demande active
    const chevauche = await db.query(
      `SELECT type, debut FROM absences WHERE employe_id = $1 AND statut IN ('attente', 'validee', 'annulation')
         AND debut <= $3 AND fin >= $2 AND NOT (demi_journee IS NOT NULL AND $4::varchar IS NOT NULL AND demi_journee <> $4)`,
      [req.user.id, debut, fin, demi]
    );
    if (chevauche.rows.length) erreurs.push(`Chevauchement avec une demande du ${chevauche.rows[0].debut}.`);

    // Solde suffisant pour les CP et RTT
    if (type === 'CP' || type === 'RTT') {
      const c = (await calculerCompteurs(req.user.id, new Date().toISOString().slice(0, 10)))[type];
      if (jours > c.solde - c.en_attente) erreurs.push(`Solde insuffisant : ${c.solde - c.en_attente} j disponibles.`);
    }

    // Plafond de télétravail de la convention : au-delà, la demande est soumise à la Direction (motif obligatoire)
    let validation = 'manager';
    const depassements = [];
    if (type === 'TT') {
      const { tt_max_semaine: plafond } = await lireConvention();
      const parSemaine = {};
      for (let d = debut; d <= fin; d = ajouterJours(d, 1)) {
        if (estOuvre(d)) parSemaine[lundi(d)] = (parSemaine[lundi(d)] || 0) + (demi ? 0.5 : 1);
      }
      // eslint-disable-next-line no-restricted-syntax
      for (const sem of Object.keys(parSemaine)) {
        // eslint-disable-next-line no-await-in-loop
        const deja = await db.query(
          `SELECT debut, fin, demi_journee FROM absences WHERE employe_id = $1 AND type = 'TT'
             AND statut IN ('attente', 'validee') AND debut BETWEEN $2 AND $3`,
          [req.user.id, sem, ajouterJours(sem, 4)]
        );
        const total = deja.rows.reduce((t, a) => t + nbJours(a), 0) + parSemaine[sem];
        if (total > Number(plafond)) depassements.push(`semaine du ${sem} : ${total} j`);
      }
      if (depassements.length) {
        validation = 'direction';
        if (!String(motif || '').trim()) {
          erreurs.push(`Au-delà de ${plafond} j de télétravail par semaine (${depassements.join(', ')}), indiquez le motif : la demande sera validée par la Direction.`);
        }
      }
    }
    if (erreurs.length) return res.status(400).json({ error: erreurs.join(' '), erreurs });

    const result = await db.query(
      'INSERT INTO absences (employe_id, type, debut, fin, demi_journee, motif, validation) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *',
      [req.user.id, type, debut, fin, demi, motif || null, validation]
    );
    return res.status(201).json({
      ...result.rows[0],
      jours,
      message: validation === 'direction' ? `Plafond de télétravail dépassé (${depassements.join(', ')}) : demande transmise à la Direction.` : undefined,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de l\'enregistrement de la demande.' });
  }
};

// --- ANNULATION PAR LE SALARIÉ (directe si en attente, sinon soumise au manager)
const cancel = async (req, res) => {
  try {
    const a = (await db.query('SELECT * FROM absences WHERE id = $1 AND employe_id = $2', [req.params.id, req.user.id])).rows[0];
    if (!a) return res.status(404).json({ error: 'Demande introuvable.' });
    let statut;
    if (a.statut === 'attente') statut = 'annulee';
    else if (a.statut === 'validee' && a.debut > new Date().toISOString().slice(0, 10)) statut = 'annulation';
    else return res.status(400).json({ error: 'Cette demande ne peut plus être annulée.' });
    await db.query('UPDATE absences SET statut = $1 WHERE id = $2', [statut, a.id]);
    return res.json({ statut });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de l\'annulation.' });
  }
};

// --- DEMANDES À VALIDER
//   manager : son équipe ; RH : tout le monde par délégation ; Direction : les dérogations à la convention
const pending = async (req, res) => {
  try {
    const params = [];
    let filtre = "AND a.validation = 'manager'";
    if (req.user.role === ROLES.DIRECTION) filtre = "AND a.validation = 'direction'";
    else if (req.user.role !== ROLES.RH) {
      params.push(req.user.id);
      filtre += ' AND e.manager_id = $1';
    }
    const result = await db.query(
      `SELECT a.*, e.prenom, e.nom, e.service_id FROM absences a JOIN employes e ON e.id = a.employe_id
        WHERE a.statut IN ('attente', 'annulation') ${filtre} ORDER BY a.debut`,
      params
    );
    return res.json(result.rows.map((a) => ({ ...a, jours: nbJours(a) })));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la lecture des demandes.' });
  }
};

// --- VALIDATION OU REFUS (commentaire obligatoire en cas de refus)
const decide = async (req, res) => {
  const { decision, commentaire } = req.body;
  if (!['valider', 'refuser'].includes(decision)) return res.status(400).json({ error: 'Décision inconnue.' });
  if (decision === 'refuser' && !String(commentaire || '').trim()) return res.status(400).json({ error: 'Un commentaire est obligatoire en cas de refus.' });
  try {
    const a = (await db.query('SELECT a.*, e.manager_id FROM absences a JOIN employes e ON e.id = a.employe_id WHERE a.id = $1', [req.params.id])).rows[0];
    if (!a) return res.status(404).json({ error: 'Demande introuvable.' });
    // Les dérogations relèvent uniquement de la Direction ; les autres demandes du manager (ou des RH par délégation)
    if (a.validation === 'direction' && req.user.role !== ROLES.DIRECTION) return res.status(403).json({ error: 'Cette demande dépasse le plafond de télétravail : seule la Direction peut la valider.' });
    if (a.validation === 'manager' && req.user.role === ROLES.DIRECTION) return res.status(403).json({ error: 'Cette demande relève du manager.' });
    if (a.validation === 'manager' && req.user.role !== ROLES.RH && String(a.manager_id) !== String(req.user.id)) return res.status(403).json({ error: 'Cette demande ne relève pas de votre équipe.' });
    if (String(a.employe_id) === String(req.user.id)) return res.status(403).json({ error: 'Vous ne pouvez pas valider vos propres demandes.' });
    let statut;
    if (a.statut === 'annulation') statut = decision === 'valider' ? 'annulee' : 'validee';
    else if (a.statut === 'attente') statut = decision === 'valider' ? 'validee' : 'refusee';
    else return res.status(400).json({ error: 'Cette demande a déjà été traitée.' });
    await db.query('UPDATE absences SET statut = $1, commentaire = $2, valide_par = $3 WHERE id = $4', [statut, commentaire || null, req.user.id, a.id]);
    return res.json({ statut });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la décision.' });
  }
};

// --- PLANNING D'UN MOIS (salarié : le sien ; manager : son équipe ; RH : tous)
const planning = async (req, res) => {
  const mois = /^\d{4}-\d{2}$/.test(req.query.mois || '') ? req.query.mois : new Date().toISOString().slice(0, 7);
  const debut = `${mois}-01`;
  const fin = finDeMois(mois);
  try {
    const params = [debut, fin];
    let filtre = 'AND e.id = $3';
    if (req.query.equipe === '1' && req.user.role === ROLES.RH) filtre = '';
    else if (req.query.equipe === '1' && req.user.role === ROLES.MANAGER) filtre = 'AND (e.manager_id = $3 OR e.id = $3)';
    if (filtre) params.push(req.user.id);
    const result = await db.query(
      `SELECT a.id, a.employe_id, a.type, a.debut, a.fin, a.demi_journee, a.motif, a.statut, e.prenom, e.nom
         FROM absences a JOIN employes e ON e.id = a.employe_id
        WHERE a.statut IN ('attente', 'validee', 'annulation') AND a.debut <= $2 AND a.fin >= $1 ${filtre}
        ORDER BY e.nom, a.debut`,
      params
    );
    return res.json({ mois, debut, fin, absences: result.rows });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors de la lecture du planning.' });
  }
};

module.exports = { mine, create, cancel, pending, decide, planning, calculerCompteurs };
