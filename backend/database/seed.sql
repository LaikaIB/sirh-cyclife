-- =====================================================================
--  Données de référence indispensables (à lancer après schema.sql)
-- =====================================================================

INSERT INTO roles (code, libelle) VALUES
  ('salarie', 'Salarié'),
  ('manager', 'Manager'),
  ('rh', 'Administrateur RH'),
  ('securite', 'Responsable sécurité'),
  ('direction', 'Direction');

INSERT INTO services (nom) VALUES ('Études'), ('Projets'), ('RH'), ('QSE');
INSERT INTO sites (nom) VALUES ('Lyon'), ('Avignon');

-- Catalogue des formations importables (durées en mois ; NULL = à définir)
INSERT INTO formations_catalogue (code, libelle, trame, validite_mois, limitee_aptitude, variante, precision_requise, interne) VALUES
  ('RP1',   'RP niveau 1',                                               'CA',  36,   TRUE,  TRUE,  FALSE, FALSE),
  ('RP2',   'RP niveau 2',                                               'CA',  36,   TRUE,  TRUE,  FALSE, FALSE),
  ('SCN1',  'SCN niveau 1',                                              'CA',  48,   FALSE, FALSE, FALSE, FALSE),
  ('SCN2',  'SCN niveau 2',                                              'CA',  48,   FALSE, FALSE, FALSE, FALSE),
  ('CSQ',   'CSQ',                                                       'CA',  48,   FALSE, FALSE, FALSE, FALSE),
  ('RPI',   'Formation interne RP (responsable sécurité)',               'CA',  36,   TRUE,  FALSE, FALSE, TRUE),
  ('PP58',  'PP58',                                                      'TIH', 24,   FALSE, FALSE, FALSE, FALSE),
  ('EPVR',  'Port des équipements de protection des voies respiratoires', 'TIH', NULL, TRUE,  FALSE, TRUE,  FALSE),
  ('HARN',  'Port du harnais',                                           'TIH', NULL, TRUE,  FALSE, TRUE,  FALSE),
  ('ECHAF', 'Échafaudages',                                              'TIH', NULL, TRUE,  FALSE, TRUE,  FALSE),
  ('CACES', 'CACES',                                                     'TIH', NULL, TRUE,  FALSE, TRUE,  FALSE),
  ('ELEC',  'Habilitation électrique',                                   'TIH', NULL, FALSE, FALSE, TRUE,  FALSE);

-- Paramètres santé, sécurité, radioprotection
INSERT INTO parametres_ssr (cle, valeur) VALUES
  ('contraintes_dose', '{"A": null, "B": 0.5, "N": 0.1, "P": null}'),
  ('alerte_jours', '60'),
  ('revision_fie_mois', '12'),
  ('reference_fie', '"REF-FIE-001 Indice 01"');

-- Convention d'entreprise et indicateurs RH (modifiables par les RH)
INSERT INTO parametres_rh (cle, valeur) VALUES
  ('heures_jour', '8'),                      -- référence : 8 h par jour travaillé
  ('forfait_jours', '209'),                  -- cadres au forfait : 209 jours travaillés par an
  ('tt_max_semaine', '2'),                   -- télétravail : 2 j/semaine, au-delà validation par la Direction
  ('repas_plafond_midi', '25'),              -- déjeuner remboursé jusqu'à 25 €
  ('repas_plafond_soir', '35'),              -- dîner remboursé jusqu'à 35 € ; au-delà, validation par la Direction
  ('cible_absenteisme_jours', '4'),          -- cible de l'entreprise : 4 jours d'absence par salarié et par an
  ('types_absenteisme', '["MAL"]');          -- types d'absence comptés dans l'absentéisme

-- Projets / affaires de démonstration
INSERT INTO projets (code, libelle) VALUES
  ('INT', 'Interne : réunions, management'),
  ('FOR', 'Formation');
