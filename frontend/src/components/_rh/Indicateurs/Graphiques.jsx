import { useState } from 'react';

import './Graphiques.scss';

// Petits graphiques SVG sans dépendance : barres mensuelles, courbes cumulées, jauges.
// Une seule échelle par graphique ; les valeurs exactes sont au survol et dans les tableaux.

const MOIS_COURTS = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
];
export const moisCourt = (m) => MOIS_COURTS[Number(m.slice(5, 7)) - 1];
const fr = (n, d = 0) => Number(n || 0).toLocaleString('fr-FR', { maximumFractionDigits: d });

// Largeur du repère SVG : 640 pour un graphique en colonne, 1100 en pleine largeur (texte à taille constante)
const H = 220;
const M = { haut: 16, droite: 12, bas: 28, gauche: 52 };
const hauteurUtile = H - M.haut - M.bas;

// Graduation « ronde » de l'axe vertical
const graduations = (max) => {
  if (!max) return [0, 1];
  const pas = 10 ** Math.floor(Math.log10(max / 4));
  const unite = [1, 2, 2.5, 5, 10].map((k) => k * pas).find((p) => max / p <= 5);
  const n = Math.ceil(max / unite);
  return Array.from({ length: n + 1 }, (_, i) => i * unite);
};

const Axes = ({ ticks, y, L, unite = '' }) => (
  <g className="graph__axes">
    {ticks.map((t) => (
      <g key={t}>
        <line x1={M.gauche} x2={L - M.droite} y1={y(t)} y2={y(t)} />
        <text x={M.gauche - 8} y={y(t) + 4} textAnchor="end">
          {fr(t, 2)}
          {t === ticks[ticks.length - 1] && unite ? ` ${unite}` : ''}
        </text>
      </g>
    ))}
  </g>
);

// Infobulle positionnée au-dessus du point survolé
const Infobulle = ({ survol = null, L }) =>
  survol ? (
    <div
      className="graph__tooltip"
      style={{ left: `${(survol.x / L) * 100}%`, top: `${(survol.y / H) * 100}%` }}
    >
      <strong>{survol.titre}</strong>
      {survol.lignes.map((l) => (
        <span key={l}>{l}</span>
      ))}
    </div>
  ) : null;

// --- Barres mensuelles, avec un repère horizontal facultatif (ex. théorique)
export const BarresMensuelles = ({
  titre,
  donnees,
  unite = '',
  repere = false,
  libelleRepere = '',
  libelleValeur = 'Réalisé',
  largeur: L = 640,
}) => {
  const largeurUtile = L - M.gauche - M.droite;
  const [survol, setSurvol] = useState(null);
  const max = Math.max(...donnees.map((d) => Math.max(d.valeur, d.repere || 0)), 0);
  const ticks = graduations(max);
  const y = (v) => M.haut + hauteurUtile - (v / ticks[ticks.length - 1]) * hauteurUtile;
  const pas = largeurUtile / 12;
  const largeur = Math.min(28, pas * 0.6);

  return (
    <figure className="graph">
      <figcaption>{titre}</figcaption>
      <div className="graph__zone">
        <svg viewBox={`0 0 ${L} ${H}`} role="img" aria-label={titre}>
          <Axes ticks={ticks} y={y} L={L} unite={unite} />
          {donnees.map((d, i) => {
            const x = M.gauche + pas * i + (pas - largeur) / 2;
            const h = Math.max(0, y(0) - y(d.valeur));
            const r = Math.min(4, h / 2);
            return (
              <g
                key={d.mois}
                className="graph__barre"
                onMouseEnter={() =>
                  setSurvol({
                    x: x + largeur / 2,
                    y: y(d.valeur),
                    titre: d.libelle || moisCourt(d.mois),
                    lignes: d.infos,
                  })
                }
                onMouseLeave={() => setSurvol(null)}
              >
                <rect
                  className="graph__cible"
                  x={M.gauche + pas * i}
                  y={M.haut}
                  width={pas}
                  height={hauteurUtile}
                />
                <path
                  d={`M${x},${y(0)} v${-(h - r)} q0,${-r} ${r},${-r} h${largeur - 2 * r} q${r},0 ${r},${r} v${h - r} z`}
                />
                {repere && d.repere !== undefined && (
                  <line
                    className="graph__repere"
                    x1={x - 4}
                    x2={x + largeur + 4}
                    y1={y(d.repere)}
                    y2={y(d.repere)}
                  />
                )}
                <text className="graph__mois" x={M.gauche + pas * i + pas / 2} y={H - 8} textAnchor="middle">
                  {moisCourt(d.mois)}
                </text>
              </g>
            );
          })}
        </svg>
        <Infobulle survol={survol} L={L} />
      </div>
      {repere && (
        <div className="graph__legende">
          <span className="graph__puce graph__puce--barre" /> {libelleValeur}
          <span className="graph__puce graph__puce--repere" /> {libelleRepere}
        </div>
      )}
    </figure>
  );
};

