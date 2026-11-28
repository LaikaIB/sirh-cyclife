// Outils de dates au format ISO (AAAA-MM-JJ), sans décalage de fuseau horaire

const toDate = (iso) => new Date(`${iso}T12:00:00Z`);
const toIso = (d) => d.toISOString().slice(0, 10);

const ajouterJours = (iso, n) => {
  const d = toDate(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return toIso(d);
};

const ajouterMois = (iso, n) => {
  const [y, m, j] = iso.split('-').map(Number);
  return toIso(new Date(Date.UTC(y, m - 1 + n, j)));
};

// Dernier jour du mois "AAAA-MM"
const finDeMois = (mois) => {
  const [y, m] = mois.split('-').map(Number);
  return toIso(new Date(Date.UTC(y, m, 0)));
};

const lundi = (iso) => ajouterJours(iso, -((toDate(iso).getUTCDay() + 6) % 7));

// --- Jours fériés en France métropolitaine (Pâques par l'algorithme de Meeus)
const paques = (annee) => {
  const a = annee % 19;
  const b = Math.floor(annee / 100);
  const c = annee % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mois = Math.floor((h + l - 7 * m + 114) / 31);
  const jour = ((h + l - 7 * m + 114) % 31) + 1;
  return `${annee}-${String(mois).padStart(2, '0')}-${String(jour).padStart(2, '0')}`;
};

const joursFeries = (annee) => {
  const p = paques(annee);
  return [
    `${annee}-01-01`, ajouterJours(p, 1), `${annee}-05-01`, `${annee}-05-08`, ajouterJours(p, 39),
    ajouterJours(p, 50), `${annee}-07-14`, `${annee}-08-15`, `${annee}-11-01`, `${annee}-11-11`, `${annee}-12-25`,
  ];
};

const estOuvre = (iso) => {
  const jour = toDate(iso).getUTCDay();
  return jour > 0 && jour < 6 && !joursFeries(Number(iso.slice(0, 4))).includes(iso);
};

const joursOuvres = (debut, fin) => {
  let n = 0;
  for (let d = debut; d <= fin; d = ajouterJours(d, 1)) if (estOuvre(d)) n += 1;
  return n;
};

module.exports = { ajouterJours, ajouterMois, finDeMois, lundi, joursFeries, estOuvre, joursOuvres, toIso };
