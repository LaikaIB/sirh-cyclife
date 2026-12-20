import axios from 'axios';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';

import useApi from '../../../../hooks/useApi';
import { fmtDate, messageErreur } from '../../../../utils/format';

import './FicheSalarie.scss';

// Champs du formulaire, regroupés comme dans la maquette
const SECTIONS = [
  [
    'Informations personnelles',
    [
      ['civilite', 'Civilité', 'select', ['Mme', 'M.']],
      ['prenom', 'Prénom', 'text', null, true],
      ['nom', 'Nom', 'text', null, true],
      ['date_naissance', 'Date de naissance', 'date'],
      ['nationalite', 'Nationalité'],
      ['telephone', 'Téléphone personnel', 'tel'],
      ['email_perso', 'E-mail personnel', 'email'],
      ['adresse', 'Adresse', 'text', null, false, true],
      ['contact_urgence', "Contact d'urgence", 'text', null, false, true],
    ],
  ],
  [
    'Banque et sécurité sociale',
    [
      ['iban', 'IBAN'],
      ['bic', 'BIC'],
      ['nir', 'N° de sécurité sociale (avec la clé)'],
    ],
  ],
  [
    'Informations professionnelles',
    [
      ['matricule', 'Matricule', 'text', null, true],
      ['fonction', 'Fonction'],
      ['contrat', 'Contrat', 'select', ['CDI', 'CDD', 'Alternance', 'Stage', 'Intérim']],
      ['date_entree', "Date d'entrée", 'date', null, true],
      ['fin_cdd', 'Fin de CDD', 'date'],
      ['temps_travail', 'Temps de travail', 'select', ['Forfait jours', 'Horaire']],
      ['salaire_annuel', 'Salaire brut annuel (€)', 'number'],
      ['email', 'E-mail professionnel', 'email'],
      ['role', 'Profil SIRH', 'select', ['salarie', 'manager', 'rh', 'securite']],
    ],
  ],
];

const FicheSalarie = () => {
  const { id } = useParams();
  const nouveau = id === 'nouveau';
  const navigate = useNavigate();
  const fiche = useApi(nouveau ? null : `/api/employes/${id}`);
  const referentiels = useApi('/api/parametres/referentiels', { services: [], sites: [] });
  const salaries = useApi('/api/employes', []);
  const [form, setForm] = useState({
    civilite: 'M.',
    contrat: 'CDI',
    temps_travail: 'Forfait jours',
    role: 'salarie',
  });
  const [erreurs, setErreurs] = useState([]);
  const [succes, setSucces] = useState('');

  useEffect(() => {
    if (fiche.data) setForm(fiche.data);
  }, [fiche.data]);

  const changer = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  // --- Enregistrement : les contrôles IBAN / NIR sont refaits côté serveur
  const enregistrer = (e) => {
    e.preventDefault();
    setErreurs([]);
    setSucces('');
    // Champs en lecture seule renvoyés par l'API : on ne les renvoie pas
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { historique, service, site, manager, photo, created_at: c, updated_at: u, ...donnees } = form;
    const requete = nouveau
      ? axios.post('/api/employes', donnees)
      : axios.put(`/api/employes/${id}`, donnees);
    requete
      .then((response) => {
        if (nouveau) navigate(`/rh/salaries/${response.data.id}`);
        else {
          setSucces('Fiche enregistrée.');
          fiche.reload();
        }
      })
      .catch((err) => setErreurs(err.response?.data?.erreurs || [messageErreur(err)]));
  };

  if (!nouveau && fiche.loading && !fiche.data) return <p>Chargement…</p>;
  if (fiche.error) return <p className="message message--error">{fiche.error}</p>;

  const champ = ([nom, libelle, type = 'text', options, requis, pleine]) => (
    <div key={nom} className={pleine ? 'full' : ''}>
      <label htmlFor={`f-${nom}`}>{libelle}</label>
      {type === 'select' ? (
        <select id={`f-${nom}`} name={nom} value={form[nom] || ''} onChange={changer}>
          {options.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      ) : (
        <input
          id={`f-${nom}`}
          name={nom}
          type={type}
          value={form[nom] ?? ''}
          onChange={changer}
          required={requis}
        />
      )}
    </div>
  );

  const liste = (nom, libelle, items, cle = 'nom') => (
    <div>
      <label htmlFor={`f-${nom}`}>{libelle}</label>
      <select id={`f-${nom}`} name={nom} value={form[nom] || ''} onChange={changer}>
        <option value="">—</option>
        {items.map((i) => (
          <option key={i.id} value={i.id}>
            {cle === 'personne' ? `${i.prenom} ${i.nom}` : i[cle]}
          </option>
        ))}
      </select>
    </div>
  );

  return (
    <div className="fiche-salarie">
      <div className="page-head">
        <div>
          <h1>{nouveau ? 'Nouveau salarié' : `${form.prenom || ''} ${form.nom || ''}`}</h1>
          {!nouveau && <p>Matricule {form.matricule}</p>}
        </div>
        <Link to="/rh/salaries" className="btn btn--ghost">
          Retour à la liste
        </Link>
      </div>

      {erreurs.map((m) => (
        <p key={m} className="message message--error">
          {m}
        </p>
      ))}
      {succes && <p className="message message--success">{succes}</p>}

      <form className="card" onSubmit={enregistrer}>
        {SECTIONS.map(([titre, champs]) => (
          <fieldset key={titre}>
            <legend>{titre}</legend>
            <div className="form-grid">
              {champs.map(champ)}
              {titre === 'Informations professionnelles' && (
                <>
                  {liste('service_id', 'Service', referentiels.data.services)}
                  {liste('site_id', 'Site', referentiels.data.sites)}
                  {liste(
                    'manager_id',
                    'Manager',
                    salaries.data.filter((s) => String(s.id) !== String(id)),
                    'personne'
                  )}
                </>
              )}
            </div>
          </fieldset>
        ))}
        <div className="actions">
          <button type="submit" className="btn btn--action">
            Enregistrer
          </button>
        </div>
      </form>

      {!nouveau && form.historique && (
        <section>
          <h2>Historique des modifications</h2>
          {form.historique.length === 0 ? (
            <p className="empty">Aucune modification enregistrée.</p>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Par</th>
                  <th>Champs modifiés</th>
                </tr>
              </thead>
              <tbody>
                {form.historique.map((h) => (
                  <tr key={h.created_at}>
                    <td>{fmtDate(String(h.created_at).slice(0, 10))}</td>
                    <td>{h.auteur}</td>
                    <td>{h.champs}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
    </div>
  );
};

export default FicheSalarie;
