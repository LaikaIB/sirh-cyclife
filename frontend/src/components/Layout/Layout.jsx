import { NavLink, Outlet } from 'react-router-dom';

import { getUser, logout, LIBELLES_ROLES, ROLES } from '../../utils/auth';

import './Layout.scss';

// Menu par profil : chaque profil voit son bloc métier, puis son espace personnel
const MENUS = {
  [ROLES.MANAGER]: {
    titre: 'Mon équipe',
    liens: [['/validations', 'Validations']],
  },
  [ROLES.RH]: {
    titre: 'Administration RH',
    liens: [
      ['/rh/indicateurs', 'Indicateurs'],
      ['/rh/convention', 'Convention d’entreprise'],
      ['/rh/salaries', 'Salariés'],
      ['/validations', 'Validations et contrôles'],
      ['/rh/paie', 'Préparation paie'],
      ['/rh/entretiens', 'Entretiens annuels'],
      ['/securite/fiches', 'Fiches d’exposition'],
      ['/securite/formations', 'Formations et habilitations'],
      ['/securite/parametres', 'Paramètres SSR'],
      ['/rh/communication', 'Communication interne'],
    ],
  },
  [ROLES.DIRECTION]: {
    titre: 'Direction',
    liens: [['/validations', 'Dérogations à valider']],
  },
  [ROLES.SECURITE]: {
    titre: 'Santé, sécurité, radioprotection',
    liens: [
      ['/securite/fiches', 'Fiches d’exposition'],
      ['/securite/formations', 'Formations et habilitations'],
      ['/securite/parametres', 'Paramètres SSR'],
    ],
  },
};

const PERSO = [
  ['/', 'Accueil'],
  ['/actualites', 'Actualités'],
  ['/temps', 'Feuilles de temps'],
  ['/absences', 'Congés et absences'],
  ['/planning', 'Mon planning'],
  ['/frais', 'Notes de frais'],
  ['/documents', 'Mes documents'],
  ['/formations', 'Mes formations'],
  ['/dossier', 'Mon dossier'],
  ['/entretien', 'Mon entretien'],
];

const Layout = () => {
  const user = getUser();
  const menu = MENUS[user.role];

  const lien = ([to, libelle]) => (
    <NavLink key={to} to={to} end={to === '/'} className="nav-link">
      {libelle}
    </NavLink>
  );

  return (
    <div className="layout">
      <header className="topbar">
        <div className="brand">
          <span className="brand-dot" />
          Cyclife Engineering <span className="brand-sub">· SIRH</span>
        </div>
        <div className="user">
          <span>
            {user.prenom} {user.nom}
            <small>{LIBELLES_ROLES[user.role]}</small>
          </span>
          <button type="button" className="btn btn--small logout" onClick={logout}>
            Se déconnecter
          </button>
        </div>
      </header>
      <div className="layout-body">
        <nav className="sidebar" aria-label="Navigation principale">
          {menu && (
            <>
              <p className="nav-group">{menu.titre}</p>
              {menu.liens.map(lien)}
            </>
          )}
          <p className="nav-group">Mon espace</p>
          {PERSO.map(lien)}
        </nav>
        <main className="main-container">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default Layout;
