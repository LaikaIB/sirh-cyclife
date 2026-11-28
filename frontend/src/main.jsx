import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import axios from 'axios';

import App from './components/App/App';
import { getToken, logout } from './utils/auth';

import './styles/index.scss';

// URL de l'API : vide en développement (le proxy Vite redirige /api vers le backend),
// à renseigner via VITE_API_URL si le backend est sur un autre domaine.
axios.defaults.baseURL = import.meta.env.VITE_API_URL || '';

// Le token JWT accompagne toutes les requêtes
axios.interceptors.request.use((config) => {
  const token = getToken();
  if (token) {
    // eslint-disable-next-line no-param-reassign
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Session expirée : retour à la connexion (sauf sur la route de connexion elle-même)
axios.interceptors.response.use(
  (response) => response,
  (error) => {
    const url = error.config?.url || '';
    if (error.response?.status === 401 && !url.includes('/auth/login') && getToken()) {
      logout();
    }
    return Promise.reject(error);
  }
);

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);
