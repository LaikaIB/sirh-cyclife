import axios from 'axios';
import { useState } from 'react';

import useApi from '../../hooks/useApi';
import { fmtDate, messageErreur, nombre, TYPES_ABSENCE } from '../../utils/format';
import StatutBadge from '../StatutBadge/StatutBadge';

import './Absences.scss';

const VIDE = { type: 'CP', debut: '', fin: '', demi_journee: '', motif: '' };

const Absences = () => {
  const { data, loading, error, reload } = useApi('/api/absences/mine');
  const convention = useApi('/api/parametres/convention');
  const plafondTT = convention.data?.tt_max_semaine ?? 2;
  const [form, setForm] = useState(VIDE);
  const [erreurs, setErreurs] = useState([]);
  const [succes, setSucces] = useState('');

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  // --- Envoi de la demande (contrôles côté serveur : chevauchement, solde, plafond de télétravail)
  const handleSubmit = (e) => {
    e.preventDefault();
    setErreurs([]);
    setSucces('');
    axios
      .post('/api/absences', form)
      .then((response) => {
        setForm(VIDE);
        setSucces(response.data.message || 'Demande envoyée à votre manager.');
        reload();
      })
      .catch((err) => setErreurs(err.response?.data?.erreurs || [messageErreur(err)]));
  };

  const annuler = (id) =>
    axios
      .put(`/api/absences/${id}/annuler`)
      .then(reload)
      .catch((err) => setErreurs([messageErreur(err)]));

  if (loading && !data) return <p>Chargement…</p>;
  if (error) return <p className="message message--error">{error}</p>;
  const { compteurs, demandes } = data;

  return (
    <div className="absences">
      <div className="page-head">
        <div>
          <h1>Congés et absences</h1>
          <p>Les demandes partent à votre manager pour validation.</p>
        </div>
      </div>

      <div className="kpis">
        {['CP', 'RTT'].map((t) => (
          <div className="card" key={t}>
            <p className="kpi-label">{TYPES_ABSENCE[t]}</p>
            <p className="kpi-value">{nombre(compteurs[t].solde)} j</p>
            <p className="hint">
              Acquis {nombre(compteurs[t].acquis)}
              {compteurs[t].report ? ` + report ${nombre(compteurs[t].report)}` : ''} · pris{' '}
              {nombre(compteurs[t].pris)} · à venir {nombre(compteurs[t].a_venir)}
            </p>
          </div>
        ))}
      </div>

      <section>
        <h2>Nouvelle demande</h2>
        {erreurs.map((m) => (
          <p key={m} className="message message--error">
            {m}
          </p>
        ))}
        {succes && <p className="message message--success">{succes}</p>}
        <form className="form-grid card" onSubmit={handleSubmit}>
          <div>
            <label htmlFor="type">Type</label>
            <select id="type" name="type" value={form.type} onChange={handleChange}>
              {Object.entries(TYPES_ABSENCE)
                .filter(([k]) => k !== 'MAL')
                .map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label htmlFor="debut">Du</label>
            <input id="debut" type="date" name="debut" value={form.debut} onChange={handleChange} required />
          </div>
          <div>
            <label htmlFor="fin">Au (inclus)</label>
            <input id="fin" type="date" name="fin" value={form.fin} onChange={handleChange} />
          </div>
          <div>
            <label htmlFor="demi_journee">Demi-journée</label>
            <select id="demi_journee" name="demi_journee" value={form.demi_journee} onChange={handleChange}>
              <option value="">Journée entière</option>
              <option value="AM">Matin</option>
              <option value="PM">Après-midi</option>
            </select>
          </div>
          <div className="full">
            <label htmlFor="motif">
              {form.type === 'TT'
                ? 'Motif (obligatoire au-delà du plafond hebdomadaire)'
                : 'Motif, lieu ou commentaire (lieu obligatoire pour un déplacement)'}
            </label>
            <input id="motif" name="motif" value={form.motif} onChange={handleChange} />
          </div>
          {form.type === 'TT' && (
            <p className="full message message--warning">
              Convention d’entreprise : {nombre(plafondTT)} jours de télétravail maximum par semaine. Au-delà,
              la demande est validée uniquement par la Direction.
            </p>
          )}
          <div className="full">
            <button type="submit" className="btn btn--action">
              Envoyer la demande
            </button>
          </div>
        </form>
      </section>

      <section>
        <h2>Mes demandes</h2>
        {demandes.length === 0 ? (
          <p className="empty">Aucune demande.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Du</th>
                  <th>Au</th>
                  <th className="num">Jours</th>
                  <th>Statut</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {demandes.map((a) => (
                  <tr key={a.id}>
                    <td>
                      {TYPES_ABSENCE[a.type]}
                      {a.commentaire && <div className="hint">{a.commentaire}</div>}
                    </td>
                    <td>{fmtDate(a.debut)}</td>
                    <td>{fmtDate(a.fin)}</td>
                    <td className="num">{nombre(a.jours)}</td>
                    <td>
                      <StatutBadge
                        statut={a.statut}
                        libelle={
                          a.statut === 'attente' && a.validation === 'direction'
                            ? 'Attente Direction'
                            : undefined
                        }
                      />
                    </td>
                    <td>
                      {['attente', 'validee'].includes(a.statut) && (
                        <button
                          type="button"
                          className="btn btn--small btn--ghost"
                          onClick={() => annuler(a.id)}
                        >
                          Annuler
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

export default Absences;
