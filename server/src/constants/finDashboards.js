// R30 (2026-12-03), the client: « chaque dashboard est spécifique, pas de
// dashboard standard ». The dashboards of each public, as the référentiel
// names them (« FINCLUDIA Référentiel Unique Professionnels Commerce
// Diaspora », tab 10_TABLEAUX): their ids, their indicators in their order.
// `source` names the figure of finBusinessDashboards.service.js that answers
// it; `null` is an indicator the platform does not follow yet — shown
// « non calculé » with what it needs, never as a zero (NULL ≠ 0).
// Generated from the référentiel; edit the référentiel's mapping, not by hand.
// test.txt « partiel » (2026-12-19): 32 more indicators answered from data already entered (finMoreIndicators.service.js).
// R41-04 (2026-12-09): the PME and PMI indicators « pas encore suivis » are now answered (debts, simplified
// accounting, risk register, projects, tax calendar, financing file, cost centres): see moreFigures().
// test.txt D2 (2026-12-16): an indicator followed for one public is answered the same way for every public that
// names it; and the figures the client names per public (auto-entrepreneur threshold and provision, PMI capacity,
// scrap and work orders, startup MRR and attrition, micro-importation unit cost and damage) are now answered.
export const PUBLIC_DASHBOARDS = {
  "PUB-01": [
    {
      "id": "TDB-001",
      "indicateurs": [
        {
          "cle": "honoraires_emis",
          "source": "caFacture"
        },
        {
          "cle": "honoraires_encaisses",
          "source": "encaissements"
        },
        {
          "cle": "encaissements_rapproches",
          "source": "encaissementsRapproches"
        },
        {
          "cle": "charges_reglees",
          "source": "decaissements"
        },
        {
          "cle": "creances_echues",
          "source": "echu"
        },
        {
          "cle": "tresorerie_libre",
          "source": "tresorerieDisponible"
        },
        {
          "cle": "provision_indicative",
          "source": null
        }
      ]
    },
    {
      "id": "TDB-002",
      "indicateurs": [
        {
          "cle": "ca_par_prestation",
          "source": "caFacture"
        },
        {
          "cle": "volumes",
          "source": "volumeVentes"
        },
        {
          "cle": "honoraires_moyens",
          "source": "honorairesMoyens"
        },
        {
          "cle": "croissance_homogene",
          "source": null
        },
        {
          "cle": "part_premier_segment",
          "source": "concentration"
        },
        {
          "cle": "part_clients_recurrents",
          "source": "partClientsRecurrents"
        }
      ]
    },
    {
      "id": "TDB-003",
      "indicateurs": [
        {
          "cle": "creances_030_jours",
          "source": "creances0_30"
        },
        {
          "cle": "creances_3160_jours",
          "source": "creances31_60"
        },
        {
          "cle": "creances_61_jours",
          "source": "creances61"
        },
        {
          "cle": "delai_moyen",
          "source": "delaiClients"
        },
        {
          "cle": "paiements_partiels",
          "source": "paiementsPartiels"
        },
        {
          "cle": "litiges",
          "source": "litiges"
        }
      ]
    },
    {
      "id": "TDB-004",
      "indicateurs": [
        {
          "cle": "couts_directs",
          "source": "coutsVariables"
        },
        {
          "cle": "charges_fixes",
          "source": "chargesFixes"
        },
        {
          "cle": "marge_par_prestation",
          "source": "contribution"
        },
        {
          "cle": "part_couts_personnel",
          "source": "partCoutsPersonnel"
        },
        {
          "cle": "marge_contributive",
          "source": "contribution"
        },
        {
          "cle": "ecart_aux_objectifs",
          "source": "budget"
        }
      ]
    },
    {
      "id": "TDB-005",
      "indicateurs": [
        {
          "cle": "cash_initial",
          "source": "tresorerieDisponible"
        },
        {
          "cle": "minimum_13_semaines",
          "source": "besoin13"
        },
        {
          "cle": "date_de_tension",
          "source": null
        },
        {
          "cle": "reserve_charges",
          "source": "reserveMois"
        },
        {
          "cle": "service_dette_previsionnel",
          "source": "echeances12Mois"
        },
        {
          "cle": "retour_equipement",
          "source": null
        }
      ]
    },
    {
      "id": "TDB-021",
      "indicateurs": [
        {
          "cle": "ca_facture",
          "source": "caFacture"
        },
        {
          "cle": "ca_encaisse",
          "source": "encaissements"
        },
        {
          "cle": "encaissements_rapproches",
          "source": "encaissementsRapproches"
        },
        {
          "cle": "evolution",
          "source": "croissance"
        }
      ]
    },
    {
      "id": "TDB-022",
      "indicateurs": [
        {
          "cle": "cash_actuel",
          "source": "tresorerieDisponible"
        },
        {
          "cle": "flux_net",
          "source": "tresorerie"
        },
        {
          "cle": "minimum_futur",
          "source": "besoin13"
        }
      ]
    },
    {
      "id": "TDB-023",
      "indicateurs": [
        {
          "cle": "charges_fixes",
          "source": "chargesFixes"
        },
        {
          "cle": "variables",
          "source": "chargesVariables"
        },
        {
          "cle": "contribution",
          "source": "contribution"
        }
      ]
    },
    {
      "id": "TDB-024",
      "indicateurs": [
        {
          "cle": "budget",
          "source": "budget"
        },
        {
          "cle": "avancement",
          "source": "projetsAvancement"
        },
        {
          "cle": "depenses",
          "source": "decaissements"
        },
        {
          "cle": "retard",
          "source": "projetsEnRetard"
        }
      ]
    },
    {
      "id": "TDB-025",
      "indicateurs": [
        {
          "cle": "echeances",
          "source": "obligations30"
        },
        {
          "cle": "obligations",
          "source": "obligationsEnRetard"
        },
        {
          "cle": "pieces_manquantes",
          "source": "piecesManquantes"
        }
      ]
    },
    {
      "id": "TDB-026",
      "indicateurs": [
        {
          "cle": "indice_de_progression",
          "source": null
        },
        {
          "cle": "5_dimensions",
          "source": null
        }
      ]
    },
    {
      "id": "TDB-027",
      "indicateurs": [
        {
          "cle": "impayes",
          "source": "echu"
        },
        {
          "cle": "top_clients",
          "source": "concentration"
        },
        {
          "cle": "delai",
          "source": "delaiClients"
        }
      ]
    },
    {
      "id": "TDB-028",
      "indicateurs": [
        {
          "cle": "marge_client_mission_et_seuil",
          "source": "seuil"
        }
      ]
    }
  ],
  "PUB-02": [
    {
      "id": "TDB-006",
      "indicateurs": [
        {
          "cle": "ca_facture",
          "source": "caFacture"
        },
        {
          "cle": "ca_encaisse",
          "source": "encaissements"
        },
        {
          "cle": "encaissements_rapproches",
          "source": "encaissementsRapproches"
        },
        {
          "cle": "depenses_payees",
          "source": "decaissements"
        },
        {
          "cle": "creances",
          "source": "creances"
        },
        {
          "cle": "provision_indicative",
          "source": "aeProvision"
        },
        {
          "cle": "progression_seuil",
          "source": "aeSeuil"
        }
      ]
    },
    {
      "id": "TDB-007",
      "indicateurs": [
        {
          "cle": "nombre_factures",
          "source": "nombreFactures"
        },
        {
          "cle": "delai_encaisse",
          "source": "delaiMoyen"
        },
        {
          "cle": "part_non_payee",
          "source": "partNonPayee"
        },
        {
          "cle": "ca_recurrent",
          "source": "mrr"
        },
        {
          "cle": "retards",
          "source": "echu"
        },
        {
          "cle": "avoirs",
          "source": "avoirs"
        }
      ]
    },
    {
      "id": "TDB-008",
      "indicateurs": [
        {
          "cle": "charges_par_famille",
          "source": "chargesParFamille"
        },
        {
          "cle": "marge_brute_estimee",
          "source": "marge"
        },
        {
          "cle": "cout_par_mission",
          "source": null
        },
        {
          "cle": "resultat_de_gestion",
          "source": "resultatGestion"
        },
        {
          "cle": "poids_couts_fixes",
          "source": "poidsCoutsFixes"
        },
        {
          "cle": "reserve_cash",
          "source": "reserveMois"
        }
      ]
    },
    {
      "id": "TDB-009",
      "indicateurs": [
        {
          "cle": "echeances_a_30_jours",
          "source": "obligations30"
        },
        {
          "cle": "pieces_manquantes",
          "source": "piecesManquantes"
        },
        {
          "cle": "regles_a_valider",
          "source": null
        },
        {
          "cle": "marge_sous_seuil",
          "source": null
        },
        {
          "cle": "cotisations",
          "source": "aeCotisations"
        },
        {
          "cle": "justificatifs",
          "source": "projetsJustifie"
        }
      ]
    },
    {
      "id": "TDB-010",
      "indicateurs": [
        {
          "cle": "stabilite_encaissement",
          "source": "stabiliteEncaissement"
        },
        {
          "cle": "concentration_clients",
          "source": "concentration"
        },
        {
          "cle": "tresorerie_13_semaines",
          "source": "besoin13"
        },
        {
          "cle": "completude_passeport",
          "source": null
        },
        {
          "cle": "besoin_declare",
          "source": null
        },
        {
          "cle": "scenarios_couts",
          "source": null
        }
      ]
    },
    {
      "id": "TDB-029",
      "indicateurs": [
        {
          "cle": "ca_facture",
          "source": "caFacture"
        },
        {
          "cle": "ca_encaisse",
          "source": "encaissements"
        },
        {
          "cle": "encaissements_rapproches",
          "source": "encaissementsRapproches"
        },
        {
          "cle": "evolution",
          "source": "croissance"
        }
      ]
    },
    {
      "id": "TDB-030",
      "indicateurs": [
        {
          "cle": "cash_actuel",
          "source": "tresorerieDisponible"
        },
        {
          "cle": "flux_net",
          "source": "tresorerie"
        },
        {
          "cle": "minimum_futur",
          "source": "besoin13"
        }
      ]
    },
    {
      "id": "TDB-031",
      "indicateurs": [
        {
          "cle": "charges_fixes",
          "source": "chargesFixes"
        },
        {
          "cle": "variables",
          "source": "chargesVariables"
        },
        {
          "cle": "contribution",
          "source": "contribution"
        }
      ]
    },
    {
      "id": "TDB-032",
      "indicateurs": [
        {
          "cle": "budget",
          "source": "budget"
        },
        {
          "cle": "avancement",
          "source": "projetsAvancement"
        },
        {
          "cle": "depenses",
          "source": "decaissements"
        },
        {
          "cle": "retard",
          "source": "projetsEnRetard"
        }
      ]
    },
    {
      "id": "TDB-033",
      "indicateurs": [
        {
          "cle": "echeances",
          "source": "obligations30"
        },
        {
          "cle": "obligations",
          "source": "obligationsEnRetard"
        },
        {
          "cle": "pieces_manquantes",
          "source": "piecesManquantes"
        }
      ]
    },
    {
      "id": "TDB-034",
      "indicateurs": [
        {
          "cle": "indice_de_progression",
          "source": null
        },
        {
          "cle": "5_dimensions",
          "source": null
        }
      ]
    },
    {
      "id": "TDB-035",
      "indicateurs": [
        {
          "cle": "impayes",
          "source": "echu"
        },
        {
          "cle": "top_clients",
          "source": "concentration"
        },
        {
          "cle": "delai",
          "source": "delaiClients"
        }
      ]
    },
    {
      "id": "TDB-036",
      "indicateurs": [
        {
          "cle": "marge_client_mission_et_seuil",
          "source": "seuil"
        }
      ]
    }
  ],
  "PUB-06": [
    {
      "id": "TDB-011",
      "indicateurs": [
        {
          "cle": "ca_et_croissance",
          "source": "caFacture"
        },
        {
          "cle": "marge_brute",
          "source": "marge"
        },
        {
          "cle": "tresorerie_disponible",
          "source": "tresorerieDisponible"
        },
        {
          "cle": "bfr",
          "source": "bfr"
        },
        {
          "cle": "dso",
          "source": "delaiClients"
        },
        {
          "cle": "dpo",
          "source": "delaiFournisseurs"
        },
        {
          "cle": "dio",
          "source": "rotationStock"
        },
        {
          "cle": "dscr",
          "source": "couvertureDette"
        },
        {
          "cle": "cash_13_semaines",
          "source": "besoin13"
        },
        {
          "cle": "budget_reel",
          "source": "budget"
        },
        {
          "cle": "3_actions",
          "source": null
        }
      ]
    },
    {
      "id": "TDB-012",
      "indicateurs": [
        {
          "cle": "ca_net",
          "source": "caFacture"
        },
        {
          "cle": "cout_des_ventes",
          "source": "coutDesVentes"
        },
        {
          "cle": "marge_brute",
          "source": "marge"
        },
        {
          "cle": "resultat_operationnel",
          "source": "resultatOperationnel"
        },
        {
          "cle": "resultat_net",
          "source": "resultatNet"
        },
        {
          "cle": "marge_client_produit",
          "source": "marge"
        }
      ]
    },
    {
      "id": "TDB-013",
      "indicateurs": [
        {
          "cle": "bfr_par_poste",
          "source": "bfr"
        },
        {
          "cle": "dso",
          "source": "delaiClients"
        },
        {
          "cle": "dpo",
          "source": "delaiFournisseurs"
        },
        {
          "cle": "dio",
          "source": "rotationStock"
        },
        {
          "cle": "creances_echues",
          "source": "echu"
        },
        {
          "cle": "concentration_top_client",
          "source": "concentration"
        },
        {
          "cle": "ccc",
          "source": "cycleTresorerie"
        },
        {
          "cle": "scenario_dso_10j",
          "source": "scenarioDso10"
        }
      ]
    },
    {
      "id": "TDB-014",
      "indicateurs": [
        {
          "cle": "budget_realise",
          "source": "budget"
        },
        {
          "cle": "ecart",
          "source": "budget"
        },
        {
          "cle": "evolution_prevision",
          "source": null
        },
        {
          "cle": "risque_liquidite",
          "source": "semainesEnTension"
        },
        {
          "cle": "risque_clients",
          "source": "creances61"
        },
        {
          "cle": "risque_change",
          "source": "exposeChange"
        },
        {
          "cle": "plans_suivis",
          "source": "plansSuivis"
        }
      ]
    },
    {
      "id": "TDB-015",
      "indicateurs": [
        {
          "cle": "dette_totale",
          "source": "detteFinanciere"
        },
        {
          "cle": "echeances_12_mois",
          "source": "echeances12Mois"
        },
        {
          "cle": "dscr",
          "source": "couvertureDette"
        },
        {
          "cle": "besoin_de_financement",
          "source": "besoin13"
        },
        {
          "cle": "factures_candidates",
          "source": "facturesCandidates"
        },
        {
          "cle": "completude_dossier",
          "source": "completudeDossier"
        }
      ]
    },
    {
      "id": "TDB-067",
      "indicateurs": [
        {
          "cle": "ca_facture",
          "source": "caFacture"
        },
        {
          "cle": "ca_encaisse",
          "source": "encaissements"
        },
        {
          "cle": "encaissements_rapproches",
          "source": "encaissementsRapproches"
        },
        {
          "cle": "evolution",
          "source": "croissance"
        }
      ]
    },
    {
      "id": "TDB-068",
      "indicateurs": [
        {
          "cle": "cash_actuel",
          "source": "tresorerieDisponible"
        },
        {
          "cle": "flux_net",
          "source": "tresorerie"
        },
        {
          "cle": "minimum_futur",
          "source": "besoin13"
        }
      ]
    },
    {
      "id": "TDB-069",
      "indicateurs": [
        {
          "cle": "charges_fixes",
          "source": "chargesFixes"
        },
        {
          "cle": "variables",
          "source": "chargesVariables"
        },
        {
          "cle": "contribution",
          "source": "contribution"
        }
      ]
    },
    {
      "id": "TDB-070",
      "indicateurs": [
        {
          "cle": "budget",
          "source": "budget"
        },
        {
          "cle": "avancement",
          "source": "projetsAvancement"
        },
        {
          "cle": "depenses",
          "source": "decaissements"
        },
        {
          "cle": "retard",
          "source": "projetsEnRetard"
        }
      ]
    },
    {
      "id": "TDB-071",
      "indicateurs": [
        {
          "cle": "echeances",
          "source": "obligations30"
        },
        {
          "cle": "obligations",
          "source": "obligationsEnRetard"
        },
        {
          "cle": "pieces_manquantes",
          "source": "piecesManquantes"
        }
      ]
    },
    {
      "id": "TDB-072",
      "indicateurs": [
        {
          "cle": "indice_de_progression",
          "source": null
        },
        {
          "cle": "5_dimensions",
          "source": null
        }
      ]
    },
    {
      "id": "TDB-073",
      "indicateurs": [
        {
          "cle": "bfr",
          "source": "bfr"
        },
        {
          "cle": "frn",
          "source": "fondsDeRoulement"
        },
        {
          "cle": "dso",
          "source": "delaiClients"
        },
        {
          "cle": "dpo",
          "source": "delaiFournisseurs"
        },
        {
          "cle": "dio",
          "source": "rotationStock"
        }
      ]
    },
    {
      "id": "TDB-074",
      "indicateurs": [
        {
          "cle": "liquidite",
          "source": "liquidite"
        },
        {
          "cle": "solvabilite",
          "source": "solvabilite"
        },
        {
          "cle": "rentabilite",
          "source": "rentabiliteNette"
        }
      ]
    },
    {
      "id": "TDB-075",
      "indicateurs": [
        {
          "cle": "prevu_realise_atterrissage",
          "source": "budget"
        }
      ]
    },
    {
      "id": "TDB-076",
      "indicateurs": [
        {
          "cle": "ebe",
          "source": "ebe"
        },
        {
          "cle": "ebe_reconstitue",
          "source": "ebeReconstitue"
        },
        {
          "cle": "marge_nette",
          "source": "marge"
        },
        {
          "cle": "financement",
          "source": "detteFinanciere"
        },
        {
          "cle": "risques",
          "source": "risquesEleves"
        }
      ]
    },
    {
      "id": "TDB-077",
      "indicateurs": [
        {
          "cle": "cout_par_client_produit_projet",
          "source": "coutsCentres"
        }
      ]
    }
  ],
  "PUB-07": [
    {
      "id": "TDB-016",
      "indicateurs": [
        {
          "cle": "ca_et_marge",
          "source": "caFacture"
        },
        {
          "cle": "cout_de_revient",
          "source": "pmiCoutMatiereUnitaire"
        },
        {
          "cle": "cadence",
          "source": "cadence"
        },
        {
          "cle": "utilisation_capacite",
          "source": "pmiUtilisation"
        },
        {
          "cle": "taux_rebut",
          "source": "pmiRebut"
        },
        {
          "cle": "stocks",
          "source": "stock"
        },
        {
          "cle": "bfr",
          "source": "bfr"
        },
        {
          "cle": "cash",
          "source": "tresorerieDisponible"
        },
        {
          "cle": "of_en_retard",
          "source": "pmiOfRetard"
        }
      ]
    },
    {
      "id": "TDB-017",
      "indicateurs": [
        {
          "cle": "of_ouverts",
          "source": "pmiOfOuverts"
        },
        {
          "cle": "unites_prevues",
          "source": "pmiUnitesPrevues"
        },
        {
          "cle": "unites_conformes",
          "source": "pmiUnitesConformes"
        },
        {
          "cle": "heures_ligne",
          "source": "heuresLigne"
        },
        {
          "cle": "capacite_libre",
          "source": "capaciteLibre"
        },
        {
          "cle": "goulot_principal",
          "source": null
        }
      ]
    },
    {
      "id": "TDB-018",
      "indicateurs": [
        {
          "cle": "taux_rebut",
          "source": "pmiRebut"
        },
        {
          "cle": "heures_retouche",
          "source": null
        },
        {
          "cle": "cout_pertes",
          "source": "coutPertes"
        },
        {
          "cle": "ecart_matiere",
          "source": null
        },
        {
          "cle": "ecart_cout_unitaire",
          "source": "pmiEcartStandard"
        },
        {
          "cle": "marge_produit",
          "source": "marge"
        }
      ]
    },
    {
      "id": "TDB-019",
      "indicateurs": [
        {
          "cle": "stock_matieres",
          "source": "stock"
        },
        {
          "cle": "encours",
          "source": "pmiOfOuverts"
        },
        {
          "cle": "produits_finis",
          "source": null
        },
        {
          "cle": "dio",
          "source": "rotationStock"
        },
        {
          "cle": "ruptures_critiques",
          "source": "rupturesCritiques"
        },
        {
          "cle": "fournisseur_dependant",
          "source": "fournisseurDependant"
        },
        {
          "cle": "bfr",
          "source": "bfr"
        }
      ]
    },
    {
      "id": "TDB-020",
      "indicateurs": [
        {
          "cle": "capex_planifie",
          "source": "pmiCapex"
        },
        {
          "cle": "cash_13_semaines",
          "source": "besoin13"
        },
        {
          "cle": "retours_projets",
          "source": null
        },
        {
          "cle": "economies_energie",
          "source": "economiesEnergie"
        },
        {
          "cle": "couts_maintenance",
          "source": "coutsMaintenance"
        },
        {
          "cle": "couverture_dette",
          "source": "couvertureDette"
        }
      ]
    },
    {
      "id": "TDB-078",
      "indicateurs": [
        {
          "cle": "ca_facture",
          "source": "caFacture"
        },
        {
          "cle": "ca_encaisse",
          "source": "encaissements"
        },
        {
          "cle": "encaissements_rapproches",
          "source": "encaissementsRapproches"
        },
        {
          "cle": "evolution",
          "source": "croissance"
        }
      ]
    },
    {
      "id": "TDB-079",
      "indicateurs": [
        {
          "cle": "cash_actuel",
          "source": "tresorerieDisponible"
        },
        {
          "cle": "flux_net",
          "source": "tresorerie"
        },
        {
          "cle": "minimum_futur",
          "source": "besoin13"
        }
      ]
    },
    {
      "id": "TDB-080",
      "indicateurs": [
        {
          "cle": "charges_fixes",
          "source": "chargesFixes"
        },
        {
          "cle": "variables",
          "source": "chargesVariables"
        },
        {
          "cle": "contribution",
          "source": "contribution"
        }
      ]
    },
    {
      "id": "TDB-081",
      "indicateurs": [
        {
          "cle": "budget",
          "source": "budget"
        },
        {
          "cle": "avancement",
          "source": "projetsAvancement"
        },
        {
          "cle": "depenses",
          "source": "decaissements"
        },
        {
          "cle": "retard",
          "source": "projetsEnRetard"
        }
      ]
    },
    {
      "id": "TDB-082",
      "indicateurs": [
        {
          "cle": "echeances",
          "source": "obligations30"
        },
        {
          "cle": "obligations",
          "source": "obligationsEnRetard"
        },
        {
          "cle": "pieces_manquantes",
          "source": "piecesManquantes"
        }
      ]
    },
    {
      "id": "TDB-083",
      "indicateurs": [
        {
          "cle": "indice_de_progression",
          "source": null
        },
        {
          "cle": "5_dimensions",
          "source": null
        }
      ]
    },
    {
      "id": "TDB-084",
      "indicateurs": [
        {
          "cle": "bfr",
          "source": "bfr"
        },
        {
          "cle": "frn",
          "source": "fondsDeRoulement"
        },
        {
          "cle": "dso",
          "source": "delaiClients"
        },
        {
          "cle": "dpo",
          "source": "delaiFournisseurs"
        },
        {
          "cle": "dio",
          "source": "rotationStock"
        }
      ]
    },
    {
      "id": "TDB-085",
      "indicateurs": [
        {
          "cle": "liquidite",
          "source": "liquidite"
        },
        {
          "cle": "solvabilite",
          "source": "solvabilite"
        },
        {
          "cle": "rentabilite",
          "source": "rentabiliteNette"
        }
      ]
    },
    {
      "id": "TDB-086",
      "indicateurs": [
        {
          "cle": "prevu_realise_atterrissage",
          "source": "budget"
        }
      ]
    },
    {
      "id": "TDB-087",
      "indicateurs": [
        {
          "cle": "ebe",
          "source": "ebe"
        },
        {
          "cle": "ebe_reconstitue",
          "source": "ebeReconstitue"
        },
        {
          "cle": "marge_nette",
          "source": "marge"
        },
        {
          "cle": "financement",
          "source": "detteFinanciere"
        },
        {
          "cle": "risques",
          "source": "risquesEleves"
        }
      ]
    },
    {
      "id": "TDB-088",
      "indicateurs": [
        {
          "cle": "cout_par_client_produit_projet",
          "source": "coutsCentres"
        }
      ]
    },
    {
      "id": "TDB-089",
      "indicateurs": [
        {
          "cle": "capacite",
          "source": "pmiUtilisation"
        },
        {
          "cle": "utilisation",
          "source": "pmiUtilisation"
        },
        {
          "cle": "rebut",
          "source": "pmiRebut"
        },
        {
          "cle": "cout_unitaire",
          "source": "pmiCoutMatiereUnitaire"
        }
      ]
    }
  ],
  "PUB-03": [
    {
      "id": "TDB-037",
      "indicateurs": [
        {
          "cle": "ca_facture",
          "source": "caFacture"
        },
        {
          "cle": "ca_encaisse",
          "source": "encaissements"
        },
        {
          "cle": "encaissements_rapproches",
          "source": "encaissementsRapproches"
        },
        {
          "cle": "evolution",
          "source": "croissance"
        }
      ]
    },
    {
      "id": "TDB-038",
      "indicateurs": [
        {
          "cle": "cash_actuel",
          "source": "tresorerieDisponible"
        },
        {
          "cle": "flux_net",
          "source": "tresorerie"
        },
        {
          "cle": "minimum_futur",
          "source": "besoin13"
        }
      ]
    },
    {
      "id": "TDB-039",
      "indicateurs": [
        {
          "cle": "charges_fixes",
          "source": "chargesFixes"
        },
        {
          "cle": "variables",
          "source": "chargesVariables"
        },
        {
          "cle": "contribution",
          "source": "contribution"
        }
      ]
    },
    {
      "id": "TDB-040",
      "indicateurs": [
        {
          "cle": "budget",
          "source": "projetsEcart"
        },
        {
          "cle": "avancement",
          "source": "projetsAvancement"
        },
        {
          "cle": "depenses",
          "source": "decaissements"
        },
        {
          "cle": "retard",
          "source": "projetsEnRetard"
        }
      ]
    },
    {
      "id": "TDB-041",
      "indicateurs": [
        {
          "cle": "echeances",
          "source": "obligations30"
        },
        {
          "cle": "obligations",
          "source": "obligationsEnRetard"
        },
        {
          "cle": "pieces_manquantes",
          "source": "piecesManquantes"
        }
      ]
    },
    {
      "id": "TDB-042",
      "indicateurs": [
        {
          "cle": "indice_de_progression",
          "source": null
        },
        {
          "cle": "5_dimensions",
          "source": null
        }
      ]
    },
    {
      "id": "TDB-043",
      "indicateurs": [
        {
          "cle": "consommation_nette_et_mois_restants",
          "source": "autonomie"
        }
      ]
    },
    {
      "id": "TDB-044",
      "indicateurs": [
        {
          "cle": "livrables",
          "source": "livrables"
        },
        {
          "cle": "dates",
          "source": null
        },
        {
          "cle": "ecarts",
          "source": null
        }
      ]
    },
    {
      "id": "TDB-045",
      "indicateurs": [
        {
          "cle": "besoin",
          "source": "besoin13"
        },
        {
          "cle": "financement_acquis",
          "source": null
        },
        {
          "cle": "preparation",
          "source": null
        }
      ]
    }
  ],
  "PUB-04": [
    {
      "id": "TDB-046",
      "indicateurs": [
        {
          "cle": "ca_facture",
          "source": "caFacture"
        },
        {
          "cle": "ca_encaisse",
          "source": "encaissements"
        },
        {
          "cle": "encaissements_rapproches",
          "source": "encaissementsRapproches"
        },
        {
          "cle": "evolution",
          "source": "croissance"
        }
      ]
    },
    {
      "id": "TDB-047",
      "indicateurs": [
        {
          "cle": "cash_actuel",
          "source": "tresorerieDisponible"
        },
        {
          "cle": "flux_net",
          "source": "tresorerie"
        },
        {
          "cle": "minimum_futur",
          "source": "besoin13"
        }
      ]
    },
    {
      "id": "TDB-048",
      "indicateurs": [
        {
          "cle": "charges_fixes",
          "source": "chargesFixes"
        },
        {
          "cle": "variables",
          "source": "chargesVariables"
        },
        {
          "cle": "contribution",
          "source": "contribution"
        }
      ]
    },
    {
      "id": "TDB-049",
      "indicateurs": [
        {
          "cle": "budget",
          "source": "projetsEcart"
        },
        {
          "cle": "avancement",
          "source": "projetsAvancement"
        },
        {
          "cle": "depenses",
          "source": "decaissements"
        },
        {
          "cle": "retard",
          "source": "projetsEnRetard"
        }
      ]
    },
    {
      "id": "TDB-050",
      "indicateurs": [
        {
          "cle": "echeances",
          "source": "obligations30"
        },
        {
          "cle": "obligations",
          "source": "obligationsEnRetard"
        },
        {
          "cle": "pieces_manquantes",
          "source": "piecesManquantes"
        }
      ]
    },
    {
      "id": "TDB-051",
      "indicateurs": [
        {
          "cle": "indice_de_progression",
          "source": null
        },
        {
          "cle": "5_dimensions",
          "source": null
        }
      ]
    },
    {
      "id": "TDB-052",
      "indicateurs": [
        {
          "cle": "consommation_nette_et_mois_restants",
          "source": "autonomie"
        }
      ]
    },
    {
      "id": "TDB-053",
      "indicateurs": [
        {
          "cle": "livrables",
          "source": "livrables"
        },
        {
          "cle": "dates",
          "source": null
        },
        {
          "cle": "ecarts",
          "source": null
        }
      ]
    },
    {
      "id": "TDB-054",
      "indicateurs": [
        {
          "cle": "besoin",
          "source": "besoin13"
        },
        {
          "cle": "financement_acquis",
          "source": null
        },
        {
          "cle": "preparation",
          "source": null
        }
      ]
    },
    {
      "id": "TDB-055",
      "indicateurs": [
        {
          "cle": "mrr",
          "source": "mrr"
        },
        {
          "cle": "croissance",
          "source": "croissance"
        },
        {
          "cle": "attrition",
          "source": "attrition"
        },
        {
          "cle": "attrition_clients",
          "source": "attritionClients"
        },
        {
          "cle": "cac",
          "source": "cac"
        }
      ]
    }
  ],
  "PUB-05": [
    {
      "id": "TDB-056",
      "indicateurs": [
        {
          "cle": "ca_facture",
          "source": "caFacture"
        },
        {
          "cle": "ca_encaisse",
          "source": "encaissements"
        },
        {
          "cle": "encaissements_rapproches",
          "source": "encaissementsRapproches"
        },
        {
          "cle": "evolution",
          "source": "croissance"
        }
      ]
    },
    {
      "id": "TDB-057",
      "indicateurs": [
        {
          "cle": "cash_actuel",
          "source": "tresorerieDisponible"
        },
        {
          "cle": "flux_net",
          "source": "tresorerie"
        },
        {
          "cle": "minimum_futur",
          "source": "besoin13"
        }
      ]
    },
    {
      "id": "TDB-058",
      "indicateurs": [
        {
          "cle": "charges_fixes",
          "source": "chargesFixes"
        },
        {
          "cle": "variables",
          "source": "chargesVariables"
        },
        {
          "cle": "contribution",
          "source": "contribution"
        }
      ]
    },
    {
      "id": "TDB-059",
      "indicateurs": [
        {
          "cle": "budget",
          "source": "budget"
        },
        {
          "cle": "avancement",
          "source": "projetsAvancement"
        },
        {
          "cle": "depenses",
          "source": "decaissements"
        },
        {
          "cle": "retard",
          "source": "projetsEnRetard"
        }
      ]
    },
    {
      "id": "TDB-060",
      "indicateurs": [
        {
          "cle": "echeances",
          "source": "obligations30"
        },
        {
          "cle": "obligations",
          "source": "obligationsEnRetard"
        },
        {
          "cle": "pieces_manquantes",
          "source": "piecesManquantes"
        }
      ]
    },
    {
      "id": "TDB-061",
      "indicateurs": [
        {
          "cle": "indice_de_progression",
          "source": null
        },
        {
          "cle": "5_dimensions",
          "source": null
        }
      ]
    },
    {
      "id": "TDB-062",
      "indicateurs": [
        {
          "cle": "impayes",
          "source": "echu"
        },
        {
          "cle": "top_clients",
          "source": "concentration"
        },
        {
          "cle": "delai",
          "source": "delaiClients"
        }
      ]
    },
    {
      "id": "TDB-063",
      "indicateurs": [
        {
          "cle": "marge_client_mission_et_seuil",
          "source": "seuil"
        }
      ]
    },
    {
      "id": "TDB-064",
      "indicateurs": [
        {
          "cle": "bfr",
          "source": "bfr"
        },
        {
          "cle": "frn",
          "source": "fondsDeRoulement"
        },
        {
          "cle": "dso",
          "source": "delaiClients"
        },
        {
          "cle": "dpo",
          "source": "delaiFournisseurs"
        },
        {
          "cle": "dio",
          "source": "rotationStock"
        }
      ]
    },
    {
      "id": "TDB-065",
      "indicateurs": [
        {
          "cle": "liquidite",
          "source": "liquidite"
        },
        {
          "cle": "solvabilite",
          "source": "solvabilite"
        },
        {
          "cle": "rentabilite",
          "source": "rentabiliteNette"
        }
      ]
    },
    {
      "id": "TDB-066",
      "indicateurs": [
        {
          "cle": "prevu_realise_atterrissage",
          "source": "budget"
        }
      ]
    }
  ],
  "PUB-08": [
    {
      "id": "TDB-125",
      "indicateurs": [
        {
          "cle": "ecart_a_limite_de_suivi",
          "source": null
        },
        {
          "cle": "taux_de_couverture_justificatifs",
          "source": "opsPieces"
        },
        {
          "cle": "valeur_du_stock_micro_import",
          "source": "stock"
        },
        {
          "cle": "besoin_de_tresorerie_avant_vente",
          "source": "besoin13"
        },
        {
          "cle": "chiffre_daffaires_micro_import",
          "source": "caFacture"
        }
      ]
    },
    {
      "id": "TDB-126",
      "indicateurs": [
        {
          "cle": "marge_par_operation",
          "source": "opsMarge"
        },
        {
          "cle": "marge_micro_importation_par_unite",
          "source": "opsMargeUnitaire"
        },
        {
          "cle": "cout_rendu_unitaire",
          "source": "opsCoutUnitaire"
        },
        {
          "cle": "taux_de_marge_operation",
          "source": "opsTauxMarge"
        },
        {
          "cle": "chiffre_daffaires_micro_import",
          "source": "caFacture"
        }
      ]
    },
    {
      "id": "TDB-127",
      "indicateurs": [
        {
          "cle": "besoin_de_tresorerie_avant_vente",
          "source": "besoin13"
        },
        {
          "cle": "achat_converti",
          "source": "opsCoutRendu"
        },
        {
          "cle": "cout_rendu_total",
          "source": "opsCoutRendu"
        },
        {
          "cle": "valeur_du_stock_micro_import",
          "source": "stock"
        },
        {
          "cle": "taux_davarie_du_lot",
          "source": "opsAvarie"
        }
      ]
    },
    {
      "id": "TDB-128",
      "indicateurs": [
        {
          "cle": "taux_de_couverture_justificatifs",
          "source": "opsPieces"
        },
        {
          "cle": "ecart_a_limite_de_suivi",
          "source": null
        },
        {
          "cle": "valeur_du_stock_micro_import",
          "source": "stock"
        },
        {
          "cle": "besoin_de_tresorerie_avant_vente",
          "source": "besoin13"
        },
        {
          "cle": "cout_rendu_total",
          "source": "opsCoutRendu"
        }
      ]
    }
  ],
  "PUB-09": [
    {
      "id": "TDB-129",
      "indicateurs": [
        {
          "cle": "cout_complet_operation_import",
          "source": "opsCoutRendu"
        },
        {
          "cle": "marge_export_estimee",
          "source": "opsMarge"
        },
        {
          "cle": "montant_creance_export",
          "source": "creances"
        },
        {
          "cle": "delai_livraison",
          "source": null
        },
        {
          "cle": "taux_documents_operation",
          "source": "opsPieces"
        }
      ]
    },
    {
      "id": "TDB-130",
      "indicateurs": [
        {
          "cle": "marge_import_par_lot",
          "source": "opsMarge"
        },
        {
          "cle": "marge_export_estimee",
          "source": "opsMarge"
        },
        {
          "cle": "cout_de_reglement_international",
          "source": "coutReglementInternational"
        },
        {
          "cle": "cout_previsionnel_de_transport",
          "source": "coutTransportPrevu"
        },
        {
          "cle": "cout_complet_operation_import",
          "source": "opsCoutRendu"
        }
      ]
    },
    {
      "id": "TDB-131",
      "indicateurs": [
        {
          "cle": "exposition_au_change",
          "source": "exposeChange"
        },
        {
          "cle": "impact_stress_de_change",
          "source": null
        },
        {
          "cle": "cout_de_reglement_international",
          "source": "coutReglementInternational"
        },
        {
          "cle": "ecart_de_tresorerie_commerce_exterieur",
          "source": null
        },
        {
          "cle": "montant_creance_export",
          "source": "creances"
        }
      ]
    },
    {
      "id": "TDB-132",
      "indicateurs": [
        {
          "cle": "taux_documents_operation",
          "source": "opsPieces"
        },
        {
          "cle": "montant_creance_export",
          "source": "creances"
        },
        {
          "cle": "cout_de_reglement_international",
          "source": "coutReglementInternational"
        },
        {
          "cle": "taux_de_couverture_garantie",
          "source": null
        },
        {
          "cle": "delai_livraison",
          "source": null
        }
      ]
    }
  ],
  "PUB-10": [
    {
      "id": "TDB-133",
      "indicateurs": [
        {
          "cle": "ecart_budgetaire_projet_diaspora",
          "source": "projetsEcart"
        },
        {
          "cle": "taux_avancement_des_jalons",
          "source": "projetsAvancement"
        },
        {
          "cle": "projets_en_depassement",
          "source": "projetsDepassement"
        },
        {
          "cle": "tresorerie_projet_diaspora",
          "source": "projetsDisponible"
        },
        {
          "cle": "montant_a_financer_restant",
          "source": "projetsAFinancer"
        }
      ]
    },
    {
      "id": "TDB-134",
      "indicateurs": [
        {
          "cle": "taux_justificatifs_projet",
          "source": "projetsJustifie"
        },
        {
          "cle": "depenses_non_justifiees",
          "source": "projetsNonJustifie"
        },
        {
          "cle": "ecart_budgetaire_projet_diaspora",
          "source": "projetsEcart"
        },
        {
          "cle": "taux_cloture_actions_projet",
          "source": "tauxClotureActions"
        },
        {
          "cle": "tresorerie_projet_diaspora",
          "source": "projetsDisponible"
        }
      ]
    },
    {
      "id": "TDB-135",
      "indicateurs": [
        {
          "cle": "patrimoine_brut_diaspora",
          "source": "patrimoineBrut"
        },
        {
          "cle": "patrimoine_net_diaspora",
          "source": "patrimoineNet"
        },
        {
          "cle": "impact_change_projet_diaspora",
          "source": null
        },
        {
          "cle": "montant_a_financer_restant",
          "source": "projetsAFinancer"
        },
        {
          "cle": "tresorerie_projet_diaspora",
          "source": "projetsDisponible"
        }
      ]
    },
    {
      "id": "TDB-136",
      "indicateurs": [
        {
          "cle": "taux_avancement_des_jalons",
          "source": "projetsAvancement"
        },
        {
          "cle": "taux_justificatifs_projet",
          "source": "projetsJustifie"
        },
        {
          "cle": "taux_cloture_actions_projet",
          "source": "tauxClotureActions"
        },
        {
          "cle": "depenses_non_justifiees",
          "source": "projetsNonJustifie"
        },
        {
          "cle": "projets_en_depassement",
          "source": "projetsDepassement"
        }
      ]
    }
  ]
};

