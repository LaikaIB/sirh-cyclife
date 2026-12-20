# SIRH : maquette témoin

Système d'information RH générique, présenté pour une entreprise fictive (« Exemple SA ») : temps, absences, frais, paie, dossier salarié, entretiens, documents signés, communication interne et suivi santé, sécurité, radioprotection.

Les noms, données et couleurs sont fictifs : pour un déploiement, adapter la palette (`frontend/src/styles/_variables.scss`, variables CSS de `docs/index.html`), le nom de l'entreprise et les paramètres de la convention.

## Technologies utilisées
- Front : React.JS (Vite), SCSS
- Back : Node.JS, Express
- Base de données : PostgreSQL
- Authentification : JWT (matricule + mot de passe)

## Structure du dépôt

```
sirh/
├── backend/            API Express
│   ├── app.js          déclaration des routes /api/...
│   ├── server.js       démarrage du serveur
│   ├── db.js           connexion PostgreSQL (pool + transactions)
│   ├── config/         upload des fichiers (multer)
│   ├── controllers/    logique métier, un fichier par module
│   ├── routes/         routes Express et contrôle des rôles
│   ├── middleware/     authentification JWT et profils
│   ├── services/       règles partagées (signatures, échéances SSR)
│   ├── utils/          dates, jours fériés, contrôles IBAN / NIR
│   ├── database/       schema.sql (tables) et seed.sql (référentiels)
│   ├── scripts/        init-db.js, create-user.js
│   └── uploads/        fichiers déposés (non versionnés)
├── frontend/           application React
│   └── src/
│       ├── components/ un dossier par écran (.jsx + .scss) ; _manager, _rh, _securite pour les écrans réservés
│       ├── hooks/      useApi (chargement des données)
│       ├── styles/     variables (palette neutre à remplacer par la charte de l'entreprise), reset, styles communs
│       └── utils/      authentification, formats
└── docs/               maquette interactive (index.html) : référence fonctionnelle
```

## Installation

### Base de données
1. Créer une base PostgreSQL (ex. `bd_sirh`)
2. Configurer `backend/.env` (voir plus bas), puis depuis `backend/` : `npm run db:init`
   Ce script exécute `database/schema.sql` puis `database/seed.sql` (rôles, services, sites, catalogue des formations, paramètres SSR). **Il efface les données existantes.**

### Backend/
1. Installer les dépendances : `npm install`
2. Copier `.env.example` en `.env` et renseigner **JWT_SECRET** (chaîne longue et aléatoire) et les accès à la base (`DB_*` ou `DATABASE_URL`). Ne jamais versionner `.env`.
3. Créer le premier compte RH : `npm run create-user -- <matricule> <Prénom> <Nom> rh <mot_de_passe>`
4. Lancer le serveur : `npm run dev` (nodemon) ou `npm start` → http://localhost:3000/api/health

### Frontend/
1. Installer les dépendances : `yarn install`
2. Lancer en développement : `yarn dev` (le proxy Vite redirige `/api` vers `http://localhost:3000`)
3. Variables d'environnement (`frontend/.env`, voir `.env.example`) :
   - `VITE_API_URL` : URL du backend uniquement s'il est déployé sur un autre domaine

### VS Code
Ouvrir le dossier racine : les extensions conseillées (ESLint, Prettier…) sont proposées automatiquement (`.vscode/extensions.json`) et le formatage se fait à l'enregistrement.

## Profils

| Rôle (`role`) | Accès |
| --- | --- |
| `salarie` | Ses temps, absences, frais, documents, formations, actualités |
| `manager` | + validations et planning de son équipe directe |
| `rh` | Administration complète : salariés, paie, entretiens, documents, aptitudes, communication |
| `direction` | Valide les dérogations à la convention : télétravail au-delà du plafond hebdomadaire, repas au-delà du plafond de remboursement |
| `securite` | Fiches d'exposition, formations et habilitations, TIH / carnet d'accès, paramètres SSR. Pas de rémunération, de RIB, de coordonnées personnelles ni de conclusions médicales |

## API (principales routes)

