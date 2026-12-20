import axios from 'axios';
import { useEffect, useState } from 'react';

import useApi from '../../../hooks/useApi';
import { messageErreur, TYPES_ABSENCE } from '../../../utils/format';

import './Convention.scss';

// Paramètres de la convention d'entreprise, appliqués par les contrôles du SIRH
const CHAMPS = [
  {
    titre: 'Temps de travail',
    champs: [
      [
        'heures_jour',
        'Référence horaire (heures par jour)',
        0.5,
        'Salariés horaires : feuilles de temps et heures attendues.',
      ],
      [
        'forfait_jours',
        'Forfait jours des cadres (jours par an)',
        1,
        'Plafond annuel suivi dans les indicateurs RH.',
      ],
    ],
  },
  {
    titre: 'Télétravail',
    champs: [
      [
        'tt_max_semaine',
        'Jours de télétravail par semaine',
        0.5,
        'Au-delà, la demande est validée uniquement par la Direction.',
      ],
    ],
  },
  {
    titre: 'Frais de repas',
    champs: [
      ['repas_plafond_midi', 'Plafond déjeuner (€)', 0.5, 'Remboursement maximal d’un déjeuner.'],
      [
        'repas_plafond_soir',
        'Plafond dîner (€)',
        0.5,
        'Au-delà du plafond, le remboursement est décidé par la Direction.',
      ],
    ],
  },
  {
    titre: 'Absentéisme',
    champs: [
      ['cible_absenteisme_jours', 'Cible (jours par salarié et par an)', 0.5, 'Repère des indicateurs RH.'],
    ],
  },
];

const Convention = () => {
  const { data, loading, error, setData } = useApi('/api/parametres/convention');
  const [form, setForm] = useState(null);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    if (data) setForm(data);
  }, [data]);

  const enregistrer = (e) => {
    e.preventDefault();
    setMessage(null);
    axios
      .put('/api/parametres/convention', form)
      .then((response) => {
        setData(response.data.convention);
        setMessage({
          type: 'success',
          texte: 'Paramètres enregistrés : ils s’appliquent aux prochaines demandes.',
        });
      })
      .catch((err) => setMessage({ type: 'error', texte: messageErreur(err) }));
  };

  if (loading && !form) return <p>Chargement…</p>;
  if (error) return <p className="message message--error">{error}</p>;
  if (!form) return null;

  return (
    <div className="convention">
      <div className="page-head">
        <div>
          <h1>Convention d’entreprise</h1>
          <p>
            Règles appliquées aux feuilles de temps, au télétravail, aux notes de frais et aux indicateurs.
          </p>
        </div>
      </div>
      {message && <p className={`message message--${message.type}`}>{message.texte}</p>}

      <form onSubmit={enregistrer} className="convention__blocs">
        {CHAMPS.map((bloc) => (
          <section key={bloc.titre} className="card">
            <h2>{bloc.titre}</h2>
            <div className="form-grid">
              {bloc.champs.map(([cle, libelle, pas, aide]) => (
                <div key={cle}>
                  <label htmlFor={cle}>{libelle}</label>
                  <input
                    id={cle}
                    type="number"
                    min="0"
                    step={pas}
                    value={form[cle]}
                    onChange={(e) => setForm({ ...form, [cle]: e.target.value })}
                    required
                  />
                  <p className="hint">{aide}</p>
                </div>
              ))}
            </div>
            {bloc.titre === 'Absentéisme' && (
              <fieldset>
                <legend>Absences comptées</legend>
                {Object.entries(TYPES_ABSENCE).map(([code, libelle]) => (
                  <label key={code} className="convention__case">
                    <input
                      type="checkbox"
                      checked={form.types_absenteisme.includes(code)}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          types_absenteisme: e.target.checked
                            ? [...form.types_absenteisme, code]
                            : form.types_absenteisme.filter((t) => t !== code),
                        })
                      }
                    />
                    {libelle}
                  </label>
                ))}
              </fieldset>
            )}
          </section>
        ))}
        <div className="convention__actions">
          <button type="button" className="btn btn--ghost" onClick={() => setForm(data)}>
            Annuler les modifications
          </button>
          <button type="submit" className="btn btn--primary">
            Enregistrer
          </button>
        </div>
      </form>
    </div>
  );
};

export default Convention;
