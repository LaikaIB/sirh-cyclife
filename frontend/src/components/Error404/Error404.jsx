import { Link } from 'react-router-dom';

import '../Error403/Error403.scss';

const Error404 = () => (
  <div className="error-page">
    <h1>Page introuvable</h1>
    <p>Cette page n’existe pas ou a été déplacée.</p>
    <Link to="/" className="btn btn--primary">
      Retour à l’accueil
    </Link>
  </div>
);

export default Error404;
