# Jeux d'essais automatisés

Au total : 3044 cas écrits.

Généré par `npm run test:sets` à partir des fichiers de test. Les nombres sont ceux des cas écrits dans chaque fichier.

## Règles et formules (tests unitaires) — 54 fichiers, 784 cas

| Fichier | Cas | Ce qu'il vérifie |
|---|---:|---|
| unit/article.test.js | 9 | bodyToText |
| unit/chatbot.test.js | 3 | guided assistant validation |
| unit/comparator.test.js | 12 | amounts |
| unit/comparison.test.js | 17 | the criteria vocabulary |
| unit/domain.test.js | 18 | certificate numbers |
| unit/finAlerts.test.js | 10 | P6-22 — les seuils viennent du référentiel, pas d’une habitude |
| unit/finAssistant.test.js | 7 | the 7 personal intents (P8-19) |
| unit/finBudget.test.js | 36 | P6-05 — periods |
| unit/finBudgetMeasures.test.js | 5 | R61-7 — budget measures worked by hand |
| unit/finBusiness.test.js | 26 | P7-02 — le catalogue des chiffres d’entreprise est le nôtre, et le dit |
| unit/finBusinessPilot.test.js | 15 | stock by lot (CNV-16) |
| unit/finCalendar.test.js | 29 | P6-07 — occurrences of a recurrence |
| unit/finCategoryLanguage.test.js | 3 | official category names in the reading language |
| unit/finCertification.test.js | 6 | the catalogue |
| unit/finClientFigures.test.js | 30 | payroll: the client case of 60 000 DA |
| unit/finCollective.test.js | 9 | the collective catalogue holds the 13 formulas and 4 algorithms of the workbook |
| unit/finCollectiveCategoryMap.test.js | 2 | the common-to-reference mapping |
| unit/finCredit.test.js | 26 | P4-02 — les mathématiques, qui ne dépendent d’aucune banque |
| unit/finDashboard.test.js | 28 | P6-06 — the registry |
| unit/finDataModel.test.js | 29 | the client's category reference |
| unit/finFinancingMeasures.test.js | 6 | R61-5 — financing measures worked by hand |
| unit/finFreshnessMeasures.test.js | 5 | R61-4 — freshness measures worked by hand |
| unit/finHealth.test.js | 31 | P6-22 — les pondérations sont celles du client |
| unit/finHrMeasures.test.js | 6 | R61-3 — HR measures worked by hand |
| unit/finIntents.test.js | 14 | P6-22 — les 25 intentions du client |
| unit/finLedgerMeasures.test.js | 7 | R61-2 — accounting measures worked by hand |
| unit/finNavigation.test.js | 18 | P1-12 — the nine entries of the client |
| unit/finOnboarding.test.js | 30 | the question registry follows the client's screens |
| unit/finPayroll.test.js | 20 | P4-14 — le référentiel de paie porte ses sources |
| unit/finPostal.test.js | 26 | P4-17 — le référentiel est celui du client, sans retouche |
| unit/finProductionMeasures.test.js | 4 | R61-6 — industrial measures worked by hand |
| unit/finProfile.test.js | 13 | isAdultAgeRange |
| unit/finProgressionMeasures.test.js | 5 | R61-8 — progression measures worked by hand |
| unit/finQaGrid.test.js | 22 | grille QA du client — 1. cas nominal : résultat exact |
| unit/finReserve.test.js | 5 | P8-04 — the months of history the essential expenses are averaged over |
| unit/finSalesMeasures.test.js | 10 | R61-1 — sales measures worked by hand |
| unit/finSpaceGoalGap.test.js | 9 | the due dates and what is expected |
| unit/finSpendingCurve.test.js | 4 | the spending curve |
| unit/finSynthesis.test.js | 37 | the period |
| unit/finTrade.test.js | 15 | conversion at a dated rate (DEC-015, CNV-10) |
| unit/finWealth.test.js | 22 | P6-11 — the vocabularies |
| unit/finance.test.js | 64 | the catalogue and the implementations match |
| unit/infrastructure.test.js | 18 | storage: file names |
| unit/investLab.test.js | 6 | InvestLab |
| unit/invoice.test.js | 7 | decimals |
| unit/paperMarket.test.js | 10 | the months of the market |
| unit/payments.test.js | 4 | notification signature (simulated provider) |
| unit/payslipParse.test.js | 10 | amounts as a payslip writes them |
| unit/projectForecast.test.js | 5 | B5 — the project forecast |
| unit/ratePeriods.test.js | 2 | rate periods |
| unit/sanitize.test.js | 9 | sanitizeRichText — what is kept |
| unit/slug.test.js | 8 | slugify |
| unit/staticMirror.test.js | 2 | the public folder is used only when its .htaccess sends the site to this application |
| unit/validation.test.js | 10 | auth |

