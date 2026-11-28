import axios from 'axios';
import { useState } from 'react';

import useApi from '../../../hooks/useApi';
import { getUser, ROLES } from '../../../utils/auth';
import { eur, fmtDate, messageErreur, nombre, TYPES_ABSENCE } from '../../../utils/format';
import StatutBadge from '../../StatutBadge/StatutBadge';

import './Validations.scss';

// Validations du manager (son équipe) ; pour les RH : délégation et contrôle des frais
const Validations = () => {
  const rh = getUser().role === ROLES.RH;
  const absences = useApi('/api/absences/a-valider', []);
  const feuilles = useApi('/api/temps/a-valider', []);
  const frais = useApi('/api/frais/a-traiter', []);
  const [erreur, setErreur] = useState('');

  // --- Décision ; un refus demande toujours un commentaire
  const decider = (url, decision, rechargement) => {
    let commentaire = '';
    if (decision === 'refuser') {
      // eslint-disable-next-line no-alert
      commentaire = window.prompt('Motif du refus (envoyé au salarié) :') || '';
      if (!commentaire.trim()) return;
    }
    setErreur('');
    axios
      .put(url, { decision, commentaire })
      .then(rechargement)
      .catch((err) => setErreur(messageErreur(err)));
  };

  const boutons = (url, rechargement, libelle = 'Valider') => (
    <div className="actions">
      <button
        type="button"
        className="btn btn--small btn--primary"
        onClick={() => decider(url, 'valider', rechargement)}
      >
        {libelle}
      </button>
      <button
        type="button"
        className="btn btn--small btn--ghost"
        onClick={() => decider(url, 'refuser', rechargement)}
      >
        Refuser
      </button>
    </div>
  );

  return (
    <div className="validations">
      <div className="page-head">
        <div>
          <h1>{rh ? 'Validations et contrôles' : 'Validations'}</h1>
          <p>
            {rh
              ? 'Contrôle des frais validés et validation par délégation.'
              : 'Les demandes de votre équipe directe.'}
          </p>
        </div>
      </div>
      {erreur && <p className="message message--error">{erreur}</p>}

      <section>
        <h2>Feuilles de temps ({feuilles.data.length})</h2>
        {feuilles.data.length === 0 ? (
          <p className="empty">Aucune feuille en attente.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Salarié</th>
                  <th>Semaine</th>
                  <th className="num">Total (h)</th>
                  <th>Contrôles</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {feuilles.data.map((f) => (
                  <tr key={f.id}>
                    <td>
                      {f.prenom} {f.nom}
                    </td>
                    <td>{fmtDate(f.semaine)}</td>
                    <td className="num">{nombre(f.controles.total)}</td>
                    <td>
                      {f.controles.alertes.length > 0 && (
                        <span className="badge badge--warning">{f.controles.alertes.length} alerte(s)</span>
                      )}{' '}
                      {f.controles.heures_sup > 0 && (
                        <span className="badge badge--mute">{nombre(f.controles.heures_sup)} h sup.</span>
                      )}
                    </td>
                    <td>{boutons(`/api/temps/${f.id}/decision`, feuilles.reload)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2>Absences, télétravail et déplacements ({absences.data.length})</h2>
        {absences.data.length === 0 ? (
          <p className="empty">Aucune demande en attente.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Salarié</th>
                  <th>Demande</th>
                  <th>Du</th>
                  <th>Au</th>
                  <th className="num">Jours</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {absences.data.map((a) => (
                  <tr key={a.id}>
                    <td>
                      {a.prenom} {a.nom}
                    </td>
                    <td>
                      {a.statut === 'annulation' && <b>Annulation · </b>}
                      {TYPES_ABSENCE[a.type]}
                      {a.motif && <div className="hint">{a.motif}</div>}
                    </td>
                    <td>{fmtDate(a.debut)}</td>
                    <td>{fmtDate(a.fin)}</td>
                    <td className="num">{nombre(a.jours)}</td>
                    <td>{boutons(`/api/absences/${a.id}/decision`, absences.reload)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2>Notes de frais ({frais.data.length})</h2>
        {frais.data.length === 0 ? (
          <p className="empty">Aucun frais en attente.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Salarié</th>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Description</th>
                  <th className="num">Montant</th>
                  <th>Étape</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {frais.data.map((n) => (
                  <tr key={n.id}>
                    <td>
                      {n.prenom} {n.nom}
                    </td>
                    <td>{fmtDate(n.date_frais)}</td>
                    <td>{n.type}</td>
                    <td>{n.description}</td>
                    <td className="num">{eur(n.montant_rembourse)}</td>
                    <td>
                      <StatutBadge statut={n.statut} />
                    </td>
                    <td>
                      {boutons(`/api/frais/${n.id}/decision`, frais.reload, rh ? 'Contrôler' : 'Valider')}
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

export default Validations;