| Module | Routes |
| --- | --- |
| Authentification | `POST /api/auth/login`, `GET /api/auth/me`, `PUT /api/auth/password` |
| Salariés | `GET/POST /api/employes`, `GET/PUT /api/employes/:id`, `PUT /api/employes/:id/photo` |
| Absences | `GET /api/absences/mine`, `GET /api/absences/planning`, `POST /api/absences`, `PUT /api/absences/:id/annuler`, `GET /api/absences/a-valider`, `PUT /api/absences/:id/decision` |
| Temps | `GET/PUT /api/temps/semaine`, `GET /api/temps/projets`, `GET /api/temps/a-valider`, `PUT /api/temps/:id/decision` |
| Frais | `GET /api/frais/mine`, `POST /api/frais`, `PUT /api/frais/soumettre`, `GET /api/frais/a-traiter`, `PUT /api/frais/:id/decision` |
| Documents | `GET /api/documents/mine`, `GET /api/documents/:id/fichier`, `POST /api/documents`, `POST /api/documents/:id/code`, `POST /api/documents/:id/signer` |
| Formations | `GET/PUT /api/formations/catalogue`, `GET /api/formations/employe/:id`, `POST /api/formations`, `POST /api/formations/session-interne`, `POST /api/formations/titres` |
| Aptitudes | `POST /api/aptitudes`, `GET /api/aptitudes/employe/:id` |
| Fiches d'exposition | `GET /api/fiches-exposition/etat`, `GET/POST /api/fiches-exposition`, `PUT /api/fiches-exposition/:id`, `POST /api/fiches-exposition/:id/envoyer`, `POST /api/fiches-exposition/:id/correction` |
| Actualités | `GET /api/actualites`, `POST /api/actualites/:id/lecture`, `GET /api/actualites/admin`, `POST/PUT/DELETE /api/actualites/...` |
| Paramètres | `GET /api/parametres/referentiels`, `GET/PUT /api/parametres/ssr` |
| Indicateurs RH | `GET /api/indicateurs?annee=AAAA`, `PUT /api/indicateurs/budgets` |
| Convention d'entreprise | `GET /api/parametres/convention` (tous), `PUT /api/parametres/convention` (RH) |

## Avancement

Écrans branchés sur l'API : connexion, accueil, actualités (lecture et accusé), feuilles de temps, congés et absences, mes documents (signature par code SMS), mes formations, validations manager / RH, indicateurs RH (formation, budgets, heures, absentéisme), liste et fiche salarié (RH), état des fiches d'exposition.

À développer (comportement décrit dans `docs/index.html` et le cahier des charges) : planning, notes de frais (écran), dossier personnel, entretiens annuels, préparation de la paie, communication interne (administration), formulaire détaillé de la fiche d'exposition, imports d'attestations et d'aptitudes, TIH / carnet d'accès, paramètres SSR, génération PDF / Word des documents.

## Convention d'entreprise
Paramètres modifiables par les RH (écran « Convention d'entreprise », table `parametres_rh`) :

| Règle | Valeur par défaut | Effet |
| --- | --- | --- |
| Référence horaire | 8 h par jour | Contrôle des feuilles de temps et heures attendues des salariés horaires |
| Forfait jours des cadres | 209 jours par an | Suivi des jours travaillés et des repos à poser (indicateurs RH) |
| Télétravail | 2 jours par semaine | Au-delà : motif obligatoire, validation uniquement par la Direction |
| Repas | 25 € le midi, 35 € le soir | Remboursés jusqu'au plafond ; au-delà, motif obligatoire et la Direction rembourse le réel, plafonne ou refuse |

Le temps de travail d'un salarié est `Forfait jours` (cadres) ou `Horaire`.

## Indicateurs RH
- **Formation** : part des salariés formés dans l'année, habilitations à jour (date la plus restrictive), échéances proches, heures déclarées sur l'affaire `FOR`.
- **Budgets** : budget annuel saisi par les RH (formation, frais de déplacement) ; engagé = demandes de formation acceptées et notes validées par le manager ; réalisé = formations réalisées et notes contrôlées par les RH.
- **Forfait jours** : jours travaillés de chaque cadre, reste du forfait de 209 jours (proratisé en cas d'entrée ou de sortie), repos à poser d'ici la fin de l'année comparés aux congés déjà posés.
- **Heures travaillées** (salariés horaires) : heures des feuilles de temps soumises ou validées (formation comprise), par mois et en cumul, comparées aux heures attendues : jours ouvrés hors congés, RTT, absences autorisées et arrêts validés × 8 h. L'écart révèle les feuilles manquantes ou les heures supplémentaires.
- **Absentéisme** : jours ouvrés d'arrêt maladie validés par salarié, comparés à la cible de l'entreprise de 4 j/salarié/an (modifiable, comme les types d'absence comptés). Le détail est agrégé par service, sans données nominatives.

## Sécurité : points à traiter avant la mise en production
- **Signature électronique** : le code SMS est simulé (`controllers/documentsController.js`, codes en mémoire, renvoyés par l'API hors production). Brancher un prestataire certifié eIDAS.
- **Notifications** : les envois e-mail / Teams sont marqués `TODO` dans les contrôleurs.
- **Hébergement des fichiers** : `backend/uploads/` est local ; prévoir un stockage chiffré et sauvegardé.
- **Données sensibles** : chiffrer IBAN et NIR au repos ; réaliser l'AIPD et informer le CSE avant le déploiement.

## Maquette
`docs/index.html` est la maquette interactive (sans serveur). Avec GitHub Pages réglé sur la branche `main` et le dossier `/docs`, elle est en ligne à l'adresse https://laikaib.github.io/sirh-template/.