## Parcours serveur (tests fonctionnels) — 208 fichiers, 1733 cas

| Fichier | Cas | Ce qu'il vérifie |
|---|---:|---|
| functional/admin-platform.test.js | 17 | account types (P3-15) |
| functional/admin-regulatory.test.js | 5 | regulatory values to confirm (P13-05) |
| functional/article-translations.test.js | 13 | administration |
| functional/auth.test.js | 22 | service |
| functional/blog-access.test.js | 31 | the list shows a teaser of every published article and locks what the viewer cannot read |
| functional/blog-cms.test.js | 30 | creation |
| functional/blog-public.test.js | 23 | list |
| functional/budgetLab.test.js | 2 | Budget Lab data: 11 profiles, 5 methods, 8 mini-courses, each budget adds up to its resources |
| functional/chatbot.test.js | 7 | administration |
| functional/clientCases.test.js | 22 | TST-00025 — facture honoraires partiellement réglée |
| functional/comparator.test.js | 22 | public comparator, free access |
| functional/comparisons.test.js | 14 | what the interface needs before comparing |
| functional/contactMail.test.js | 2 | the contact form and the mailbox |
| functional/database.test.js | 14 | value constraints |
| functional/duplication.test.js | 10 | duplicating a lesson |
| functional/finAcademy.test.js | 3 | Académie FINCLUDIA |
| functional/finAccount.test.js | 10 | P8-03 — every movement is on an account |
| functional/finAccountingFirm.test.js | 12 | the organisation gives a mandate |
| functional/finAeCashFlows.test.js | 3 | auto-entrepreneur — flows of cash and turnover |
| functional/finAeCorrectifs.test.js | 5 | auto-entrepreneur — the client’s full worked case (section 5) |
| functional/finAeFormalities.test.js | 2 | R42-04 — the formalities of an auto-entrepreneur |
| functional/finAlerts.test.js | 8 | P8-18 — the client’s alerts |
| functional/finAssistant.test.js | 14 | intents administration |
| functional/finAudit.test.js | 6 | F2 — statutory auditors |
| functional/finAutoEntrepreneur.test.js | 8 | auto-entrepreneur — register, no VAT, G12 from the register |
| functional/finBudget.test.js | 28 | P6-05 — budgets: the period |
| functional/finBudgetMeasures.test.js | 2 | R61-7 — budget measures on the dashboard |
| functional/finBudgetR28.test.js | 4 | R28 — a salary on the 27th counts once, for the month it funds |
| functional/finBusinessDebt.test.js | 2 | ECR-0103 — debts and coverage |
| functional/finBusinessJourney.test.js | 3 | R22-03 — the journey of each professional public |
| functional/finBusinessTools.test.js | 2 | lot F |
| functional/finCalendar.test.js | 27 | P6-07 — recurrences |
| functional/finCapitalNeed.test.js | 3 | ECR-0067 — besoins de capitaux |
| functional/finCash.test.js | 3 | ECR-0073 — the cash register |
| functional/finCategories.test.js | 29 | reading the reference |
| functional/finClientQa.test.js | 16 | the client’s controls on money (QA-P01 to QA-P10) |
| functional/finCockpits.test.js | 6 | ECR-0052 — cockpit de la start-up |
| functional/finCoherence.test.js | 8 | Audit de cohérence entre écrans |
| functional/finCoherenceAdmin.test.js | 14 | A1 — an article: admin list ⇄ blog ⇄ article page ⇄ sitemap ⇄ admin home |
| functional/finCoherenceBusiness.test.js | 5 | Espace professionnel — factures et règlements |
| functional/finCoherenceLearning.test.js | 1 | Formations — le parcours d’une apprenante, relu à chaque étape |
| functional/finCoherenceShared.test.js | 5 | Gestion commune — partages et arrondis |
| functional/finCoherenceWorkflows.budgets.test.js | 0 |  |
| functional/finCoherenceWorkflows.comptes.test.js | 0 |  |
| functional/finCoherenceWorkflows.corriger.test.js | 0 |  |
| functional/finCoherenceWorkflows.salaire-bords.test.js | 0 |  |
| functional/finCohortFollowUp.test.js | 1 | pseudonymised follow-up of a session |
| functional/finComplement3.test.js | 7 | payroll and HR — employer file, employee file, dashboard |
| functional/finComplement3More.test.js | 6 | the firm's API — same rights as the screen, scoped tokens, immediate revocation |
| functional/finCopilotE1b.test.js | 2 | E1: client keywords reach the right part |
| functional/finCopilotMore.test.js | 7 | the questions are recognised by their words, in the client’s own wording |
| functional/finCostModel.test.js | 3 | D1: the PMI case of the manual — centres, costs, results and the accounting control |
| functional/finCustomers.test.js | 2 | ECR-0075 — credit limit and approval |
| functional/finDashboard.test.js | 23 | P6-06 — one request answers the screen |
| functional/finDashboardsR30.test.js | 5 | R30 — each public, its own dashboards |
| functional/finDebtBudget.test.js | 4 | a debt instalment in the budget |
| functional/finDebtProgress.test.js | 1 | what has been repaid on a debt |
| functional/finDiaspora.test.js | 4 | a project followed from abroad |
| functional/finEducation.test.js | 5 | P8-17 — the educational layer |
| functional/finErp.test.js | 3 | depots, transfers, counts (ECR-0261) |
| functional/finExportCenter.test.js | 2 | ECR-0016 / 0322 / 0349 — exports and archives |
| functional/finFinancerReview.test.js | 7 | ECR-0285 / ECR-0134 — pipeline et classement |
| functional/finFinancingMeasures.test.js | 3 | R61-5 — financing measures on the need screen |
| functional/finFirmDossier.test.js | 8 | C1 / C2 / C4 — the client sends files; the firm reads them |
| functional/finFirmTeam.test.js | 5 | C9 to C12 — the firm team, the diagnostic, the end of the engagement, the proofs |
| functional/finFirstSteps.test.js | 5 | P8-23 — the eight steps |
| functional/finFormulas.test.js | 19 | formulas worked by hand |
| functional/finFreshnessMeasures.test.js | 4 | R61-4 — freshness and progress on the screens |
| functional/finFundingChoice.test.js | 10 | the funding comparator (CMP-062) |
| functional/finGoalAccount.test.js | 5 | P8-12 — a contribution is a transfer to the goal’s account |
| functional/finHealthMeasures.test.js | 7 | the goals dimension |
| functional/finHome.test.js | 4 | the Accueil |
| functional/finHrMeasures.test.js | 1 | R61-3 — HR measures on the HR screens |
| functional/finHrSecrets.test.js | 2 | R60-6 — données RH protégées |
| functional/finImportCash.test.js | 3 | ECR-0358 — besoin de trésorerie d'un import |
| functional/finIncomeUnifiedR29.test.js | 8 | R29 — one income, whichever side it is entered from |
| functional/finInstitutionSeats.test.js | 2 | ECR-0143 — offers and places of an institution |
| functional/finInvestAlgeria.test.js | 5 | the investment path (pure) |
| functional/finInvestors.test.js | 2 | ECR-0068 / ECR-0218 — valuation and dilution |
| functional/finInvoicing.test.js | 15 | quote → invoice → payment (TST-00028) |
| functional/finLedgerMeasures.test.js | 1 | R61-2 — accounting measures on the accounting screen |
| functional/finLedgerSnapshot.test.js | 2 | month snapshot at closing |
| functional/finLoan.test.js | 5 | P8-13 — « J’ai prêté » and « On m’a prêté » |
| functional/finLotG.test.js | 4 | lot G |
| functional/finLotsD.test.js | 5 | D1 — full costs by centres |
| functional/finManagementIndicators.test.js | 5 | E9 — indicateurs de gestion transversaux |
| functional/finMissionCatalogue.test.js | 5 | the drafted content |
| functional/finMissions.test.js | 9 | the scoring rule |
| functional/finMoney.test.js | 46 | recurring resources |
| functional/finMovement.test.js | 6 | P8-07 — the complete entry |
| functional/finOccurrence.test.js | 5 | P8-11 — the weekend rule (PB-F021) |
| functional/finOffersCompare.test.js | 5 | E2 — documented offers |
| functional/finOfficialStatements.test.js | 7 | R45-D — the official financial statements (EF01, EF02, EF03) |
| functional/finOnboarding.test.js | 33 | the questions asked |
| functional/finPaper.test.js | 32 | P6-12 — the fictional portfolio |
| functional/finPaperMarket.test.js | 4 | the pedagogical market |
| functional/finPartnerPortal.test.js | 3 | lot I: partners and institutions |
| functional/finPayrollLedger.test.js | 5 | payroll and accounting on default rules |
| functional/finPayslips.test.js | 5 | P8-15 — the payslips the person chooses to keep |
| functional/finPhase10.test.js | 10 | P10-01 — a main category can be chosen on its own |
| functional/finPhase11.test.js | 4 | P11-01 — start again |
| functional/finPilot.test.js | 8 | expenses |
| functional/finPostal.test.js | 15 | P4-17 — le référentiel postal par l’API |
| functional/finPractice.test.js | 3 | ECR-0020 — profil de la pratique |
| functional/finProduction.test.js | 5 | sites, ateliers, lignes (ECR-0110) |
| functional/finProductionMeasures.test.js | 1 | R61-6 — industrial measures on the production screens |
| functional/finProductionSteer.test.js | 3 | capacity and maintenance (ECR-0114, ECR-0236, ECR-0240) |
| functional/finProfile.test.js | 13 | reading the profile |
| functional/finProfitability.test.js | 4 | ECR-0026 / ECR-0197 — rentabilité par prestation et horaire |
| functional/finProgressionMeasures.test.js | 2 | R61-8 — progression of the management capabilities |
| functional/finProjectCharter.test.js | 5 | the qualification of a project (V2-A) |
| functional/finProjectDossier.test.js | 11 | R45-C — the project file and the tools the person chooses |
| functional/finProjectFunding.test.js | 2 | the financing plan of a project |
| functional/finProjectGp01.test.js | 4 | the rules of GP01 |
| functional/finProjectGuests.test.js | 3 | the independent controller of a project (PRT-032) |
| functional/finProjectHypotheses.test.js | 5 | the rules of the Canvas hypotheses |
| functional/finProjectLibrary.test.js | 4 | the library of the models (V2-K) |
| functional/finProjectLifecycle.test.js | 6 | the life cycle of a project (V2-B) |
| functional/finProjectMicro.test.js | 8 | the rules of GP02 |
| functional/finProjectModel.test.js | 15 | GP03, the innovative project |
| functional/finProjectPlanning.test.js | 5 | the dates of the planning |
| functional/finProjectRisk.test.js | 2 | ECR-0182 — risks, incidents and arbitrations |
| functional/finProjectSmart.test.js | 5 | the rules of one objective |
| functional/finProjectSpace.test.js | 9 | R42 — the project space of each public |
| functional/finProjectTrade.test.js | 5 | the rules of GP11 and GP12 |
| functional/finProjectWork.test.js | 6 | work packages and the Kanban (V2-D) |
| functional/finPurchasing.test.js | 4 | purchase orders and receptions (ECR-0259, ECR-0260) |
| functional/finR26R27.test.js | 11 | R26-04 — invoices, stock and margin |
| functional/finRatiosActions.test.js | 14 | E4 — the performance ratios |
| functional/finRecette10.test.js | 6 | R10-09 / R10-10 — one account, money in and out |
| functional/finRecette11.test.js | 12 | R11-02 — the explorer opens on its rubrics |
| functional/finRecette12.test.js | 7 | R12-01 — the reserve estimate is accepted whatever the profile |
| functional/finRecette13.test.js | 15 | R13-01 — the account a budget is spent from |
| functional/finRecette14.test.js | 4 | R14 — the Accueil on one account |
| functional/finRecette16.test.js | 9 | R16 — the opening balance is the « revenu initial » |
| functional/finRecette17.test.js | 3 | R17 — the budget: resources = balance + income received + income still expected |
| functional/finRecette31.test.js | 8 | R31-01 — the budget of the month shows the salary that funds it |
| functional/finRecette32.test.js | 9 | R32-01 — the safety reserve, in months of salary |
| functional/finRecette33.test.js | 3 | R33-02 — transfers: a spending on the account debited, an income on the account credited, never twice |
| functional/finRecetteEnLigne.test.js | 8 | an invoice is dated by its day in Algiers: 1 January 00:30 belongs to the new year |
| functional/finRecurring.test.js | 5 | ECR-0253 — recurring invoicing |
| functional/finReferentielChecklist.test.js | 4 | R44-07 / R45-0 — the checklists of the référentiel |
| functional/finRegParamVersions.test.js | 4 | R60-5 — barèmes versionnés |
| functional/finRegWatch.test.js | 8 | R25 — veille réglementaire : the review |
| functional/finReport.test.js | 6 | P8-10 — the monthly report |
| functional/finReports.test.js | 2 | ECR-0149 / ECR-0150 — catalogue and builder |
| functional/finReserve.test.js | 5 | P8-04 — the reserve is the capital of the emergency fund (PB-F018) |
| functional/finRiskMap.test.js | 5 | E3 — the risk map |
| functional/finRules.test.js | 3 | RGL-0007 — une émission rejouée ne crée qu’une créance |
| functional/finSalaryR26.test.js | 3 | R26 — a salary before the account was opened is already in its starting balance |
| functional/finSalesMeasures.test.js | 1 | R61-1 — sales measures on the invoicing screens |
| functional/finSecurityCenter.test.js | 3 | ECR-0015 — settings and security |
| functional/finSharedAdvance.test.js | 10 | the client example |
| functional/finSharedPersonalLink.test.js | 8 | a collective expense paid from a personal account |
| functional/finSharedQc.test.js | 4 | the client’s collective scenarios |
| functional/finSharedRules.test.js | 9 | split by weight and by usage (COL-F03) |
| functional/finSignatures.test.js | 4 | simple electronic signatures |
| functional/finSmallEntity.test.js | 3 | test.txt C2 — PE01 to PE04 of a small entity |
| functional/finSnapshot.test.js | 6 | a kept monthly report |
| functional/finSources.test.js | 1 | ECR-0193 — data sources |
| functional/finSpaceAlerts.test.js | 13 | the common pot (rule A1) |
| functional/finSpaceBudget.test.js | 8 | common budgets (COL-F06 / F07) |
| functional/finSpaceCalendar.test.js | 5 | the calendar of a space |
| functional/finSpaceDashboard.test.js | 4 | the dashboard of a space |
| functional/finSpaceGoalGap.test.js | 5 | the calendar of a common goal |
| functional/finSpaceOwnership.test.js | 10 | a space handed over (R2-02) |
| functional/finSpaceReport.test.js | 6 | the report of a space |
| functional/finSpaceTask.test.js | 10 | tasks of a space |
| functional/finStamp.test.js | 1 | G1 — the stamp |
| functional/finStartupLab.test.js | 6 | ECR-0054 — segments |
| functional/finStartupLabel.test.js | 3 | R45-E — the label Startup |
| functional/finStartupModel.test.js | 11 | ECR-0057 — value proposition |
| functional/finStartupStages.test.js | 1 | R60-2 — the four stages of the Start-uppeur |
| functional/finStockLayout.test.js | 4 | stock layouts, by hand |
| functional/finSupply.test.js | 2 | ECR-0086 / ECR-0121 — replenishment plan |
| functional/finTax.test.js | 11 | R24 — the accounting firm keeps the books from its own space |
| functional/finToolFavorites.test.js | 4 | P8-15 — the favourite tools |
| functional/finTrade.test.js | 9 | an import operation, from order to stock |
| functional/finTradePartners.test.js | 6 | F3a — a carrier invited on one shipment |
| functional/finTransition.test.js | 3 | ECR-0051 — move to a larger structure |
| functional/finVaultImports.test.js | 4 | ECR-0006 — the document vault |
| functional/finVaultRetention.test.js | 2 | retention and legal hold of the vault |
| functional/finWealth.test.js | 24 | P6-11 — assets |
| functional/finWealthAccounts.test.js | 5 | P8-14 — the patrimony reads the accounts |
| functional/finWorkingCapital.test.js | 2 | ECR-0084 — the working capital |
| functional/fiscalSocialSimulators.test.js | 11 | IFU |
| functional/formation-structure.test.js | 25 | chapters and lessons |
| functional/formations-cms.test.js | 16 | formation |
| functional/glossary.test.js | 20 | glossary terms, administration |
| functional/identity.test.js | 24 | names |
| functional/invoice.test.js | 5 | invoice generator |
| functional/learning.test.js | 25 | catalogue |
| functional/lesson-blocks.test.js | 36 | block types: what the server accepts, fills in and cleans |
| functional/lessonParts.test.js | 5 | R24 — a lesson in parts |
| functional/newsletter.test.js | 36 | subscribing (double opt-in) |
| functional/openapi.test.js | 2 | OpenAPI |
| functional/p4-05-validation.test.js | 14 | P4-05 — critère 1 : au moins deux outils sont utilisables |
| functional/password-reset.test.js | 12 | asking for a link |
| functional/payment-chargily.test.js | 7 | starting a payment |
| functional/payments.test.js | 11 | offers |
| functional/quizzes.test.js | 37 | authoring |
| functional/scenarios.test.js | 16 | keeping a simulation |
| functional/seo.test.js | 12 | pages sent to search engines |
| functional/simulations.test.js | 32 | catalogue |
| functional/simulatorCompound.test.js | 11 | the client worked examples |
| functional/techIncidents.test.js | 2 | technical incidents |
| functional/techMetrics.test.js | 3 | technical metrics |
| functional/tradeCountries.test.js | 2 | R45-A — the register of countries |

