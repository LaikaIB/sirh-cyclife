const db = require('../db');
const { ajouterJours, estOuvre, finDeMois, joursOuvres, toIso } = require('../utils/dates');
const { lireConvention, FORFAIT } = require('../services/convention');

// Indicateurs RH : formation, budgets, heures travaillées (horaires), forfait jours (cadres), absentéisme.
// Les absences sont agrégées (pas de détail d'absence par salarié nommé).

const POSTES = ['Formation', 'Frais de déplacement'];
const arrondi = (n, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

// Mois de l'année à prendre en compte : tous pour une année passée, jusqu'au mois courant sinon
const moisDeLAnnee = (annee) => {
  const today = toIso(new Date());
  const dernier = annee < Number(today.slice(0, 4)) ? 12 : Number(today.slice(5, 7));
  return Array.from({ length: dernier }, (_, i) => `${annee}-${String(i + 1).padStart(2, '0')}`);
};

// Fin de la période théorique d'un mois : le mois en cours s'arrête à aujourd'hui
const finTheorique = (m) => {
  const fin = finDeMois(m);
  const today = toIso(new Date());
  return fin > today ? today : fin;
};

// Effectif d'un mois : présents au moins un jour dans le mois ($3 : filtre facultatif sur le temps de travail)
const SQL_EFFECTIF = `
  SELECT COUNT(*)::int AS n FROM employes
  WHERE date_entree <= $2 AND (date_sortie IS NULL OR date_sortie >= $1) AND (actif OR date_sortie IS NOT NULL)
    AND ($3::varchar IS NULL OR temps_travail = $3)`;

// Absences hors temps de travail : congés, RTT, absences autorisées, arrêts
const ABSENCES_NON_TRAVAILLEES = ['CP', 'RTT', 'EVT', 'MAL'];

// Jours ouvrés d'absence validés, ventilés par mois et par service (une absence peut couvrir plusieurs mois)
const ventilerAbsences = async (debut, fin, types, tempsTravail = null) => {
  const rows = (await db.query(
    `SELECT a.debut, a.fin, a.demi_journee, COALESCE(s.nom, 'Sans service') AS service
     FROM absences a JOIN employes e ON e.id = a.employe_id LEFT JOIN services s ON s.id = e.service_id
     WHERE a.statut = 'validee' AND a.type = ANY($3) AND a.debut <= $2 AND a.fin >= $1
       AND ($4::varchar IS NULL OR e.temps_travail = $4)`,
    [debut, fin, types, tempsTravail]
  )).rows;
  const parMois = {};
  const parService = {};
  rows.forEach((a) => {
    const d0 = a.debut < debut ? debut : a.debut;
    const d1 = a.fin > fin ? fin : a.fin;
    for (let d = d0; d <= d1; d = ajouterJours(d, 1)) {
      if (estOuvre(d)) {
        const n = a.demi_journee ? 0.5 : 1;
        parMois[d.slice(0, 7)] = (parMois[d.slice(0, 7)] || 0) + n;
        parService[a.service] = (parService[a.service] || 0) + n;
      }
    }
  });
  return { parMois, parService };
};

// --- FORMATION
const indicateursFormation = async (annee, effectifActuel, alerteJours) => {
  const today = toIso(new Date());
  const [formes, enCours, heures] = await Promise.all([
    // Salariés ayant suivi au moins une formation dans l'année
    db.query(
      `SELECT COUNT(DISTINCT f.employe_id)::int AS n FROM formations_salaries f
       JOIN employes e ON e.id = f.employe_id AND e.actif
       WHERE f.statut = 'valide' AND EXTRACT(YEAR FROM f.date_realisation) = $1`,
      [annee]
    ),
    // Dernière formation de chaque salarié actif par code (et précision : catégorie CACES, symbole électrique...)
    db.query(
      `SELECT DISTINCT ON (f.employe_id, f.code, COALESCE(f.precision, ''))
              f.employe_id, f.code, c.libelle, c.trame, f.date_fin_validite
       FROM formations_salaries f
       JOIN employes e ON e.id = f.employe_id AND e.actif
       JOIN formations_catalogue c ON c.code = f.code
       WHERE f.statut = 'valide'
       ORDER BY f.employe_id, f.code, COALESCE(f.precision, ''), f.date_realisation DESC`
    ),
    // Heures déclarées sur l'affaire "Formation" dans les feuilles de temps
    db.query(
      `SELECT COALESCE(SUM(l.lun + l.mar + l.mer + l.jeu + l.ven), 0)::float AS h
       FROM lignes_temps l JOIN feuilles_temps f ON f.id = l.feuille_id JOIN projets p ON p.id = l.projet_id
       WHERE p.code = 'FOR' AND f.statut IN ('soumise', 'validee') AND EXTRACT(YEAR FROM f.semaine) = $1`,
      [annee]
    ),
  ]);

  const limite = ajouterJours(today, alerteJours);
  const parCode = {};
  const salaries = {};
  enCours.rows.forEach((r) => {
    const echue = r.date_fin_validite && r.date_fin_validite < today;
    const bientot = !echue && r.date_fin_validite && r.date_fin_validite <= limite;
    const c = parCode[r.code] || { code: r.code, libelle: r.libelle, trame: r.trame, valides: 0, echues: 0, a_renouveler: 0 };
    if (echue) c.echues += 1;
    else c.valides += 1;
    if (bientot) c.a_renouveler += 1;
    parCode[r.code] = c;
    salaries[r.employe_id] = (salaries[r.employe_id] || false) || Boolean(echue);
  });
  const concernes = Object.keys(salaries).length;
  const aJour = Object.values(salaries).filter((echue) => !echue).length;

  return {
    alerte_jours: alerteJours,
    formes_annee: formes.rows[0].n,
    taux_formes: effectifActuel ? arrondi((formes.rows[0].n / effectifActuel) * 100) : 0,
    habilites: concernes,
    a_jour: aJour,
    taux_a_jour: concernes ? arrondi((aJour / concernes) * 100) : 0,
    a_renouveler: Object.values(parCode).reduce((s, c) => s + c.a_renouveler, 0),
    heures_formation: heures.rows[0].h,
    par_formation: Object.values(parCode)
      .map((c) => ({ ...c, taux: arrondi((c.valides / (c.valides + c.echues)) * 100) }))
      .sort((a, b) => a.code.localeCompare(b.code)),
  };
};

// --- BUDGETS
const indicateursBudgets = async (annee) => {
  const [budgets, formation, frais] = await Promise.all([
    db.query('SELECT poste, montant FROM budgets WHERE annee = $1', [annee]),
    db.query(
      `SELECT COALESCE(SUM(cout) FILTER (WHERE statut = 'realisee'), 0)::float AS realise,
              COALESCE(SUM(cout) FILTER (WHERE statut = 'acceptee'), 0)::float AS engage
       FROM demandes_formation WHERE annee_budget = $1`,
      [annee]
    ),
    db.query(
      `SELECT COALESCE(SUM(montant_rembourse) FILTER (WHERE statut = 'controlee'), 0)::float AS realise,
              COALESCE(SUM(montant_rembourse) FILTER (WHERE statut IN ('soumise', 'validee')), 0)::float AS engage
       FROM notes_frais WHERE EXTRACT(YEAR FROM date_frais) = $1`,
      [annee]
    ),
  ]);
  const montants = Object.fromEntries(budgets.rows.map((b) => [b.poste, b.montant]));
  const conso = { Formation: formation.rows[0], 'Frais de déplacement': frais.rows[0] };
  return POSTES.map((poste) => {
    const budget = montants[poste] || 0;
    const { realise, engage } = conso[poste];
    return {
      poste,
      budget,
      realise,
      engage,
      reste: budget - realise - engage,
      taux: budget ? arrondi(((realise + engage) / budget) * 100) : null,
    };
  });
};

// --- HEURES TRAVAILLÉES (salariés horaires, mensuel et cumul)
// Travaillé : heures des feuilles de temps soumises ou validées (les absences n'y figurent pas ; la formation
// est du temps de travail). Attendu : jours ouvrés de présence (hors congés et absences validés) × 8 h.
// Les cadres au forfait jours sont suivis à part, en jours.
const indicateursHeures = async (annee, mois, effectifs, heuresJour) => {
  const debut = `${annee}-01-01`;
  const fin = finDeMois(mois[mois.length - 1]);
  const [rows, absences] = await Promise.all([
    // Chaque ligne de la feuille porte 5 jours : on ramène chaque heure à sa date réelle
    db.query(
      `SELECT to_char(j.jour, 'YYYY-MM') AS mois, e.id, e.prenom, e.nom, s.nom AS service, SUM(j.h)::float AS heures
       FROM feuilles_temps f
       JOIN lignes_temps l ON l.feuille_id = f.id
       JOIN employes e ON e.id = f.employe_id
       LEFT JOIN services s ON s.id = e.service_id
       CROSS JOIN LATERAL (VALUES (f.semaine, l.lun), (f.semaine + 1, l.mar), (f.semaine + 2, l.mer),
                                  (f.semaine + 3, l.jeu), (f.semaine + 4, l.ven)) AS j(jour, h)
       WHERE f.statut IN ('soumise', 'validee') AND j.jour BETWEEN $1 AND $2 AND j.h > 0 AND e.temps_travail <> $3
       GROUP BY 1, 2, 3, 4, 5`,
      [debut, fin, FORFAIT]
    ).then((r) => r.rows),
    // L'attendu du mois en cours s'arrête à la date du jour
    ventilerAbsences(debut, finTheorique(mois[mois.length - 1]), ABSENCES_NON_TRAVAILLEES, 'Horaire'),
  ]);

  let cumul = 0;
  let cumulAttendu = 0;
  const parMois = mois.map((m, i) => {
    const heures = rows.filter((r) => r.mois === m).reduce((s, r) => s + r.heures, 0);
    const joursAbsence = absences.parMois[m] || 0;
    const joursPresence = Math.max(0, joursOuvres(`${m}-01`, finTheorique(m)) * effectifs[i] - joursAbsence);
    const attendues = joursPresence * heuresJour;
    cumul += heures;
    cumulAttendu += attendues;
    return {
      mois: m,
      heures: arrondi(heures),
      attendues: arrondi(attendues),
      jours_absence: joursAbsence,
      cumul: arrondi(cumul),
      cumul_attendu: arrondi(cumulAttendu),
      par_salarie: effectifs[i] ? arrondi(heures / effectifs[i]) : 0,
      // Travaillé / attendu : révèle les feuilles manquantes ou les heures supplémentaires
      taux: attendues ? arrondi((heures / attendues) * 100) : null,
    };
  });

  const salaries = {};
  rows.forEach((r) => {
    const s = salaries[r.id] || { id: r.id, prenom: r.prenom, nom: r.nom, service: r.service, mois: {}, cumul: 0 };
    s.mois[r.mois] = arrondi(r.heures);
    s.cumul = arrondi(s.cumul + r.heures);
    salaries[r.id] = s;
  });

  return {
    par_mois: parMois,
    par_salarie: Object.values(salaries).sort((a, b) => a.nom.localeCompare(b.nom)),
  };
};

// --- FORFAIT JOURS (cadres) : jours travaillés comparés au forfait annuel de la convention
// Un jour compte 1 si au moins une demi-journée de référence est déclarée, 0,5 en deçà.
// Repos à poser = jours ouvrés restants dans l'année − reste du forfait : jours de repos que le cadre doit
// encore prendre pour ne pas dépasser le forfait. « Repos à planifier » : ses congés déjà posés n'y suffisent pas.
const indicateursForfait = async (annee, mois, conv) => {
  const debut = `${annee}-01-01`;
  const finAnnee = `${annee}-12-31`;
  const demain = ajouterJours(toIso(new Date()), 1);
  const fin = finTheorique(mois[mois.length - 1]);
  const demiJournee = Number(conv.heures_jour) / 2;
  const [cadres, jours, conges] = await Promise.all([
    db.query(
      `SELECT e.id, e.prenom, e.nom, e.date_entree, e.date_sortie, s.nom AS service
       FROM employes e LEFT JOIN services s ON s.id = e.service_id
       WHERE e.temps_travail = $3 AND e.date_entree <= $2 AND (e.date_sortie IS NULL OR e.date_sortie >= $1)
         AND (e.actif OR e.date_sortie IS NOT NULL)
       ORDER BY e.nom, e.prenom`,
      [debut, fin, FORFAIT]
    ).then((r) => r.rows),
    db.query(
      `SELECT f.employe_id, j.jour, SUM(j.h)::float AS h
       FROM feuilles_temps f
       JOIN employes e ON e.id = f.employe_id AND e.temps_travail = $3
       JOIN lignes_temps l ON l.feuille_id = f.id
       CROSS JOIN LATERAL (VALUES (f.semaine, l.lun), (f.semaine + 1, l.mar), (f.semaine + 2, l.mer),
                                  (f.semaine + 3, l.jeu), (f.semaine + 4, l.ven)) AS j(jour, h)
       WHERE f.statut IN ('soumise', 'validee') AND j.jour BETWEEN $1 AND $2 AND j.h > 0
       GROUP BY 1, 2`,
      [debut, fin, FORFAIT]
    ).then((r) => r.rows),
    // Congés et absences validés à venir d'ici la fin de l'année
    db.query(
      `SELECT employe_id, debut, fin, demi_journee FROM absences
       WHERE statut IN ('validee', 'annulation') AND type = ANY($3) AND fin >= $1 AND debut <= $2`,
      [demain, finAnnee, ABSENCES_NON_TRAVAILLEES]
    ).then((r) => r.rows),
  ]);

  const ouvresAnnee = joursOuvres(debut, finAnnee);
  const salaries = cadres.map((c) => {
    const d0 = c.date_entree > debut ? c.date_entree : debut;
    const d1 = c.date_sortie && c.date_sortie < finAnnee ? c.date_sortie : finAnnee;
    const travailles = jours.filter((j) => j.employe_id === c.id).reduce((s, j) => s + (j.h >= demiJournee ? 1 : 0.5), 0);
    // Forfait proratisé en cas d'entrée ou de sortie en cours d'année
    const plafond = arrondi((Number(conv.forfait_jours) * joursOuvres(d0, d1)) / ouvresAnnee, 1);
    const restants = demain <= d1 ? joursOuvres(demain > d0 ? demain : d0, d1) : 0;
    const poses = conges
      .filter((a) => a.employe_id === c.id)
      .reduce((s, a) => s + (a.demi_journee ? 0.5 : joursOuvres(a.debut > demain ? a.debut : demain, a.fin < d1 ? a.fin : d1)), 0);
    const reposAPoser = Math.max(0, arrondi(restants - (plafond - travailles), 1));
    let niveau = 'ok';
    if (travailles > plafond) niveau = 'alerte';
    else if (reposAPoser > poses) niveau = 'vigilance';
    return {
      id: c.id, prenom: c.prenom, nom: c.nom, service: c.service,
      jours: travailles, plafond, reste: arrondi(plafond - travailles, 1),
      jours_restants: restants, repos_a_poser: reposAPoser, conges_poses: poses, niveau,
    };
  });
  return {
    forfait_jours: Number(conv.forfait_jours),
    effectif: salaries.length,
    moyenne: salaries.length ? arrondi(salaries.reduce((s, x) => s + x.jours, 0) / salaries.length, 1) : 0,
    a_planifier: salaries.filter((x) => x.niveau !== 'ok').length,
    salaries,
  };
};

// --- ABSENTÉISME (jours ouvrés d'absence par salarié, comparés à la cible)
const indicateursAbsenteisme = async (annee, mois, effectifs, params) => {
  const debut = `${annee}-01-01`;
  const fin = finDeMois(mois[mois.length - 1]);
  const { parMois: absParMois, parService: joursParService } = await ventilerAbsences(debut, fin, params.types_absenteisme);
  const joursParMois = Object.fromEntries(mois.map((m) => [m, absParMois[m] || 0]));

  // Effectif moyen de la période : moyenne des effectifs mensuels
  const effectifMoyen = effectifs.reduce((s, n) => s + n, 0) / (effectifs.length || 1);
  const cible = Number(params.cible_absenteisme_jours);
  let cumul = 0;
  let joursTheoriques = 0;
  const parMois = mois.map((m, i) => {
    cumul += joursParMois[m];
    joursTheoriques += joursOuvres(`${m}-01`, finTheorique(m)) * effectifs[i];
    return {
      mois: m,
      jours: joursParMois[m],
      par_salarie: effectifs[i] ? arrondi(joursParMois[m] / effectifs[i], 2) : 0,
      cumul_par_salarie: effectifMoyen ? arrondi(cumul / effectifMoyen, 2) : 0,
      // Trajectoire de la cible : 4 j/an répartis linéairement sur les 12 mois
      cible_cumulee: arrondi((cible * (i + 1)) / 12, 2),
    };
  });

  const effectifsService = (await db.query(
    `SELECT COALESCE(s.nom, 'Sans service') AS service, COUNT(*)::int AS n
     FROM employes e LEFT JOIN services s ON s.id = e.service_id WHERE e.actif GROUP BY 1`
  )).rows;

  const parSalarie = effectifMoyen ? cumul / effectifMoyen : 0;
  return {
    cible,
    types: params.types_absenteisme,
    jours: cumul,
    par_salarie: arrondi(parSalarie, 2),
    // Projection sur l'année au rythme actuel
    projection_annuelle: arrondi((parSalarie * 12) / mois.length, 1),
    taux: joursTheoriques ? arrondi((cumul / joursTheoriques) * 100, 2) : 0,
    par_mois: parMois,
    par_service: effectifsService
      .map((s) => ({
        service: s.service,
        effectif: s.n,
        jours: joursParService[s.service] || 0,
        par_salarie: arrondi((joursParService[s.service] || 0) / s.n, 2),
      }))
      .sort((a, b) => b.par_salarie - a.par_salarie),
  };
};

// --- GET /api/indicateurs?annee=AAAA
const tableauDeBord = async (req, res) => {
  const annee = parseInt(req.query.annee, 10) || new Date().getFullYear();
  if (annee < 2000 || annee > new Date().getFullYear()) return res.status(400).json({ error: 'Année invalide.' });
  try {
    const params = await lireConvention();
    const mois = moisDeLAnnee(annee);
    const effectifDuMois = async (m, tempsTravail = null) => (await db.query(SQL_EFFECTIF, [`${m}-01`, finDeMois(m), tempsTravail])).rows[0].n;
    const [effectifs, effectifsHoraires] = await Promise.all([
      Promise.all(mois.map((m) => effectifDuMois(m))),
      Promise.all(mois.map((m) => effectifDuMois(m, 'Horaire'))),
    ]);
    const effectifActuel = (await db.query('SELECT COUNT(*)::int AS n FROM employes WHERE actif')).rows[0].n;
    const alerte = (await db.query("SELECT valeur FROM parametres_ssr WHERE cle = 'alerte_jours'")).rows[0];

    const [formation, budgets, heures, forfait, absenteisme] = await Promise.all([
      indicateursFormation(annee, effectifActuel, Number(alerte?.valeur) || 60),
      indicateursBudgets(annee),
      indicateursHeures(annee, mois, effectifsHoraires, Number(params.heures_jour)),
      indicateursForfait(annee, mois, params),
      indicateursAbsenteisme(annee, mois, effectifs, params),
    ]);

    return res.json({
      annee,
      mois_couverts: mois.length,
      effectif: effectifActuel,
      effectifs_mensuels: mois.map((m, i) => ({ mois: m, effectif: effectifs[i] })),
      formation,
      budgets,
      heures: { ...heures, heures_jour: Number(params.heures_jour), effectif: effectifsHoraires[effectifsHoraires.length - 1] },
      forfait,
      absenteisme,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erreur lors du calcul des indicateurs.' });
  }
};

// --- PUT /api/indicateurs/budgets : { annee, montants: { Formation: 50000, 'Frais de déplacement': 80000 } }
const majBudgets = async (req, res) => {
  const annee = parseInt(req.body.annee, 10);
  const montants = req.body.montants || {};
  if (!annee) return res.status(400).json({ error: 'Année obligatoire.' });
  const lignes = POSTES.filter((p) => montants[p] !== undefined && montants[p] !== '');
  if (lignes.some((p) => !(Number(montants[p]) >= 0))) return res.status(400).json({ error: 'Les montants doivent être positifs.' });
  try {
    await db.transaction(async (client) => {
      await Promise.all(lignes.map((poste) => client.query(
        `INSERT INTO budgets (annee, poste, montant) VALUES ($1, $2, $3)
         ON CONFLICT (annee, poste) DO UPDATE SET montant = EXCLUDED.montant`,
        [annee, poste, Number(montants[poste])]
      )));
    });
    return res.json({ message: 'Budgets enregistrés.' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Erreur lors de l'enregistrement des budgets." });
  }
};

module.exports = { tableauDeBord, majBudgets };
