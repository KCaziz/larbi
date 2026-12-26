/**
 * test.txt E10 (2026-12-22) — the client's calculation formulas (tab « Formules », CAL-xxxx) that had no trace in the
 * application. Each one is a pure function of named inputs, so it can be checked by hand; none of them reads the
 * database. Rules shared by all (the client's own, column « Gestion absent/erreur »):
 *   - a missing input gives `resultat: null` and names what is missing — never an implicit 0;
 *   - a zero or empty denominator gives null, not Infinity;
 *   - the result carries its unit, its formula id and a snapshot of the inputs.
 * Amounts and rates are whatever unit the caller uses, consistently (the formulas do not convert).
 */

const DAY = 86_400_000;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const sum = (list, pick = (x) => x) => list.reduce((t, x) => t + pick(x), 0);
const div = (a, b) => (isNum(a) && isNum(b) && b !== 0 ? a / b : null);
const pct = (a, b) => {
  const r = div(a, b);
  return r === null ? null : r * 100;
};
const day = (v) => {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : Math.floor(d.getTime() / DAY);
};
const days = (from, to) => {
  const a = day(from);
  const b = day(to);
  return a === null || b === null ? null : b - a;
};
const round = (v, n = 6) => (v === null || !isNum(v) ? v : Math.round(v * 10 ** n) / 10 ** n);

export const FORMULAS = {};

function def(ids, nom, unite, requis, calc, { optionnels = [] } = {}) {
  for (const id of ids) FORMULAS[`CAL-${id}`] = { id: `CAL-${id}`, nom, unite, requis, optionnels, calc };
}

// -- tiny builders ------------------------------------------------------------
const ratio = (ids, nom, num, den) => def(ids, nom, 'ratio', [num, den], (e) => div(e[num], e[den]));
const rate = (ids, nom, num, den) => def(ids, nom, '%', [num, den], (e) => pct(e[num], e[den]));
const diff = (ids, nom, unite, a, b) => def(ids, nom, unite, [a, b], (e) => (isNum(e[a]) && isNum(e[b]) ? e[a] - e[b] : null));
const total = (ids, nom, unite, list) => def(ids, nom, unite, [list], (e) => (Array.isArray(e[list]) && e[list].every(isNum) ? sum(e[list]) : null));
const turnover = (ids, nom, a, b) => def(ids, nom, 'jours', [a, b, 'jours'], (e) => {
  const r = div(e[a], e[b]);
  return r === null || !isNum(e.jours) ? null : r * e.jours;
});

// -- liquidity, working capital, solvency ---------------------------------------
def(['0011', '0403', '0440'], 'BFR', 'montant', ['stocks', 'creances', 'dettes'], (e) =>
  [e.stocks, e.creances, e.dettes].every(isNum) ? e.stocks + e.creances - e.dettes + (isNum(e.autres) ? e.autres : 0) : null, { optionnels: ['autres'] });
ratio(['0020'], 'Liquidité immédiate', 'disponibilites', 'passifsCourants');
ratio(['0438'], 'Current ratio', 'actifsCourants', 'passifsCourants');
def(['0573'], 'Quick ratio', 'ratio', ['cash', 'creancesCourtTerme', 'passifsCourants'], (e) => (isNum(e.cash) && isNum(e.creancesCourtTerme) ? div(e.cash + e.creancesCourtTerme, e.passifsCourants) : null));
ratio(['0023'], 'Couverture des intérêts', 'resultatOperationnel', 'interets');
turnover(['0404', '0512'], 'DSO', 'creancesMoyennes', 'ventesCredit');
turnover(['0181', '0405', '0574'], 'DPO', 'dettesMoyennes', 'achatsCredit');
turnover(['0197', '0406', '0565'], 'DIO', 'stockMoyen', 'coutVentes');
rate(['0195'], 'ROE', 'resultatNet', 'capitauxPropresMoyens');
ratio(['0577'], 'ROE', 'resultatNet', 'capitauxPropresMoyens');
ratio(['0576'], 'ROA', 'resultatNet', 'actifMoyen');
ratio(['0296'], 'DSCR', 'cashDisponibleServiceDette', 'serviceAnnuelDette');
ratio(['0412'], 'Capacité indicative de service de la dette', 'cfads', 'annuites');
def(['0507'], 'EBIT de gestion', 'montant', ['ebitda', 'dotations', 'provisionsNettes'], (e) => (isNum(e.ebitda) && isNum(e.dotations) && isNum(e.provisionsNettes) ? e.ebitda - e.dotations - e.provisionsNettes : null));
def(['0041', '0644'], 'Patrimoine net (valorisé au cours daté)', 'montant', ['actifs', 'dettes'], (e) => {
  if (!Array.isArray(e.actifs) || !Array.isArray(e.dettes)) return null;
  const value = (x) => (isNum(x?.valeur) && isNum(x?.fx ?? 1) ? x.valeur * (x.fx ?? 1) : NaN);
  const a = sum(e.actifs, value);
  const d = sum(e.dettes, value);
  return Number.isNaN(a) || Number.isNaN(d) ? null : a - d;
});
def(['0426'], 'Réserves professionnelles', 'montant', ['encaissements', 'charges', 'provisions'], (e) => (isNum(e.encaissements) && isNum(e.charges) && isNum(e.provisions) ? e.encaissements - e.charges - e.provisions : null));

// -- credit ---------------------------------------------------------------------
def(['0294', '0410', '0525'], 'Annuité constante', 'montant par période', ['capital', 'tauxPeriodique', 'periodes'], (e) => {
  if (![e.capital, e.tauxPeriodique, e.periodes].every(isNum) || e.periodes <= 0) return null;
  return e.tauxPeriodique === 0 ? e.capital / e.periodes : (e.capital * e.tauxPeriodique) / (1 - (1 + e.tauxPeriodique) ** -e.periodes);
});
def(['0295', '0459'], 'Coût actualisé d’une offre', 'montant', ['flux', 'tauxActualisation'], (e) => {
  if (!Array.isArray(e.flux) || !e.flux.every(isNum) || !isNum(e.tauxActualisation) || e.tauxActualisation <= -1) return null;
  return e.flux.reduce((t, f, i) => t + f / (1 + e.tauxActualisation) ** (i + 1), 0) + (isNum(e.fraisInitiaux) ? e.fraisInitiaux : 0);
}, { optionnels: ['fraisInitiaux'] });
total(['0300'], 'Cumul des échéances payées', 'montant', 'echeancesPayees');
def(['0139'], 'Besoin à financer', 'montant', ['investissement', 'bfrInitial', 'reserve', 'fondsPropres', 'subventionsSures'], (e) =>
  [e.investissement, e.bfrInitial, e.reserve, e.fondsPropres, e.subventionsSures].every(isNum) ? e.investissement + e.bfrInitial + e.reserve - e.fondsPropres - e.subventionsSures : null);
