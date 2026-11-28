// Contrôles de saisie partagés (mêmes règles que la maquette)

// --- N° de sécurité sociale : 15 caractères, clé = 97 - (13 premiers chiffres mod 97)
//     Corse : 2A et 2B sont remplacés par 19 et 18 pour le calcul.
const nirValide = (valeur) => {
  const s = String(valeur || '').replace(/\s/g, '').toUpperCase();
  if (!/^[12]\d{4}(\d{2}|2A|2B)\d{8}$/.test(s)) return false;
  const dep = s.slice(5, 7);
  const base = s.slice(0, 5) + (dep === '2A' ? '19' : dep === '2B' ? '18' : dep) + s.slice(7, 13);
  const cle = String(97n - (BigInt(base) % 97n)).padStart(2, '0');
  return cle === s.slice(13);
};

// --- Le NIR correspond-il à l'année et au mois de naissance (AAAA-MM-JJ) ?
const nirCoherentNaissance = (nir, dateNaissance) => {
  const s = String(nir || '').replace(/\s/g, '');
  if (!dateNaissance) return true;
  return s.slice(1, 5) === dateNaissance.slice(2, 4) + dateNaissance.slice(5, 7);
};

// --- IBAN : contrôle modulo 97 (norme ISO 13616)
const ibanValide = (valeur) => {
  const s = String(valeur || '').replace(/\s/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s)) return false;
  const chiffres = (s.slice(4) + s.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  return BigInt(chiffres) % 97n === 1n;
};

// --- Masquage pour les profils qui ne doivent pas voir la valeur complète
const masquerIban = (v) => (v ? `${v.slice(0, 4)} •••• •••• •••• •••• ${v.slice(-4)}` : null);
const masquerNir = (v) => (v ? `${v.slice(0, 5)} •• ••• ••• ••` : null);

module.exports = { nirValide, nirCoherentNaissance, ibanValide, masquerIban, masquerNir };
