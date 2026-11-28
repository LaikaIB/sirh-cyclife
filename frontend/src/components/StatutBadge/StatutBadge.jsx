import './StatutBadge.scss';

// Libellé et couleur de chaque statut métier
const STATUTS = {
  brouillon: ['Brouillon', 'mute'],
  soumise: ['Soumise', 'warning'],
  attente: ['En attente', 'warning'],
  validee: ['Validée', 'success'],
  refusee: ['Refusée', 'error'],
  controlee: ['Contrôlée', 'success'],
  annulee: ['Annulée', 'mute'],
  annulation: ['Annulation demandée', 'warning'],
  en_signature: ['En signature', 'warning'],
  signe: ['Signé', 'success'],
  signee: ['Signée', 'success'],
  archive: ['Archivé', 'mute'],
  remplace: ['Remplacé', 'mute'],
  remplacee: ['Remplacée', 'mute'],
  a_faire: ['À faire', 'error'],
  a_revoir: ['À revoir', 'warning'],
  valide: ['Valide', 'success'],
  expiree: ['Expirée', 'error'],
  a_renouveler: ['À renouveler', 'warning'],
  sans_echeance: ['Sans échéance', 'mute'],
  publie: ['Publié', 'success'],
};

const StatutBadge = ({ statut, libelle }) => {
  const [texte, ton] = STATUTS[statut] || [statut, 'mute'];
  return <span className={`badge badge--${ton}`}>{libelle || texte}</span>;
};

export default StatutBadge;