diff(['0251'], 'Fonds à lever', 'montant', 'besoinTotal', 'capitalEngage');
diff(['0301'], 'Montant restant de la campagne', 'montant', 'cible', 'engagementsDeclares');
rate(['0138'], 'Apport relatif', 'apport', 'coutProjet');
def(['0529'], 'Payback simple', 'périodes', ['investissement', 'fluxNets'], (e) => {
  if (!isNum(e.investissement) || !Array.isArray(e.fluxNets) || !e.fluxNets.every(isNum)) return null;
  let cumul = 0;
  for (let i = 0; i < e.fluxNets.length; i += 1) {
    cumul += e.fluxNets[i];
    if (cumul >= e.investissement) return i + 1;
  }
  return null;
});

// -- invoices, cash, receivables ----------------------------------------------------
def(['0073', '0359'], 'Créance restante', 'montant', ['totalFacture', 'avoirs', 'paiements'], (e) => (isNum(e.totalFacture) && isNum(e.avoirs) && isNum(e.paiements) ? e.totalFacture - e.avoirs - e.paiements : null));
def(['0086', '0337'], 'Créances ouvertes (jamais négatives par facture)', 'montant', ['factures'], (e) => {
  if (!Array.isArray(e.factures) || e.factures.some((f) => !isNum(f?.total) || !isNum(f?.paiements) || !isNum(f?.avoirs))) return null;
  return sum(e.factures, (f) => Math.max(0, f.total - f.paiements - f.avoirs));
});
diff(['0080'], 'CA net de gestion', 'montant', 'facturesHt', 'avoirsHt');
diff(['0099', '0358'], 'Encaissements constatés', 'montant', 'paiementsConfirmes', 'remboursementsConfirmes');
rate(['0100'], 'Taux d’impayé échu', 'encoursEchu', 'totalEchu');
rate(['0103'], 'Taux de recouvrement des factures échues', 'montantRegle', 'montantTotal');
def(['0266'], 'Retard', 'jours', ['dateArrete', 'echeance', 'soldeOuvert'], (e) => {
  if (!isNum(e.soldeOuvert)) return null;
  const late = days(e.echeance, e.dateArrete);
  return late === null ? null : e.soldeOuvert > 0 ? Math.max(0, late) : 0;
});
diff(['0111', '0215', '0421'], 'Écart de rapprochement', 'montant', 'soldeBanque', 'soldeComptable');
def(['0691'], 'Trésorerie prévisionnelle', 'montant', ['soldeInitial', 'encaissementsPrevus', 'decaissementsPrevus'], (e) => {
  if (!isNum(e.soldeInitial) || !Array.isArray(e.encaissementsPrevus) || !Array.isArray(e.decaissementsPrevus)) return null;
  if (e.encaissementsPrevus.some((x) => !isNum(x?.montant) || !isNum(x?.probabilite)) || !e.decaissementsPrevus.every(isNum)) return null;
  return e.soldeInitial + sum(e.encaissementsPrevus, (x) => x.montant * x.probabilite) - sum(e.decaissementsPrevus);
});
diff(['0117'], 'Écart d’atterrissage', 'montant', 'forecastFinAnnee', 'budgetAnnuel');
diff(['0609'], 'Écart de prévision', 'montant', 'realise', 'prevision');
def(['0338'], 'Projection annuelle du CA', 'montant', ['caCumule', 'moisEcoules'], (e) => {
  const r = div(e.caCumule, e.moisEcoules);
  return r === null ? null : r * 12;
});
def(['0326'], 'Variation mensuelle', 'ratio', ['valeurN', 'valeurN1'], (e) => (isNum(e.valeurN) && isNum(e.valeurN1) && e.valeurN1 !== 0 ? (e.valeurN - e.valeurN1) / Math.abs(e.valeurN1) : null));
def(['0105'], 'Tarif minimum d’équilibre', 'montant par unité', ['coutDirectUnitaire', 'fraisIndirectsParUnite', 'contributionCible', 'unitesTarifaires'], (e) =>
  [e.coutDirectUnitaire, e.fraisIndirectsParUnite, e.contributionCible].every(isNum) ? div(e.coutDirectUnitaire + e.fraisIndirectsParUnite + e.contributionCible, e.unitesTarifaires) : null);
ratio(['0435', '0501'], 'Panier moyen', 'chiffreAffaires', 'nombreVentes');
def(['0504'], 'Taux de marque', '%', ['prixHt', 'coutUnitaire'], (e) => (isNum(e.prixHt) && isNum(e.coutUnitaire) ? pct(e.prixHt - e.coutUnitaire, e.prixHt) : null));
def(['0424'], 'Honoraires potentiels', 'montant', ['heuresFacturables', 'tarifHoraire'], (e) => (isNum(e.heuresFacturables) && isNum(e.tarifHoraire) ? e.heuresFacturables * e.tarifHoraire : null));
ratio(['0070'], 'Rémunération horaire effective', 'honorairesNets', 'heuresReelles');
ratio(['0333'], 'Poids des frais', 'frais', 'honorairesEncaisses');
ratio(['0545'], 'Productivité du cabinet', 'honorairesHt', 'heuresDisponibles');
ratio(['0547'], 'Recette moyenne par mission', 'recettesMissions', 'missionsFacturees');
total(['0427'], 'Recettes annuelles', 'montant', 'recettesEligibles');
total(['0473'], 'Coût du portefeuille', 'montant', 'budgetsProjets');
rate(['0541', '0161'], 'Taux d’occupation facturable', 'heuresFacturables', 'heuresDisponibles');

// -- subscription / start-up metrics -------------------------------------------------
def(['0170'], 'MRR de fin de période', 'montant', ['mrrDebut', 'nouveau', 'expansion', 'reduction', 'perdu'], (e) =>
  [e.mrrDebut, e.nouveau, e.expansion, e.reduction, e.perdu].every(isNum) ? e.mrrDebut + e.nouveau + e.expansion - e.reduction - e.perdu : null);
