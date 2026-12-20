import axios from 'axios';
import { useState } from 'react';

import useApi from '../../../hooks/useApi';
import { getUser, ROLES } from '../../../utils/auth';
import { CATEGORIES_DOSI, dose, fmtDate, messageErreur } from '../../../utils/format';
import StatutBadge from '../../StatutBadge/StatutBadge';

import './FichesExposition.scss';

const FILTRES = [
  ['', 'Toutes'],
  ['a_faire', 'À faire ou à revoir'],
  ['brouillon', 'Brouillons'],
  ['en_signature', 'En cours de signature'],
  ['signee', 'Signées et à jour'],
];

// État de toutes les fiches individuelles d'exposition (responsable sécurité ; RH en consultation)
const FichesExposition = () => {
  const secu = getUser().role === ROLES.SECURITE;
  const { data: lignes, loading, error, reload } = useApi('/api/fiches-exposition/etat', []);
  const [filtre, setFiltre] = useState('');
  const [message, setMessage] = useState(null);

  const correspond = (l, f) => !f || l.statut === f || (f === 'a_faire' && l.statut === 'a_revoir');
  const liste = lignes.filter((l) => correspond(l, filtre));

  // --- Nouvelle version : pré-remplie à partir de la dernière fiche signée (côté serveur)
  const creer = (employeId) =>
    axios
      .post('/api/fiches-exposition', { employe_id: employeId })
      .then(() => {
        setMessage({
          type: 'success',
          texte: 'Brouillon créé. Le formulaire de saisie détaillé est à développer (voir la maquette).',
        });
        reload();
      })
      .catch((err) => setMessage({ type: 'error', texte: messageErreur(err) }));

  const envoyer = (ficheId) =>
    axios
      .post(`/api/fiches-exposition/${ficheId}/envoyer`)
      .then(() => {
        setMessage({
          type: 'success',
          texte: 'Fiche envoyée au salarié puis à son manager pour vérification et signature.',
        });
        reload();
      })
      .catch((err) => setMessage({ type: 'error', texte: messageErreur(err) }));

  if (loading && !lignes.length) return <p>Chargement…</p>;
  if (error) return <p className="message message--error">{error}</p>;

  return (
    <div className="fiches-exposition">
      <div className="page-head">
        <div>
          <h1>Fiches individuelles d’exposition</h1>
          <p>Une mise à jour crée une nouvelle version ; les versions précédentes restent archivées.</p>
        </div>
      </div>

      <div className="filtres">
        {FILTRES.map(([k, l]) => (
          <button
            type="button"
            key={k}
            className={`btn btn--small ${filtre === k ? 'btn--primary' : 'btn--ghost'}`}
            onClick={() => setFiltre(k)}
          >
            {l} ({lignes.filter((x) => correspond(x, k)).length})
          </button>
        ))}
      </div>

      {message && <p className={`message message--${message.type}`}>{message.texte}</p>}

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Salarié</th>
              <th>Poste</th>
              <th>Catégorie</th>
              <th className="num">Contrainte (mSv)</th>
              <th>Version</th>
              <th>Statut</th>
              <th>Prochaine révision</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {liste.map((l) => (
              <tr key={l.employe_id}>
                <td>
                  <b>
                    {l.prenom} {l.nom}
                  </b>
                  <div className="hint">{l.matricule}</div>
                </td>
                <td>{l.fonction}</td>
                <td>{l.categorie ? CATEGORIES_DOSI[l.categorie] : '—'}</td>
                <td className="num">{l.contrainte_dose ? dose(l.contrainte_dose) : '—'}</td>
                <td>
                  {l.version_en_cours || l.version_signee
                    ? `v${l.version_en_cours || l.version_signee}`
                    : '—'}
                </td>
                <td>
                  <StatutBadge statut={l.statut} />
                  {l.correction_demandee && <div className="hint">Correction : {l.correction_demandee}</div>}
                </td>
                <td>{fmtDate(l.prochaine_revision)}</td>
                <td className="actions">
                  {secu && !l.fiche_en_cours_id && (
                    <button
                      type="button"
                      className="btn btn--small btn--action"
                      onClick={() => creer(l.employe_id)}
                    >
                      {l.fiche_signee_id ? 'Mettre à jour' : 'Créer'}
                    </button>
                  )}
                  {secu && l.statut === 'brouillon' && (
                    <button
                      type="button"
                      className="btn btn--small btn--action"
                      onClick={() => envoyer(l.fiche_en_cours_id)}
                    >
                      Envoyer
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default FichesExposition;
