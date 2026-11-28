# SIRH Cyclife Engineering · prototype

Maquette interactive du futur SIRH de Cyclife Engineering : un seul fichier `index.html`, sans serveur ni dépendance à installer.

## Lancer la maquette

Ouvrir `index.html` dans un navigateur. Les données de démonstration sont fictives et enregistrées dans le navigateur (bouton « Réinitialiser la démo » pour repartir de zéro).

## Profils de démonstration

| Profil | Personne | Principaux écrans |
| --- | --- | --- |
| Salarié | Thomas Leroy | Temps, congés, planning, frais, documents, formations, entretien |
| Manager | Claire Martin | Validations, planning d’équipe, entretiens |
| Administrateur RH | Sophie Durand | Salariés, paie, entretiens, formation, documents, formations et habilitations, communication interne |
| Responsable sécurité | Nicolas Garnier | Fiches d’exposition, formations et habilitations, TIH et carnet d’accès, paramètres SSR |

## Périmètre fonctionnel

- Feuilles de temps hebdomadaires, congés, RTT, télétravail, déplacements, compteurs, planning et extraction CSV
- Notes de frais (transport, indemnités kilométriques, justificatifs), préparation des variables de paie et publication des bulletins
- Dossier salarié (photo, RIB, n° de sécurité sociale avec contrôles de clé, historique des modifications)
- Entretiens annuels et exploitation RH, demandes de formation
- Documents avec signature électronique par code SMS, export PDF et Word
- Communication interne avec accusés de lecture
- Santé, sécurité, radioprotection : fiches individuelles d’exposition versionnées, formations réglementaires, aptitudes médicales, TIH et carnet d’accès

## Points ouverts

Voir le cahier des charges : trame de SCN, CSQ et PP58, durées de validité restant à définir, contraintes de dose A et Public, valeurs officielles de la charte EDF.
