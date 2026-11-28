import './EnConstruction.scss';

// Écran provisoire : le comportement attendu est décrit dans la maquette (dossier docs/) et le cahier des charges
const EnConstruction = ({ titre }) => (
  <div className="en-construction">
    <div className="page-head">
      <div>
        <h1>{titre}</h1>
      </div>
    </div>
    <p className="empty">
      Écran à développer. Le comportement attendu est décrit dans la maquette (<code>docs/index.html</code>)
      et dans le cahier des charges.
    </p>
  </div>
);

export default EnConstruction;
