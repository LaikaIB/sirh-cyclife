import { Link } from 'react-router-dom';

import useApi from '../../hooks/useApi';
import { getUser } from '../../utils/auth';
import { nombre } from '../../utils/format';

import './Accueil.scss';

const Accueil = () => {
  const user = getUser();
  const absences = useApi('/api/absences/mine');
  const documents = useApi('/api/documents/mine', []);
  const actualites = useApi('/api/actualites', []);

  const cp = absences.data?.compteurs?.CP;
  const rtt = absences.data?.compteurs?.RTT;
  const aSigner = documents.data.filter((d) => d.a_signer);
  const nonLues = actualites.data.filter((a) => !a.lu_le);
  const accusesDus = actualites.data.filter((a) => a.accuse_requis && !a.accuse_le);

  return (
    <div className="accueil">
      <div className="page-head">
        <div>
          <h1>Bonjour {user.prenom}</h1>
        </div>
      </div>

      <div className="kpis">
        <div className="card">
          <p className="kpi-label">Congés payés disponibles</p>
          <p className="kpi-value">{cp ? `${nombre(cp.solde)} j` : '—'}</p>
          <p className="hint">{cp ? `${nombre(cp.a_venir)} j posés à venir` : ''}</p>
        </div>
        <div className="card">
          <p className="kpi-label">RTT disponibles</p>
          <p className="kpi-value">{rtt ? `${nombre(rtt.solde)} j` : '—'}</p>
        </div>
        <div className="card">
          <p className="kpi-label">Documents à signer</p>
          <p className="kpi-value">{aSigner.length}</p>
        </div>
        <div className="card">
          <p className="kpi-label">Actualités non lues</p>
          <p className="kpi-value">{nonLues.length}</p>
        </div>
      </div>

      <section>
        <h2>À faire</h2>
        {aSigner.length === 0 && accusesDus.length === 0 ? (
          <p className="empty">Tout est à jour.</p>
        ) : (
          <ul className="todo">
            {aSigner.map((d) => (
              <li key={d.id}>
                « {d.nom} » attend votre signature. <Link to="/documents">Signer</Link>
              </li>
            ))}
            {accusesDus.map((a) => (
              <li key={a.id}>
                Accusé de lecture demandé : « {a.titre} ». <Link to="/actualites">Lire</Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

export default Accueil;