def(['0393', '0681'], 'ARR', 'montant', ['mrrFin'], (e) => (isNum(e.mrrFin) ? e.mrrFin * 12 : null));
ratio(['0394'], 'Churn clients', 'clientsPerdus', 'clientsDebut');
rate(['0173', '0516'], 'Attrition clients', 'clientsPerdus', 'clientsDebut');
def(['0395'], 'Churn revenu', 'ratio', ['mrrPerdu', 'mrrContraction', 'mrrDebut'], (e) => (isNum(e.mrrPerdu) && isNum(e.mrrContraction) ? div(e.mrrPerdu + e.mrrContraction, e.mrrDebut) : null));
def(['0396', '0683'], 'NRR', 'ratio', ['mrrDebut', 'churn', 'contraction', 'expansion'], (e) =>
  [e.churn, e.contraction, e.expansion].every(isNum) ? div(e.mrrDebut - e.churn - e.contraction + e.expansion, e.mrrDebut) : null);
ratio(['0397', '0549'], 'CAC', 'depensesAcquisition', 'nouveauxClients');
ratio(['0550'], 'ARPA', 'mrrFin', 'comptesPayants');
ratio(['0560'], 'Burn multiple', 'burnNet', 'newNetArr');
rate(['0559'], 'Rétention de cohorte', 'actifsM1', 'cohorteInitiale');
ratio(['0417'], 'Taux de désabonnement', 'desabonnements', 'abonnesDebut');
rate(['0492'], 'Taux de désinscription', 'desinscriptions', 'livraisons');
def(['0060'], 'Dilution simple', 'ratio', ['montantLeve', 'valorisationPreMoney'], (e) => (isNum(e.montantLeve) && isNum(e.valorisationPreMoney) ? div(e.montantLeve, e.valorisationPreMoney + e.montantLeve) : null));
rate(['0648', '0685'], 'Dilution théorique du tour', 'nouveauCapital', 'postMoney');
def(['0558'], 'Part du fondateur après le tour', 'ratio', ['partFondateurPre', 'preMoney', 'nouvelInvestissement'], (e) =>
  isNum(e.partFondateurPre) && isNum(e.preMoney) && isNum(e.nouvelInvestissement) ? e.partFondateurPre * div(e.preMoney, e.preMoney + e.nouvelInvestissement) : null);
ratio(['0062'], 'Concentration d’un placement', 'ticket', 'capitalTotal');
ratio(['0665'], 'Rendement (coupon ou dividende sur prix)', 'coupon', 'prix');
def(['0666'], 'Valeur sous choc', 'montant', ['positions'], (e) => {
  if (!Array.isArray(e.positions) || e.positions.some((p) => !isNum(p?.quantite) || !isNum(p?.prix) || !isNum(p?.choc))) return null;
  return sum(e.positions, (p) => p.quantite * p.prix * (1 + p.choc));
});

// -- projects, earned value ---------------------------------------------------------------
def(['0042', '0474'], 'Avancement pondéré', 'ratio', ['jalons'], (e) => {
  if (!Array.isArray(e.jalons) || e.jalons.some((j) => !isNum(j?.poids) || !isNum(j?.avancement))) return null;
  return div(sum(e.jalons, (j) => j.poids * j.avancement), sum(e.jalons, (j) => j.poids));
});
def(['0475', '0593'], 'Valeur acquise : CPI, SPI, EAC, VAC', 'indices', ['bac', 'pv', 'ev', 'ac'], (e) => {
  if (![e.bac, e.pv, e.ev, e.ac].every(isNum)) return null;
  const cpi = div(e.ev, e.ac);
  const spi = div(e.ev, e.pv);
  const eac = cpi === null ? null : div(e.bac, cpi);
  return { cpi: round(cpi), spi: round(spi), eac: round(eac), vac: eac === null ? null : round(e.bac - eac) };
});
diff(['0391', '0595'], 'Variance à terminaison (VAC)', 'montant', 'bac', 'eac');
diff(['0390'], 'Reste à terminer (ETC)', 'montant', 'eac', 'cr');
diff(['0091'], 'Variation du budget', 'montant', 'budgetRevise', 'budgetInitial');
def(['0125'], 'Budget encore disponible à engager', 'montant', ['budgetApprouve', 'coutReel', 'engagementsNonConsommes'], (e) =>
  [e.budgetApprouve, e.coutReel, e.engagementsNonConsommes].every(isNum) ? e.budgetApprouve - e.coutReel - e.engagementsNonConsommes : null);
def(['0132'], 'Marge à terminaison', '%', ['revenusPrevus', 'coutsPrevus'], (e) => (isNum(e.revenusPrevus) && isNum(e.coutsPrevus) ? pct(e.revenusPrevus - e.coutsPrevus, e.revenusPrevus) : null));
rate(['0133'], 'Jalons à temps', 'jalonsDansDelai', 'jalonsRealises');
rate(['0134'], 'Indice de retard d’exécution', 'tachesEchuesNonValidees', 'tachesExigibles');
rate(['0153'], 'Progression discipline', 'cloturesFaites', 'cloturesDues');
rate(['0154'], 'Progression des actions', 'actionsTerminees', 'actionsPrevues');
ratio(['0328'], 'Actions exécutées', 'actionsTerminees', 'actionsPrevues');
rate(['0155'], 'Progression des projets', 'jalonsAcceptes', 'jalonsPrevus');
rate(['0157'], 'Progression finance', 'objectifsAtteints', 'objectifsExigibles');
rate(['0079'], 'Progression administrative du dossier', 'etapesValidees', 'etapesExigibles');
def(['0601'], 'Reste du planning', 'jours', ['dateFinCible', 'dateEvaluation'], (e) => days(e.dateEvaluation, e.dateFinCible));
rate(['0600'], 'Charge de la ressource', 'joursAffectes', 'capaciteDisponible');
rate(['0462'], 'Taux de service', 'commandesLivreesATemps', 'commandesExigibles');
rate(['0649'], 'Avancement de la campagne', 'montantConfirme', 'cibleCampagne');
rate(['0651', '0658'], 'Conversion de la mise en relation', 'dossiersConclus', 'dossiersEnvoyes');

rate(['0604'], 'Progression de maturité', 'jalonsNiveauAtteints', 'jalonsNiveauRequis');
ratio(['0667'], 'Score d’un module', 'bonnesReponses', 'reponsesAttendues');
def(['0675'], 'Cohortes actives', 'cohortes', ['cohortesEnCours'], (e) => (Array.isArray(e.cohortesEnCours) ? e.cohortesEnCours.length : null));

