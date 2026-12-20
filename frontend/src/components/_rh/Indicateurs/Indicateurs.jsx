import axios from 'axios';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

import useApi from '../../../hooks/useApi';
import { eur, fmtMois, messageErreur, nombre, TYPES_ABSENCE } from '../../../utils/format';
import { BarresMensuelles, CourbeCumul, Jauge, moisCourt } from './Graphiques';

import './Indicateurs.scss';

const ANNEE_COURANTE = new Date().getFullYear();
const LIBELLES_FORFAIT = {
  ok: 'Dans le forfait',
  vigilance: 'Repos à planifier',
  alerte: 'Forfait dépassé',
};
const ANNEES = [ANNEE_COURANTE, ANNEE_COURANTE - 1, ANNEE_COURANTE - 2];
const fr = (n, d = 1) => Number(n || 0).toLocaleString('fr-FR', { maximumFractionDigits: d });

// Statut affiché avec un libellé (jamais la couleur seule)
const Statut = ({ niveau, children }) => (
  <span className={`ind-statut ind-statut--${niveau}`}>{children}</span>
);

// Export CSV (séparateur ; pour Excel en français)
const exporterCsv = (nom, entetes, lignes) => {
  const csv = [entetes, ...lignes]
    .map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';'))
    .join('\n');
  const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nom;
  a.click();
  URL.revokeObjectURL(url);
};