// 2026-12-20 (the client: « le besoin d'un public cible n'est pas le besoin d'un autre »): the auto-entrepreneur received
// the boards of both classeurs, several twice (« Charges et marges » and « Charges et marge », « Conformité et statut » and
// « Conformité ») and one from the liberal professions (TDB-036). Each duplicate is folded into its twin — its own
// indicators kept once — and the foreign one left out.
const FOLDED = { 'PUB-02': { 'TDB-029': 'TDB-006', 'TDB-031': 'TDB-008', 'TDB-033': 'TDB-009', 'TDB-035': 'TDB-007', 'TDB-036': null } };

function fold(publicKey, boards) {
  const map = FOLDED[publicKey];
  if (!map) return boards;
  const kept = boards.filter((b) => !(b.id in map)).map((b) => ({ ...b, indicateurs: [...b.indicateurs] }));
  for (const b of boards.filter((x) => map[x.id])) {
    const target = kept.find((k) => k.id === map[b.id]);
    if (!target) continue;
    for (const ind of b.indicateurs) {
      const twin = target.indicateurs.some((i) => (ind.source ? i.source === ind.source : i.cle === ind.cle));
      if (!twin) target.indicateurs.push(ind);
    }
  }
  return kept;
}

export const dashboardsOf = (publicKey) => fold(publicKey, PUBLIC_DASHBOARDS[publicKey] ?? []);