// -- production ---------------------------------------------------------------------------
ratio(['0204'], 'Rendement matière', 'quantiteBonne', 'matiereConsommee');
rate(['0466'], 'Disponibilité de l’équipement', 'tempsFonctionnement', 'tempsRequis');
def(['0465'], 'TRS (OEE)', 'ratio', ['disponibilite', 'performance', 'qualite'], (e) => (isNum(e.disponibilite) && isNum(e.performance) && isNum(e.qualite) ? e.disponibilite * e.performance * e.qualite : null));
def(['0583'], 'TRS (OEE) détaillé', '%', ['tempsPlanifie', 'arretNonPlanifie', 'cycleIdeal', 'quantite', 'tempsFonctionnement', 'unitesBonnes'], (e) => {
  const d = isNum(e.tempsPlanifie) && isNum(e.arretNonPlanifie) ? div(e.tempsPlanifie - e.arretNonPlanifie, e.tempsPlanifie) : null;
  const p = isNum(e.cycleIdeal) && isNum(e.quantite) ? div(e.cycleIdeal * e.quantite, e.tempsFonctionnement) : null;
  const q = div(e.unitesBonnes, e.quantite);
  return d === null || p === null || q === null ? null : d * p * q * 100;
});
def(['0269'], 'Valeur du stock', 'montant', ['quantite', 'coutUnitaire'], (e) => (isNum(e.quantite) && isNum(e.coutUnitaire) ? e.quantite * e.coutUnitaire : null));
def(['0562'], 'CMUP', 'montant par unité', ['valeurDebut', 'coutAchats', 'quantiteDebut', 'quantiteEntrees'], (e) =>
  [e.valeurDebut, e.coutAchats, e.quantiteDebut, e.quantiteEntrees].every(isNum) ? div(e.valeurDebut + e.coutAchats, e.quantiteDebut + e.quantiteEntrees) : null);
def(['0291'], 'Stock final', 'quantité', ['initial', 'achatsRecus', 'ventesLivrees'], (e) => ([e.initial, e.achatsRecus, e.ventesLivrees].every(isNum) ? e.initial + e.achatsRecus - e.ventesLivrees : null));

// -- accounting controls -------------------------------------------------------------------
def(['0211', '0441', '0256', '0259'], 'Équilibre d’une écriture', 'montant', ['debits', 'credits'], (e) => {
  if (!Array.isArray(e.debits) || !Array.isArray(e.credits) || !e.debits.every(isNum) || !e.credits.every(isNum)) return null;
  return round(sum(e.debits) - sum(e.credits), 2);
});
ratio(['0255'], 'Taux de couverture du mapping', 'comptesMappes', 'comptesImportes');
ratio(['0262'], 'Taux de correction', 'anomaliesCorrigees', 'anomaliesConstatees');
rate(['0063', '0298', '0419', '0449', '0668', '0634', '0415'], 'Complétude', 'elementsValides', 'elementsRequis');
def(['0536'], 'Provisions fiscales cumulées', 'montant', ['estimationImpot', 'acomptesProvisionnes'], (e) => (isNum(e.estimationImpot) && isNum(e.acomptesProvisionnes) ? e.estimationImpot - e.acomptesProvisionnes : null));
def(['0702'], 'Solde fiscal indicatif', 'montant', ['assiette', 'taux', 'acomptes'], (e) => (isNum(e.assiette) && isNum(e.taux) && isNum(e.acomptes) ? e.assiette * e.taux - e.acomptes : null));
def(['0539'], 'Jours restants avant l’échéance fiscale', 'jours', ['dateEcheance', 'dateReference'], (e) => days(e.dateReference, e.dateEcheance));
def(['0078', '0244', '0322'], 'Âge ou fraîcheur d’une information', 'jours', ['dateArrete', 'dateReference'], (e) => days(e.dateReference, e.dateArrete));
rate(['0418'], 'Fraîcheur des sources', 'donneesDansSla', 'donneesPresentes');

// -- payroll / HR ------------------------------------------------------------------------------
def(['0369'], 'Assiette cotisable', 'montant', ['rubriques'], (e) => (Array.isArray(e.rubriques) && e.rubriques.every(isNum) ? sum(e.rubriques) : null));
def(['0370', '0371', '0538'], 'Cotisation (assiette × taux de la composante)', 'montant', ['lignes'], (e) => {
  if (!Array.isArray(e.lignes) || e.lignes.some((l) => !isNum(l?.assiette) || !isNum(l?.taux))) return null;
  return round(sum(e.lignes, (l) => l.assiette * l.taux), 2);
});
def(['0249'], 'Salaire net indicatif', 'montant', ['brut', 'cotisationsSalariales', 'irg', 'retenuesNettes'], (e) =>
  [e.brut, e.cotisationsSalariales, e.irg, e.retenuesNettes].every(isNum) ? e.brut - e.cotisationsSalariales - e.irg - e.retenuesNettes : null);
total(['0376'], 'ETP', 'ETP', 'tauxActivite');
def(['0277'], 'Ancienneté', 'jours', ['dateArrete', 'dateEntree'], (e) => days(e.dateEntree, e.dateArrete));
def(['0285'], 'Solde de congé', 'jours', ['droitsAcquis', 'report', 'joursPris'], (e) => ([e.droitsAcquis, e.report, e.joursPris].every(isNum) ? e.droitsAcquis + e.report - e.joursPris : null));
total(['0286', '0280'], 'Total des heures ou des bulletins validés', 'somme', 'valeurs');
ratio(['0287'], 'Taux de couverture des compétences', 'competencesConformes', 'competencesRequises');
ratio(['0288'], 'Taux de complétion des formations', 'formationsTerminees', 'inscriptions');
ratio(['0290'], 'Rotation', 'departs', 'effectifMoyen');
def(['0235', '0603'], 'Indice de compétences', '%', ['competences'], (e) => {
  if (!Array.isArray(e.competences) || e.competences.some((c) => !isNum(c?.poids) || !isNum(c?.maitrise))) return null;
  return pct(sum(e.competences, (c) => c.poids * c.maitrise), sum(e.competences, (c) => c.poids));
});
def(['0316'], 'Score de formation (moyenne pondérée)', 'note', ['evaluations'], (e) => {
  if (!Array.isArray(e.evaluations) || e.evaluations.some((x) => !isNum(x?.poids) || !isNum(x?.note))) return null;
  return div(sum(e.evaluations, (x) => x.poids * x.note), sum(e.evaluations, (x) => x.poids));
});
ratio(['0312'], 'Activation', 'actifs', 'invites');
ratio(['0315'], 'Taux d’utilisation des licences', 'licencesActivees', 'licencesDisponibles');
ratio(['0413'], 'Taux d’achèvement d’une cohorte', 'participantsComplets', 'participantsEligibles');
rate(['0676'], 'Assiduité', 'presents', 'attendus');
ratio(['0485'], 'Kits utilisés', 'telechargementsDistincts', 'inscrits');
rate(['0483'], 'Taux d’accompagnement', 'sessionsEffectuees', 'sessionsPlanifiees');
rate(['0544'], 'Annulations de rendez-vous', 'annules', 'annulesEtRealises');
rate(['0556'], 'Expérience validée', 'testsPositifs', 'echantillon');
def(['0314', '0414', '0605', '0677'], 'Gain moyen sur participants comparables', 'points', ['paires'], (e) => {
  if (!Array.isArray(e.paires) || e.paires.length === 0 || e.paires.some((p) => !isNum(p?.initial) || !isNum(p?.final))) return null;
  return sum(e.paires, (p) => p.final - p.initial) / e.paires.length;
});

