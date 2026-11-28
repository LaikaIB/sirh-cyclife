import { Link } from 'react-router-dom';

import './Error403.scss';

const Error403 = () => (
  <div className="error-page">
    <h1>Accès refusé</h1>
    <p>Votre profil ne permet pas d’accéder à cette page.</p>
    <Link to="/" className="btn btn--primary">
      Retour à l’accueil
    </Link>
  </div>
);

export default Error403;
