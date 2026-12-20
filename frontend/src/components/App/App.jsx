import { Routes, Route, Navigate } from 'react-router-dom';

import { getUser, ROLES } from '../../utils/auth';

// --- COMPOSANTS COMMUNS
import Layout from '../Layout/Layout';
import Connexion from '../Connexion/Connexion';
import Accueil from '../Accueil/Accueil';
import Actualites from '../Actualites/Actualites';
import FeuillesTemps from '../FeuillesTemps/FeuillesTemps';
import Absences from '../Absences/Absences';
import MesDocuments from '../MesDocuments/MesDocuments';
import MesFormations from '../MesFormations/MesFormations';
import EnConstruction from '../EnConstruction/EnConstruction';

// --- COMPOSANTS MANAGER
import Validations from '../_manager/Validations/Validations';
import NotesFrais from '../NotesFrais/NotesFrais';

// --- COMPOSANTS ADMINISTRATEUR RH
import Convention from '../_rh/Convention/Convention';
import Indicateurs from '../_rh/Indicateurs/Indicateurs';
import Salaries from '../_rh/Salaries/Salaries';
import FicheSalarie from '../_rh/Salaries/FicheSalarie/FicheSalarie';

// --- COMPOSANTS RESPONSABLE SÉCURITÉ
import FichesExposition from '../_securite/FichesExposition/FichesExposition';

// --- COMPOSANTS ERREURS
import Error403 from '../Error403/Error403';
import Error404 from '../Error404/Error404';

import './App.scss';

const { MANAGER, RH, SECURITE, DIRECTION } = ROLES;

// --- Route protégée : connexion obligatoire, et rôle autorisé si "roles" est précisé
const Protegee = ({ roles, children }) => {
  const user = getUser();
  if (!user) return <Navigate to="/connexion" replace />;
  if (roles && !roles.includes(user.role)) return <Error403 />;
  return children;
};

const App = () => (
  <div className="App">
    <Routes>
      <Route path="/connexion" element={<Connexion />} />

      <Route
        element={
          <Protegee>
            <Layout />
          </Protegee>
        }
      >
        {/* Espace personnel : tous les profils */}
        <Route index element={<Accueil />} />
        <Route path="actualites" element={<Actualites />} />
        <Route path="temps" element={<FeuillesTemps />} />
        <Route path="absences" element={<Absences />} />
        <Route path="planning" element={<EnConstruction titre="Mon planning" />} />
        <Route path="frais" element={<NotesFrais />} />
        <Route path="documents" element={<MesDocuments />} />
        <Route path="formations" element={<MesFormations />} />
        <Route path="dossier" element={<EnConstruction titre="Mon dossier" />} />
        <Route path="entretien" element={<EnConstruction titre="Mon entretien annuel" />} />

        {/* Manager (et RH par délégation) */}
        <Route
          path="validations"
          element={
            <Protegee roles={[MANAGER, RH, DIRECTION]}>
              <Validations />
            </Protegee>
          }
        />

        {/* Administrateur RH */}
        <Route
          path="rh/convention"
          element={
            <Protegee roles={[RH]}>
              <Convention />
            </Protegee>
          }
        />
        <Route
          path="rh/indicateurs"
          element={
            <Protegee roles={[RH]}>
              <Indicateurs />
            </Protegee>
          }
        />
        <Route
          path="rh/salaries"
          element={
            <Protegee roles={[RH]}>
              <Salaries />
            </Protegee>
          }
        />
        <Route
          path="rh/salaries/:id"
          element={
            <Protegee roles={[RH]}>
              <FicheSalarie />
            </Protegee>
          }
        />
        <Route
          path="rh/paie"
          element={
            <Protegee roles={[RH]}>
              <EnConstruction titre="Préparation de la paie" />
            </Protegee>
          }
        />
        <Route
          path="rh/entretiens"
          element={
            <Protegee roles={[RH]}>
              <EnConstruction titre="Entretiens annuels" />
            </Protegee>
          }
        />
        <Route
          path="rh/communication"
          element={
            <Protegee roles={[RH]}>
              <EnConstruction titre="Communication interne" />
            </Protegee>
          }
        />

        {/* Responsable sécurité (et RH pour la consultation) */}
        <Route
          path="securite/fiches"
          element={
            <Protegee roles={[SECURITE, RH]}>
              <FichesExposition />
            </Protegee>
          }
        />
        <Route
          path="securite/formations"
          element={
            <Protegee roles={[SECURITE, RH]}>
              <EnConstruction titre="Formations et habilitations" />
            </Protegee>
          }
        />
        <Route
          path="securite/parametres"
          element={
            <Protegee roles={[SECURITE, RH]}>
              <EnConstruction titre="Paramètres SSR" />
            </Protegee>
          }
        />

        <Route path="*" element={<Error404 />} />
      </Route>
    </Routes>
  </div>
);

export default App;