// -- trade, diaspora -------------------------------------------------------------------------
def(['0618', '0628'], 'Coût rendu', 'montant', ['achatDevise', 'taux', 'frais'], (e) => {
  if (!isNum(e.achatDevise) || !isNum(e.taux) || !Array.isArray(e.frais) || !e.frais.every(isNum)) return null;
  return e.achatDevise * e.taux + sum(e.frais);
});
def(['0622'], 'Écart de délai', 'jours', ['dateArriveeReelle', 'datePrevue'], (e) => days(e.datePrevue, e.dateArriveeReelle));
def(['0623'], 'Impact du scénario de change', 'montant', ['montantDevise', 'tauxScenario', 'tauxBase'], (e) =>
  [e.montantDevise, e.tauxScenario, e.tauxBase].every(isNum) ? e.montantDevise * (e.tauxScenario - e.tauxBase) : null);
def(['0645'], 'Contrevaleur nette', 'montant', ['montantDevise', 'tauxScenario', 'fraisScenario'], (e) =>
  [e.montantDevise, e.tauxScenario, e.fraisScenario].every(isNum) ? e.montantDevise * e.tauxScenario - e.fraisScenario : null);
def(['0056'], 'Exposition monétaire', 'montant devise', ['encaissementsDevisePrevus', 'decaissementsDevisePrevus'], (e) =>
  isNum(e.encaissementsDevisePrevus) && isNum(e.decaissementsDevisePrevus) ? e.encaissementsDevisePrevus - e.decaissementsDevisePrevus : null);
def(['0650'], 'Commission de courtage indicative', 'montant', ['assiette', 'taux', 'frais'], (e) => (isNum(e.assiette) && isNum(e.taux) && isNum(e.frais) ? e.assiette * e.taux + e.frais : null));
def(['0613', '0627', '0639'], 'Limite de voyages de micro-importation', 'booléen', ['nombreVoyagesMois', 'plafondApplicable'], (e) => {
  // The ceiling is the published rule of the period: absent, the verdict is not computable (RGL-0134).
  if (!isNum(e.nombreVoyagesMois) || !isNum(e.plafondApplicable)) return null;
  return e.nombreVoyagesMois <= e.plafondApplicable;
});
def(['0479'], 'Pièces à demander', 'pièces', ['piecesRequises', 'piecesPresentes'], (e) => {
  if (!Array.isArray(e.piecesRequises) || !Array.isArray(e.piecesPresentes)) return null;
  return e.piecesRequises.filter((p) => !e.piecesPresentes.includes(p)).length;
});
def(['0461'], 'Perte d’un scénario', 'montant', ['valeurScenario', 'coutInitial'], (e) => (isNum(e.valeurScenario) && isNum(e.coutInitial) ? Math.min(0, e.valeurScenario - e.coutInitial) : null));

