import axios from 'axios';
import { useState } from 'react';

import useApi from '../../hooks/useApi';
import { getUser } from '../../utils/auth';
import { fmtDate, messageErreur } from '../../utils/format';
import StatutBadge from '../StatutBadge/StatutBadge';
import SignatureModal from './SignatureModal/SignatureModal';

import './MesDocuments.scss';

const MesDocuments = () => {
  const user = getUser();
  const { data: documents, loading, error, reload } = useApi('/api/documents/mine', []);
  const [categorie, setCategorie] = useState('');
  const [aSigner, setASigner] = useState(null);
  const [message, setMessage] = useState('');

  const categories = [...new Set(documents.map((d) => d.categorie))].sort();
  const liste = documents.filter((d) => !categorie || d.categorie === categorie);

  // --- Téléchargement du fichier (via l'API, qui contrôle les droits)
  const telecharger = (d) =>
    axios
      .get(`/api/documents/${d.id}/fichier`, { responseType: 'blob' })
      .then((response) => {
        const url = URL.createObjectURL(response.data);
        const a = Object.assign(window.document.createElement('a'), {
          href: url,
          download: d.fichier_nom_origine || d.nom,
        });
        a.click();
        URL.revokeObjectURL(url);
      })
      .catch((err) => setMessage(messageErreur(err)));

  if (loading && !documents.length) return <p>Chargement…</p>;
  if (error) return <p className="message message--error">{error}</p>;

  return (
    <div className="mes-documents">
      <div className="page-head">
        <div>
          <h1>Mes documents</h1>
          <p>
            Bulletins de paie, contrats, attestations, aptitudes, TIH, carnet d’accès, fiches d’exposition.
          </p>
        </div>
      </div>

      <div className="filtres">
        <button
          type="button"
          className={`btn btn--small ${categorie ? 'btn--ghost' : 'btn--primary'}`}
          onClick={() => setCategorie('')}
        >
          Tous ({documents.length})
        </button>
        {categories.map((c) => (
          <button
            type="button"
            key={c}
            className={`btn btn--small ${categorie === c ? 'btn--primary' : 'btn--ghost'}`}
            onClick={() => setCategorie(c)}
          >
            {c} ({documents.filter((d) => d.categorie === c).length})
          </button>
        ))}
      </div>

      {message && <p className="message message--error">{message}</p>}

      {liste.length === 0 ? (
        <p className="empty">Aucun document dans cette catégorie.</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Document</th>
                <th>Type</th>
                <th>Date</th>
                <th>Concerne</th>
                <th>Statut</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {liste.map((d) => (
                <tr key={d.id}>
                  <td>
                    <b>{d.nom}</b>
                  </td>
                  <td>{d.categorie}</td>
                  <td>{fmtDate(d.date_document)}</td>
                  <td>{String(d.employe_id) === String(user.id) ? 'Moi' : d.salarie}</td>
                  <td>
                    <StatutBadge statut={d.statut} />
                  </td>
                  <td className="actions">
                    {d.fichier && (
                      <button
                        type="button"
                        className="btn btn--small btn--ghost"
                        onClick={() => telecharger(d)}
                      >
                        Télécharger
                      </button>
                    )}
                    {d.a_signer && (
                      <button
                        type="button"
                        className="btn btn--small btn--action"
                        onClick={() => setASigner(d)}
                      >
                        Signer
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {aSigner && (
        <SignatureModal
          document={aSigner}
          onClose={() => setASigner(null)}
          onSigned={() => {
            setASigner(null);
            reload();
          }}
        />
      )}
    </div>
  );
};

export default MesDocuments;
