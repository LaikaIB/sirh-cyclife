-- =====================================================================
--  SIRH Cyclife Engineering : schéma PostgreSQL
--  Le script peut être relancé, mais IL EFFACE LES DONNÉES EXISTANTES.
-- =====================================================================

DROP TABLE IF EXISTS journal_acces, parametres_rh, budgets, parametres_ssr, fiches_exposition, titres, aptitudes,
  formations_salaries, formations_catalogue, actualites_lectures, actualites, demandes_formation,
  entretiens, signatures, documents, primes, periodes_paie, notes_frais, compteurs, absences,
  lignes_temps, feuilles_temps, projets, historique_employes, employes, sites, services, roles CASCADE;

-- ------------------------------------------------------------------ RÉFÉRENTIELS
CREATE TABLE roles (
  code VARCHAR(20) PRIMARY KEY,
  libelle VARCHAR(100) NOT NULL
);

CREATE TABLE services (
  id SERIAL PRIMARY KEY,
  nom VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE sites (
  id SERIAL PRIMARY KEY,
  nom VARCHAR(100) NOT NULL UNIQUE
);

-- ------------------------------------------------------------------ SALARIÉS
CREATE TABLE employes (
  id SERIAL PRIMARY KEY,
  nni VARCHAR(20) NOT NULL UNIQUE,
  password VARCHAR(255),                      -- hash bcrypt ; NULL = pas encore de compte
  role VARCHAR(20) NOT NULL DEFAULT 'salarie' REFERENCES roles(code),
  -- identité et coordonnées
  civilite VARCHAR(5),
  prenom VARCHAR(100) NOT NULL,
  nom VARCHAR(100) NOT NULL,
  date_naissance DATE,
  nationalite VARCHAR(60),
  adresse TEXT,
  telephone VARCHAR(30),
  email_perso VARCHAR(255),
  contact_urgence VARCHAR(255),
  photo VARCHAR(255),
  -- données sensibles (accès RH ; NIR également pour la sécurité)
  iban VARCHAR(34),
  bic VARCHAR(11),
  nir VARCHAR(15),
  -- poste et contrat
  fonction VARCHAR(150),
  service_id INT REFERENCES services(id) ON DELETE SET NULL,
  site_id INT REFERENCES sites(id) ON DELETE SET NULL,
  manager_id INT REFERENCES employes(id) ON DELETE SET NULL,
  contrat VARCHAR(20) NOT NULL DEFAULT 'CDI' CHECK (contrat IN ('CDI', 'CDD', 'Alternance', 'Stage', 'Intérim')),
  date_entree DATE NOT NULL,
  fin_cdd DATE,
  -- Forfait jours (cadres : jours travaillés, plafond annuel de la convention) ou horaire (référence en heures par jour)
  temps_travail VARCHAR(20) NOT NULL DEFAULT 'Forfait jours' CHECK (temps_travail IN ('Forfait jours', 'Horaire')),
  salaire_annuel NUMERIC(10, 2),
  email VARCHAR(255) UNIQUE,
  competences JSONB NOT NULL DEFAULT '[]',     -- [{ "nom": "...", "niveau": 1..4 }]
  date_sortie DATE,                           -- renseignée au départ : sert au calcul des effectifs
  actif BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_employes_manager ON employes(manager_id);

CREATE TABLE historique_employes (
  id SERIAL PRIMARY KEY,
  employe_id INT NOT NULL REFERENCES employes(id) ON DELETE CASCADE,
  auteur_id INT REFERENCES employes(id) ON DELETE SET NULL,
  champs TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ------------------------------------------------------------------ TEMPS
CREATE TABLE projets (
  id SERIAL PRIMARY KEY,
  code VARCHAR(20) NOT NULL UNIQUE,
  libelle VARCHAR(200) NOT NULL,
  actif BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE feuilles_temps (
  id SERIAL PRIMARY KEY,
  employe_id INT NOT NULL REFERENCES employes(id) ON DELETE CASCADE,
  semaine DATE NOT NULL,                      -- lundi de la semaine
  statut VARCHAR(20) NOT NULL DEFAULT 'brouillon' CHECK (statut IN ('brouillon', 'soumise', 'validee', 'refusee')),
  commentaire TEXT,
  valide_par INT REFERENCES employes(id) ON DELETE SET NULL,
  valide_le TIMESTAMP,
  UNIQUE (employe_id, semaine)
);

CREATE TABLE lignes_temps (
  id SERIAL PRIMARY KEY,
  feuille_id INT NOT NULL REFERENCES feuilles_temps(id) ON DELETE CASCADE,
  projet_id INT REFERENCES projets(id) ON DELETE SET NULL,
  activite VARCHAR(50) NOT NULL DEFAULT 'Études',
  lun NUMERIC(4, 2) NOT NULL DEFAULT 0,
  mar NUMERIC(4, 2) NOT NULL DEFAULT 0,
  mer NUMERIC(4, 2) NOT NULL DEFAULT 0,
  jeu NUMERIC(4, 2) NOT NULL DEFAULT 0,
  ven NUMERIC(4, 2) NOT NULL DEFAULT 0
);

-- ------------------------------------------------------------------ ABSENCES
CREATE TABLE absences (
  id SERIAL PRIMARY KEY,
  employe_id INT NOT NULL REFERENCES employes(id) ON DELETE CASCADE,
  type VARCHAR(5) NOT NULL CHECK (type IN ('CP', 'RTT', 'TT', 'DEP', 'EVT', 'MAL')),
  debut DATE NOT NULL,
  fin DATE NOT NULL,
  demi_journee VARCHAR(2) CHECK (demi_journee IN ('AM', 'PM')),
  motif TEXT,
  statut VARCHAR(20) NOT NULL DEFAULT 'attente' CHECK (statut IN ('attente', 'validee', 'refusee', 'annulee', 'annulation')),
  -- Niveau de validation : la Direction pour les dérogations (télétravail au-delà du plafond hebdomadaire)
  validation VARCHAR(20) NOT NULL DEFAULT 'manager' CHECK (validation IN ('manager', 'direction')),
  commentaire TEXT,
  valide_par INT REFERENCES employes(id) ON DELETE SET NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (fin >= debut)
);
CREATE INDEX idx_absences_employe ON absences(employe_id, debut);

CREATE TABLE compteurs (
  employe_id INT NOT NULL REFERENCES employes(id) ON DELETE CASCADE,
  type VARCHAR(5) NOT NULL CHECK (type IN ('CP', 'RTT')),
  periode VARCHAR(9) NOT NULL,                -- ex. "2026-2027" pour les CP, "2026" pour les RTT
  acquis NUMERIC(5, 2) NOT NULL DEFAULT 0,
  report NUMERIC(5, 2) NOT NULL DEFAULT 0,
  PRIMARY KEY (employe_id, type, periode)
);

-- ------------------------------------------------------------------ FRAIS ET PAIE
CREATE TABLE notes_frais (
  id SERIAL PRIMARY KEY,
  employe_id INT NOT NULL REFERENCES employes(id) ON DELETE CASCADE,
  type VARCHAR(20) NOT NULL CHECK (type IN ('Transport', 'IK', 'Repas', 'Hôtel', 'Train', 'Taxi', 'Autre')),
  date_frais DATE NOT NULL,
  montant_ttc NUMERIC(10, 2) NOT NULL DEFAULT 0,
  montant_rembourse NUMERIC(10, 2) NOT NULL DEFAULT 0,
  repas VARCHAR(5) CHECK (repas IN ('midi', 'soir')),  -- frais de repas : déjeuner ou dîner
  plafond NUMERIC(10, 2),                             -- plafond de la convention appliqué au repas
  -- Niveau de validation : la Direction pour un repas au-delà du plafond
  validation VARCHAR(20) NOT NULL DEFAULT 'manager' CHECK (validation IN ('manager', 'direction')),
  km INT,
  puissance_fiscale INT,
  description TEXT,
  projet_id INT REFERENCES projets(id) ON DELETE SET NULL,
  justificatif VARCHAR(255),
  statut VARCHAR(20) NOT NULL DEFAULT 'brouillon' CHECK (statut IN ('brouillon', 'soumise', 'validee', 'controlee', 'refusee')),
  commentaire TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE periodes_paie (
  mois CHAR(7) PRIMARY KEY,                   -- AAAA-MM
  statut VARCHAR(20) NOT NULL DEFAULT 'ouverte' CHECK (statut IN ('ouverte', 'verrouillee', 'exportee', 'publiee'))
);

CREATE TABLE primes (
  employe_id INT NOT NULL REFERENCES employes(id) ON DELETE CASCADE,
  mois CHAR(7) NOT NULL,
  montant NUMERIC(10, 2) NOT NULL,
  PRIMARY KEY (employe_id, mois)
);

-- ------------------------------------------------------------------ DOCUMENTS ET SIGNATURES
CREATE TABLE documents (
  id SERIAL PRIMARY KEY,
  employe_id INT NOT NULL REFERENCES employes(id) ON DELETE CASCADE,
  nom VARCHAR(255) NOT NULL,
  categorie VARCHAR(60) NOT NULL,             -- Bulletin de paie, Contrat, Attestation de formation, Aptitude médicale, TIH, Carnet d'accès, Fiche d'exposition...
  fichier VARCHAR(255),                       -- chemin relatif dans backend/uploads
  fichier_nom_origine VARCHAR(255),
  date_document DATE NOT NULL DEFAULT CURRENT_DATE,
  statut VARCHAR(20) NOT NULL DEFAULT 'archive' CHECK (statut IN ('archive', 'en_signature', 'signe', 'remplace')),
  mention TEXT,                               -- texte signé (ex. « Je reconnais avoir bien reçu l'avis du ... »)
  ref_type VARCHAR(30),                       -- objet métier lié : fiche_exposition, titre, aptitude, formation...
  ref_id INT,
  created_by INT REFERENCES employes(id) ON DELETE SET NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_documents_employe ON documents(employe_id, categorie);

CREATE TABLE signatures (
  id SERIAL PRIMARY KEY,
  document_id INT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  signataire_id INT NOT NULL REFERENCES employes(id) ON DELETE CASCADE,
  ordre INT NOT NULL,
  signe_le TIMESTAMP,
  preuve TEXT,                                -- identifiant de transaction du prestataire eIDAS
  UNIQUE (document_id, signataire_id)
);

-- ------------------------------------------------------------------ ENTRETIENS ET FORMATION
CREATE TABLE entretiens (
  id SERIAL PRIMARY KEY,
  employe_id INT NOT NULL REFERENCES employes(id) ON DELETE CASCADE,
  manager_id INT REFERENCES employes(id) ON DELETE SET NULL,
  annee INT NOT NULL,
  statut VARCHAR(20) NOT NULL DEFAULT 'a_preparer' CHECK (statut IN ('a_preparer', 'sal_ok', 'mgr_ok', 'signe')),
  auto_evaluation JSONB,
  evaluation_manager JSONB,
  document_id INT REFERENCES documents(id) ON DELETE SET NULL,
  UNIQUE (employe_id, annee)
);

CREATE TABLE demandes_formation (
  id SERIAL PRIMARY KEY,
  employe_id INT NOT NULL REFERENCES employes(id) ON DELETE CASCADE,
  titre VARCHAR(200) NOT NULL,
  organisme VARCHAR(200),
  cout NUMERIC(10, 2) NOT NULL DEFAULT 0,
  objectif TEXT,
  origine VARCHAR(30) NOT NULL DEFAULT 'Demande',
  statut VARCHAR(20) NOT NULL DEFAULT 'demandee' CHECK (statut IN ('demandee', 'favorable', 'defavorable', 'acceptee', 'refusee', 'realisee')),
  annee_budget INT NOT NULL DEFAULT EXTRACT(YEAR FROM CURRENT_DATE),  -- exercice sur lequel le coût est imputé
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ------------------------------------------------------------------ COMMUNICATION INTERNE
CREATE TABLE actualites (
  id SERIAL PRIMARY KEY,
  titre VARCHAR(120) NOT NULL,
  categorie VARCHAR(30) NOT NULL,
  destinataires VARCHAR(100) NOT NULL DEFAULT 'Tous', -- Tous, un service ou un site
  date_publication DATE NOT NULL DEFAULT CURRENT_DATE,
  chapeau VARCHAR(220) NOT NULL,
  contenu TEXT NOT NULL,
  image VARCHAR(255),
  a_la_une BOOLEAN NOT NULL DEFAULT FALSE,
  accuse_requis BOOLEAN NOT NULL DEFAULT FALSE,
  statut VARCHAR(20) NOT NULL DEFAULT 'brouillon' CHECK (statut IN ('brouillon', 'publie')),
  auteur_id INT REFERENCES employes(id) ON DELETE SET NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE actualites_lectures (
  actualite_id INT NOT NULL REFERENCES actualites(id) ON DELETE CASCADE,
  employe_id INT NOT NULL REFERENCES employes(id) ON DELETE CASCADE,
  lu_le TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  accuse_le TIMESTAMP,
  PRIMARY KEY (actualite_id, employe_id)
);

-- ------------------------------------------------------------------ SANTÉ, SÉCURITÉ, RADIOPROTECTION
CREATE TABLE formations_catalogue (
  code VARCHAR(10) PRIMARY KEY,
  libelle VARCHAR(150) NOT NULL,
  trame VARCHAR(3) NOT NULL CHECK (trame IN ('CA', 'TIH')),   -- CA = carnet d'accès (RP), TIH = titre individuel d'habilitation
  validite_mois INT,                                           -- NULL = durée à définir
  limitee_aptitude BOOLEAN NOT NULL DEFAULT FALSE,
  variante BOOLEAN NOT NULL DEFAULT FALSE,                     -- formation initiale / recyclage
  precision_requise BOOLEAN NOT NULL DEFAULT FALSE,            -- catégorie CACES, symboles électriques, équipement...
  interne BOOLEAN NOT NULL DEFAULT FALSE                       -- délivrée par le responsable sécurité
);

CREATE TABLE formations_salaries (
  id SERIAL PRIMARY KEY,
  employe_id INT NOT NULL REFERENCES employes(id) ON DELETE CASCADE,
  code VARCHAR(10) NOT NULL REFERENCES formations_catalogue(code),
  precision TEXT,
  variante VARCHAR(30),
  date_realisation DATE NOT NULL,
  date_fin_validite DATE,
  organisme VARCHAR(200),
  statut VARCHAR(20) NOT NULL DEFAULT 'valide' CHECK (statut IN ('valide', 'attente')),
  document_id INT REFERENCES documents(id) ON DELETE SET NULL,
  created_by INT REFERENCES employes(id) ON DELETE SET NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_formations_employe ON formations_salaries(employe_id, code);

CREATE TABLE aptitudes (
  id SERIAL PRIMARY KEY,
  employe_id INT NOT NULL REFERENCES employes(id) ON DELETE CASCADE,
  type_document VARCHAR(100) NOT NULL,
  date_visite DATE NOT NULL,
  date_fin_validite DATE NOT NULL,            -- saisie à la main d'après l'avis du médecin du travail
  conclusion VARCHAR(60),                     -- visible des RH uniquement
  document_id INT REFERENCES documents(id) ON DELETE SET NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (date_fin_validite > date_visite)
);

CREATE TABLE titres (
  id SERIAL PRIMARY KEY,
  employe_id INT NOT NULL REFERENCES employes(id) ON DELETE CASCADE,
  trame VARCHAR(3) NOT NULL CHECK (trame IN ('CA', 'TIH')),
  date_delivrance DATE NOT NULL,
  valable_jusqu_au DATE,
  elements JSONB NOT NULL,                    -- instantané des formations reprises
  profil JSONB,                               -- instantané du profil radiologique (carnet d'accès)
  aptitude JSONB,
  observations TEXT,
  statut VARCHAR(20) NOT NULL DEFAULT 'actif' CHECK (statut IN ('actif', 'remplace')),
  emetteur_id INT REFERENCES employes(id) ON DELETE SET NULL,
  document_id INT REFERENCES documents(id) ON DELETE SET NULL
);

CREATE TABLE fiches_exposition (
  id SERIAL PRIMARY KEY,
  employe_id INT NOT NULL REFERENCES employes(id) ON DELETE CASCADE,
  version INT NOT NULL,
  statut VARCHAR(20) NOT NULL DEFAULT 'brouillon' CHECK (statut IN ('brouillon', 'en_signature', 'signee', 'remplacee')),
  categorie CHAR(1) NOT NULL CHECK (categorie IN ('A', 'B', 'N', 'P')),
  contrainte_dose NUMERIC(6, 3) NOT NULL,     -- mSv sur 12 mois glissants
  sir BOOLEAN NOT NULL DEFAULT FALSE,
  donnees JSONB NOT NULL,                     -- lieux, risques, surveillance, EPI, commentaires (échelle 0 à 4)
  evaluateur_id INT REFERENCES employes(id) ON DELETE SET NULL,
  manager_id INT REFERENCES employes(id) ON DELETE SET NULL,
  date_evaluation DATE NOT NULL DEFAULT CURRENT_DATE,
  date_signature DATE,
  correction_demandee TEXT,
  document_id INT REFERENCES documents(id) ON DELETE SET NULL,
  UNIQUE (employe_id, version)
);

CREATE TABLE parametres_ssr (
  cle VARCHAR(50) PRIMARY KEY,
  valeur JSONB NOT NULL
);

-- ------------------------------------------------------------------ INDICATEURS RH
-- Budgets annuels : le consommé est calculé (demandes de formation, notes de frais)
CREATE TABLE budgets (
  annee INT NOT NULL,
  poste VARCHAR(30) NOT NULL CHECK (poste IN ('Formation', 'Frais de déplacement')),
  montant NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (montant >= 0),
  PRIMARY KEY (annee, poste)
);

-- Paramètres de la convention d'entreprise et des indicateurs (heures par jour, forfait jours, télétravail, repas, cible d'absentéisme)
CREATE TABLE parametres_rh (
  cle VARCHAR(50) PRIMARY KEY,
  valeur JSONB NOT NULL
);

-- ------------------------------------------------------------------ TRAÇABILITÉ
CREATE TABLE journal_acces (
  id SERIAL PRIMARY KEY,
  employe_id INT REFERENCES employes(id) ON DELETE CASCADE,
  auteur_id INT REFERENCES employes(id) ON DELETE SET NULL,
  action VARCHAR(100) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
