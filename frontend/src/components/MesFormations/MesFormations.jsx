import useApi from '../../hooks/useApi';
import { CATEGORIES_DOSI, dose, fmtDate, joursAvant } from '../../utils/format';
import StatutBadge from '../StatutBadge/StatutBadge';

import './MesFormations.scss';

const ALERTE_JOURS = 60;

// Statut d'une échéance : expirée, à renouveler, valide ou sans échéance
export const statutEcheance = (date) => {
  if (!date) return 'sans_echeance';
  const j = joursAvant(date);
  if (j < 0) return 'expiree';
  if (j <= ALERTE_JOURS) return 'a_renouveler';
  return 'valide';
};

const MesFormations = () => {
  const { data, loading, error } = useApi('/api/formations/employe/moi');

  if (loading && !data) return <p>Chargement…</p>;
  if (error) return <p className="message message--error">{error}</p>;
  const { formations, en_attente: enAttente, aptitude, profil } = data;

  return (
    <div className="mes-formations">
      <div className="page-head">
        <div>
          <h1>Mes formations et habilitations</h1>
          <p>
            Pour une formation liée à l’aptitude médicale, l’échéance retenue est la plus proche des deux
            dates.
          </p>
        </div>
      </div>

      <div className="kpis">
        <div className="card">
          <p className="kpi-label">Profil dosimétrique</p>
          <p className="kpi-value">{profil ? CATEGORIES_DOSI[profil.categorie] : '—'}</p>
          <p className="hint">
            {profil
              ? `Contrainte de dose : ${dose(profil.contrainte_dose)} mSv sur 12 mois glissants`
              : 'Aucune fiche d’exposition signée'}
          </p>
        </div>
        <div className="card">
          <p className="kpi-label">Aptitude médicale valable jusqu’au</p>
          <p className="kpi-value">{aptitude ? fmtDate(aptitude.date_fin_validite) : '—'}</p>
          <p className="hint">
            {aptitude ? `Visite du ${fmtDate(aptitude.date_visite)}` : 'Aucune visite enregistrée'}
          </p>
        </div>
      </div>

      {enAttente.length > 0 && (
        <p className="message message--warning">
          {enAttente.length} formation(s) en attente : signez l’accusé de réception dans « Mes documents ».
        </p>
      )}

      <section>
        <h2>Formations réglementaires</h2>
        {formations.length === 0 ? (
          <p className="empty">Aucune formation enregistrée.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Formation</th>
                  <th>Réalisée le</th>
                  <th>Fin de validité</th>
                  <th>Échéance retenue</th>
                  <th>Statut</th>
                </tr>
              </thead>
              <tbody>
                {formations.map((f) => (
                  <tr key={f.id}>
                    <td>
                      {f.libelle}
                      {f.precision && ` – ${f.precision}`}
                      {f.variante && ` (${f.variante.toLowerCase()})`}
                      <div className="hint">{f.trame === 'CA' ? 'Carnet d’accès' : 'TIH'}</div>
                    </td>
                    <td>{fmtDate(f.date_realisation)}</td>
                    <td>{f.date_fin_validite ? fmtDate(f.date_fin_validite) : 'À définir'}</td>
                    <td>
                      <b>{fmtDate(f.echeance.date)}</b>
                      {f.echeance.limitee_par === 'aptitude' && (
                        <div className="hint">limitée par l’aptitude</div>
                      )}
                    </td>
                    <td>
                      <StatutBadge statut={statutEcheance(f.echeance.date)} />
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

export default MesFormations;
