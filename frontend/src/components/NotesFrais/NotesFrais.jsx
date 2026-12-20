import axios from 'axios';
import { useState } from 'react';

import useApi from '../../hooks/useApi';
import { aujourdhui, eur, fmtDate, messageErreur } from '../../utils/format';
import StatutBadge from '../StatutBadge/StatutBadge';

import './NotesFrais.scss';

const TYPES = ['Repas', 'Train', 'Hôtel', 'Taxi', 'IK', 'Transport', 'Autre'];
const VIDE = {
  type: 'Repas',
  repas: 'midi',
  date_frais: '',
  montant_ttc: '',
  km: '',
  puissance_fiscale: '5',
  description: '',
  projet_id: '',
};

const NotesFrais = () => {
  const frais = useApi('/api/frais/mine', []);
  const projets = useApi('/api/temps/projets', []);
  const convention = useApi('/api/parametres/convention');
  const [form, setForm] = useState(VIDE);
  const [fichier, setFichier] = useState(null);
  const [message, setMessage] = useState(null);

  const conv = convention.data || {};
  const plafond =
    form.type === 'Repas'
      ? Number(form.repas === 'soir' ? conv.repas_plafond_soir : conv.repas_plafond_midi)
      : null;
  const depasse = plafond !== null && Number(form.montant_ttc) > plafond;

  const changer = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  // --- Ajout d'un frais (brouillon) avec son justificatif
  const ajouter = (e) => {
    e.preventDefault();
    setMessage(null);
    const data = new FormData();
    Object.entries(form).forEach(([k, v]) => v !== '' && data.append(k, v));
    if (fichier) data.append('justificatif', fichier);
    axios
      .post('/api/frais', data)
      .then((response) => {
        const n = response.data;
        setMessage({
          type: n.validation === 'direction' ? 'warning' : 'success',
          texte:
            n.validation === 'direction'
              ? `Frais ajouté. Au-delà du plafond de ${eur(n.plafond)}, la Direction décidera du remboursement (${eur(n.plafond)} retenus d’ici là).`
              : 'Frais ajouté à vos brouillons.',
        });
        setForm({ ...VIDE, date_frais: form.date_frais });
        setFichier(null);
        e.target.reset();
        frais.reload();
      })
      .catch((err) => setMessage({ type: 'error', texte: messageErreur(err) }));
  };

  const supprimer = (id) => axios.delete(`/api/frais/${id}`).then(frais.reload);

  const soumettre = () =>
    axios
      .put('/api/frais/soumettre')
      .then((response) => {
        setMessage({ type: 'success', texte: `${response.data.soumis} frais soumis pour validation.` });
        frais.reload();
      })
      .catch((err) => setMessage({ type: 'error', texte: messageErreur(err) }));

  const brouillons = frais.data.filter((n) => n.statut === 'brouillon');

  return (
    <div className="notes-frais">
      <div className="page-head">
        <div>
          <h1>Notes de frais</h1>
          <p>
            Repas remboursés jusqu’à {eur(conv.repas_plafond_midi)} le midi et {eur(conv.repas_plafond_soir)}{' '}
            le soir ; au-delà, la Direction décide.
          </p>
        </div>
        <button type="button" className="btn btn--action" disabled={!brouillons.length} onClick={soumettre}>
          Soumettre {brouillons.length ? `(${brouillons.length})` : ''}
        </button>
      </div>
      {message && <p className={`message message--${message.type}`}>{message.texte}</p>}

      <section>
        <h2>Ajouter un frais</h2>
        <form className="form-grid card" onSubmit={ajouter}>
          <div>
            <label htmlFor="type">Type</label>
            <select id="type" name="type" value={form.type} onChange={changer}>
              {TYPES.map((t) => (
                <option key={t} value={t}>
                  {t === 'IK' ? 'Indemnités kilométriques' : t}
                </option>
              ))}
            </select>
          </div>
          {form.type === 'Repas' && (
            <div>
              <label htmlFor="repas">Repas</label>
              <select id="repas" name="repas" value={form.repas} onChange={changer}>
                <option value="midi">Déjeuner (plafond {eur(conv.repas_plafond_midi)})</option>
                <option value="soir">Dîner (plafond {eur(conv.repas_plafond_soir)})</option>
              </select>
            </div>
          )}
          <div>
            <label htmlFor="date_frais">Date</label>
            <input
              id="date_frais"
              type="date"
              name="date_frais"
              max={aujourdhui()}
              value={form.date_frais}
              onChange={changer}
              required
            />
          </div>
          {form.type === 'IK' ? (
            <>
              <div>
                <label htmlFor="km">Distance (km)</label>
                <input id="km" type="number" min="1" name="km" value={form.km} onChange={changer} required />
              </div>
              <div>
                <label htmlFor="puissance_fiscale">Puissance fiscale</label>
                <select
                  id="puissance_fiscale"
                  name="puissance_fiscale"
                  value={form.puissance_fiscale}
                  onChange={changer}
                >
                  {[3, 4, 5, 6, 7].map((cv) => (
                    <option key={cv} value={cv}>
                      {cv} CV{cv === 7 ? ' et plus' : ''}
                    </option>
                  ))}
                </select>
              </div>
            </>
          ) : (
            <div>
              <label htmlFor="montant_ttc">Montant TTC (€)</label>
              <input
                id="montant_ttc"
                type="number"
                min="0.01"
                step="0.01"
                name="montant_ttc"
                value={form.montant_ttc}
                onChange={changer}
                required
              />
            </div>
          )}
          <div>
            <label htmlFor="projet_id">Affaire</label>
            <select id="projet_id" name="projet_id" value={form.projet_id} onChange={changer}>
              <option value="">Aucune</option>
              {projets.data.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} · {p.libelle}
                </option>
              ))}
            </select>
          </div>
          <div className="full">
            <label htmlFor="description">
              {depasse ? 'Motif du dépassement (obligatoire)' : 'Description'}
            </label>
            <input
              id="description"
              name="description"
              value={form.description}
              onChange={changer}
              required={depasse}
            />
          </div>
          {form.type !== 'IK' && (
            <div className="full">
              <label htmlFor="justificatif">Justificatif (photo ou PDF, 5 Mo max)</label>
              <input
                id="justificatif"
                type="file"
                accept="image/jpeg,image/png,application/pdf"
                onChange={(e) => setFichier(e.target.files[0])}
                required
              />
            </div>
          )}
          {depasse && (
            <p className="full message message--warning">
              {eur(form.montant_ttc)} dépasse le plafond de {eur(plafond)} : {eur(plafond)} seront retenus et
              la Direction décidera du remboursement du dépassement.
            </p>
          )}
          <div className="full">
            <button type="submit" className="btn btn--primary">
              Ajouter
            </button>
          </div>
        </form>
      </section>

      <section>
        <h2>Mes frais</h2>
        {frais.data.length === 0 ? (
          <p className="empty">Aucun frais.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Description</th>
                  <th className="num">Dépense</th>
                  <th className="num">Remboursé</th>
                  <th>Statut</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {frais.data.map((n) => (
                  <tr key={n.id}>
                    <td>{fmtDate(n.date_frais)}</td>
                    <td>
                      {n.type}
                      {n.repas && ` · ${n.repas === 'soir' ? 'dîner' : 'déjeuner'}`}
                    </td>
                    <td>
                      {n.description}
                      {n.commentaire && <div className="hint">{n.commentaire}</div>}
                    </td>
                    <td className="num">{n.type === 'IK' ? `${n.km} km` : eur(n.montant_ttc)}</td>
                    <td className="num">{eur(n.montant_rembourse)}</td>
                    <td>
                      <StatutBadge
                        statut={n.statut}
                        libelle={
                          n.statut === 'soumise' && n.validation === 'direction'
                            ? 'Attente Direction'
                            : undefined
                        }
                      />
                    </td>
                    <td>
                      {n.statut === 'brouillon' && (
                        <button
                          type="button"
                          className="btn btn--small btn--ghost"
                          onClick={() => supprimer(n.id)}
                        >
                          Supprimer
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

export default NotesFrais;