// -- the six remaining computations (2026-12-22) ---------------------------------------------------
const numbers = (v) => Array.isArray(v) && v.every(isNum);
// CAL-0260 — balance gap: the sum of the debit column against the sum of the credit column. A balance is
// balanced when the gap is nil; the gap itself is the figure, never a rounded « OK ».
def(['0260'], 'Écart de balance', 'indices', ['debits', 'credits'], (e) => {
  if (!numbers(e.debits) || !numbers(e.credits)) return null;
  const totalDebits = round(sum(e.debits), 2);
  const totalCredits = round(sum(e.credits), 2);
  const ecart = round(totalDebits - totalCredits, 2);
  return { totalDebits, totalCredits, ecart, equilibree: ecart === 0 };
});
// CAL-0261 — balance sheet totals: assets, liabilities (equity + debts), the gap between them, and the working
// capital need when its three parts are given.
def(['0261'], 'Totaux du bilan', 'indices', ['actifs', 'passifs'], (e) => {
  if (!numbers(e.actifs) || !numbers(e.passifs)) return null;
  const totalActif = round(sum(e.actifs), 2);
  const totalPassif = round(sum(e.passifs), 2);
  const solde = round(totalActif - totalPassif, 2);
  const bfr = [e.stocks, e.creances, e.dettesCourtes].every(isNum) ? round(e.stocks + e.creances - e.dettesCourtes, 2) : null;
  return { totalActif, totalPassif, solde, equilibre: solde === 0, bfr };
}, { optionnels: ['stocks', 'creances', 'dettesCourtes'] });
// CAL-0281 — the payslips of a batch against the batch's own total: the batch is reconciled when they agree.
def(['0281'], 'Bulletins réconciliés avec le lot', 'indices', ['bulletins', 'totalLot'], (e) => {
  if (!numbers(e.bulletins) || !isNum(e.totalLot)) return null;
  const total = round(sum(e.bulletins), 2);
  const ecart = round(total - e.totalLot, 2);
  return { nombre: e.bulletins.length, total, totalLot: e.totalLot, ecart, reconcilie: ecart === 0 };
});
// CAL-0664 — time-weighted return. Each sub-period runs between two cash flows: its value at the start (after the
// flow) and at the end (before the next one). The sub-period returns are chained, and their sample standard
// deviation is given beside.
def(['0664'], 'Performance pondérée par le temps (TWR)', 'indices', ['debuts', 'fins'], (e) => {
  if (!numbers(e.debuts) || !numbers(e.fins) || e.debuts.length !== e.fins.length || e.debuts.length === 0) return null;
  if (e.debuts.some((v) => v <= 0) || e.fins.some((v) => v < 0)) return null;
  const rendements = e.debuts.map((v, i) => e.fins[i] / v - 1);
  const twr = rendements.reduce((t, r) => t * (1 + r), 1) - 1;
  const moyenne = sum(rendements) / rendements.length;
  const ecartType = rendements.length > 1 ? Math.sqrt(sum(rendements, (r) => (r - moyenne) ** 2) / (rendements.length - 1)) : null;
  return { periodes: rendements.length, twr: round(twr * 100, 4), ecartType: ecartType === null ? null : round(ecartType * 100, 4) };
});
// CAL-20 — a shared expense: each participant's share by weight (all 1 = equal parts), and each one's new balance
// (what they paid minus their share; positive = is owed). The rounding remainder goes to the largest share so the
// shares always add up to the amount.
def(['20'], 'Dépense partagée', 'indices', ['montant', 'poids', 'payeur'], (e) => {
  if (!isNum(e.montant) || e.montant < 0 || !numbers(e.poids) || e.poids.length === 0 || e.poids.some((w) => w < 0)) return null;
  const n = e.poids.length;
  if (!Number.isInteger(e.payeur) || e.payeur < 0 || e.payeur >= n) return null;
  const totalWeight = sum(e.poids);
  if (totalWeight <= 0) return null;
  const parts = e.poids.map((w) => round((e.montant * w) / totalWeight, 2));
  const gap = round(e.montant - sum(parts), 2);
  if (gap !== 0) {
    const big = parts.reduce((bi, p, i) => (p > parts[bi] ? i : bi), 0);
    parts[big] = round(parts[big] + gap, 2);
  }
  const soldes = parts.map((p, i) => round((i === e.payeur ? e.montant : 0) - p, 2));
  return { parts, soldes };
});
// CAL-23 — household stress test: income falls by `choc` percent. New monthly flow, deficit, months the reserve
// covers it, and how many objectives (monthly contributions, in priority order) the surplus no longer funds.
def(['23'], 'Test de résistance du foyer', 'indices', ['revenus', 'depensesEssentielles', 'reserve', 'choc'], (e) => {
  if (![e.revenus, e.depensesEssentielles, e.reserve, e.choc].every(isNum) || e.choc < 0 || e.choc > 100 || e.reserve < 0) return null;
  const nouveauFlux = round(e.revenus * (1 - e.choc / 100) - e.depensesEssentielles, 2);
  const deficit = nouveauFlux < 0 ? -nouveauFlux : 0;
  const moisCouverture = deficit > 0 ? round(e.reserve / deficit, 2) : null;
  let objectifsTouches = null;
  if (numbers(e.objectifs)) {
    let left = Math.max(0, nouveauFlux);
    objectifsTouches = 0;
    for (const m of e.objectifs) {
      if (m <= left) left = round(left - m, 2);
      else {
        objectifsTouches += 1;
        left = 0;
      }
    }
  }
  return { nouveauFlux, deficit, couvert: deficit === 0, moisCouverture, objectifsTouches };
}, { optionnels: ['objectifs'] });

// -- the 14 formulas the audit of 2026-12-26 found missing (R61-21) ------------------------------------------------
// Each follows the client's own column « Gestion absent/erreur »: a missing input or a zero denominator gives null.
const allNum = (e, keys) => keys.every((k) => isNum(e[k]));
def(['0076'], 'Complétude du profil initial', '%', ['champsValides', 'champsObligatoires'], (e) =>
  allNum(e, ['champsValides', 'champsObligatoires']) && e.champsValides >= 0 && e.champsValides <= e.champsObligatoires ? pct(e.champsValides, e.champsObligatoires) : null);
// The client's weights are « illustratifs, affichés et versionnés » — never a credit score. Each criterion is a ratio 0..1.
export const PROGRESS_INDEX_WEIGHTS = { version: '2026-12-26', poids: { f74: 0.2, f75: 0.2, f76: 0.2, f77: 0.15, f78: 0.1, f79: 0.15 } };
def(['0094'], 'Indice de progression accompagné (poids illustratifs)', 'ratio', Object.keys(PROGRESS_INDEX_WEIGHTS.poids), (e) => {
  const keys = Object.keys(PROGRESS_INDEX_WEIGHTS.poids);
  if (!keys.every((k) => isNum(e[k]) && e[k] >= 0 && e[k] <= 1)) return null;
  return sum(keys, (k) => PROGRESS_INDEX_WEIGHTS.poids[k] * e[k]);
});
def(['0144'], 'Trésorerie après financement', 'montant', ['cashBase', 'decaissementFinancement', 'echeances', 'coutInitial'], (e) =>
  allNum(e, ['cashBase', 'decaissementFinancement', 'echeances', 'coutInitial']) ? e.cashBase + e.decaissementFinancement - e.echeances - e.coutInitial : null);
def(['0199'], 'Trésorerie libérée par une baisse du délai clients (scénario)', 'montant', ['caCredit', 'joursPeriode', 'joursGagnes'], (e) => {
  const daily = div(e.caCredit, e.joursPeriode);
  return daily === null || !isNum(e.joursGagnes) || e.joursPeriode <= 0 ? null : daily * e.joursGagnes;
});
def(['0217'], 'Délai moyen de clôture', 'jours', ['delaisJours'], (e) =>
  Array.isArray(e.delaisJours) && e.delaisJours.length > 0 && e.delaisJours.every((d) => isNum(d) && d >= 0) ? sum(e.delaisJours) / e.delaisJours.length : null);
def(['0250'], 'Provision indicative des congés', 'montant', ['joursNonPris', 'coutJournalier'], (e) =>
  allNum(e, ['joursNonPris', 'coutJournalier']) && e.joursNonPris >= 0 && e.coutJournalier >= 0 ? e.joursNonPris * e.coutJournalier : null);
ratio(['0306'], 'Ratio de financement (confirmé ÷ visé)', 'montantConfirme', 'cible');
def(['0313'], 'Taux d’affectation', '%', ['affectes', 'eligibles'], (e) => (allNum(e, ['affectes', 'eligibles']) && e.affectes <= e.eligibles ? pct(e.affectes, e.eligibles) : null));
def(['0332'], 'Couverture des charges fixes', 'mois', ['tresorerieLibre', 'chargesFixesMensuelles'], (e) =>
  allNum(e, ['tresorerieLibre', 'chargesFixesMensuelles']) && e.chargesFixesMensuelles > 0 ? Math.max(0, e.tresorerieLibre) / e.chargesFixesMensuelles : null);
