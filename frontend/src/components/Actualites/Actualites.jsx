import axios from 'axios';
import { useState } from 'react';

import useApi from '../../hooks/useApi';
import { fmtDate } from '../../utils/format';

import './Actualites.scss';

const Actualites = () => {
  const { data: articles, loading, error, reload } = useApi('/api/actualites', []);
  const [ouvert, setOuvert] = useState(null);

  // --- Ouvrir un article l'enregistre comme lu
  const ouvrir = (a) => {
    setOuvert(a);
    if (!a.lu_le) axios.post(`/api/actualites/${a.id}/lecture`).then(reload);
  };

  const accuser = (a) =>
    axios.post(`/api/actualites/${a.id}/lecture`, { accuse: true }).then(() => {
      setOuvert({ ...a, accuse_le: new Date().toISOString() });
      reload();
    });

  if (loading && !articles.length) return <p>Chargement…</p>;
  if (error) return <p className="message message--error">{error}</p>;

  return (
    <div className="actualites">
      <div className="page-head">
        <div>
          <h1>Actualités</h1>
          <p>Informations internes publiées par les RH.</p>
        </div>
      </div>

      {articles.length === 0 ? (
        <p className="empty">Aucune actualité pour le moment.</p>
      ) : (
        <div className="grille">
          {articles.map((a) => (
            <button
              type="button"
              key={a.id}
              className={`carte carte--${a.categorie === 'Sécurité' ? 'secu' : 'std'}`}
              onClick={() => ouvrir(a)}
            >
              <span className="cat">
                {a.categorie} · {fmtDate(a.date_publication)}
              </span>
              <h3>
                {!a.lu_le && <i className="non-lu" title="Non lu" />}
                {a.titre}
              </h3>
              <p className="hint">{a.chapeau}</p>
              {a.accuse_requis && !a.accuse_le && (
                <span className="badge badge--error">Accusé de lecture demandé</span>
              )}
            </button>
          ))}
        </div>
      )}

      {ouvert && (
        <div className="modal-overlay" role="dialog" aria-modal="true">
          <article className="modal article">
            <div className="modal-head">
              <span className="hint">
                {ouvert.categorie} · {fmtDate(ouvert.date_publication)}
              </span>
              <button type="button" className="close" onClick={() => setOuvert(null)} aria-label="Fermer">
                ×
              </button>
            </div>
            <h2>{ouvert.titre}</h2>
            <p>
              <b>{ouvert.chapeau}</b>
            </p>
            {ouvert.contenu.split(/\n\s*\n/).map((p) => (
              <p key={p}>{p}</p>
            ))}
            {ouvert.accuse_requis &&
              (ouvert.accuse_le ? (
                <p className="message message--success">Lecture confirmée.</p>
              ) : (
                <button type="button" className="btn btn--action" onClick={() => accuser(ouvert)}>
                  J’ai lu et pris connaissance
                </button>
              ))}
          </article>
        </div>
      )}
    </div>
  );
};

export default Actualites;
