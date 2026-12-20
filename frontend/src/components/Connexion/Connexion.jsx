import axios from 'axios';
import { useState } from 'react';
import { Navigate } from 'react-router-dom';

import { getUser, setToken } from '../../utils/auth';
import { messageErreur } from '../../utils/format';

import './Connexion.scss';

const Connexion = () => {
  const [form, setForm] = useState({ matricule: '', password: '' });
  const [erreur, setErreur] = useState('');
  const [envoi, setEnvoi] = useState(false);

  if (getUser()) return <Navigate to="/" replace />;

  // --- Champs contrôlés du formulaire
  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm({ ...form, [name]: value });
  };

  // --- Connexion
  const handleSubmit = (e) => {
    e.preventDefault();
    setEnvoi(true);
    setErreur('');
    axios
      .post('/api/auth/login', form)
      .then((response) => {
        setToken(response.data.token);
        window.location.assign('/');
      })
      .catch((err) => setErreur(messageErreur(err)))
      .finally(() => setEnvoi(false));
  };

  return (
    <div className="connexion-container">
      <div className="connexion-card">
        <div className="brand">
          <span className="brand-dot" />
          Exemple SA · SIRH
        </div>
        <h1>Se connecter</h1>
        <form onSubmit={handleSubmit}>
          <label htmlFor="matricule">Matricule</label>
          <input
            id="matricule"
            name="matricule"
            value={form.matricule}
            onChange={handleChange}
            autoComplete="username"
            required
          />
          <label htmlFor="password">Mot de passe</label>
          <input
            id="password"
            name="password"
            type="password"
            value={form.password}
            onChange={handleChange}
            autoComplete="current-password"
            required
          />
          {erreur && <p className="message message--error">{erreur}</p>}
          <button type="submit" className="btn btn--primary" disabled={envoi}>
            {envoi ? 'Connexion…' : 'Se connecter'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default Connexion;