def(['0334'], 'Trésorerie après provisions', 'montant', ['cashLibre', 'provisions'], (e) =>
  isNum(e.cashLibre) && Array.isArray(e.provisions) && e.provisions.every((p) => isNum(p) && p >= 0) ? e.cashLibre - sum(e.provisions) : null);
def(['0482'], 'Impact suivi (projets ayant atteint leur jalon)', '%', ['projetsAtteignantJalon', 'projetsSuivis'], (e) =>
  allNum(e, ['projetsAtteignantJalon', 'projetsSuivis']) && e.projetsAtteignantJalon <= e.projetsSuivis ? pct(e.projetsAtteignantJalon, e.projetsSuivis) : null);
// flux: [{ probabilite: 0..1, montant: signed (+ entrée, − sortie) }] — an expected value, never a guaranteed cash.
def(['0519'], 'Trésorerie d’un scénario pondéré', 'montant', ['cashInitial', 'flux'], (e) => {
  if (!isNum(e.cashInitial) || !Array.isArray(e.flux)) return null;
  if (!e.flux.every((f) => f && isNum(f.probabilite) && f.probabilite >= 0 && f.probabilite <= 1 && isNum(f.montant))) return null;
  return e.cashInitial + sum(e.flux, (f) => f.probabilite * f.montant);
});
def(['0578'], 'Dette financière nette ÷ EBITDA', 'fois', ['detteFinanciere', 'cash', 'ebitda'], (e) =>
  allNum(e, ['detteFinanciere', 'cash', 'ebitda']) && e.ebitda > 0 ? (e.detteFinanciere - e.cash) / e.ebitda : null);
def(['0684'], 'Rétention brute du revenu (GRR)', '%', ['mrrDebut', 'contraction', 'churn'], (e) => {
  if (!allNum(e, ['mrrDebut', 'contraction', 'churn']) || e.mrrDebut <= 0 || e.contraction < 0 || e.churn < 0) return null;
  return Math.max(0, Math.min(100, ((e.mrrDebut - e.contraction - e.churn) / e.mrrDebut) * 100));
});

// -- project management, annex CAL-002 to CAL-057 (V2-Y, 2026-12-23) ----------------------------------------------------
// The client's own sets of the project workbook (sheet « Formules »): every formula below is checked against the expected
// value of its set (tests/functional/finProjectCalculs.test.js). Rates are returned as ratios (0.6 is 60 %), as the
// client's expected values are. A denominator that is zero or absent gives « non calculé » (null), never a guess.
const two = (a, b, fn) => (e) => (isNum(e[a]) && isNum(e[b]) ? fn(e[a], e[b]) : null);
const three = (a, b, c, fn) => (e) => (isNum(e[a]) && isNum(e[b]) && isNum(e[c]) ? fn(e[a], e[b], e[c]) : null);
const share = (num, den) => two(num, den, (n, d) => (d === 0 ? null : n / d));
const runway = (cash, burn) => two(cash, burn, (c, b) => (b > 0 ? c / b : null));