// --- Courbes cumulées : réalisé (trait plein) et référence (pointillés : cible ou théorique)
export const CourbeCumul = ({
  titre,
  donnees,
  unite = '',
  libelleReel,
  libelleReference,
  alerteAuDessus = true,
  largeur: L = 640,
}) => {
  const largeurUtile = L - M.gauche - M.droite;
  const [survol, setSurvol] = useState(null);
  const max = Math.max(...donnees.map((d) => Math.max(d.reel, d.reference)), 0);
  const ticks = graduations(max);
  const y = (v) => M.haut + hauteurUtile - (v / ticks[ticks.length - 1]) * hauteurUtile;
  const pas = largeurUtile / 12;
  const x = (i) => M.gauche + pas * i + pas / 2;
  // La référence couvre les 12 mois ; le réalisé s'arrête au dernier mois connu
  const chemin = (cle) => donnees.map((d, i) => `${i ? 'L' : 'M'}${x(i)},${y(d[cle])}`).join(' ');
  const dernier = donnees[donnees.length - 1];
  const depasse =
    dernier && (alerteAuDessus ? dernier.reel > dernier.reference : dernier.reel < dernier.reference);

  return (
    <figure className="graph">
      <figcaption>{titre}</figcaption>
      <div className="graph__zone">
        <svg viewBox={`0 0 ${L} ${H}`} role="img" aria-label={titre}>
          <Axes ticks={ticks} y={y} L={L} unite={unite} />
          <path className="graph__ligne graph__ligne--reference" d={chemin('reference')} />
          <path className="graph__ligne" d={chemin('reel')} />
          {donnees.map((d, i) => (
            <g
              key={d.mois}
              onMouseEnter={() =>
                setSurvol({
                  x: x(i),
                  y: y(d.reel),
                  titre: moisCourt(d.mois),
                  lignes: [
                    `${libelleReel} : ${fr(d.reel, 2)} ${unite}`,
                    `${libelleReference} : ${fr(d.reference, 2)} ${unite}`,
                  ],
                })
              }
              onMouseLeave={() => setSurvol(null)}
            >
              <rect
                className="graph__cible"
                x={x(i) - pas / 2}
                y={M.haut}
                width={pas}
                height={hauteurUtile}
              />
              {survol && survol.titre === moisCourt(d.mois) && (
                <line className="graph__curseur" x1={x(i)} x2={x(i)} y1={M.haut} y2={y(0)} />
              )}
              <circle
                className={`graph__point ${i === donnees.length - 1 && depasse ? 'graph__point--alerte' : ''}`}
                cx={x(i)}
                cy={y(d.reel)}
                r={i === donnees.length - 1 ? 5 : 3.5}
              />
              <text className="graph__mois" x={x(i)} y={H - 8} textAnchor="middle">
                {moisCourt(d.mois)}
              </text>
            </g>
          ))}
        </svg>
        <Infobulle survol={survol} L={L} />
      </div>
      <div className="graph__legende">
        <span className="graph__puce graph__puce--ligne" /> {libelleReel}
        <span className="graph__puce graph__puce--reference" /> {libelleReference}
      </div>
    </figure>
  );
};

// --- Jauge horizontale : part réalisée, part engagée et repère (ex. prorata de l'année)
export const Jauge = ({ realise, engage = 0, total, repere = null, libelle }) => {
  const pct = (v) => `${Math.min(100, total ? (v / total) * 100 : 0)}%`;
  return (
    <div className="jauge" role="img" aria-label={libelle}>
      <span className="jauge__realise" style={{ width: pct(realise) }} />
      {engage > 0 && <span className="jauge__engage" style={{ width: pct(engage) }} />}
      {repere !== null && <span className="jauge__repere" style={{ left: `${Math.min(100, repere)}%` }} />}
    </div>
  );
};