## Sécurité et autorisations — 51 fichiers, 443 cas

| Fichier | Cas | Ce qu'il vérifie |
|---|---:|---|
| security/accountDeletion.test.js | 4 | the other member of a shared space keeps its common expenses, paid by « Ancien membre » |
| security/apiNoStore.test.js | 1 | API answers are never cached |
| security/authentication.test.js | 12 | forged or invalid session values are refused (401) |
| security/authorization.test.js | 9 | route audit |
| security/chatbot.test.js | 4 | guided assistant security |
| security/crossTenant.1.test.js | 0 |  |
| security/crossTenant.2.test.js | 0 |  |
| security/crossTenant.3.test.js | 0 |  |
| security/crossTenant.4.test.js | 0 |  |
| security/csp.test.js | 1 | the content-security policy |
| security/explorer.test.js | 10 | access: reserved to adults, deny by default |
| security/finAssistant.test.js | 8 | fin-assistant security |
| security/finBudget.test.js | 9 | another account's budget |
| security/finBusiness.test.js | 18 | P7-02 — l’espace entreprise est réservé aux majeurs |
| security/finCalendar.test.js | 14 | the whole calendar needs a session |
| security/finCategories.test.js | 9 | another account's category |
| security/finDebt.test.js | 6 | another account's debt |
| security/finFunding.test.js | 7 | funding readiness |
| security/finGoal.test.js | 6 | another account's goal |
| security/finJourney.test.js | 16 | P6-17 — the 18+ gate is applied, at last |
| security/finMoney.test.js | 16 | another account's money |
| security/finNavigation.test.js | 9 | P1-12 — the menu the API serves |
| security/finNotification.test.js | 11 | the notification centre |
| security/finOrganization.test.js | 11 | organisations — the creator is the owner |
| security/finPasseport.test.js | 14 | access and isolation |
| security/finProfile.test.js | 4 | requireAdult: deny by default |
| security/finPush.test.js | 10 | subscribing |
| security/finReserve.test.js | 4 | the safety reserve |
| security/finSearch.test.js | 8 | global search |
| security/finShared.test.js | 8 | a space the caller is not in |
| security/finSharedReceipt.test.js | 6 | the receipt of a shared expense |
| security/finSharedRecurrence.test.js | 5 | a space the caller is not in |
| security/finSpace.test.js | 24 | a space needs a session, and membership |
| security/finSpaceClosing.test.js | 7 | a group space |
| security/finSpaceGoal.test.js | 10 | common goals |
| security/finTrust.test.js | 18 | the data inventory |
| security/finWealth.test.js | 9 | the whole of real patrimony needs a session |
| security/glossary.test.js | 4 | glossary and guides security |
| security/hardening.test.js | 11 | response headers |
| security/injection.test.js | 19 | stored XSS: rich text |
| security/invoice.test.js | 3 | invoice generator security |
| security/media-protection.test.js | 19 | private storage |
| security/newsletter-production.test.js | 3 | no e-mail provider configured |
| security/p5-01-audit.test.js | 10 | P5-01 — cloisonnement : aucune route ne laisse filtrer la donnée d’un autre |
| security/p5-02-audit.test.js | 15 | P5-02 — les en-têtes de sécurité sont bien posés |
| security/p5-03-audit.test.js | 7 | P5-03 — aucune route de fichier n’est publique |
| security/payments-production.test.js | 4 | no payment provider configured |
| security/payments.test.js | 14 | notification authenticity |
| security/rate-limits.test.js | 12 | authentication |
| security/rolesAndWindows.test.js | 4 | Espaces professionnels — rôles, publics, fenêtres |
| security/spaces.test.js | 10 | a personal account never reaches the business spaces |

## Cohérence du code, des textes et de la base — 5 fichiers, 84 cas

| Fichier | Cas | Ce qu'il vérifie |
|---|---:|---|
| consistency/data.test.js | 33 | a realistic history leaves the system consistent |
| consistency/project.test.js | 36 | client <-> server contract |
| consistency/screens.test.js | 5 | the texts a person reads |
| consistency/seo.test.js | 5 | search engines: the server and the website agree |
| consistency/toolsCatalogue.test.js | 5 | the tools catalogue (P8-15) |