def(['002'], 'Criticité du risque (probabilité × impact)', 'points', ['probabilite', 'impact'], (e) => (isNum(e.probabilite) && isNum(e.impact) && e.probabilite >= 1 && e.probabilite <= 5 && e.impact >= 1 && e.impact <= 5 ? e.probabilite * e.impact : null));
def(['003', '004'], 'Avancement pondéré', 'ratio', ['poidsAcceptes', 'totalApprouve'], share('poidsAcceptes', 'totalApprouve'));
def(['005'], 'Cash disponible', 'DA', ['soldeInitial', 'entrees', 'sorties'], three('soldeInitial', 'entrees', 'sorties', (s, i, o) => s + i - o));
def(['006'], 'Budget consommé', 'ratio', ['coutConstate', 'reference'], share('coutConstate', 'reference'));
def(['011'], 'Conformité des obligations', 'ratio', ['obligationsClosesAvecPreuve', 'exigibles'], share('obligationsClosesAvecPreuve', 'exigibles'));
def(['012'], 'Chiffre d’affaires prévisionnel', 'DA', ['quantite', 'prixNet'], two('quantite', 'prixNet', (q, p) => q * p));
def(['013'], 'Marge sur coûts variables', 'DA', ['quantite', 'prix', 'coutVariableUnitaire'], three('quantite', 'prix', 'coutVariableUnitaire', (q, p, c) => q * (p - c)));
def(['014'], 'Taux de marge variable', 'ratio', ['margeVariable', 'caPrevu'], share('margeVariable', 'caPrevu'));
def(['015'], 'Seuil de rentabilité', 'DA', ['chargesFixes', 'tauxMargeVariable'], two('chargesFixes', 'tauxMargeVariable', (f, t) => (t > 0 ? f / t : null)));
def(['016'], 'Seuil de rentabilité en prestations', 'unités', ['chargesFixes', 'prix', 'coutVariableUnitaire'], three('chargesFixes', 'prix', 'coutVariableUnitaire', (f, p, c) => (p - c > 0 ? Math.ceil(f / (p - c)) : null)));
def(['019'], 'Marge de trésorerie', 'DA', ['caEncaisseNet', 'depensesReglees'], two('caEncaisseNet', 'depensesReglees', (a, b) => a - b));
def(['020'], 'Taux de marge de trésorerie', 'ratio', ['margeTresorerie', 'caEncaisseNet'], share('margeTresorerie', 'caEncaisseNet'));
def(['021'], 'Dette fournisseur', 'DA', ['ht', 'tvaNonRecuperable', 'paiement'], three('ht', 'tvaNonRecuperable', 'paiement', (h, t, p) => h + t - p));
def(['022'], 'Coût rendu unitaire du lot', 'DA/unité', ['achat', 'fraisAttribues', 'unitesRecues'], three('achat', 'fraisAttribues', 'unitesRecues', (a, f, u) => (u > 0 ? (a + f) / u : null)));
def(['023'], 'Taux de vente du lot', 'ratio', ['unitesVendues', 'unitesRecues'], share('unitesVendues', 'unitesRecues'));
def(['024'], 'Marge du lot vendu', 'DA', ['unitesVendues', 'prixNet', 'coutUnitaire'], three('unitesVendues', 'prixNet', 'coutUnitaire', (u, p, c) => u * (p - c)));
def(['025'], 'Conversion des intentions du pilote', 'ratio', ['intentionsValides', 'testeursQualifies'], share('intentionsValides', 'testeursQualifies'));
def(['026'], 'Budget d’expérimentation restant', 'DA', ['budget', 'coutsConstates'], two('budget', 'coutsConstates', (b, c) => b - c));
def(['027'], 'Pièces critiques vérifiées', 'ratio', ['piecesValidees', 'piecesExigees'], share('piecesValidees', 'piecesExigees'));
def(['028'], 'Capital restant à libérer', 'DA', ['souscrit', 'libere'], two('souscrit', 'libere', (s, l) => s - l));
def(['029', '034'], 'Autonomie de trésorerie (runway)', 'mois', ['cashDisponible', 'burnMensuel'], runway('cashDisponible', 'burnMensuel'));
def(['030'], 'Croissance du revenu récurrent', 'ratio', ['mrrInitial', 'mrrFinal'], two('mrrInitial', 'mrrFinal', (i, f) => (i === 0 ? null : (f - i) / i)));
def(['031'], 'Perte de clients', 'ratio', ['clientsPerdus', 'clientsDebut'], share('clientsPerdus', 'clientsDebut'));
def(['032'], 'Coût d’acquisition d’un client', 'DA/client', ['coutsAcquisition', 'nouveauxClients'], share('coutsAcquisition', 'nouveauxClients'));
def(['033'], 'Défauts critiques réduits', 'ratio', ['base', 'actuel'], two('base', 'actuel', (b, a) => (b === 0 ? null : (b - a) / b)));
def(['035'], 'Taux de réception du stock', 'ratio', ['recu', 'prevu'], share('recu', 'prevu'));
def(['036'], 'Écart de caisse', 'DA', ['compte', 'ouverture', 'recettes', 'sorties'], (e) => (['compte', 'ouverture', 'recettes', 'sorties'].every((k) => isNum(e[k])) ? e.compte - (e.ouverture + e.recettes - e.sorties) : null));
def(['037'], 'Rotation du stock', 'fois', ['coutVentes', 'stockMoyen'], share('coutVentes', 'stockMoyen'));
def(['038'], 'Besoin en fonds de roulement d’exploitation', 'DA', ['stock', 'creances', 'dettes'], three('stock', 'creances', 'dettes', (s, c, d) => s + c - d));
def(['039'], 'Taux d’occupation', 'ratio', ['heuresFacturables', 'heuresDisponibles'], share('heuresFacturables', 'heuresDisponibles'));
def(['040'], 'Honoraires par heure', 'DA/h', ['honorairesNets', 'heuresMission'], share('honorairesNets', 'heuresMission'));
def(['041'], 'Créance de mission', 'DA', ['factureNet', 'encaisse'], two('factureNet', 'encaisse', (f, p) => f - p));
def(['042'], 'Retour sur investissement du projet', 'ratio', ['gainsNets', 'investissement'], two('gainsNets', 'investissement', (g, i) => (i === 0 ? null : (g - i) / i)));
def(['043'], 'Engagement restant', 'DA', ['commande', 'constate'], two('commande', 'constate', (c, k) => c - k));
def(['044'], 'Coût analytique alloué', 'DA', ['source', 'cle'], two('source', 'cle', (s, k) => (k >= 0 && k <= 1 ? s * k : null)));
def(['045'], 'Taux de rendement synthétique (TRS)', 'ratio', ['disponibilite', 'performance', 'qualite'], three('disponibilite', 'performance', 'qualite', (a, b, c) => a * b * c));
def(['046'], 'Coût de revient unitaire', 'DA/unité', ['couts', 'unites'], share('couts', 'unites'));
def(['047'], 'Taux de rebuts', 'ratio', ['unitesRejetees', 'produites'], share('unitesRejetees', 'produites'));
def(['048'], 'Contre-valeur d’un apport en devise', 'DA', ['montantDevise', 'taux'], two('montantDevise', 'taux', (m, t) => m * t));
def(['049'], 'Écart de change', 'DA', ['montantDevise', 'tauxReel', 'tauxReference'], three('montantDevise', 'tauxReel', 'tauxReference', (m, r, f) => m * (r - f)));
def(['050'], 'Taux de traçabilité des fonds', 'ratio', ['apportsAvecPreuves', 'apportsRecus'], share('apportsAvecPreuves', 'apportsRecus'));
def(['051'], 'Coût rendu total', 'DA', ['prix', 'fret', 'assurance', 'droits', 'autres'], (e) => (['prix', 'fret', 'assurance', 'droits', 'autres'].every((k) => isNum(e[k])) ? e.prix + e.fret + e.assurance + e.droits + e.autres : null));
def(['052'], 'Coût rendu unitaire', 'DA/unité', ['coutRendu', 'unitesRecues'], share('coutRendu', 'unitesRecues'));
def(['054'], 'Créance en devise', 'devise', ['factureNette', 'recettesRapprochees'], two('factureNette', 'recettesRapprochees', (f, r) => f - r));
def(['055'], 'Taux de recouvrement', 'ratio', ['recettesRapprochees', 'exigible'], share('recettesRapprochees', 'exigible'));
def(['056'], 'Marge nette de l’opération', 'DA', ['caNetComparable', 'coutsAttribues'], two('caNetComparable', 'coutsAttribues', (c, k) => c - k));
def(['057'], 'Taux de marge de l’opération', 'ratio', ['marge', 'caNet'], share('marge', 'caNet'));

export const FORMULA_IDS = Object.keys(FORMULAS);

/** Runs one formula. Never throws on bad data: it answers null and says what is missing. */
export function runFormula(code, entrees = {}) {
  const f = FORMULAS[code];
  if (!f) return null;
  const missing = f.requis.filter((k) => entrees[k] === undefined || entrees[k] === null || (Array.isArray(entrees[k]) && entrees[k].length === 0 && !['debits', 'credits'].includes(k)));
  let resultat = null;
  const warnings = [];
  if (missing.length === 0) {
    resultat = f.calc(entrees);
    if (resultat === null) warnings.push('Le calcul n’est pas possible avec ces valeurs (dénominateur nul ou valeur non numérique).');
  } else {
    warnings.push(`Valeur manquante : ${missing.join(', ')}.`);
  }
  return {
    formule_id: f.id,
    nom: f.nom,
    unite: f.unite,
    resultat: typeof resultat === 'number' ? round(resultat) : resultat,
    entrees_snapshot: entrees,
    manquantes: missing,
    avertissements: warnings,
  };
}

/** The catalogue the screen lists: id, name, unit and the inputs each formula asks for. */
export const formulaCatalogue = () => Object.values(FORMULAS).map((f) => ({ id: f.id, nom: f.nom, unite: f.unite, entrees: f.requis, optionnelles: f.optionnels }));