const Indicateurs = () => {
  const [annee, setAnnee] = useState(ANNEE_COURANTE);
  const { data, loading, error, reload } = useApi(`/api/indicateurs?annee=${annee}`);
  const parametres = useApi('/api/parametres/convention');
  const [vueHeures, setVueHeures] = useState('mensuel');
  const [moisDetail, setMoisDetail] = useState('');
  const [budgetsEdites, setBudgetsEdites] = useState(null);
  const [message, setMessage] = useState(null);

  const moisCouverts = data?.heures.par_mois.map((m) => m.mois) || [];
  const dernierMois = moisCouverts[moisCouverts.length - 1] || '';
  useEffect(() => setMoisDetail(dernierMois), [dernierMois]);

  // Prorata de l'année écoulée : repère des jauges budgétaires
  const prorata = data ? (data.mois_couverts / 12) * 100 : null;

  const absenteisme = useMemo(() => {
    if (!data) return null;
    const a = data.absenteisme;
    // Comparaison à la trajectoire de la cible à la même date
    const cibleALaDate = a.par_mois[a.par_mois.length - 1]?.cible_cumulee || 0;
    let niveau = 'ok';
    if (a.par_salarie > a.cible) niveau = 'alerte';
    else if (a.par_salarie > cibleALaDate) niveau = 'vigilance';
    return { ...a, cibleALaDate, niveau };
  }, [data]);

  const enregistrerBudgets = async () => {
    try {
      await axios.put('/api/indicateurs/budgets', { annee, montants: budgetsEdites });
      setBudgetsEdites(null);
      setMessage({ type: 'success', texte: 'Budgets enregistrés.' });
      reload();
    } catch (err) {
      setMessage({ type: 'error', texte: messageErreur(err) });
    }
  };

  if (loading && !data) return <p>Calcul des indicateurs…</p>;
  if (error) return <p className="message message--error">{error}</p>;
  if (!data) return null;

  const { formation, budgets, heures, forfait } = data;
  const totalBudget = budgets.reduce((s, b) => s + b.budget, 0);
  const totalConsomme = budgets.reduce((s, b) => s + b.realise + b.engage, 0);
  const heuresCumul = heures.par_mois[heures.par_mois.length - 1];
  const tauxCumul = heuresCumul?.cumul_attendu ? (heuresCumul.cumul / heuresCumul.cumul_attendu) * 100 : 0;
  const libelleStatut = {
    ok: 'Dans la trajectoire',
    vigilance: 'Au-dessus de la trajectoire',
    alerte: 'Cible annuelle dépassée',
  };

  return (
    <div className="indicateurs">
      <div className="page-head">
        <div>
          <h1>Indicateurs RH</h1>
          <p>
            {data.effectif} salariés actifs · données de janvier à {fmtMois(dernierMois)} · actualisées à
            chaque ouverture
          </p>
        </div>
        <div className="indicateurs__annee">
          <label htmlFor="ind-annee">Année</label>
          <select id="ind-annee" value={annee} onChange={(e) => setAnnee(Number(e.target.value))}>
            {ANNEES.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>
      </div>

      {message && <p className={`message message--${message.type}`}>{message.texte}</p>}

      {/* --- Synthèse */}
      <div className="kpis">
        <div className="card">
          <p className="kpi-label">Salariés formés en {annee}</p>
          <p className="kpi-value">{fr(formation.taux_formes)} %</p>
          <p className="hint">
            {formation.formes_annee} sur {data.effectif} · habilitations à jour : {fr(formation.taux_a_jour)}{' '}
            %
          </p>
        </div>
        <div className="card">
          <p className="kpi-label">Budgets consommés</p>
          <p className="kpi-value">{totalBudget ? `${fr((totalConsomme / totalBudget) * 100)} %` : '—'}</p>
          <p className="hint">
            {eur(totalConsomme)} sur {eur(totalBudget)} (réalisé + engagé)
          </p>
        </div>
        <div className="card">
          <p className="kpi-label">Heures travaillées (cumul)</p>
          <p className="kpi-value">{nombre(Math.round(heuresCumul?.cumul || 0))} h</p>
          <p className="hint">
            {fr(tauxCumul)} % des heures attendues · {fmtMois(dernierMois)} :{' '}
            {nombre(Math.round(heuresCumul?.heures || 0))} h
          </p>
        </div>
        <div className={`card ind-kpi--${absenteisme.niveau}`}>
          <p className="kpi-label">Absentéisme</p>
          <p className="kpi-value">
            {fr(absenteisme.par_salarie, 2)} j<small> / salarié</small>
          </p>
          <p className="hint">
            Cible entreprise {fr(absenteisme.cible)} j/an ·{' '}
            <Statut niveau={absenteisme.niveau}>{libelleStatut[absenteisme.niveau]}</Statut>
          </p>
        </div>
      </div>

      {/* --- Absentéisme */}
      <section className="card indicateurs__section">
        <div className="indicateurs__titre">
          <h2>Absentéisme</h2>
          <p className="hint">
            Jours ouvrés d’absence validés · types comptés :{' '}
            {absenteisme.types.map((t) => TYPES_ABSENCE[t] || t).join(', ')}
          </p>
        </div>
        <div className="indicateurs__chiffres">
          <div>
            <span>Jours d’absence</span>
            <strong>{fr(absenteisme.jours)} j</strong>
          </div>
          <div>
            <span>Par salarié (cumul)</span>
            <strong>{fr(absenteisme.par_salarie, 2)} j</strong>
          </div>
          <div>
            <span>Trajectoire cible à date</span>
            <strong>{fr(absenteisme.cibleALaDate, 2)} j</strong>
          </div>
          <div>
            <span>Projection fin d’année</span>
            <strong>{fr(absenteisme.projection_annuelle)} j</strong>
          </div>
          <div>
            <span>Taux d’absentéisme</span>
            <strong>{fr(absenteisme.taux, 2)} %</strong>
          </div>
        </div>
        <div className="indicateurs__graphes">
          <CourbeCumul
            titre="Jours d’absence par salarié, cumul depuis janvier"
            unite="j"
            libelleReel="Réalisé"
            libelleReference={`Trajectoire cible (${fr(absenteisme.cible)} j/an)`}
            donnees={absenteisme.par_mois.map((m) => ({
              mois: m.mois,
              reel: m.cumul_par_salarie,
              reference: m.cible_cumulee,
            }))}
          />
          <div>
            <h3>Par service</h3>
            <table className="table">
              <thead>
                <tr>
                  <th>Service</th>
                  <th className="num">Effectif</th>
                  <th className="num">Jours</th>
                  <th className="num">J / salarié</th>
                  <th>Cible</th>
                </tr>
              </thead>
              <tbody>
                {absenteisme.par_service.map((s) => (
                  <tr key={s.service}>
                    <td>{s.service}</td>
                    <td className="num">{s.effectif}</td>
                    <td className="num">{fr(s.jours)}</td>
                    <td className="num">{fr(s.par_salarie, 2)}</td>
                    <td>
                      {s.par_salarie > absenteisme.cibleALaDate ? (
                        <Statut niveau="vigilance">Au-dessus</Statut>
                      ) : (
                        <Statut niveau="ok">Conforme</Statut>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="hint">
              Comparé à la trajectoire de la cible à date. Aucun détail nominatif n’est affiché.
            </p>
          </div>
        </div>
      </section>

      {/* --- Heures */}
      <section className="card indicateurs__section">
        <div className="indicateurs__titre">
          <h2>Heures travaillées · salariés horaires ({heures.effectif})</h2>
          <div className="indicateurs__onglets" role="tablist">
            {[
              ['mensuel', 'Mensuel'],
              ['cumul', 'Cumul'],
            ].map(([cle, libelle]) => (
              <button
                key={cle}
                type="button"
                role="tab"
                aria-selected={vueHeures === cle}
                className={`btn btn--small ${vueHeures === cle ? 'btn--primary' : 'btn--ghost'}`}
                onClick={() => setVueHeures(cle)}
              >
                {libelle}
              </button>
            ))}
          </div>
        </div>
        {vueHeures === 'mensuel' ? (
          <BarresMensuelles
            titre="Heures travaillées par mois"
            libelleValeur="Travaillé"
            largeur={1100}
            unite="h"
            repere
            libelleRepere="Attendu (jours de présence × heures par jour)"
            donnees={heures.par_mois.map((m) => ({
              mois: m.mois,
              valeur: m.heures,
              repere: m.attendues,
              libelle: fmtMois(m.mois),
              infos: [
                `Travaillé : ${nombre(m.heures)} h`,
                `Attendu : ${nombre(m.attendues)} h (${fr(m.jours_absence)} j de congés et absences déduits)`,
                `${fr(m.par_salarie)} h par salarié`,
              ],
            }))}
          />
        ) : (
          <CourbeCumul
            titre="Heures travaillées, cumul depuis janvier"
            largeur={1100}
            unite="h"
            libelleReel="Travaillé"
            libelleReference="Attendu"
            alerteAuDessus={false}
            donnees={heures.par_mois.map((m) => ({
              mois: m.mois,
              reel: m.cumul,
              reference: m.cumul_attendu,
            }))}
          />
        )}

        <p className="hint">
          Travaillé : heures des feuilles de temps soumises ou validées, formation comprise. Attendu : jours
          ouvrés hors congés, RTT, absences autorisées et arrêts validés, × {fr(heures.heures_jour)} h.
        </p>

        <div className="indicateurs__detail">
          <h3>Heures travaillées par salarié</h3>
          <select
            aria-label="Mois affiché"
            value={moisDetail}
            onChange={(e) => setMoisDetail(e.target.value)}
          >
            {moisCouverts.map((m) => (
              <option key={m} value={m}>
                {fmtMois(m)}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn btn--small btn--ghost"
            onClick={() =>
              exporterCsv(
                `heures-travaillees-${annee}.csv`,
                ['Nom', 'Prénom', 'Service', ...moisCouverts.map(fmtMois), 'Cumul'],
                heures.par_salarie.map((s) => [
                  s.nom,
                  s.prenom,
                  s.service || '',
                  ...moisCouverts.map((m) => fr(s.mois[m] || 0, 2)),
                  fr(s.cumul, 2),
                ])
              )
            }
          >
            Exporter (CSV)
          </button>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Salarié</th>
                <th>Service</th>
                <th className="num">{moisDetail ? moisCourt(moisDetail) : 'Mois'}</th>
                <th className="num">Cumul {annee}</th>
              </tr>
            </thead>
            <tbody>
              {heures.par_salarie.map((s) => (
                <tr key={s.id}>
                  <td>
                    {s.nom} {s.prenom}
                  </td>
                  <td>{s.service || '—'}</td>
                  <td className="num">{fr(s.mois[moisDetail] || 0)} h</td>
                  <td className="num">{nombre(Math.round(s.cumul))} h</td>
                </tr>
              ))}
              {!heures.par_salarie.length && (
                <tr>
                  <td colSpan={4} className="empty">
                    Aucune feuille de temps soumise sur la période.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* --- Forfait jours */}
      <section className="card indicateurs__section">
        <div className="indicateurs__titre">
          <h2>Forfait jours · cadres ({forfait.effectif})</h2>
          <p className="hint">
            Jours travaillés déclarés dans les feuilles de temps, comparés au forfait de{' '}
            {forfait.forfait_jours} jours (proratisé en cas d’entrée ou de sortie dans l’année)
          </p>
        </div>
        <div className="indicateurs__chiffres">
          <div>
            <span>Moyenne par cadre</span>
            <strong>{fr(forfait.moyenne)} j</strong>
          </div>
          <div>
            <span>Forfait annuel</span>
            <strong>{forfait.forfait_jours} j</strong>
          </div>
          <div>
            <span>Repos à planifier</span>
            <strong>{forfait.a_planifier} cadre(s)</strong>
          </div>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Cadre</th>
                <th>Service</th>
                <th>Jours travaillés</th>
                <th className="num">Reste du forfait</th>
                <th className="num">Repos à poser d’ici fin d’année</th>
                <th className="num">Déjà posés</th>
                <th>Statut</th>
              </tr>
            </thead>
            <tbody>
              {forfait.salaries.map((c) => (
                <tr key={c.id}>
                  <td>
                    {c.nom} {c.prenom}
                  </td>
                  <td>{c.service || '—'}</td>
                  <td className="indicateurs__jauge-cellule">
                    <Jauge
                      realise={c.jours}
                      total={c.plafond}
                      libelle={`${c.jours} jours sur ${c.plafond}`}
                    />
                    <span>{fr(c.jours)} j</span>
                  </td>
                  <td className="num">{fr(c.reste)} j</td>
                  <td className="num">{fr(c.repos_a_poser)} j</td>
                  <td className="num">{fr(c.conges_poses)} j</td>
                  <td>
                    <Statut niveau={c.niveau}>{LIBELLES_FORFAIT[c.niveau]}</Statut>
                  </td>
                </tr>
              ))}
              {!forfait.salaries.length && (
                <tr>
                  <td colSpan={7} className="empty">
                    Aucun cadre au forfait jours.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="hint">
          Repos à poser = jours ouvrés restants − reste du forfait : jours de repos que le cadre doit encore
          prendre pour ne pas dépasser {forfait.forfait_jours} jours. « Repos à planifier » : ses congés déjà
          posés n’y suffisent pas.
        </p>
      </section>

      <div className="indicateurs__deux">
        {/* --- Formation */}
        <section className="card indicateurs__section">
          <div className="indicateurs__titre">
            <h2>Formation</h2>
          </div>
          <div className="indicateurs__chiffres">
            <div>
              <span>Formés en {annee}</span>
              <strong>{fr(formation.taux_formes)} %</strong>
            </div>
            <div>
              <span>Habilitations à jour</span>
              <strong>
                {formation.a_jour} / {formation.habilites}
              </strong>
            </div>
            <div>
              <span>À renouveler (≤ {formation.alerte_jours} j)</span>
              <strong>{formation.a_renouveler}</strong>
            </div>
            <div>
              <span>Heures de formation</span>
              <strong>{nombre(Math.round(formation.heures_formation))} h</strong>
            </div>
          </div>
          <h3>Validité par formation</h3>
          <ul className="indicateurs__formations">
            {formation.par_formation.map((f) => (
              <li key={f.code}>
                <span>
                  <strong>{f.code}</strong>
                  <small>{f.trame === 'CA' ? 'Carnet d’accès' : 'TIH'}</small>
                </span>
                <Jauge
                  realise={f.valides}
                  total={f.valides + f.echues}
                  libelle={`${f.code} : ${f.valides} valides sur ${f.valides + f.echues}`}
                />
                <strong className="indicateurs__valeur">{fr(f.taux)} %</strong>
                <span className="hint">
                  {f.valides} valide{f.valides > 1 ? 's' : ''}
                  {f.echues > 0 && ` · ${f.echues} échue${f.echues > 1 ? 's' : ''}`}
                  {f.a_renouveler > 0 && ` · ${f.a_renouveler} à renouveler`}
                </span>
              </li>
            ))}
            {!formation.par_formation.length && <li className="empty">Aucune formation enregistrée.</li>}
          </ul>
        </section>

        {/* --- Budgets */}
        <section className="card indicateurs__section">
          <div className="indicateurs__titre">
            <h2>Budgets {annee}</h2>
            {!budgetsEdites && (
              <button
                type="button"
                className="btn btn--small btn--ghost"
                onClick={() => setBudgetsEdites(Object.fromEntries(budgets.map((b) => [b.poste, b.budget])))}
              >
                Modifier
              </button>
            )}
          </div>
          {budgetsEdites ? (
            <div className="form-grid">
              {budgets.map((b) => (
                <div key={b.poste}>
                  <label htmlFor={`bud-${b.poste}`}>{b.poste} (€)</label>
                  <input
                    id={`bud-${b.poste}`}
                    type="number"
                    min="0"
                    step="100"
                    value={budgetsEdites[b.poste]}
                    onChange={(e) => setBudgetsEdites({ ...budgetsEdites, [b.poste]: e.target.value })}
                  />
                </div>
              ))}
              <div className="full indicateurs__actions">
                <button type="button" className="btn btn--ghost" onClick={() => setBudgetsEdites(null)}>
                  Annuler
                </button>
                <button type="button" className="btn btn--primary" onClick={enregistrerBudgets}>
                  Enregistrer
                </button>
              </div>
            </div>
          ) : (
            <ul className="indicateurs__budgets">
              {budgets.map((b) => (
                <li key={b.poste}>
                  <div>
                    <strong>{b.poste}</strong>
                    <span className="indicateurs__valeur">
                      {b.taux === null ? 'Budget à saisir' : `${fr(b.taux)} %`}
                    </span>
                  </div>
                  <Jauge
                    realise={b.realise}
                    engage={b.engage}
                    total={b.budget}
                    repere={prorata}
                    libelle={`${b.poste} : ${eur(b.realise + b.engage)} sur ${eur(b.budget)}`}
                  />
                  <p className="hint">
                    Réalisé {eur(b.realise)} · engagé {eur(b.engage)} · reste {eur(b.reste)} sur{' '}
                    {eur(b.budget)}
                  </p>
                </li>
              ))}
            </ul>
          )}
          <div className="graph__legende">
            <span className="graph__puce graph__puce--barre" /> Réalisé
            <span className="graph__puce indicateurs__puce-engage" /> Engagé
            <span className="graph__puce indicateurs__puce-prorata" /> Prorata de l’année
          </div>
          <p className="hint">
            Formation : demandes acceptées (engagé) et réalisées. Frais : notes validées par le manager
            (engagé) et contrôlées par les RH (réalisé).
          </p>
        </section>
      </div>

      {/* --- Paramètres */}
      {parametres.data && (
        <p className="hint">
          Paramètres de la convention : {fr(parametres.data.heures_jour)} h par jour · forfait de{' '}
          {fr(parametres.data.forfait_jours)} jours pour les cadres · cible d’absentéisme de{' '}
          {fr(parametres.data.cible_absenteisme_jours)} j par salarié et par an (absences comptées :{' '}
          {parametres.data.types_absenteisme.map((t) => TYPES_ABSENCE[t] || t).join(', ')}).{' '}
          <Link to="/rh/convention">Modifier la convention</Link>
        </p>
      )}
    </div>
  );
};

export default Indicateurs;
