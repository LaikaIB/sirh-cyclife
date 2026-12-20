import { useState } from 'react';
import { Link } from 'react-router-dom';

import useApi from '../../../hooks/useApi';
import { fmtDate } from '../../../utils/format';

import './Salaries.scss';

const Salaries = () => {
  const { data: salaries, loading, error } = useApi('/api/employes', []);
  const [recherche, setRecherche] = useState('');

  const q = recherche.trim().toLowerCase();
  const liste = salaries.filter(
    (e) => !q || `${e.prenom} ${e.nom} ${e.matricule} ${e.fonction || ''}`.toLowerCase().includes(q)
  );

  if (loading && !salaries.length) return <p>Chargement…</p>;
  if (error) return <p className="message message--error">{error}</p>;

  return (
    <div className="salaries">
      <div className="page-head">
        <div>
          <h1>Salariés</h1>
          <p>{salaries.length} salariés · base de référence pour la paie, les temps et les entretiens</p>
        </div>
        <Link to="/rh/salaries/nouveau" className="btn btn--action">
          Nouveau salarié
        </Link>
      </div>

      <input
        className="recherche"
        type="search"
        placeholder="Rechercher un nom, un matricule, une fonction"
        value={recherche}
        onChange={(e) => setRecherche(e.target.value)}
        aria-label="Rechercher"
      />

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Matricule</th>
              <th>Nom</th>
              <th>Fonction</th>
              <th>Service</th>
              <th>Site</th>
              <th>Contrat</th>
              <th>Manager</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {liste.map((e) => (
              <tr key={e.id}>
                <td>{e.matricule}</td>
                <td>
                  <b>
                    {e.prenom} {e.nom}
                  </b>
                </td>
                <td>{e.fonction}</td>
                <td>{e.service}</td>
                <td>{e.site}</td>
                <td>
                  {e.contrat}
                  {e.fin_cdd && <div className="hint">fin {fmtDate(e.fin_cdd)}</div>}
                </td>
                <td>{e.manager}</td>
                <td>
                  <Link to={`/rh/salaries/${e.id}`} className="btn btn--small btn--ghost">
                    Fiche
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default Salaries;
