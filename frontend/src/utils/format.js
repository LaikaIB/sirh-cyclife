const MOIS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

// AAAA-MM-JJ -> JJ/MM/AAAA
export const fmtDate = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '—');

// AAAA-MM -> « novembre 2026 »
export const fmtMois = (mois) => `${MOIS[Number(mois.slice(5, 7)) - 1]} ${mois.slice(0, 4)}`;

export const eur = (n) => Number(n || 0).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });

export const nombre = (n) => Number(n || 0).toLocaleString('fr-FR');

export const dose = (v) =>
  v === null || v === undefined || v === ''
    ? 'à définir'
    : Number(v).toLocaleString('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 });

export const aujourdhui = () => new Date().toISOString().slice(0, 10);

export const ajouterJours = (iso, n) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export const lundi = (iso) => ajouterJours(iso, -((new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7));

export const joursAvant = (iso) => Math.round((Date.parse(iso) - Date.parse(aujourdhui())) / 864e5);

// Message d'erreur lisible depuis une réponse axios
export const messageErreur = (err) => err?.response?.data?.error || 'Une erreur est survenue. Réessayez.';

export const CATEGORIES_DOSI = { A: 'A', B: 'B', N: 'Non classé', P: 'Public' };

export const TYPES_ABSENCE = {
  CP: 'Congés payés',
  RTT: 'RTT',
  TT: 'Télétravail',
  DEP: 'Déplacement',
  EVT: 'Absence autorisée',
  MAL: 'Arrêt maladie',
};
