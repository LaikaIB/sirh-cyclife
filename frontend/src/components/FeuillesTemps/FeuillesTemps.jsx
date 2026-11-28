import axios from 'axios';
import { useEffect, useState } from 'react';

import useApi from '../../hooks/useApi';
import { ajouterJours, aujourdhui, fmtDate, lundi, messageErreur, nombre } from '../../utils/format';
import StatutBadge from '../StatutBadge/StatutBadge';

import './FeuillesTemps.scss';

const JOURS = [
  ['lun', 'Lun.'],
  ['mar', 'Mar.'],
  ['mer', 'Mer.'],
  ['jeu', 'Jeu.'],
  ['ven', 'Ven.'],
];
const ACTIVITES = ['Études', 'Chantier', 'Revue / qualité', 'Interne', 'Formation'];
const ligneVide = () => ({ projet_id: '', activite: 'Études', lun: 0, mar: 0, mer: 0, jeu: 0, ven: 0 });

const FeuillesTemps = () => {
  const [semaine, setSemaine] = useState(lundi(aujourdhui()));
  const { data, loading, error, reload } = useApi(`/api/temps/semaine?semaine=${semaine}`);
  const projets = useApi('/api/temps/projets', []);
  const [lignes, setLignes] = useState([]);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    if (data) setLignes(data.lignes.length ? data.lignes : [ligneVide()]);
  }, [data]);

  const modifiable = data && ['brouillon', 'refusee'].includes(data.statut);
  const totalJour = (j) => lignes.reduce((t, l) => t + Number(l[j] || 0), 0);

  const changer = (i, champ, valeur) => {
    const copie = [...lignes];
    copie[i] = { ...copie[i], [champ]: valeur };
    setLignes(copie);
  };

  // --- Enregistrement (brouillon) ou soumission au manager
  const enregistrer = (soumettre) => {
    setMessage(null);
    axios
      .put('/api/temps/semaine', { semaine, lignes, soumettre })
      .then(() => {
        setMessage({
          type: 'success',
          texte: soumettre ? 'Feuille soumise à votre manager.' : 'Brouillon enregistré.',
        });
        reload();
      })
      .catch((err) =>
        setMessage({ type: 'error', texte: messageErreur(err), controles: err.response?.data?.controles })
      );
  };

  if (error) return <p className="message message--error">{error}</p>;

  return (
    <div className="feuilles-temps">
      <div className="page-head">
        <div>
          <h1>Feuilles de temps</h1>
          <p>À soumettre chaque semaine avant le lundi suivant 12 h.</p>
        </div>
      </div>

      <div className="semaine-nav">
        <button
          type="button"
          className="btn btn--ghost"
          onClick={() => setSemaine(ajouterJours(semaine, -7))}
          aria-label="Semaine précédente"
        >
          ←
        </button>
        <h2>Semaine du {fmtDate(semaine)}</h2>
        <button
          type="button"
          className="btn btn--ghost"
          onClick={() => setSemaine(ajouterJours(semaine, 7))}
          aria-label="Semaine suivante"
        >
          →
        </button>
        {data && <StatutBadge statut={data.statut} />}
      </div>

      {loading && !data ? (
        <p>Chargement…</p>
      ) : (
        <>
          {data.commentaire && <p className="message message--error">Refusée : {data.commentaire}</p>}
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Projet / affaire</th>
                  <th>Activité</th>
                  {JOURS.map(([k, l], i) => (
                    <th key={k} className="num">
                      {l} {fmtDate(ajouterJours(semaine, i)).slice(0, 5)}
                    </th>
                  ))}
                  <th className="num">Total</th>
                </tr>
              </thead>
              <tbody>
                {lignes.map((l, i) => (
                  // eslint-disable-next-line react/no-array-index-key
                  <tr key={i}>
                    <td>
                      <select
                        value={l.projet_id || ''}
                        disabled={!modifiable}
                        onChange={(e) => changer(i, 'projet_id', e.target.value)}
                        aria-label="Projet"
                      >
                        <option value="">Choisir…</option>
                        {projets.data.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.code} · {p.libelle}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <select
                        value={l.activite}
                        disabled={!modifiable}
                        onChange={(e) => changer(i, 'activite', e.target.value)}
                        aria-label="Activité"
                      >
                        {ACTIVITES.map((a) => (
                          <option key={a}>{a}</option>
                        ))}
                      </select>
                    </td>
                    {JOURS.map(([k]) => (
                      <td key={k} className="num">
                        <input
                          type="number"
                          min="0"
                          max="24"
                          step="0.5"
                          value={Number(l[k]) || ''}
                          disabled={!modifiable}
                          onChange={(e) => changer(i, k, e.target.value)}
                          aria-label={`Heures ${k}`}
                        />
                      </td>
                    ))}
                    <td className="num">{nombre(JOURS.reduce((t, [k]) => t + Number(l[k] || 0), 0))}</td>
                  </tr>
                ))}
                <tr className="total">
                  <td colSpan={2}>Total (hors absences)</td>
                  {JOURS.map(([k]) => (
                    <td key={k} className="num">
                      {nombre(totalJour(k))}
                    </td>
                  ))}
                  <td className="num">{nombre(JOURS.reduce((t, [k]) => t + totalJour(k), 0))}</td>
                </tr>
              </tbody>
            </table>
          </div>

          {data.controles.bloquants.map((m) => (
            <p key={m} className="message message--error">
              Bloquant · {m}
            </p>
          ))}
          {data.controles.alertes.map((m) => (
            <p key={m} className="message message--warning">
              Alerte · {m}
            </p>
          ))}
          {message && <p className={`message message--${message.type}`}>{message.texte}</p>}

          {modifiable && (
            <div className="actions">
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => setLignes([...lignes, ligneVide()])}
              >
                Ajouter une ligne
              </button>
              <button type="button" className="btn" onClick={() => enregistrer(false)}>
                Enregistrer
              </button>
              <button type="button" className="btn btn--action" onClick={() => enregistrer(true)}>
                Soumettre
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default FeuillesTemps;
