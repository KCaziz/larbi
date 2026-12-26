# Catalogue de données

> Généré le 2026-12-26 par `node scripts/generate-contract-deliverables.js` (dossier server), depuis `server/prisma/schema.prisma`. Ne pas modifier à la main : relancer le script après chaque migration.

La base contient **339 tables** et **4154 colonnes**. Base : MariaDB (compatible MySQL). Les montants sont enregistrés en unités mineures (centimes) sauf mention contraire dans le commentaire de la table.

Pour chaque table : son nom dans la base, le commentaire laissé dans le code source (en anglais, tel quel), puis chaque champ. Un « lien vers » une autre table n'est pas une colonne : c'est la relation, portée par la colonne citée dans « lien par ».

## Sommaire

- [AccountType](#accounttype) — `account_types`
- [Article](#article) — `articles`
- [ArticleCategory](#articlecategory) — `article_categories`
- [ArticleTag](#articletag) — `article_tags`
- [ArticleTranslation](#articletranslation) — `article_translations`
- [Certification](#certification) — `certifications`
- [ChatbotEntry](#chatbotentry) — `chatbot_entries`
- [ComparatorBank](#comparatorbank) — `comparator_banks`
- [ComparatorCondition](#comparatorcondition) — `comparator_conditions`
- [ComparatorMeta](#comparatormeta) — `comparator_meta`
- [ConsentEvent](#consentevent) — `consent_events`
- [ContactMessage](#contactmessage) — `contact_messages`
- [Course](#course) — `courses`
- [CourseProgress](#courseprogress) — `course_progress`
- [DataRequest](#datarequest) — `data_requests`
- [Enrollment](#enrollment) — `enrollments`
- [FinAcademyCase](#finacademycase) — `fin_academy_cases`
- [FinAcademyModule](#finacademymodule) — `fin_academy_modules`
- [FinAccount](#finaccount) — `fin_accounts`
- [FinAsset](#finasset) — `fin_assets`
- [FinAuditAppointment](#finauditappointment) — `fin_audit_appointments`
- [FinAuditItem](#finaudititem) — `fin_audit_items`
- [FinAuditLog](#finauditlog) — `fin_audit_logs`
- [FinBudget](#finbudget) — `fin_budgets`
- [FinBusiness](#finbusiness) — `fin_businesses`
- [FinBusinessAbsence](#finbusinessabsence) — `fin_business_absences`
- [FinBusinessAction](#finbusinessaction) — `fin_business_actions`
- [FinBusinessAllocationKey](#finbusinessallocationkey) — `fin_business_allocation_keys`
- [FinBusinessBom](#finbusinessbom) — `fin_business_boms`
- [FinBusinessBomLine](#finbusinessbomline) — `fin_business_bom_lines`
- [FinBusinessBudget](#finbusinessbudget) — `fin_business_budgets`
- [FinBusinessCampaign](#finbusinesscampaign) — `fin_business_campaigns`
- [FinBusinessCampaignCommitment](#finbusinesscampaigncommitment) — `fin_business_campaign_commitments`
- [FinBusinessCampaignReport](#finbusinesscampaignreport) — `fin_business_campaign_reports`
- [FinBusinessCandidate](#finbusinesscandidate) — `fin_business_candidates`
- [FinBusinessCapacityPlan](#finbusinesscapacityplan) — `fin_business_capacity_plans`
- [FinBusinessCapexProject](#finbusinesscapexproject) — `fin_business_capex_projects`
- [FinBusinessCapital](#finbusinesscapital) — `fin_business_capital`
- [FinBusinessCashDay](#finbusinesscashday) — `fin_business_cash_days`
- [FinBusinessCashEntry](#finbusinesscashentry) — `fin_business_cash_entries`
- [FinBusinessCashPosition](#finbusinesscashposition) — `fin_business_cash_positions`
- [FinBusinessContact](#finbusinesscontact) — `fin_business_contacts`
- [FinBusinessContactReminder](#finbusinesscontactreminder) — `fin_business_contact_reminders`
- [FinBusinessCostCenter](#finbusinesscostcenter) — `fin_business_cost_centers`
- [FinBusinessCostModel](#finbusinesscostmodel) — `fin_business_cost_models`
- [FinBusinessDataRoomDoc](#finbusinessdataroomdoc) — `fin_business_data_room_docs`
- [FinBusinessDataRoomVersion](#finbusinessdataroomversion) — `fin_business_data_room_versions`
- [FinBusinessDataSource](#finbusinessdatasource) — `fin_business_data_sources`
- [FinBusinessDepot](#finbusinessdepot) — `fin_business_depots`
- [FinBusinessDocument](#finbusinessdocument) — `fin_business_documents`
- [FinBusinessDocumentLine](#finbusinessdocumentline) — `fin_business_document_lines`
- [FinBusinessDowntime](#finbusinessdowntime) — `fin_business_downtimes`
- [FinBusinessEmployee](#finbusinessemployee) — `fin_business_employees`
- [FinBusinessEnergyReading](#finbusinessenergyreading) — `fin_business_energy_readings`
- [FinBusinessFinancingBatch](#finbusinessfinancingbatch) — `fin_business_financing_batches`
- [FinBusinessFinancingItem](#finbusinessfinancingitem) — `fin_business_financing_items`
- [FinBusinessFxScenario](#finbusinessfxscenario) — `fin_business_fx_scenarios`
- [FinBusinessHolding](#finbusinessholding) — `fin_business_holdings`
- [FinBusinessHoldingValue](#finbusinessholdingvalue) — `fin_business_holding_values`
- [FinBusinessHypothesis](#finbusinesshypothesis) — `fin_business_hypotheses`
- [FinBusinessImport](#finbusinessimport) — `fin_business_imports`
- [FinBusinessIndicatorAlert](#finbusinessindicatoralert) — `fin_business_indicator_alerts`
- [FinBusinessIndicatorAlertEvent](#finbusinessindicatoralertevent) — `fin_business_indicator_alert_events`
- [FinBusinessIndicatorEntry](#finbusinessindicatorentry) — `fin_business_indicator_entries`
- [FinBusinessInventory](#finbusinessinventory) — `fin_business_inventories`
- [FinBusinessInventoryLine](#finbusinessinventoryline) — `fin_business_inventory_lines`
- [FinBusinessInvestorPack](#finbusinessinvestorpack) — `fin_business_investor_packs`
- [FinBusinessInvestorPackAccess](#finbusinessinvestorpackaccess) — `fin_business_investor_pack_accesses`
- [FinBusinessItem](#finbusinessitem) — `fin_business_items`
- [FinBusinessLabelRequest](#finbusinesslabelrequest) — `fin_business_label_requests`
- [FinBusinessLoan](#finbusinessloan) — `fin_business_loans`
- [FinBusinessLoanPayment](#finbusinessloanpayment) — `fin_business_loan_payments`
- [FinBusinessMilestone](#finbusinessmilestone) — `fin_business_milestones`
- [FinBusinessModelScenario](#finbusinessmodelscenario) — `fin_business_model_scenarios`
- [FinBusinessMrrEvent](#finbusinessmrrevent) — `fin_business_mrr_events`
- [FinBusinessOperation](#finbusinessoperation) — `fin_business_operations`
- [FinBusinessOperationCost](#finbusinessoperationcost) — `fin_business_operation_costs`
- [FinBusinessOperationPiece](#finbusinessoperationpiece) — `fin_business_operation_pieces`
- [FinBusinessOwnerMove](#finbusinessownermove) — `fin_business_owner_moves`
- [FinBusinessPassport](#finbusinesspassport) — `fin_business_passports`
- [FinBusinessPayment](#finbusinesspayment) — `fin_business_payments`
- [FinBusinessPositionSkill](#finbusinesspositionskill) — `fin_business_position_skills`
- [FinBusinessProductionSite](#finbusinessproductionsite) — `fin_business_production_sites`
- [FinBusinessProject](#finbusinessproject) — `fin_business_projects`
- [FinBusinessProjectExpense](#finbusinessprojectexpense) — `fin_business_project_expenses`
- [FinBusinessProjectFunding](#finbusinessprojectfunding) — `fin_business_project_fundings`
- [FinBusinessProjectMilestone](#finbusinessprojectmilestone) — `fin_business_project_milestones`
- [FinBusinessProjectRisk](#finbusinessprojectrisk) — `fin_business_project_risks`
- [FinBusinessProjectRiskAction](#finbusinessprojectriskaction) — `fin_business_project_risk_actions`
- [FinBusinessProjectShare](#finbusinessprojectshare) — `fin_business_project_shares`
- [FinBusinessPurchaseOrder](#finbusinesspurchaseorder) — `fin_business_purchase_orders`
- [FinBusinessPurchaseOrderLine](#finbusinesspurchaseorderline) — `fin_business_purchase_order_lines`
- [FinBusinessQualityCheck](#finbusinessqualitycheck) — `fin_business_quality_checks`
- [FinBusinessQualityCost](#finbusinessqualitycost) — `fin_business_quality_costs`
- [FinBusinessReception](#finbusinessreception) — `fin_business_receptions`
- [FinBusinessReceptionLine](#finbusinessreceptionline) — `fin_business_reception_lines`
- [FinBusinessRecurringContract](#finbusinessrecurringcontract) — `fin_business_recurring_contracts`
- [FinBusinessRecurringRun](#finbusinessrecurringrun) — `fin_business_recurring_runs`
- [FinBusinessReminder](#finbusinessreminder) — `fin_business_reminders`
- [FinBusinessReport](#finbusinessreport) — `fin_business_reports`
- [FinBusinessReportShare](#finbusinessreportshare) — `fin_business_report_shares`
- [FinBusinessReportShareAccess](#finbusinessreportshareaccess) — `fin_business_report_share_accesses`
- [FinBusinessReportTemplate](#finbusinessreporttemplate) — `fin_business_report_templates`
- [FinBusinessRetentionRule](#finbusinessretentionrule) — `fin_business_retention_rules`
- [FinBusinessRisk](#finbusinessrisk) — `fin_business_risks`
- [FinBusinessRiskAction](#finbusinessriskaction) — `fin_business_risk_actions`
- [FinBusinessRiskReview](#finbusinessriskreview) — `fin_business_risk_reviews`
- [FinBusinessRoundScenario](#finbusinessroundscenario) — `fin_business_round_scenarios`
- [FinBusinessSalesDelivery](#finbusinesssalesdelivery) — `fin_business_sales_deliveries`
- [FinBusinessSalesOrder](#finbusinesssalesorder) — `fin_business_sales_orders`
- [FinBusinessSalesOrderLine](#finbusinesssalesorderline) — `fin_business_sales_order_lines`
- [FinBusinessServiceProfile](#finbusinessserviceprofile) — `fin_business_service_profiles`
- [FinBusinessShare](#finbusinessshare) — `fin_business_shares`
- [FinBusinessShareAccess](#finbusinessshareaccess) — `fin_business_share_accesses`
- [FinBusinessShareholder](#finbusinessshareholder) — `fin_business_shareholders`
- [FinBusinessShareIssue](#finbusinessshareissue) — `fin_business_share_issues`
- [FinBusinessSkill](#finbusinessskill) — `fin_business_skills`
- [FinBusinessStamp](#finbusinessstamp) — `fin_business_stamps`
- [FinBusinessStatusChange](#finbusinessstatuschange) — `fin_business_status_changes`
- [FinBusinessStockMove](#finbusinessstockmove) — `fin_business_stock_moves`
- [FinBusinessStockSnapshot](#finbusinessstocksnapshot) — `fin_business_stock_snapshots`
- [FinBusinessSupplyOffer](#finbusinesssupplyoffer) — `fin_business_supply_offers`
- [FinBusinessTask](#finbusinesstask) — `fin_business_tasks`
- [FinBusinessTimesheet](#finbusinesstimesheet) — `fin_business_timesheets`
- [FinBusinessTraining](#finbusinesstraining) — `fin_business_trainings`
- [FinBusinessTransition](#finbusinesstransition) — `fin_business_transitions`
- [FinBusinessTransitionItem](#finbusinesstransitionitem) — `fin_business_transition_items`
- [FinBusinessVacancy](#finbusinessvacancy) — `fin_business_vacancies`
- [FinBusinessValueProposition](#finbusinessvalueproposition) — `fin_business_value_propositions`
- [FinBusinessVaultDoc](#finbusinessvaultdoc) — `fin_business_vault_docs`
- [FinBusinessVaultVersion](#finbusinessvaultversion) — `fin_business_vault_versions`
- [FinBusinessWcSnapshot](#finbusinesswcsnapshot) — `fin_business_wc_snapshots`
- [FinBusinessWebhook](#finbusinesswebhook) — `fin_business_webhooks`
- [FinBusinessWebhookDelivery](#finbusinesswebhookdelivery) — `fin_business_webhook_deliveries`
- [FinBusinessWorkOrder](#finbusinessworkorder) — `fin_business_work_orders`
- [FinCaseRecord](#fincaserecord) — `fin_case_records`
- [FinCategory](#fincategory) — `fin_categories`
- [FinChange](#finchange) — `fin_changes`
- [FinChild](#finchild) — `fin_children`
- [FinClosingEvent](#finclosingevent) — `fin_closing_events`
- [FinClosingFile](#finclosingfile) — `fin_closing_files`
- [FinClosingProof](#finclosingproof) — `fin_closing_proofs`
- [FinCohortEmployerAccess](#fincohortemployeraccess) — `fin_cohort_employer_access`
- [FinConsent](#finconsent) — `fin_consents`
- [FinContactBankAccount](#fincontactbankaccount) — `fin_contact_bank_accounts`
- [FinDebt](#findebt) — `fin_debts`
- [FinDebtPayment](#findebtpayment) — `fin_debt_payments`
- [FinEbeAdjustment](#finebeadjustment) — `fin_ebe_adjustments`
- [FinEnvelope](#finenvelope) — `fin_envelopes`
- [FinExchangeRate](#finexchangerate) — `fin_exchange_rates`
- [FinExportJob](#finexportjob) — `fin_export_jobs`
- [FinExportSchedule](#finexportschedule) — `fin_export_schedules`
- [FinFeatureFlag](#finfeatureflag) — `fin_feature_flags`
- [FinFeatureFlagChange](#finfeatureflagchange) — `fin_feature_flag_changes`
- [FinFirmAnomaly](#finfirmanomaly) — `fin_firm_anomalies`
- [FinFirmApiToken](#finfirmapitoken) — `fin_firm_api_tokens`
- [FinFirmEvent](#finfirmevent) — `fin_firm_events`
- [FinFirmHandover](#finfirmhandover) — `fin_firm_handovers`
- [FinFirmInvitation](#finfirminvitation) — `fin_firm_invitations`
- [FinFirmMandate](#finfirmmandate) — `fin_firm_mandates`
- [FinFirmMessage](#finfirmmessage) — `fin_firm_messages`
- [FinFirmMission](#finfirmmission) — `fin_firm_missions`
- [FinFirmPiece](#finfirmpiece) — `fin_firm_pieces`
- [FinFirmPortfolioSnapshot](#finfirmportfoliosnapshot) — `fin_firm_portfolio_snapshots`
- [FinFirmReview](#finfirmreview) — `fin_firm_reviews`
- [FinFirmTimeEntry](#finfirmtimeentry) — `fin_firm_time_entries`
- [FinFirmWebhook](#finfirmwebhook) — `fin_firm_webhooks`
- [FinFirmWebhookDelivery](#finfirmwebhookdelivery) — `fin_firm_webhook_deliveries`
- [FinFlow](#finflow) — `fin_flows`
- [FinFlowStep](#finflowstep) — `fin_flow_steps`
- [FinGoal](#fingoal) — `fin_goals`
- [FinIdempotencyKey](#finidempotencykey) — `fin_idempotency_keys`
- [FinIncome](#finincome) — `fin_incomes`
- [FinInstitutionAllocation](#fininstitutionallocation) — `fin_institution_allocations`
- [FinInstitutionAttendance](#fininstitutionattendance) — `fin_institution_attendance`
- [FinInstitutionLog](#fininstitutionlog) — `fin_institution_logs`
- [FinInstitutionOffer](#fininstitutionoffer) — `fin_institution_offers`
- [FinInstitutionPurchase](#fininstitutionpurchase) — `fin_institution_purchases`
- [FinInstitutionSession](#fininstitutionsession) — `fin_institution_sessions`
- [FinInsuranceCover](#fininsurancecover) — `fin_insurance_covers`
- [FinInsuranceQuote](#fininsurancequote) — `fin_insurance_quotes`
- [FinIntent](#finintent) — `fin_intents`
- [FinLedgerAccount](#finledgeraccount) — `fin_ledger_accounts`
- [FinLedgerAnomalyLog](#finledgeranomalylog) — `fin_ledger_anomaly_log`
- [FinLedgerAsset](#finledgerasset) — `fin_ledger_assets`
- [FinLedgerBankCheck](#finledgerbankcheck) — `fin_ledger_bank_checks`
- [FinLedgerBankLine](#finledgerbankline) — `fin_ledger_bank_lines`
- [FinLedgerEntry](#finledgerentry) — `fin_ledger_entries`
- [FinLedgerLine](#finledgerline) — `fin_ledger_lines`
- [FinLedgerMapping](#finledgermapping) — `fin_ledger_mappings`
- [FinLedgerPeriod](#finledgerperiod) — `fin_ledger_periods`
- [FinLedgerYear](#finledgeryear) — `fin_ledger_years`
- [FinMission](#finmission) — `fin_missions`
- [FinMissionAttempt](#finmissionattempt) — `fin_mission_attempts`
- [FinNotification](#finnotification) — `fin_notifications`
- [FinOccurrence](#finoccurrence) — `fin_occurrences`
- [FinOnboarding](#finonboarding) — `fin_onboardings`
- [FinOperationBankItem](#finoperationbankitem) — `fin_operation_bank_items`
- [FinOperationDispute](#finoperationdispute) — `fin_operation_disputes`
- [FinOperationGuest](#finoperationguest) — `fin_operation_guests`
- [FinOperationGuestEvent](#finoperationguestevent) — `fin_operation_guest_events`
- [FinOperationInsurance](#finoperationinsurance) — `fin_operation_insurances`
- [FinOrganizationJournal](#finorganizationjournal) — `fin_organization_journal`
- [FinOrganizationMandate](#finorganizationmandate) — `fin_organization_mandates`
- [FinOrganizationMember](#finorganizationmember) — `fin_organization_members`
- [FinOutboxEvent](#finoutboxevent) — `fin_outbox_events`
- [FinPaperInstrument](#finpaperinstrument) — `fin_paper_instruments`
- [FinPaperPortfolio](#finpaperportfolio) — `fin_paper_portfolios`
- [FinPaperTrade](#finpapertrade) — `fin_paper_trades`
- [FinPartnerAnnotation](#finpartnerannotation) — `fin_partner_annotations`
- [FinPartnerCohort](#finpartnercohort) — `fin_partner_cohorts`
- [FinPartnerCohortFormation](#finpartnercohortformation) — `fin_partner_cohort_formations`
- [FinPartnerCohortMember](#finpartnercohortmember) — `fin_partner_cohort_members`
- [FinPartnerMessage](#finpartnermessage) — `fin_partner_messages`
- [FinPartnerOffer](#finpartneroffer) — `fin_partner_offers`
- [FinPartnerProgram](#finpartnerprogram) — `fin_partner_programs`
- [FinPartnerRequest](#finpartnerrequest) — `fin_partner_requests`
- [FinPartnerSpace](#finpartnerspace) — `fin_partner_spaces`
- [FinPartnerSpaceMember](#finpartnerspacemember) — `fin_partner_space_members`
- [FinPayrollCorrection](#finpayrollcorrection) — `fin_payroll_corrections`
- [FinPayrollRectifyRequest](#finpayrollrectifyrequest) — `fin_payroll_rectify_requests`
- [FinPayrollRun](#finpayrollrun) — `fin_payroll_runs`
- [FinPayrollSlip](#finpayrollslip) — `fin_payroll_slips`
- [FinPayslip](#finpayslip) — `fin_payslips`
- [FinPretest](#finpretest) — `fin_pretests`
- [FinProfileTransition](#finprofiletransition) — `fin_profile_transitions`
- [FinProjectAllocation](#finprojectallocation) — `fin_project_allocations`
- [FinProjectChange](#finprojectchange) — `fin_project_changes`
- [FinProjectFirmMandate](#finprojectfirmmandate) — `fin_project_firm_mandates`
- [FinProjectFundingFollowup](#finprojectfundingfollowup) — `fin_project_funding_followups`
- [FinProjectFundingSnapshot](#finprojectfundingsnapshot) — `fin_project_funding_snapshots`
- [FinProjectGuest](#finprojectguest) — `fin_project_guests`
- [FinProjectGuestAction](#finprojectguestaction) — `fin_project_guest_actions`
- [FinProjectHseItem](#finprojecthseitem) — `fin_project_hse_items`
- [FinProjectMissionInvoice](#finprojectmissioninvoice) — `fin_project_mission_invoices`
- [FinProjectObligation](#finprojectobligation) — `fin_project_obligations`
- [FinProjectPiece](#finprojectpiece) — `fin_project_pieces`
- [FinProjectReview](#finprojectreview) — `fin_project_reviews`
- [FinProjectTask](#finprojecttask) — `fin_project_tasks`
- [FinProjectWorkPackage](#finprojectworkpackage) — `fin_project_work_packages`
- [FinProvision](#finprovision) — `fin_provisions`
- [FinPushSubscription](#finpushsubscription) — `fin_push_subscriptions`
- [FinRatioLimit](#finratiolimit) — `fin_ratio_limits`
- [FinRecurrence](#finrecurrence) — `fin_recurrences`
- [FinRegBulletin](#finregbulletin) — `fin_reg_bulletins`
- [FinRegEvent](#finregevent) — `fin_reg_events`
- [FinRegParamEvent](#finregparamevent) — `fin_reg_param_events`
- [FinRegParamVersion](#finregparamversion) — `fin_reg_param_versions`
- [FinRegReceipt](#finregreceipt) — `fin_reg_receipts`
- [FinRegRule](#finregrule) — `fin_reg_rules`
- [FinRegSource](#finregsource) — `fin_reg_sources`
- [FinRegSubscription](#finregsubscription) — `fin_reg_subscriptions`
- [FinRiskMapEntry](#finriskmapentry) — `fin_risk_map_entries`
- [FinRiskMapSetting](#finriskmapsetting) — `fin_risk_map_settings`
- [FinSettlement](#finsettlement) — `fin_settlements`
- [FinSharedExpense](#finsharedexpense) — `fin_shared_expenses`
- [FinSharedShare](#finsharedshare) — `fin_shared_shares`
- [FinSignature](#finsignature) — `fin_signatures`
- [FinSkillRecord](#finskillrecord) — `fin_skill_records`
- [FinSmallEntityClosing](#finsmallentityclosing) — `fin_small_entity_closings`
- [FinSnapshot](#finsnapshot) — `fin_snapshots`
- [FinSpace](#finspace) — `fin_spaces`
- [FinSpaceBudget](#finspacebudget) — `fin_space_budgets`
- [FinSpaceGoal](#finspacegoal) — `fin_space_goals`
- [FinSpaceGoalContribution](#finspacegoalcontribution) — `fin_space_goal_contributions`
- [FinSpaceGoalShare](#finspacegoalshare) — `fin_space_goal_shares`
- [FinSpaceInflow](#finspaceinflow) — `fin_space_inflows`
- [FinSpaceInvite](#finspaceinvite) — `fin_space_invites`
- [FinSpaceMember](#finspacemember) — `fin_space_members`
- [FinSpaceProvision](#finspaceprovision) — `fin_space_provisions`
- [FinSpaceTask](#finspacetask) — `fin_space_tasks`
- [FinStartupAcquisition](#finstartupacquisition) — `fin_startup_acquisitions`
- [FinStartupDecision](#finstartupdecision) — `fin_startup_decisions`
- [FinStartupExperiment](#finstartupexperiment) — `fin_startup_experiments`
- [FinStartupSegment](#finstartupsegment) — `fin_startup_segments`
- [FinTag](#fintag) — `fin_tags`
- [FinTaxFiling](#fintaxfiling) — `fin_tax_filings`
- [FinTradeAllocation](#fintradeallocation) — `fin_trade_allocations`
- [FinTradeAxisState](#fintradeaxisstate) — `fin_trade_axis_states`
- [FinTradeBankMessage](#fintradebankmessage) — `fin_trade_bank_messages`
- [FinTradeBill](#fintradebill) — `fin_trade_bills`
- [FinTradeCapacityCheck](#fintradecapacitycheck) — `fin_trade_capacity_checks`
- [FinTradeChecklistItem](#fintradechecklistitem) — `fin_trade_checklist_items`
- [FinTradeClock](#fintradeclock) — `fin_trade_clocks`
- [FinTradeContract](#fintradecontract) — `fin_trade_contracts`
- [FinTradeFlow](#fintradeflow) — `fin_trade_flows`
- [FinTradeGuarantee](#fintradeguarantee) — `fin_trade_guarantees`
- [FinTradeGuaranteeAct](#fintradeguaranteeact) — `fin_trade_guarantee_acts`
- [FinTradeGuaranteeCall](#fintradeguaranteecall) — `fin_trade_guarantee_calls`
- [FinTradeIncident](#fintradeincident) — `fin_trade_incidents`
- [FinTradeInstrument](#fintradeinstrument) — `fin_trade_instruments`
- [FinTradeInstrumentVersion](#fintradeinstrumentversion) — `fin_trade_instrument_versions`
- [FinTradeMember](#fintrademember) — `fin_trade_members`
- [FinTradeOrder](#fintradeorder) — `fin_trade_orders`
- [FinTradePresentation](#fintradepresentation) — `fin_trade_presentations`
- [FinTradeReserve](#fintradereserve) — `fin_trade_reserves`
- [FinTradeScreening](#fintradescreening) — `fin_trade_screenings`
- [FinTradeSecurity](#fintradesecurity) — `fin_trade_securities`
- [FinTradeSignatory](#fintradesignatory) — `fin_trade_signatories`
- [FinTradeTax](#fintradetax) — `fin_trade_taxes`
- [FinTradeTransition](#fintradetransition) — `fin_trade_transitions`
- [FinTradeWithholding](#fintradewithholding) — `fin_trade_withholdings`
- [FinTransaction](#fintransaction) — `fin_transactions`
- [Formation](#formation) — `formations`
- [FormationCategory](#formationcategory) — `formation_categories`
- [ForumPost](#forumpost) — `forum_posts`
- [ForumReport](#forumreport) — `forum_reports`
- [ForumThread](#forumthread) — `forum_threads`
- [GlossaryTerm](#glossaryterm) — `glossary_terms`
- [GlossaryTermRevision](#glossarytermrevision) — `glossary_term_revisions`
- [LearningFavorite](#learningfavorite) — `learning_favorites`
- [LessonBlock](#lessonblock) — `lesson_blocks`
- [LessonRevision](#lessonrevision) — `lesson_revisions`
- [Media](#media) — `media`
- [MiniGuide](#miniguide) — `mini_guides`
- [NewsletterDelivery](#newsletterdelivery) — `newsletter_deliveries`
- [NewsletterIssue](#newsletterissue) — `newsletter_issues`
- [NewsletterSubscriber](#newslettersubscriber) — `newsletter_subscribers`
- [PaymentEvent](#paymentevent) — `payment_events`
- [PaymentOffer](#paymentoffer) — `payment_offers`
- [PaymentOrder](#paymentorder) — `payment_orders`
- [PlatformSetting](#platformsetting) — `platform_settings`
- [Quiz](#quiz) — `quizzes`
- [QuizAttempt](#quizattempt) — `quiz_attempts`
- [QuizAttemptAnswer](#quizattemptanswer) — `quiz_attempt_answers`
- [QuizChoice](#quizchoice) — `quiz_choices`
- [QuizQuestion](#quizquestion) — `quiz_questions`
- [Section](#section) — `sections`
- [SecurityEvent](#securityevent) — `security_events`
- [SimulationScenario](#simulationscenario) — `simulation_scenarios`
- [Tag](#tag) — `tags`
- [TechIncident](#techincident) — `tech_incidents`
- [TechMetricHour](#techmetrichour) — `tech_metric_hours`
- [ToolFavorite](#toolfavorite) — `tool_favorites`
- [TradeCountry](#tradecountry) — `trade_countries`
- [TradeCountryChange](#tradecountrychange) — `trade_country_changes`
- [User](#user) — `users`
- [UserProIdentity](#userproidentity) — `user_pro_identities`
- [UserSession](#usersession) — `user_sessions`

## AccountType

Table : `account_types`

Commentaire du code : Account categories offered at registration (P3-15). A real table, not a hardcoded list: an administrator can add, rename, reorder or deactivate a category from the admin panel, without a code change or a migration. Kept as a soft reference from `User.accountType` (a plain string, unchanged since P1-06) rather than a foreign key: it is validated against this table at the application layer, exactly like the free-form status fields elsewhere in this schema, so no existing relation, index or test fixture had to move.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| slug | slug | texte | oui | unique |
| label | label | texte | oui |  |
| space | space | texte | oui | par défaut : "particulier" ; 16 caractères au plus |
| isActive | isActive | oui / non | oui | par défaut : true |
| order | order | nombre entier | oui | par défaut : 0 |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

## Article

Table : `articles`

Commentaire du code : One blog article. Only the sanitised HTML "body" is stored for reading; "bodyText" is its plain-text copy, kept in sync by the application, used for search and reading time (parsing HTML on every list request would be wasteful).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| slug | slug | texte | oui | unique |
| language | language | texte | oui | par défaut : "fr" |
| title | title | texte | oui |  |
| excerpt | excerpt | texte | oui | par défaut : "" ; texte long |
| body | body | texte | non | texte long |
| bodyText | bodyText | texte | oui | par défaut : "" ; texte long |
| status | status | texte | oui | par défaut : "draft" |
| publishedAt | publishedAt | date et heure | non |  |
| requiredAccessLevel | requiredAccessLevel | texte | oui | par défaut : "standard" |
| targetAccountTypes | targetAccountTypes | données structurées (JSON) | oui | par défaut : "[]" |
| categoryId | categoryId | texte | non |  |
| category | — | lien vers ArticleCategory (pas une colonne) | non | lien par categoryId ; vidé si la fiche liée est supprimée |
| coverImageId | coverImageId | texte | non | unique |
| coverImage | — | lien vers Media (pas une colonne) | non | lien par coverImageId ; vidé si la fiche liée est supprimée |
| authorId | authorId | texte | non |  |
| author | — | lien vers User (pas une colonne) | non | lien par authorId ; vidé si la fiche liée est supprimée |
| level | level | texte | non |  |
| theme | theme | texte | non | 60 caractères au plus |
| metaTitle | metaTitle | texte | non |  |
| metaDescription | metaDescription | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| tags | — | liste de ArticleTag (pas une colonne) | non |  |
| media | — | liste de Media (pas une colonne) | non |  |
| translations | — | liste de ArticleTranslation (pas une colonne) | non |  |

Index de recherche : status, publishedAt ; categoryId.

## ArticleCategory

Table : `article_categories`

Commentaire du code : --------------------------------------------------------------------------- Blog (P3-01) Same conventions as E-Learning: string status guarded by CHECK constraints (see the blog_model migration), files live in the shared private Media store, the author is a User whose deletion never deletes the article. ---------------------------------------------------------------------------

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| slug | slug | texte | oui | unique |
| name | name | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| articles | — | liste de Article (pas une colonne) | non |  |

## ArticleTag

Table : `article_tags`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| articleId | articleId | texte | oui |  |
| tagId | tagId | texte | oui |  |
| article | — | lien vers Article (pas une colonne) | oui | lien par articleId ; supprimé avec la fiche liée |
| tag | — | lien vers Tag (pas une colonne) | oui | lien par tagId ; supprimé avec la fiche liée |

Unicité : identifiant composé : articleId, tagId.

Index de recherche : tagId.

## ArticleTranslation

Table : `article_translations`

Commentaire du code : The language-dependent part of an article (title, summary, text, SEO) in ONE other language. Everything else (address, cover, files, category, tags, status, access level) stays on the article and is shared by all languages.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| articleId | articleId | texte | oui |  |
| article | — | lien vers Article (pas une colonne) | oui | lien par articleId ; supprimé avec la fiche liée |
| language | language | texte | oui |  |
| title | title | texte | oui |  |
| excerpt | excerpt | texte | oui | par défaut : "" ; texte long |
| body | body | texte | non | texte long |
| bodyText | bodyText | texte | oui | par défaut : "" ; texte long |
| metaTitle | metaTitle | texte | non |  |
| metaDescription | metaDescription | texte | non |  |
| pending | pending | oui / non | oui | par défaut : false |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Unicité : articleId, language.

## Certification

Table : `certifications`

Commentaire du code : Issued when an enrolment is completed. The holder name and formation title are snapshotted so the certificate stays valid and verifiable even if the account or the formation is later renamed. At most one per enrolment.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| certificateNumber | certificateNumber | texte | oui | unique |
| enrollmentId | enrollmentId | texte | oui | unique |
| enrollment | — | lien vers Enrollment (pas une colonne) | oui | lien par enrollmentId ; supprimé avec la fiche liée |
| holderName | holderName | texte | oui |  |
| formationTitle | formationTitle | texte | oui |  |
| certificationTitle | certificationTitle | texte | non |  |
| issuedAt | issuedAt | date et heure | oui | par défaut : date de création |
| revokedAt | revokedAt | date et heure | non |  |
| revokedReason | revokedReason | texte | non | texte long |

## ChatbotEntry

Table : `chatbot_entries`

Commentaire du code : Guided assistant (P3-07): a question the visitor picks from a list and the answer shown for it. No free text, no AI: an administrator writes both. One language per entry, like articles; the public API only returns published entries of the visitor's language, in the administrator's order.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| question | question | texte | oui | 200 caractères au plus |
| answer | answer | texte | oui | texte long |
| language | language | texte | oui | par défaut : "fr" ; 2 caractères au plus |
| status | status | texte | oui | par défaut : "draft" ; 20 caractères au plus |
| position | position | nombre entier | oui | par défaut : 0 |
| audience | audience | texte | oui | par défaut : "both" ; 10 caractères au plus |
| groupId | groupId | texte | non | 36 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : language, status, position ; groupId.

## ComparatorBank

Table : `comparator_banks`

Commentaire du code : --------------------------------------------------------------------------- Bank comparator (P4-06) Built from the client's workbooks (conditions of 13 Algerian banks, 11 rubrics). Texts are kept exactly as provided; the rubrics and their columns are defined in src/constants/comparator.js. ---------------------------------------------------------------------------

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| name | name | texte | oui | unique |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| conditions | — | liste de ComparatorCondition (pas une colonne) | non |  |

## ComparatorCondition

Table : `comparator_conditions`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| bankId | bankId | texte | oui |  |
| bank | — | lien vers ComparatorBank (pas une colonne) | oui | lien par bankId ; supprimé avec la fiche liée |
| theme | theme | texte | oui |  |
| segment | segment | texte | oui | par défaut : "non_precise" |
| category | category | texte | non |  |
| label | label | texte | oui | texte long |
| values | values | données structurées (JSON) | oui | par défaut : "{}" |
| position | position | nombre entier | oui | par défaut : 0 |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : theme, position ; bankId.

## ComparatorMeta

Table : `comparator_meta`

Commentaire du code : One row (id = 1): when the comparator's data last changed, for the public "données mises à jour le". Every administration write moves it, deletions included (a deleted row leaves no updatedAt behind to read).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | nombre entier | oui | identifiant ; par défaut : 1 |
| dataUpdatedAt | dataUpdatedAt | date et heure | oui | par défaut : date de création |

## ConsentEvent

Table : `consent_events`

Commentaire du code : SRV-0016 / 0038 / 0113 / 0150 (2026-12-23): the history of consents, never overwritten — a new request after an unsubscription adds a line instead of erasing the previous dates. `channel` is "newsletter" (subjectId = the subscriber) or "regwatch" (subjectId = the user); `kind` is "requested", "given" or "withdrawn". Erased with the person (subscriber deleted, account deleted).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| channel | channel | texte | oui | 20 caractères au plus |
| subjectId | subjectId | texte | oui | 191 caractères au plus |
| kind | kind | texte | oui | 12 caractères au plus |
| locale | locale | texte | non | 5 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : channel, subjectId, createdAt.

## ContactMessage

Table : `contact_messages`

Commentaire du code : Messages sent through the public contact form (P1-07). Stored in the DB because no email provider is defined yet; an admin view/notification comes later. Only what the form needs: no IP or other personal data is kept.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| name | name | texte | oui |  |
| email | email | texte | oui | 254 caractères au plus |
| message | message | texte | oui | texte long |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

## Course

Table : `courses`

Commentaire du code : One lesson of a formation.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| academyCase | — | lien vers FinAcademyCase (pas une colonne) | non |  |
| academyModule | — | lien vers FinAcademyModule (pas une colonne) | non |  |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| formationId | formationId | texte | oui |  |
| formation | — | lien vers Formation (pas une colonne) | oui | lien par formationId ; supprimé avec la fiche liée |
| title | title | texte | oui |  |
| summary | summary | texte | non | texte long |
| body | body | texte | non | texte long |
| position | position | nombre entier | oui |  |
| isRequired | isRequired | oui / non | oui | par défaut : true |
| estimatedMinutes | estimatedMinutes | nombre entier | non |  |
| sectionId | sectionId | texte | non |  |
| section | — | lien vers Section (pas une colonne) | non | lien par sectionId, formationId ; suppression : Restrict |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| media | — | liste de Media (pas une colonne) | non |  |
| progress | — | liste de CourseProgress (pas une colonne) | non |  |
| blocks | — | liste de LessonBlock (pas une colonne) | non |  |
| revisions | — | liste de LessonRevision (pas une colonne) | non |  |
| quizzes | — | liste de Quiz (pas une colonne) | non |  |

Unicité : id, formationId.

Index de recherche : formationId, position.

## CourseProgress

Table : `course_progress`

Commentaire du code : Progress of one enrolment on one course. formationId is stored on purpose: the two composite foreign keys below make the database itself reject a progress row whose course is not part of the enrolled formation (P2-04 "empêcher une validation incohérente").

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| enrollmentId | enrollmentId | texte | oui |  |
| courseId | courseId | texte | oui |  |
| formationId | formationId | texte | oui |  |
| enrollment | — | lien vers Enrollment (pas une colonne) | oui | lien par enrollmentId, formationId ; supprimé avec la fiche liée |
| course | — | lien vers Course (pas une colonne) | oui | lien par courseId, formationId ; supprimé avec la fiche liée |
| status | status | texte | oui | par défaut : "in_progress" |
| partsDone | partsDone | nombre entier | oui | par défaut : 0 |
| openedAt | openedAt | date et heure | oui | par défaut : date de création |
| completedAt | completedAt | date et heure | non |  |

Unicité : enrollmentId, courseId.

Index de recherche : courseId.

## DataRequest

Table : `data_requests`

Commentaire du code : ---- R25-06 (2026-12-02): les demandes sur ses données (loi 18-07) ----------- Accès, rectification, opposition, effacement, retrait du consentement : la demande est enregistrée avec sa date et sa référence, suivie par l'administration, et la réponse est gardée.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| reference | reference | texte | oui | unique ; 20 caractères au plus |
| userId | userId | texte | non |  |
| name | name | texte | oui | 120 caractères au plus |
| email | email | texte | oui | 254 caractères au plus |
| kind | kind | texte | oui | 20 caractères au plus |
| message | message | texte | oui | texte long |
| status | status | texte | oui | par défaut : "received" ; 12 caractères au plus |
| answer | answer | texte | non | texte long |
| answeredAt | answeredAt | date et heure | non |  |
| answeredById | answeredById | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : userId ; status, createdAt.

## Enrollment

Table : `enrollments`

Commentaire du code : A user's enrolment in a formation. One per (user, formation).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| formationId | formationId | texte | oui |  |
| formation | — | lien vers Formation (pas une colonne) | oui | lien par formationId ; suppression : Restrict |
| status | status | texte | oui | par défaut : "active" |
| enrolledAt | enrolledAt | date et heure | oui | par défaut : date de création |
| completedAt | completedAt | date et heure | non |  |
| courseProgress | — | liste de CourseProgress (pas une colonne) | non |  |
| certification | — | lien vers Certification (pas une colonne) | non |  |
| quizAttempts | — | liste de QuizAttempt (pas une colonne) | non |  |

Unicité : userId, formationId ; id, formationId.

Index de recherche : formationId.

## FinAcademyCase

Table : `fin_academy_cases`

Commentaire du code : P13-02: the integrative case of a thematic path (one per Academy course), its corrected answer and its weighted grid ([{ label, weight }], total 100).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| formationId | formationId | texte | oui | unique |
| formation | — | lien vers Formation (pas une colonne) | oui | lien par formationId ; supprimé avec la fiche liée |
| courseId | courseId | texte | oui | unique |
| course | — | lien vers Course (pas une colonne) | oui | lien par courseId ; supprimé avec la fiche liée |
| title | title | texte | oui | 190 caractères au plus |
| scenario | scenario | texte | oui | texte long |
| tasks | tasks | texte | oui | texte long |
| correction | correction | texte | oui | texte long |
| criteria | criteria | données structurées (JSON) | oui |  |
| contentVersion | contentVersion | texte | oui | 20 caractères au plus |
| records | — | liste de FinCaseRecord (pas une colonne) | non |  |

## FinAcademyModule

Table : `fin_academy_modules`

Commentaire du code : P13-02 (rule V10, Skills Passport): one row per module of FINCLUDIA Academy, generated from the pedagogical referential (migration fin_academy_rules).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| formationId | formationId | texte | oui |  |
| formation | — | lien vers Formation (pas une colonne) | oui | lien par formationId ; supprimé avec la fiche liée |
| courseId | courseId | texte | oui | unique |
| course | — | lien vers Course (pas une colonne) | oui | lien par courseId ; supprimé avec la fiche liée |
| quizId | quizId | texte | oui | unique |
| quiz | — | lien vers Quiz (pas une colonne) | oui | lien par quizId ; supprimé avec la fiche liée |
| code | code | texte | oui | 20 caractères au plus |
| title | title | texte | oui | 190 caractères au plus |
| level | level | texte | oui | par défaut : "" ; 20 caractères au plus |
| exercise | exercise | texte | oui | texte long |
| correction | correction | texte | oui | texte long |
| mission | mission | texte | oui | texte long |
| challenge | challenge | texte | oui | texte long |
| tool | tool | texte | oui | par défaut : "" ; 120 caractères au plus |
| proof | proof | texte | oui | texte long |
| evidenceType | evidenceType | texte | oui | 12 caractères au plus |
| regulatory | regulatory | oui / non | oui | par défaut : false |
| contentVersion | contentVersion | texte | oui | 20 caractères au plus |
| records | — | liste de FinSkillRecord (pas une colonne) | non |  |

Index de recherche : formationId.

## FinAccount

Table : `fin_accounts`

Commentaire du code : A dated movement, in or out (screens C07 "Ajouter une dépense / revenu" and C08 "Historique & recherche"). An uncategorised movement is legitimate and kept apart rather than forced into a category (the client lists « transactions non catégorisées à part »), so `categoryId` is nullable. An account (P8-03, ARC-04): « les comptes sont la source de vérité des soldes ». Its balance is never stored: it is PB-F001, computed from the opening balance and the realised movements, so it can never drift from them.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| linkedBusinesses | — | liste de FinBusiness (pas une colonne) | non |  |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| label | label | texte | oui | 80 caractères au plus |
| type | type | texte | oui | 5 caractères au plus |
| currency | currency | texte | oui | 3 caractères au plus |
| openingBalance | openingBalance | nombre décimal | oui | par défaut : 0 |
| openingDate | openingDate | date et heure | oui | par défaut : date de création |
| includeInTotal | includeInTotal | oui / non | oui |  |
| includeInNetWorth | includeInNetWorth | oui / non | oui |  |
| color | color | texte | non | 9 caractères au plus |
| icon | icon | texte | non | 16 caractères au plus |
| minBalanceAlert | minBalanceAlert | nombre décimal | non |  |
| maxBalanceInfo | maxBalanceInfo | nombre décimal | non |  |
| overdraftAllowed | overdraftAllowed | nombre décimal | non |  |
| note | note | texte | non | 300 caractères au plus |
| scope | scope | texte | oui | par défaut : "personal" ; 20 caractères au plus |
| source | source | texte | oui | 20 caractères au plus |
| status | status | texte | oui | 20 caractères au plus |
| confidence | confidence | texte | non | 10 caractères au plus |
| consentUses | consentUses | données structurées (JSON) | oui | par défaut : "[]" |
| effectiveAt | effectiveAt | date et heure | oui | par défaut : date de création |
| collectedAt | collectedAt | date et heure | oui | par défaut : date de création |
| version | version | nombre entier | oui | par défaut : 1 |
| archivedAt | archivedAt | date et heure | non |  |
| deletedAt | deletedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| transactions | — | liste de FinTransaction (pas une colonne) | non |  |
| budgets | — | liste de FinBudget (pas une colonne) | non |  |
| envelopes | — | liste de FinEnvelope (pas une colonne) | non |  |
| recurrences | — | liste de FinRecurrence (pas une colonne) | non |  |
| goals | — | liste de FinGoal (pas une colonne) | non |  |
| debts | — | liste de FinDebt (pas une colonne) | non |  |

Index de recherche : userId, deletedAt.

## FinAsset

Table : `fin_assets`

Commentaire du code : ---- FINCLUDIA real patrimony (P6-11) ---------------------------------------- Assets only. The client's screen C16 shows « actifs et passifs », but the liabilities already have their table (`fin_debts`, P6-10) and F035 reads them there: a second table of liabilities would be two places to correct the same debt, and net worth would depend on which one the caller used. The fictional status is FORBIDDEN here — the client's own sentence. The whole point of F035 is that net worth is real, and one fictional row in it makes the figure a lie. Enforced by zod, by a CHECK, and by the consistency control.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| label | label | texte | oui | 80 caractères au plus |
| kind | kind | texte | oui | 20 caractères au plus |
| categoryId | categoryId | texte | non |  |
| category | — | lien vers FinCategory (pas une colonne) | non | lien par categoryId ; vidé si la fiche liée est supprimée |
| value | value | nombre décimal | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| valuedAt | valuedAt | date et heure | oui |  |
| liquidity | liquidity | texte | oui | 20 caractères au plus |
| holder | holder | texte | non | 80 caractères au plus |
| note | note | texte | non | 300 caractères au plus |
| scope | scope | texte | oui | par défaut : "personal" ; 20 caractères au plus |
| source | source | texte | oui | 20 caractères au plus |
| sourceRef | sourceRef | texte | non | 200 caractères au plus |
| status | status | texte | oui | 20 caractères au plus |
| confidence | confidence | texte | non | 10 caractères au plus |
| consentUses | consentUses | données structurées (JSON) | oui | par défaut : "[]" |
| effectiveAt | effectiveAt | date et heure | oui | par défaut : date de création |
| collectedAt | collectedAt | date et heure | oui | par défaut : date de création |
| version | version | nombre entier | oui | par défaut : 1 |
| archivedAt | archivedAt | date et heure | non |  |
| deletedAt | deletedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : userId, deletedAt ; userId, valuedAt ; categoryId.

## FinAuditAppointment

Table : `fin_audit_appointments`

Commentaire du code : test.txt F2 (2026-12-22): the appointment of a statutory auditor (CAC) by an organisation — three financial years, the date of the general meeting, revocable; nothing is readable before the auditor accepts.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| spaceId | spaceId | texte | oui |  |
| space | — | lien vers FinPartnerSpace (pas une colonne) | oui | lien par spaceId ; supprimé avec la fiche liée |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| status | status | texte | oui | par défaut : "proposed" ; 10 caractères au plus |
| years | years | nombre entier | oui | par défaut : 3 |
| assemblyAt | assemblyAt | date et heure | oui |  |
| startsAt | startsAt | date et heure | non |  |
| endsAt | endsAt | date et heure | non |  |
| proposedById | proposedById | texte | oui |  |
| respondedById | respondedById | texte | non |  |
| respondedAt | respondedAt | date et heure | non |  |
| revokedAt | revokedAt | date et heure | non |  |
| revokedReason | revokedReason | texte | non | 240 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| items | — | liste de FinAuditItem (pas une colonne) | non |  |

Index de recherche : spaceId ; businessId.

## FinAuditItem

Table : `fin_audit_items`

Commentaire du code : The auditor's file of an engagement: the work programme, the points raised, the requests for information (answered by the client, with a file), the conclusions and the report filed as a file.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| appointmentId | appointmentId | texte | oui |  |
| appointment | — | lien vers FinAuditAppointment (pas une colonne) | oui | lien par appointmentId ; supprimé avec la fiche liée |
| kind | kind | texte | oui | 12 caractères au plus |
| title | title | texte | oui | 200 caractères au plus |
| body | body | texte | non | texte long |
| status | status | texte | oui | par défaut : "open" ; 10 caractères au plus |
| response | response | texte | non | texte long |
| respondedAt | respondedAt | date et heure | non |  |
| respondedById | respondedById | texte | non |  |
| vaultDocId | vaultDocId | texte | non |  |
| sha256 | sha256 | texte | non | 64 caractères au plus |
| responseDocId | responseDocId | texte | non |  |
| responseSha256 | responseSha256 | texte | non | 64 caractères au plus |
| createdById | createdById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : appointmentId.

## FinAuditLog

Table : `fin_audit_logs`

Commentaire du code : "Audit": intention, parcours, version du modèle, action cliquée, erreur — in the client's words, "sans donnée financière en clair": only codes are kept, never the free text the visitor typed nor any amount.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | non |  |
| user | — | lien vers User (pas une colonne) | non | lien par userId ; vidé si la fiche liée est supprimée |
| intentCode | intentCode | texte | non | 40 caractères au plus |
| flowKey | flowKey | texte | non | 60 caractères au plus |
| stepKey | stepKey | texte | non | 60 caractères au plus |
| action | action | texte | oui | 30 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : createdAt.

## FinBudget

Table : `fin_budgets`

Commentaire du code : ---- FINCLUDIA budgets and envelopes (P6-05) --------------------------------- A budget is a PERIOD of one account; an envelope is what that period plans for one category. Both reuse the metadata socle of P6-02. Two tables rather than one JSON column of envelopes: an envelope is corrected on its own, has its own journal trail, and points at a category with a real foreign key — three things a JSON blob cannot do.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| label | label | texte | oui | 80 caractères au plus |
| color | color | texte | non | 9 caractères au plus |
| periodStart | periodStart | date et heure | oui |  |
| periodEnd | periodEnd | date et heure | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| recurrence | recurrence | texte | oui | par défaut : "monthly" ; 20 caractères au plus |
| accountId | accountId | texte | non |  |
| account | — | lien vers FinAccount (pas une colonne) | non | lien par accountId ; vidé si la fiche liée est supprimée |
| countBalance | countBalance | oui / non | oui | par défaut : true |
| alertThresholds | alertThresholds | données structurées (JSON) | oui | par défaut : "[0.8, 1]" |
| carryOver | carryOver | oui / non | oui | par défaut : false |
| carryOverspend | carryOverspend | oui / non | oui | par défaut : false |
| methodMapping | methodMapping | données structurées (JSON) | oui | par défaut : "{}" |
| note | note | texte | non | 300 caractères au plus |
| scope | scope | texte | oui | par défaut : "personal" ; 20 caractères au plus |
| source | source | texte | oui | 20 caractères au plus |
| sourceRef | sourceRef | texte | non | 200 caractères au plus |
| status | status | texte | oui | 20 caractères au plus |
| confidence | confidence | texte | non | 10 caractères au plus |
| consentUses | consentUses | données structurées (JSON) | oui | par défaut : "[]" |
| effectiveAt | effectiveAt | date et heure | oui | par défaut : date de création |
| collectedAt | collectedAt | date et heure | oui | par défaut : date de création |
| version | version | nombre entier | oui | par défaut : 1 |
| archivedAt | archivedAt | date et heure | non |  |
| deletedAt | deletedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| envelopes | — | liste de FinEnvelope (pas une colonne) | non |  |

Index de recherche : userId, periodStart ; accountId.

## FinBusiness

Table : `fin_businesses`

Commentaire du code : --------------------------------------------------------------------------- Espace entreprise (P7-02) — le socle de l'ERP annoncé par l'annexe 1 du contrat : entreprises, PME, PMI, micro-entreprises, auto-entrepreneurs, micro-importateurs et professions libérales. CE QUI EST MODÉLISÉ ICI ne dépend d'aucun référentiel comptable : des tiers, des documents de vente et d'achat tels que l'entreprise les émet ou les reçoit, et les règlements qui les soldent. De quoi répondre à « qui me doit quoi, qu'est-ce que je dois, et combien est réellement entré ce mois-ci ». CE QUI N'EST PAS MODÉLISÉ, et pourquoi : bilan, compte de résultat, TVA à déclarer, amortissements, stock. Tout cela suppose le Système Comptable Financier algérien et des règles fiscales datées que le client n'a pas fournies. Les inventer produirait des états faux présentés comme comptables — la faute la plus coûteuse que ce projet puisse commettre. Voir `P7-01` et `BUSINESS_BLOCKED_STATEMENTS`. Le socle de métadonnées de `P6-02` s'applique à chaque table qui porte un montant : scope, source, sourceRef, status, confidence, consentUses, effectiveAt, collectedAt, version, archivedAt, deletedAt. P13-05 lot A (2026-11-23): an ORGANISATION of the client's référentiel. `userId` is the person who created it; who may do what is in its members (roles), mandates and journal below — never in the public it declares.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| statusChanges | — | liste de FinBusinessStatusChange (pas une colonne) | non |  |
| firmMandates | — | liste de FinFirmMandate (pas une colonne) | non |  |
| firmInvitations | — | liste de FinFirmInvitation (pas une colonne) | non |  |
| valuePropositions | — | liste de FinBusinessValueProposition (pas une colonne) | non |  |
| modelScenarios | — | liste de FinBusinessModelScenario (pas une colonne) | non |  |
| capital | — | lien vers FinBusinessCapital (pas une colonne) | non |  |
| shareholders | — | liste de FinBusinessShareholder (pas une colonne) | non |  |
| shareIssues | — | liste de FinBusinessShareIssue (pas une colonne) | non |  |
| recurringContracts | — | liste de FinBusinessRecurringContract (pas une colonne) | non |  |
| cashDays | — | liste de FinBusinessCashDay (pas une colonne) | non |  |
| wcSnapshots | — | liste de FinBusinessWcSnapshot (pas une colonne) | non |  |
| roundScenarios | — | liste de FinBusinessRoundScenario (pas une colonne) | non |  |
| dataRoomDocs | — | liste de FinBusinessDataRoomDoc (pas une colonne) | non |  |
| investorPacks | — | liste de FinBusinessInvestorPack (pas une colonne) | non |  |
| stamps | — | liste de FinBusinessStamp (pas une colonne) | non |  |
| vaultDocs | — | liste de FinBusinessVaultDoc (pas une colonne) | non |  |
| imports | — | liste de FinBusinessImport (pas une colonne) | non |  |
| reportTemplates | — | liste de FinBusinessReportTemplate (pas une colonne) | non |  |
| reports | — | liste de FinBusinessReport (pas une colonne) | non |  |
| contactReminders | — | liste de FinBusinessContactReminder (pas une colonne) | non |  |
| dataSources | — | liste de FinBusinessDataSource (pas une colonne) | non |  |
| supplyOffers | — | liste de FinBusinessSupplyOffer (pas une colonne) | non |  |
| cashEntries | — | liste de FinBusinessCashEntry (pas une colonne) | non |  |
| passports | — | liste de FinBusinessPassport (pas une colonne) | non |  |
| financingBatches | — | liste de FinBusinessFinancingBatch (pas une colonne) | non |  |
| shares | — | liste de FinBusinessShare (pas une colonne) | non |  |
| risks | — | liste de FinBusinessRisk (pas une colonne) | non |  |
| projectRisks | — | liste de FinBusinessProjectRisk (pas une colonne) | non |  |
| loans | — | liste de FinBusinessLoan (pas une colonne) | non |  |
| transition | — | lien vers FinBusinessTransition (pas une colonne) | non |  |
| fxScenarios | — | liste de FinBusinessFxScenario (pas une colonne) | non |  |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| name | name | texte | oui | 160 caractères au plus |
| linkedAccountId | linkedAccountId | texte | non |  |
| linkedAccount | — | lien vers FinAccount (pas une colonne) | non | lien par linkedAccountId ; vidé si la fiche liée est supprimée |
| tradeName | tradeName | texte | non | 160 caractères au plus |
| publicKey | publicKey | texte | non | 10 caractères au plus |
| sector | sector | texte | non | 160 caractères au plus |
| wilaya | wilaya | texte | non | 60 caractères au plus |
| timezone | timezone | texte | oui | par défaut : "Africa/Algiers" ; 40 caractères au plus |
| legalForm | legalForm | texte | non | 40 caractères au plus |
| taxId | taxId | texte | non | 40 caractères au plus |
| tradeRegister | tradeRegister | texte | non | 40 caractères au plus |
| statisticalId | statisticalId | texte | non | 40 caractères au plus |
| activity | activity | texte | non | 160 caractères au plus |
| currency | currency | texte | oui | 3 caractères au plus |
| fiscalYearStartMonth | fiscalYearStartMonth | nombre entier | oui | par défaut : 1 |
| taxRegime | taxRegime | texte | non | 8 caractères au plus |
| proAccountBank | proAccountBank | texte | non | 120 caractères au plus |
| proAccountRef | proAccountRef | texte | non | 40 caractères au plus |
| startupLabelAt | startupLabelAt | date et heure | non |  |
| startupLabelRenewed | startupLabelRenewed | oui / non | oui | par défaut : false |
| startupStage | startupStage | texte | non | 20 caractères au plus |
| activityStartedAt | activityStartedAt | date et heure | non |  |
| ibsActivity | ibsActivity | texte | non | 20 caractères au plus |
| creationSteps | creationSteps | données structurées (JSON) | non |  |
| journeySteps | journeySteps | données structurées (JSON) | non |  |
| aeFormalities | aeFormalities | données structurées (JSON) | non |  |
| checklist | checklist | données structurées (JSON) | non |  |
| employerFile | employerFile | données structurées (JSON) | non |  |
| createdAsStartupAt | createdAsStartupAt | date et heure | non |  |
| taxFilings | — | liste de FinTaxFiling (pas une colonne) | non |  |
| ownerMoves | — | liste de FinBusinessOwnerMove (pas une colonne) | non |  |
| scope | scope | texte | oui | par défaut : "business" ; 20 caractères au plus |
| source | source | texte | oui | 20 caractères au plus |
| sourceRef | sourceRef | texte | non | 200 caractères au plus |
| status | status | texte | oui | 20 caractères au plus |
| consentUses | consentUses | données structurées (JSON) | oui | par défaut : "[]" |
| effectiveAt | effectiveAt | date et heure | oui | par défaut : date de création |
| collectedAt | collectedAt | date et heure | oui | par défaut : date de création |
| version | version | nombre entier | oui | par défaut : 1 |
| archivedAt | archivedAt | date et heure | non |  |
| deletedAt | deletedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| contacts | — | liste de FinBusinessContact (pas une colonne) | non |  |
| documents | — | liste de FinBusinessDocument (pas une colonne) | non |  |
| payments | — | liste de FinBusinessPayment (pas une colonne) | non |  |
| reminders | — | liste de FinBusinessReminder (pas une colonne) | non |  |
| items | — | liste de FinBusinessItem (pas une colonne) | non |  |
| stockMoves | — | liste de FinBusinessStockMove (pas une colonne) | non |  |
| budgets | — | liste de FinBusinessBudget (pas une colonne) | non |  |
| cashPositions | — | liste de FinBusinessCashPosition (pas une colonne) | non |  |
| operations | — | liste de FinBusinessOperation (pas une colonne) | non |  |
| projects | — | liste de FinBusinessProject (pas une colonne) | non |  |
| holdings | — | liste de FinBusinessHolding (pas une colonne) | non |  |
| partnerRequests | — | liste de FinPartnerRequest (pas une colonne) | non |  |
| employees | — | liste de FinBusinessEmployee (pas une colonne) | non |  |
| smallEntityClosings | — | liste de FinSmallEntityClosing (pas une colonne) | non |  |
| campaigns | — | liste de FinBusinessCampaign (pas une colonne) | non |  |
| payrollRuns | — | liste de FinPayrollRun (pas une colonne) | non |  |
| ledgerAccounts | — | liste de FinLedgerAccount (pas une colonne) | non |  |
| ledgerMappings | — | liste de FinLedgerMapping (pas une colonne) | non |  |
| ledgerEntries | — | liste de FinLedgerEntry (pas une colonne) | non |  |
| ledgerPeriods | — | liste de FinLedgerPeriod (pas une colonne) | non |  |
| ledgerBankChecks | — | liste de FinLedgerBankCheck (pas une colonne) | non |  |
| trainings | — | liste de FinBusinessTraining (pas une colonne) | non |  |
| vacancies | — | liste de FinBusinessVacancy (pas une colonne) | non |  |
| ledgerAssets | — | liste de FinLedgerAsset (pas une colonne) | non |  |
| ledgerYears | — | liste de FinLedgerYear (pas une colonne) | non |  |
| ledgerBankLines | — | liste de FinLedgerBankLine (pas une colonne) | non |  |
| members | — | liste de FinOrganizationMember (pas une colonne) | non |  |
| mandates | — | liste de FinOrganizationMandate (pas une colonne) | non |  |
| journal | — | liste de FinOrganizationJournal (pas une colonne) | non |  |
| productionSites | — | liste de FinBusinessProductionSite (pas une colonne) | non |  |
| boms | — | liste de FinBusinessBom (pas une colonne) | non |  |
| workOrders | — | liste de FinBusinessWorkOrder (pas une colonne) | non |  |
| qualityChecks | — | liste de FinBusinessQualityCheck (pas une colonne) | non |  |
| downtimes | — | liste de FinBusinessDowntime (pas une colonne) | non |  |
| capacityPlans | — | liste de FinBusinessCapacityPlan (pas une colonne) | non |  |
| qualityCosts | — | liste de FinBusinessQualityCost (pas une colonne) | non |  |
| energyReadings | — | liste de FinBusinessEnergyReading (pas une colonne) | non |  |
| capexProjects | — | liste de FinBusinessCapexProject (pas une colonne) | non |  |
| purchaseOrders | — | liste de FinBusinessPurchaseOrder (pas une colonne) | non |  |
| receptions | — | liste de FinBusinessReception (pas une colonne) | non |  |
| depots | — | liste de FinBusinessDepot (pas une colonne) | non |  |
| inventories | — | liste de FinBusinessInventory (pas une colonne) | non |  |
| salesOrders | — | liste de FinBusinessSalesOrder (pas une colonne) | non |  |
| salesDeliveries | — | liste de FinBusinessSalesDelivery (pas une colonne) | non |  |
| costCenters | — | liste de FinBusinessCostCenter (pas une colonne) | non |  |
| costModels | — | liste de FinBusinessCostModel (pas une colonne) | non |  |
| closingFiles | — | liste de FinClosingFile (pas une colonne) | non |  |
| tasks | — | liste de FinBusinessTask (pas une colonne) | non |  |
| indicatorEntries | — | liste de FinBusinessIndicatorEntry (pas une colonne) | non |  |
| allocationKeys | — | liste de FinBusinessAllocationKey (pas une colonne) | non |  |
| signatures | — | liste de FinSignature (pas une colonne) | non |  |
| auditAppointments | — | liste de FinAuditAppointment (pas une colonne) | non |  |
| insuranceQuotes | — | liste de FinInsuranceQuote (pas une colonne) | non |  |
| riskMapEntries | — | liste de FinRiskMapEntry (pas une colonne) | non |  |
| ratioLimits | — | liste de FinRatioLimit (pas une colonne) | non |  |
| actionPlan | — | liste de FinBusinessAction (pas une colonne) | non |  |
| riskMapSetting | — | lien vers FinRiskMapSetting (pas une colonne) | non |  |
| retentionRules | — | liste de FinBusinessRetentionRule (pas une colonne) | non |  |
| stockSnapshots | — | liste de FinBusinessStockSnapshot (pas une colonne) | non |  |
| ebeAdjustments | — | liste de FinEbeAdjustment (pas une colonne) | non |  |
| exportJobs | — | liste de FinExportJob (pas une colonne) | non |  |
| exportSchedules | — | liste de FinExportSchedule (pas une colonne) | non |  |
| webhooks | — | liste de FinBusinessWebhook (pas une colonne) | non |  |
| labelRequests | — | liste de FinBusinessLabelRequest (pas une colonne) | non |  |
| cohortAccess | — | liste de FinCohortEmployerAccess (pas une colonne) | non |  |
| tradeSignatories | — | liste de FinTradeSignatory (pas une colonne) | non |  |

Index de recherche : userId.

## FinBusinessAbsence

Table : `fin_business_absences`

Commentaire du code : P13-05, lot G: an absence, approved by another person (ECR-0273).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| employeeId | employeeId | texte | oui |  |
| employee | — | lien vers FinBusinessEmployee (pas une colonne) | oui | lien par employeeId ; supprimé avec la fiche liée |
| kind | kind | texte | oui | 12 caractères au plus |
| startsAt | startsAt | date et heure | oui |  |
| endsAt | endsAt | date et heure | oui |  |
| days | days | nombre décimal | oui |  |
| status | status | texte | oui | par défaut : "requested" ; 12 caractères au plus |
| note | note | texte | non | 300 caractères au plus |
| createdById | createdById | texte | oui |  |
| decidedById | decidedById | texte | non |  |
| decidedAt | decidedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : employeeId.

## FinBusinessAction

Table : `fin_business_actions`

Commentaire du code : test.txt E6 (2026-12-22) — ECR-0317 « Plan des actions » (CFO): the actions typed or assigned by the members; the ones the rules raise (cash in tension, ratio past its limit, critical risk) are computed live and never stored here.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| title | title | texte | oui | 200 caractères au plus |
| detail | detail | texte | non | 500 caractères au plus |
| ownerUserId | ownerUserId | texte | non |  |
| dueAt | dueAt | date et heure | non |  |
| priority | priority | texte | oui | par défaut : "normal" ; 8 caractères au plus |
| status | status | texte | oui | par défaut : "open" ; 10 caractères au plus |
| outcome | outcome | texte | non | 300 caractères au plus |
| doneAt | doneAt | date et heure | non |  |
| version | version | nombre entier | oui | par défaut : 1 |
| createdById | createdById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : businessId, status, dueAt.

## FinBusinessAllocationKey

Table : `fin_business_allocation_keys`

Commentaire du code : « Coût alloué = coût commun × clé validée »: the share of the common costs of a month for each centre.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| costCenterId | costCenterId | texte | oui |  |
| costCenter | — | lien vers FinBusinessCostCenter (pas une colonne) | oui | lien par costCenterId ; supprimé avec la fiche liée |
| month | month | texte | oui | 7 caractères au plus |
| share | share | nombre décimal | oui |  |
| basis | basis | texte | non | 120 caractères au plus |
| validatedById | validatedById | texte | non |  |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Unicité : costCenterId, month.

Index de recherche : businessId, month.

## FinBusinessBom

Table : `fin_business_boms`

Commentaire du code : ECR-0111 / ECR-0235: a dated version of the bill of materials of a finished product. One version is active at a time; a validated version is never rewritten — a new version is made.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| productId | productId | texte | oui |  |
| product | — | lien vers FinBusinessItem (pas une colonne) | oui | lien par productId ; supprimé avec la fiche liée |
| version | version | texte | oui | 60 caractères au plus |
| lossRate | lossRate | nombre décimal | non |  |
| status | status | texte | oui | par défaut : "draft" ; 10 caractères au plus |
| validatedAt | validatedAt | date et heure | non |  |
| validatedById | validatedById | texte | non |  |
| note | note | texte | non | 500 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| lines | — | liste de FinBusinessBomLine (pas une colonne) | non |  |
| workOrders | — | liste de FinBusinessWorkOrder (pas une colonne) | non |  |

Unicité : businessId, productId, version.

Index de recherche : productId.

## FinBusinessBomLine

Table : `fin_business_bom_lines`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| bomId | bomId | texte | oui |  |
| bom | — | lien vers FinBusinessBom (pas une colonne) | oui | lien par bomId ; supprimé avec la fiche liée |
| componentId | componentId | texte | oui |  |
| component | — | lien vers FinBusinessItem (pas une colonne) | oui | lien par componentId ; supprimé avec la fiche liée |
| quantity | quantity | nombre décimal | oui |  |
| standardCost | standardCost | nombre décimal | non |  |

Unicité : bomId, componentId.

Index de recherche : componentId.

## FinBusinessBudget

Table : `fin_business_budgets`

Commentaire du code : P13-05, lot C: a budget, one family and one month, excluding tax.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| category | category | texte | oui | 30 caractères au plus |
| month | month | texte | oui | 7 caractères au plus |
| amount | amount | nombre décimal | oui |  |
| initialAmount | initialAmount | nombre décimal | non |  |
| revisionAmount | revisionAmount | nombre décimal | non |  |
| revisionById | revisionById | texte | non |  |
| revisionAt | revisionAt | date et heure | non |  |
| approvedById | approvedById | texte | non |  |
| approvedAt | approvedAt | date et heure | non |  |
| selfApproved | selfApproved | oui / non | oui | par défaut : false |
| version | version | nombre entier | oui | par défaut : 1 |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Unicité : businessId, category, month.

## FinBusinessCampaign

Table : `fin_business_campaigns`

Commentaire du code : P13-05, lot G: a crowdfunding campaign, prepared only (ECR-0301 to 0306).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| name | name | texte | oui | 160 caractères au plus |
| instrument | instrument | texte | oui | 12 caractères au plus |
| target | target | nombre décimal | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| preMoney | preMoney | nombre décimal | non |  |
| startsAt | startsAt | date et heure | non |  |
| endsAt | endsAt | date et heure | non |  |
| platformName | platformName | texte | non | 160 caractères au plus |
| platformAuthorization | platformAuthorization | texte | non | 160 caractères au plus |
| platformCheckedAt | platformCheckedAt | date et heure | non |  |
| risks | risks | texte | non | texte long |
| checklist | checklist | données structurées (JSON) | oui |  |
| journey | journey | données structurées (JSON) | non |  |
| status | status | texte | oui | par défaut : "preparing" ; 12 caractères au plus |
| version | version | nombre entier | oui | par défaut : 1 |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| commitments | — | liste de FinBusinessCampaignCommitment (pas une colonne) | non |  |
| platformSpaceId | platformSpaceId | texte | non |  |
| platformSpace | — | lien vers FinPartnerSpace (pas une colonne) | non | lien par platformSpaceId ; vidé si la fiche liée est supprimée |
| reports | — | liste de FinBusinessCampaignReport (pas une colonne) | non |  |

Index de recherche : businessId.

## FinBusinessCampaignCommitment

Table : `fin_business_campaign_commitments`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| campaignId | campaignId | texte | oui |  |
| campaign | — | lien vers FinBusinessCampaign (pas une colonne) | oui | lien par campaignId ; supprimé avec la fiche liée |
| amount | amount | nombre décimal | oui |  |
| declaredAt | declaredAt | date et heure | oui |  |
| source | source | texte | oui | 160 caractères au plus |
| confirmedAt | confirmedAt | date et heure | non |  |
| cancelledAt | cancelledAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : campaignId.

## FinBusinessCampaignReport

Table : `fin_business_campaign_reports`

Commentaire du code : The regulatory report of a campaign, prepared then validated by another person (ECR-0307).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| campaignId | campaignId | texte | oui |  |
| campaign | — | lien vers FinBusinessCampaign (pas une colonne) | oui | lien par campaignId ; supprimé avec la fiche liée |
| periodFrom | periodFrom | date et heure | oui |  |
| periodTo | periodTo | date et heure | oui |  |
| content | content | données structurées (JSON) | oui |  |
| status | status | texte | oui | par défaut : "draft" ; 12 caractères au plus |
| createdById | createdById | texte | oui |  |
| validatedById | validatedById | texte | non |  |
| validatedAt | validatedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : campaignId.

## FinBusinessCandidate

Table : `fin_business_candidates`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| vacancyId | vacancyId | texte | oui |  |
| vacancy | — | lien vers FinBusinessVacancy (pas une colonne) | oui | lien par vacancyId ; supprimé avec la fiche liée |
| fullName | fullName | texte | oui | 160 caractères au plus |
| stage | stage | texte | oui | par défaut : "applied" ; 12 caractères au plus |
| note | note | texte | non | 300 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : vacancyId.

## FinBusinessCapacityPlan

Table : `fin_business_capacity_plans`

Commentaire du code : ECR-0114 « Heures disponibles » of a line (or a workshop) for a month.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| siteId | siteId | texte | oui |  |
| site | — | lien vers FinBusinessProductionSite (pas une colonne) | oui | lien par siteId ; supprimé avec la fiche liée |
| month | month | texte | oui | 7 caractères au plus |
| availableHours | availableHours | nombre décimal | oui |  |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Unicité : siteId, month.

Index de recherche : businessId, month.

## FinBusinessCapexProject

Table : `fin_business_capex_projects`

Commentaire du code : ECR-0240 « Créer projet ; Relier machine », ECR-0126 « Créer action »: an investment, its budget, what is committed, the yearly gain expected — a projection, never a promise.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| siteId | siteId | texte | non |  |
| site | — | lien vers FinBusinessProductionSite (pas une colonne) | non | lien par siteId ; vidé si la fiche liée est supprimée |
| name | name | texte | oui | 160 caractères au plus |
| code | code | texte | non | 40 caractères au plus |
| kind | kind | texte | oui | 10 caractères au plus |
| status | status | texte | oui | par défaut : "etude" ; 10 caractères au plus |
| budget | budget | nombre décimal | oui |  |
| committed | committed | nombre décimal | oui | par défaut : 0 |
| annualGain | annualGain | nombre décimal | non |  |
| horizonYears | horizonYears | nombre entier | non |  |
| note | note | texte | non | 500 caractères au plus |
| version | version | nombre entier | oui | par défaut : 1 |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : businessId ; siteId.

## FinBusinessCapital

Table : `fin_business_capital`

Commentaire du code : ECR-0069: the shareholders' register. The total of shares the articles allow, the shareholders, and every issue (« historique émissions »); the cap table is counted from the issues, never typed.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui | unique |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| authorizedShares | authorizedShares | nombre entier | oui |  |
| nominal | nominal | nombre entier | non |  |
| version | version | nombre entier | oui | par défaut : 1 |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

## FinBusinessCashDay

Table : `fin_business_cash_days`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| day | day | date et heure | oui |  |
| openingBalance | openingBalance | nombre entier | oui |  |
| countedBalance | countedBalance | nombre entier | non |  |
| gapNote | gapNote | texte | non | 300 caractères au plus |
| status | status | texte | oui | par défaut : "ouverte" ; 10 caractères au plus |
| closedAt | closedAt | date et heure | non |  |
| closedById | closedById | texte | non |  |
| version | version | nombre entier | oui | par défaut : 1 |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| entries | — | liste de FinBusinessCashEntry (pas une colonne) | non |  |

Unicité : businessId, day.

## FinBusinessCashEntry

Table : `fin_business_cash_entries`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| dayId | dayId | texte | oui |  |
| cashDay | — | lien vers FinBusinessCashDay (pas une colonne) | oui | lien par dayId ; supprimé avec la fiche liée |
| direction | direction | texte | oui | 6 caractères au plus |
| amount | amount | nombre entier | oui |  |
| label | label | texte | oui | 200 caractères au plus |
| correctsId | correctsId | texte | non |  |
| reason | reason | texte | non | 300 caractères au plus |
| authorId | authorId | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : businessId ; dayId.

## FinBusinessCashPosition

Table : `fin_business_cash_positions`

Commentaire du code : P13-05, lot C: the cash really held at a date (« solde initial rapproché »).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| observedAt | observedAt | date et heure | oui |  |
| amount | amount | nombre décimal | oui |  |
| note | note | texte | non | 300 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : businessId, observedAt.

## FinBusinessContact

Table : `fin_business_contacts`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| kind | kind | texte | oui | 10 caractères au plus |
| name | name | texte | oui | 160 caractères au plus |
| taxId | taxId | texte | non | 40 caractères au plus |
| tradeRegister | tradeRegister | texte | non | 40 caractères au plus |
| email | email | texte | non | 254 caractères au plus |
| phone | phone | texte | non | 40 caractères au plus |
| address | address | texte | non | 300 caractères au plus |
| country | country | texte | non | 2 caractères au plus |
| note | note | texte | non | 300 caractères au plus |
| scope | scope | texte | oui | par défaut : "business" ; 20 caractères au plus |
| source | source | texte | oui | 20 caractères au plus |
| sourceRef | sourceRef | texte | non | 200 caractères au plus |
| status | status | texte | oui | 20 caractères au plus |
| consentUses | consentUses | données structurées (JSON) | oui | par défaut : "[]" |
| effectiveAt | effectiveAt | date et heure | oui | par défaut : date de création |
| collectedAt | collectedAt | date et heure | oui | par défaut : date de création |
| version | version | nombre entier | oui | par défaut : 1 |
| archivedAt | archivedAt | date et heure | non |  |
| deletedAt | deletedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| documents | — | liste de FinBusinessDocument (pas une colonne) | non |  |
| operations | — | liste de FinBusinessOperation (pas une colonne) | non |  |
| paymentTerms | paymentTerms | texte | non | 14 caractères au plus |
| leadTimeDays | leadTimeDays | nombre entier | non |  |
| riskFlaggedAt | riskFlaggedAt | date et heure | non |  |
| riskNote | riskNote | texte | non | 300 caractères au plus |
| prospectAt | prospectAt | date et heure | non |  |
| purchaseOrders | — | liste de FinBusinessPurchaseOrder (pas une colonne) | non |  |
| salesOrders | — | liste de FinBusinessSalesOrder (pas une colonne) | non |  |
| recurringContracts | — | liste de FinBusinessRecurringContract (pas une colonne) | non |  |
| supplyOffers | — | liste de FinBusinessSupplyOffer (pas une colonne) | non |  |
| vaultDocs | — | liste de FinBusinessVaultDoc (pas une colonne) | non |  |
| creditLimit | creditLimit | nombre décimal | non |  |
| category | category | texte | non | 14 caractères au plus |
| contactReminders | — | liste de FinBusinessContactReminder (pas une colonne) | non |  |
| bankAccounts | — | liste de FinContactBankAccount (pas une colonne) | non |  |

Index de recherche : businessId, kind.

## FinBusinessContactReminder

Table : `fin_business_contact_reminders`

Commentaire du code : ECR-0075 (2026-12-07): a reminder sent to a client for everything it owes. It changes no balance; the amount then due is kept as it was.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| contactId | contactId | texte | oui |  |
| contact | — | lien vers FinBusinessContact (pas une colonne) | oui | lien par contactId ; supprimé avec la fiche liée |
| channel | channel | texte | oui | 12 caractères au plus |
| sentAt | sentAt | date et heure | oui |  |
| note | note | texte | non | 300 caractères au plus |
| nextActionAt | nextActionAt | date et heure | non |  |
| amountDue | amountDue | nombre décimal | oui |  |
| actorId | actorId | texte | non | 191 caractères au plus |
| notifiedAt | notifiedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : businessId, nextActionAt ; contactId.

## FinBusinessCostCenter

Table : `fin_business_cost_centers`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| name | name | texte | oui | 120 caractères au plus |
| code | code | texte | non | 20 caractères au plus |
| kind | kind | texte | oui | 10 caractères au plus |
| monthlyBudget | monthlyBudget | nombre décimal | non |  |
| archivedAt | archivedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| documents | — | liste de FinBusinessDocument (pas une colonne) | non |  |
| keys | — | liste de FinBusinessAllocationKey (pas une colonne) | non |  |
| projects | — | liste de FinBusinessProject (pas une colonne) | non |  |

Unicité : businessId, name.

## FinBusinessCostModel

Table : `fin_business_cost_models`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| year | year | nombre entier | oui |  |
| data | data | données structurées (JSON) | oui |  |
| version | version | nombre entier | oui | par défaut : 1 |
| updatedById | updatedById | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Unicité : businessId, year.

## FinBusinessDataRoomDoc

Table : `fin_business_data_room_docs`

Commentaire du code : ECR-0220 « Salle documentaire investisseur »: the documents an investor expects, each with its current file and its dated versions; « exposition uniquement après consentement et autorisation ».

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| category | category | texte | oui | 14 caractères au plus |
| title | title | texte | oui | 160 caractères au plus |
| confidential | confidential | oui / non | oui | par défaut : false |
| status | status | texte | oui | par défaut : "depose" ; 10 caractères au plus |
| version | version | nombre entier | oui | par défaut : 0 |
| checkedAt | checkedAt | date et heure | non |  |
| checkedById | checkedById | texte | non |  |
| createdById | createdById | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| file | — | lien vers Media (pas une colonne) | non |  |
| versions | — | liste de FinBusinessDataRoomVersion (pas une colonne) | non |  |

Index de recherche : businessId.

## FinBusinessDataRoomVersion

Table : `fin_business_data_room_versions`

Commentaire du code : Each file put in a document: its version number, name, size, fingerprint and date — the dated proof.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| docId | docId | texte | oui |  |
| doc | — | lien vers FinBusinessDataRoomDoc (pas une colonne) | oui | lien par docId ; supprimé avec la fiche liée |
| version | version | nombre entier | oui |  |
| originalName | originalName | texte | oui | 255 caractères au plus |
| sizeBytes | sizeBytes | nombre entier | oui |  |
| sha256 | sha256 | texte | oui | 64 caractères au plus |
| uploadedById | uploadedById | texte | non |  |
| uploadedAt | uploadedAt | date et heure | oui | par défaut : date de création |

Unicité : docId, version.

## FinBusinessDataSource

Table : `fin_business_data_sources`

Commentaire du code : ECR-0193 (2026-12-07): a data source of an organisation switched off (or on again). No row: the source is on. Keys: import_tiers, import_articles, import_factures, import_ecritures, releve_banque (CHECK).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| key | key | texte | oui | 20 caractères au plus |
| disabledAt | disabledAt | date et heure | non |  |
| disabledById | disabledById | texte | non | 191 caractères au plus |
| reason | reason | texte | non | 200 caractères au plus |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Unicité : businessId, key.

## FinBusinessDepot

Table : `fin_business_depots`

Commentaire du code : ---- Lot Q, 2nd part (2026-12-06): ECR-0261 depots and inventories, ECR-0262 customer orders, ECR-0263 / ECR-0230 cost centres ----

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| name | name | texte | oui | 120 caractères au plus |
| code | code | texte | non | 20 caractères au plus |
| archivedAt | archivedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| moves | — | liste de FinBusinessStockMove (pas une colonne) | non |  |
| inventories | — | liste de FinBusinessInventory (pas une colonne) | non |  |

Unicité : businessId, name.

## FinBusinessDocument

Table : `fin_business_documents`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| deposit | deposit | oui / non | oui | par défaut : false |
| financingItems | — | liste de FinBusinessFinancingItem (pas une colonne) | non |  |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| contactId | contactId | texte | non |  |
| contact | — | lien vers FinBusinessContact (pas une colonne) | non | lien par contactId ; vidé si la fiche liée est supprimée |
| kind | kind | texte | oui | 10 caractères au plus |
| docType | docType | texte | oui | par défaut : "invoice" ; 12 caractères au plus |
| state | state | texte | oui | par défaut : "issued" ; 12 caractères au plus |
| relatedId | relatedId | texte | non |  |
| related | — | lien vers FinBusinessDocument (pas une colonne) | non | lien par relatedId ; suppression : Restrict |
| derived | — | liste de FinBusinessDocument (pas une colonne) | non |  |
| validUntil | validUntil | date et heure | non |  |
| costExcl | costExcl | nombre décimal | non |  |
| category | category | texte | non | 30 caractères au plus |
| costNature | costNature | texte | non | 10 caractères au plus |
| ifuNature | ifuNature | texte | non | 10 caractères au plus |
| operationId | operationId | texte | non |  |
| operation | — | lien vers FinBusinessOperation (pas une colonne) | non | lien par operationId ; vidé si la fiche liée est supprimée |
| number | number | texte | non | 40 caractères au plus |
| label | label | texte | oui | 200 caractères au plus |
| issuedAt | issuedAt | date et heure | oui |  |
| dueAt | dueAt | date et heure | non |  |
| amountExcl | amountExcl | nombre décimal | oui |  |
| taxAmount | taxAmount | nombre décimal | oui | par défaut : 0 |
| currency | currency | texte | oui | 3 caractères au plus |
| foreignCurrency | foreignCurrency | texte | non | 3 caractères au plus |
| foreignAmountExcl | foreignAmountExcl | nombre décimal | non |  |
| foreignTaxAmount | foreignTaxAmount | nombre décimal | non |  |
| bookingRate | bookingRate | nombre décimal | non |  |
| rateDate | rateDate | date et heure | non |  |
| rateSource | rateSource | texte | non | 120 caractères au plus |
| disputedAt | disputedAt | date et heure | non |  |
| disputeNote | disputeNote | texte | non | 300 caractères au plus |
| note | note | texte | non | 300 caractères au plus |
| scope | scope | texte | oui | par défaut : "business" ; 20 caractères au plus |
| source | source | texte | oui | 20 caractères au plus |
| sourceRef | sourceRef | texte | non | 200 caractères au plus |
| status | status | texte | oui | 20 caractères au plus |
| confidence | confidence | texte | non | 20 caractères au plus |
| consentUses | consentUses | données structurées (JSON) | oui | par défaut : "[]" |
| effectiveAt | effectiveAt | date et heure | oui | par défaut : date de création |
| collectedAt | collectedAt | date et heure | oui | par défaut : date de création |
| version | version | nombre entier | oui | par défaut : 1 |
| archivedAt | archivedAt | date et heure | non |  |
| deletedAt | deletedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| payments | — | liste de FinBusinessPayment (pas une colonne) | non |  |
| lines | — | liste de FinBusinessDocumentLine (pas une colonne) | non |  |
| reminders | — | liste de FinBusinessReminder (pas une colonne) | non |  |
| stockMoves | — | liste de FinBusinessStockMove (pas une colonne) | non |  |
| purchaseOrderId | purchaseOrderId | texte | non |  |
| purchaseOrder | — | lien vers FinBusinessPurchaseOrder (pas une colonne) | non | lien par purchaseOrderId ; vidé si la fiche liée est supprimée |
| salesOrderId | salesOrderId | texte | non |  |
| salesOrder | — | lien vers FinBusinessSalesOrder (pas une colonne) | non | lien par salesOrderId ; vidé si la fiche liée est supprimée |
| costCenterId | costCenterId | texte | non |  |
| costCenter | — | lien vers FinBusinessCostCenter (pas une colonne) | non | lien par costCenterId ; vidé si la fiche liée est supprimée |
| attachment | — | lien vers Media (pas une colonne) | non |  |
| missionInvoice | — | lien vers FinProjectMissionInvoice (pas une colonne) | non |  |

Unicité : businessId, kind, docType, number.

Index de recherche : businessId, issuedAt ; relatedId ; operationId.

## FinBusinessDocumentLine

Table : `fin_business_document_lines`

Commentaire du code : P13-05, lot B: what a quote or an invoice sells. Σ amount = amountExcl.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| documentId | documentId | texte | oui |  |
| document | — | lien vers FinBusinessDocument (pas une colonne) | oui | lien par documentId ; supprimé avec la fiche liée |
| position | position | nombre entier | oui |  |
| label | label | texte | oui | 200 caractères au plus |
| quantity | quantity | nombre décimal | oui |  |
| unitPrice | unitPrice | nombre décimal | oui |  |
| amount | amount | nombre décimal | oui |  |
| itemId | itemId | texte | non |  |
| item | — | lien vers FinBusinessItem (pas une colonne) | non | lien par itemId ; vidé si la fiche liée est supprimée |
| serviceProfileId | serviceProfileId | texte | non |  |
| serviceProfile | — | lien vers FinBusinessServiceProfile (pas une colonne) | non | lien par serviceProfileId ; vidé si la fiche liée est supprimée |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : documentId ; itemId ; serviceProfileId.

## FinBusinessDowntime

Table : `fin_business_downtimes`

Commentaire du code : ---- Lot P, 2nd part (2026-12-06): capacity, stops and maintenance, non-quality, energy, investments ---- ECR-0236 « Ajouter arrêt », ECR-0240 « heures arrêt ; coût de maintenance = Σ(pièces + main-d'œuvre + prestataires) ». A planned stop (maintenance, changeover) is apart from a breakdown.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| siteId | siteId | texte | oui |  |
| site | — | lien vers FinBusinessProductionSite (pas une colonne) | oui | lien par siteId ; supprimé avec la fiche liée |
| occurredAt | occurredAt | date et heure | oui |  |
| hours | hours | nombre décimal | oui |  |
| planned | planned | oui / non | oui | par défaut : false |
| kind | kind | texte | oui | 12 caractères au plus |
| partsCost | partsCost | nombre décimal | non |  |
| labourCost | labourCost | nombre décimal | non |  |
| contractorCost | contractorCost | nombre décimal | non |  |
| note | note | texte | non | 300 caractères au plus |
| createdById | createdById | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : businessId, occurredAt ; siteId.

## FinBusinessEmployee

Table : `fin_business_employees`

Commentaire du code : P13-05, lot G: the staff register, without payroll (ECR-0272).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| fullName | fullName | texte | oui | 160 caractères au plus |
| position | position | texte | oui | 120 caractères au plus |
| department | department | texte | non | 120 caractères au plus |
| contract | contract | texte | oui | 12 caractères au plus |
| managerName | managerName | texte | non | 160 caractères au plus |
| startedAt | startedAt | date et heure | oui |  |
| endedAt | endedAt | date et heure | non |  |
| leaveRightsPerYear | leaveRightsPerYear | nombre décimal | oui | par défaut : 0 |
| leaveCarryOver | leaveCarryOver | nombre décimal | oui | par défaut : 0 |
| employeeNumber | employeeNumber | texte | non | 30 caractères au plus |
| baseSalary | baseSalary | nombre décimal | non |  |
| partTime | partTime | oui / non | oui | par défaut : false |
| payslips | — | liste de FinPayrollSlip (pas une colonne) | non |  |
| userId | userId | texte | non |  |
| user | — | lien vers User (pas une colonne) | non | lien par userId ; vidé si la fiche liée est supprimée |
| socialNumber | socialNumber | texte | non | 200 caractères au plus |
| dossier | dossier | données structurées (JSON) | non |  |
| timesheets | — | liste de FinBusinessTimesheet (pas une colonne) | non |  |
| skills | — | liste de FinBusinessSkill (pas une colonne) | non |  |
| trainings | — | liste de FinBusinessTraining (pas une colonne) | non |  |
| version | version | nombre entier | oui | par défaut : 1 |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| absences | — | liste de FinBusinessAbsence (pas une colonne) | non |  |

Index de recherche : businessId.

## FinBusinessEnergyReading

Table : `fin_business_energy_readings`

Commentaire du code : ECR-0126: the energy consumed in a month (the whole plant, or one site / workshop / line).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| siteId | siteId | texte | non |  |
| site | — | lien vers FinBusinessProductionSite (pas une colonne) | non | lien par siteId ; supprimé avec la fiche liée |
| month | month | texte | oui | 7 caractères au plus |
| kwh | kwh | nombre décimal | oui |  |
| unitPrice | unitPrice | nombre décimal | oui |  |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : businessId, month ; siteId.

## FinBusinessFinancingBatch

Table : `fin_business_financing_batches`

Commentaire du code : FAC-011 (ECR-0104): invoices prepared for a financer. An invoice is in one live batch at most (draft or shared), checked by the server.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| label | label | texte | oui | 160 caractères au plus |
| advanceRate | advanceRate | nombre décimal | oui |  |
| feeRate | feeRate | nombre décimal | oui |  |
| status | status | texte | oui | par défaut : "draft" ; 10 caractères au plus |
| createdById | createdById | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| items | — | liste de FinBusinessFinancingItem (pas une colonne) | non |  |
| shares | — | liste de FinBusinessShare (pas une colonne) | non |  |

Index de recherche : businessId.

## FinBusinessFinancingItem

Table : `fin_business_financing_items`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| batchId | batchId | texte | oui |  |
| batch | — | lien vers FinBusinessFinancingBatch (pas une colonne) | oui | lien par batchId ; supprimé avec la fiche liée |
| documentId | documentId | texte | oui |  |
| document | — | lien vers FinBusinessDocument (pas une colonne) | oui | lien par documentId ; supprimé avec la fiche liée |
| amount | amount | nombre décimal | oui |  |

Unicité : batchId, documentId.

Index de recherche : documentId.

## FinBusinessFxScenario

Table : `fin_business_fx_scenarios`

Commentaire du code : An exchange scenario kept on a diaspora project (ECR-0378), with its dated rate.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| projectId | projectId | texte | oui |  |
| project | — | lien vers FinBusinessProject (pas une colonne) | oui | lien par projectId ; supprimé avec la fiche liée |
| label | label | texte | oui | 160 caractères au plus |
| amount | amount | nombre décimal | oui |  |
| fromCurrency | fromCurrency | texte | oui | 3 caractères au plus |
| toCurrency | toCurrency | texte | oui | 3 caractères au plus |
| referenceRate | referenceRate | nombre décimal | oui |  |
| referenceDate | referenceDate | date et heure | oui |  |
| rateSource | rateSource | texte | non | 120 caractères au plus |
| rates | rates | données structurées (JSON) | oui |  |
| createdById | createdById | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : projectId.

## FinBusinessHolding

Table : `fin_business_holdings`

Commentaire du code : P13-05, lot E: an asset or a debt, in its country and currency (ECR-0372).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| kind | kind | texte | oui | 8 caractères au plus |
| category | category | texte | oui | 20 caractères au plus |
| label | label | texte | oui | 160 caractères au plus |
| country | country | texte | oui | 2 caractères au plus |
| currency | currency | texte | oui | 3 caractères au plus |
| archivedAt | archivedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| values | — | liste de FinBusinessHoldingValue (pas une colonne) | non |  |

Index de recherche : businessId.

## FinBusinessHoldingValue

Table : `fin_business_holding_values`

Commentaire du code : P13-05, lot E: one dated valuation, never overwritten (ECR-0373).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| holdingId | holdingId | texte | oui |  |
| holding | — | lien vers FinBusinessHolding (pas une colonne) | oui | lien par holdingId ; supprimé avec la fiche liée |
| value | value | nombre décimal | oui |  |
| valuedAt | valuedAt | date et heure | oui |  |
| mode | mode | texte | oui | 10 caractères au plus |
| rate | rate | nombre décimal | non |  |
| rateDate | rateDate | date et heure | non |  |
| rateSource | rateSource | texte | non | 120 caractères au plus |
| proofRef | proofRef | texte | non | 160 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : holdingId.

## FinBusinessHypothesis

Table : `fin_business_hypotheses`

Commentaire du code : ---- R26 (2026-12-02): l'atelier de validation du start-uppeur ------------- Tab 01_PUBLICS, PUB-03: « Idée → marché → hypothèses → tests → plan → lancement », KPI « hypothèses testées ». Each hypothesis has its test, the criterion that says it holds, and what was observed; the milestones of the project are dated and ticked.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| kind | kind | texte | oui | 12 caractères au plus |
| statement | statement | texte | oui | 500 caractères au plus |
| test | test | texte | non | 500 caractères au plus |
| criterion | criterion | texte | non | 300 caractères au plus |
| result | result | texte | non | 1000 caractères au plus |
| status | status | texte | oui | par défaut : "a_tester" ; 12 caractères au plus |
| testedAt | testedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| projectMilestones | — | liste de FinBusinessProjectMilestone (pas une colonne) | non |  |

Index de recherche : businessId.

## FinBusinessImport

Table : `fin_business_imports`

Commentaire du code : ECR-0004 / ECR-0313 / ECR-0330 / ECR-0347 (2026-12-07): one import of a CSV or Excel file — what it was, the columns chosen, what was accepted, rejected, already there, created; the first rejects kept.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| type | type | texte | oui | 10 caractères au plus |
| fileName | fileName | texte | oui | 200 caractères au plus |
| sha256 | sha256 | texte | oui | 64 caractères au plus |
| format | format | texte | oui | 4 caractères au plus |
| rowsCount | rowsCount | nombre entier | oui |  |
| accepted | accepted | nombre entier | oui |  |
| rejected | rejected | nombre entier | oui |  |
| duplicates | duplicates | nombre entier | oui |  |
| created | created | nombre entier | oui |  |
| status | status | texte | oui | 8 caractères au plus |
| mapping | mapping | données structurées (JSON) | oui |  |
| rejects | rejects | données structurées (JSON) | oui |  |
| createdById | createdById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : businessId, type, createdAt ; businessId, sha256.

## FinBusinessIndicatorAlert

Table : `fin_business_indicator_alerts`

Commentaire du code : MES-0026, 0125, 0177 (23/12): an alert the person sets on any indicator of the dashboards — above or below a threshold they choose (never a banking or regulatory threshold assumed). One event per crossing (the alert stays « breached » until the value comes back), each event read once by someone; changing the threshold makes a new version.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| indicatorKey | indicatorKey | texte | oui | 80 caractères au plus |
| direction | direction | texte | oui | 6 caractères au plus |
| threshold | threshold | nombre décimal | oui |  |
| version | version | nombre entier | oui | par défaut : 1 |
| active | active | oui / non | oui | par défaut : true |
| breached | breached | oui / non | oui | par défaut : false |
| createdById | createdById | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| events | — | liste de FinBusinessIndicatorAlertEvent (pas une colonne) | non |  |

Index de recherche : businessId, active.

## FinBusinessIndicatorAlertEvent

Table : `fin_business_indicator_alert_events`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| alertId | alertId | texte | oui |  |
| alert | — | lien vers FinBusinessIndicatorAlert (pas une colonne) | oui | lien par alertId ; supprimé avec la fiche liée |
| businessId | businessId | texte | oui |  |
| value | value | nombre décimal | oui |  |
| threshold | threshold | nombre décimal | oui |  |
| alertVersion | alertVersion | nombre entier | oui |  |
| triggeredAt | triggeredAt | date et heure | oui | par défaut : date de création |
| readAt | readAt | date et heure | non |  |
| readById | readById | texte | non |  |

Index de recherche : alertId, triggeredAt ; businessId, readAt.

## FinBusinessIndicatorEntry

Table : `fin_business_indicator_entries`

Commentaire du code : test.txt I.8 (2026-12-16): a dated value entered for an indicator the platform does not compute, one per month.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| key | key | texte | oui | 60 caractères au plus |
| period | period | date et heure | oui |  |
| value | value | nombre décimal | oui |  |
| unit | unit | texte | oui | 10 caractères au plus |
| note | note | texte | non | 300 caractères au plus |
| proof | proof | texte | non | 200 caractères au plus |
| createdById | createdById | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Unicité : businessId, key, period.

## FinBusinessInventory

Table : `fin_business_inventories`

Commentaire du code : ECR-0261 « inventaire ; rapprocher »: a count, its gaps, the adjustments it made.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| depotId | depotId | texte | non |  |
| depot | — | lien vers FinBusinessDepot (pas une colonne) | non | lien par depotId ; suppression : Restrict |
| number | number | texte | oui | 20 caractères au plus |
| countedAt | countedAt | date et heure | oui |  |
| note | note | texte | non | 300 caractères au plus |
| createdById | createdById | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| lines | — | liste de FinBusinessInventoryLine (pas une colonne) | non |  |

Unicité : businessId, number.

## FinBusinessInventoryLine

Table : `fin_business_inventory_lines`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| inventoryId | inventoryId | texte | oui |  |
| inventory | — | lien vers FinBusinessInventory (pas une colonne) | oui | lien par inventoryId ; supprimé avec la fiche liée |
| itemId | itemId | texte | oui |  |
| item | — | lien vers FinBusinessItem (pas une colonne) | oui | lien par itemId ; supprimé avec la fiche liée |
| theoretical | theoretical | nombre décimal | oui |  |
| counted | counted | nombre décimal | oui |  |
| gapValue | gapValue | nombre décimal | non |  |

Index de recherche : inventoryId.

## FinBusinessInvestorPack

Table : `fin_business_investor_packs`

Commentaire du code : ECR-0070 « Dossier investisseurs »: a dated snapshot (market, traction, burn, runway, amount sought, proofs, annexes), sent to one named recipient through a link that expires and can be revoked; every opening counted.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| number | number | nombre entier | oui |  |
| recipient | recipient | texte | oui | 160 caractères au plus |
| periodFrom | periodFrom | date et heure | oui |  |
| periodTo | periodTo | date et heure | oui |  |
| content | content | données structurées (JSON) | oui |  |
| documentIds | documentIds | données structurées (JSON) | oui |  |
| tokenHash | tokenHash | texte | oui | unique ; 64 caractères au plus |
| consentAt | consentAt | date et heure | oui |  |
| expiresAt | expiresAt | date et heure | oui |  |
| revokedAt | revokedAt | date et heure | non |  |
| createdById | createdById | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| accesses | — | liste de FinBusinessInvestorPackAccess (pas une colonne) | non |  |

Unicité : businessId, number.

## FinBusinessInvestorPackAccess

Table : `fin_business_investor_pack_accesses`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| packId | packId | texte | oui |  |
| pack | — | lien vers FinBusinessInvestorPack (pas une colonne) | oui | lien par packId ; supprimé avec la fiche liée |
| kind | kind | texte | oui | 6 caractères au plus |
| docId | docId | texte | non |  |
| accessedAt | accessedAt | date et heure | oui | par défaut : date de création |

Index de recherche : packId.

## FinBusinessItem

Table : `fin_business_items`

Commentaire du code : P13-05, lot C: what the organisation keeps in stock.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| name | name | texte | oui | 160 caractères au plus |
| unit | unit | texte | oui | 20 caractères au plus |
| reference | reference | texte | non | 60 caractères au plus |
| archivedAt | archivedAt | date et heure | non |  |
| version | version | nombre entier | oui | par défaut : 1 |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| moves | — | liste de FinBusinessStockMove (pas une colonne) | non |  |
| operations | — | liste de FinBusinessOperation (pas une colonne) | non |  |
| lines | — | liste de FinBusinessDocumentLine (pas une colonne) | non |  |
| boms | — | liste de FinBusinessBom (pas une colonne) | non |  |
| bomLines | — | liste de FinBusinessBomLine (pas une colonne) | non |  |
| workOrders | — | liste de FinBusinessWorkOrder (pas une colonne) | non |  |
| purchaseLines | — | liste de FinBusinessPurchaseOrderLine (pas une colonne) | non |  |
| minStock | minStock | nombre décimal | non |  |
| salesLines | — | liste de FinBusinessSalesOrderLine (pas une colonne) | non |  |
| inventoryLines | — | liste de FinBusinessInventoryLine (pas une colonne) | non |  |
| parentId | parentId | texte | non |  |
| parent | — | lien vers FinBusinessItem (pas une colonne) | non | lien par parentId ; vidé si la fiche liée est supprimée |
| variants | — | liste de FinBusinessItem (pas une colonne) | non |  |
| variant | variant | texte | non | 120 caractères au plus |
| category | category | texte | non | 60 caractères au plus |
| standardCost | standardCost | nombre entier | non |  |
| listPrice | listPrice | nombre entier | non |  |
| safetyStock | safetyStock | nombre décimal | non |  |
| dailyDemand | dailyDemand | nombre décimal | non |  |
| supplyOffers | — | liste de FinBusinessSupplyOffer (pas une colonne) | non |  |

Unicité : businessId, name.

## FinBusinessLabelRequest

Table : `fin_business_label_requests`

Commentaire du code : QUESTIONS_AU_CLIENT point 8 (2026-12-22): the label request (filing, organism, pieces, status) and its decision.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| filedAt | filedAt | date et heure | oui |  |
| organism | organism | texte | oui | 160 caractères au plus |
| pieces | pieces | données structurées (JSON) | non |  |
| status | status | texte | oui | par défaut : "deposee" ; 12 caractères au plus |
| decidedAt | decidedAt | date et heure | non |  |
| decisionNumber | decisionNumber | texte | non | 60 caractères au plus |
| createdById | createdById | texte | oui |  |
| version | version | nombre entier | oui | par défaut : 1 |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : businessId.

## FinBusinessLoan

Table : `fin_business_loans`

Commentaire du code : ECR-0103 « Dette et couverture » (2026-12-09, R41-04): the financial debts of an organisation — loans, leasing, overdraft — as the organisation declares them from its contracts: what remains owed, the periodic instalment and its end. FINCLUDIA lends nothing; it adds up and shows the coverage.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| kind | kind | texte | oui | 12 caractères au plus |
| lender | lender | texte | oui | 160 caractères au plus |
| label | label | texte | oui | 160 caractères au plus |
| principal | principal | nombre décimal | oui |  |
| outstanding | outstanding | nombre décimal | oui |  |
| installment | installment | nombre décimal | oui |  |
| frequency | frequency | texte | oui | 10 caractères au plus |
| ratePct | ratePct | nombre décimal | non |  |
| startAt | startAt | date et heure | oui |  |
| endAt | endAt | date et heure | oui |  |
| guarantee | guarantee | texte | non | 300 caractères au plus |
| status | status | texte | oui | par défaut : "active" ; 10 caractères au plus |
| version | version | nombre entier | oui | par défaut : 1 |
| createdById | createdById | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| payments | — | liste de FinBusinessLoanPayment (pas une colonne) | non |  |

Index de recherche : businessId, status.

## FinBusinessLoanPayment

Table : `fin_business_loan_payments`

Commentaire du code : MES-0615 (23/12): each instalment actually paid on a loan — the date, the amount, the part of capital it repaid (which lowers what remains owed) and a note. Removing one restores what remains owed. Nothing is paid by FINCLUDIA: the organisation records what its bank took.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| loanId | loanId | texte | oui |  |
| loan | — | lien vers FinBusinessLoan (pas une colonne) | oui | lien par loanId ; supprimé avec la fiche liée |
| businessId | businessId | texte | oui |  |
| paidAt | paidAt | date et heure | oui |  |
| amount | amount | nombre décimal | oui |  |
| principalPart | principalPart | nombre décimal | non |  |
| note | note | texte | non | 300 caractères au plus |
| createdById | createdById | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : loanId, paidAt ; businessId.

## FinBusinessMilestone

Table : `fin_business_milestones`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| label | label | texte | oui | 200 caractères au plus |
| dueDate | dueDate | date et heure | non |  |
| doneAt | doneAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : businessId.

## FinBusinessModelScenario

Table : `fin_business_model_scenarios`

Commentaire du code : ECR-0058 / ECR-0209: a business model scenario. Amounts in the smallest unit of the organisation's currency. revenues [{ label, unit, price, unitCost, volume }] price and unitCost per unit; volume = units a month costs [{ label, amount }] the fixed costs, a month partners [{ name, critical }] channels [label]

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| name | name | texte | oui | 120 caractères au plus |
| revenues | revenues | données structurées (JSON) | oui |  |
| costs | costs | données structurées (JSON) | oui |  |
| partners | partners | données structurées (JSON) | oui |  |
| channels | channels | données structurées (JSON) | oui |  |
| growth | growth | texte | non | 250 caractères au plus |
| monthlyGrowth | monthlyGrowth | nombre décimal | non |  |
| horizonMonths | horizonMonths | nombre entier | oui | par défaut : 12 |
| launchBudget | launchBudget | nombre entier | non |  |
| persona | persona | texte | non | 250 caractères au plus |
| marketSize | marketSize | texte | non | 250 caractères au plus |
| version | version | nombre entier | oui | par défaut : 1 |
| validatedAt | validatedAt | date et heure | non |  |
| validatedById | validatedById | texte | non |  |
| validatedVersion | validatedVersion | nombre entier | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : businessId.

## FinBusinessMrrEvent

Table : `fin_business_mrr_events`

Commentaire du code : MES-0269 (2026-12-23): a movement of the monthly recurring revenue, written when it happens (new, expansion, contraction, churn, reactivation). `delta` and `mrrAfter` are monthly amounts in the smallest unit.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| contractId | contractId | texte | oui |  |
| contract | — | lien vers FinBusinessRecurringContract (pas une colonne) | oui | lien par contractId ; supprimé avec la fiche liée |
| businessId | businessId | texte | oui |  |
| kind | kind | texte | oui | 12 caractères au plus |
| delta | delta | nombre entier | oui |  |
| mrrAfter | mrrAfter | nombre entier | oui |  |
| occurredAt | occurredAt | date et heure | oui | par défaut : date de création |
| createdById | createdById | texte | non |  |

Index de recherche : businessId, occurredAt ; contractId.

## FinBusinessOperation

Table : `fin_business_operations`

Commentaire du code : P13-05, lot D: an international operation (micro-import, import, export).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| risks | — | liste de FinBusinessRisk (pas une colonne) | non |  |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| kind | kind | texte | oui | 12 caractères au plus |
| reference | reference | texte | oui | 40 caractères au plus |
| label | label | texte | oui | 200 caractères au plus |
| country | country | texte | oui | 2 caractères au plus |
| originCountry | originCountry | texte | non | 2 caractères au plus |
| agreement | agreement | texte | non | 12 caractères au plus |
| tariffCode | tariffCode | texte | non | 16 caractères au plus |
| projectId | projectId | texte | non |  |
| project | — | lien vers FinBusinessProject (pas une colonne) | non | lien par projectId ; vidé si la fiche liée est supprimée |
| counterpartyId | counterpartyId | texte | non |  |
| counterparty | — | lien vers FinBusinessContact (pas une colonne) | non | lien par counterpartyId ; vidé si la fiche liée est supprimée |
| currency | currency | texte | oui | 3 caractères au plus |
| incoterm | incoterm | texte | non | 3 caractères au plus |
| incotermVersion | incotermVersion | texte | non | 4 caractères au plus |
| namedPlace | namedPlace | texte | non | 120 caractères au plus |
| itemId | itemId | texte | non |  |
| item | — | lien vers FinBusinessItem (pas une colonne) | non | lien par itemId ; vidé si la fiche liée est supprimée |
| quantityOrdered | quantityOrdered | nombre décimal | non |  |
| plannedAt | plannedAt | date et heure | non |  |
| status | status | texte | oui | par défaut : "draft" ; 12 caractères au plus |
| note | note | texte | non | 300 caractères au plus |
| version | version | nombre entier | oui | par défaut : 1 |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| costs | — | liste de FinBusinessOperationCost (pas une colonne) | non |  |
| pieces | — | liste de FinBusinessOperationPiece (pas une colonne) | non |  |
| stockMoves | — | liste de FinBusinessStockMove (pas une colonne) | non |  |
| documents | — | liste de FinBusinessDocument (pas une colonne) | non |  |
| insurances | — | liste de FinOperationInsurance (pas une colonne) | non |  |
| disputes | — | liste de FinOperationDispute (pas une colonne) | non |  |
| bankItems | — | liste de FinOperationBankItem (pas une colonne) | non |  |
| guests | — | liste de FinOperationGuest (pas une colonne) | non |  |
| nature | nature | texte | non | 8 caractères au plus |
| circuit | circuit | texte | non | 3 caractères au plus |
| specialRegime | specialRegime | texte | non | 12 caractères au plus |
| resale | resale | oui / non | non |  |
| bankName | bankName | texte | non | 120 caractères au plus |
| bankBranch | bankBranch | texte | non | 120 caractères au plus |
| qualifiedAt | qualifiedAt | date et heure | non |  |
| tradeAxisStates | — | liste de FinTradeAxisState (pas une colonne) | non |  |
| tradeTransitions | — | liste de FinTradeTransition (pas une colonne) | non |  |
| tradeMembers | — | liste de FinTradeMember (pas une colonne) | non |  |
| tradeChecklist | — | liste de FinTradeChecklistItem (pas une colonne) | non |  |
| tradeClocks | — | liste de FinTradeClock (pas une colonne) | non |  |
| signatoryId | signatoryId | texte | non |  |
| domiciliationRef | domiciliationRef | texte | non | 60 caractères au plus |
| domiciliatedAt | domiciliatedAt | date et heure | non |  |
| tradeContracts | — | liste de FinTradeContract (pas une colonne) | non |  |
| tradeScreenings | — | liste de FinTradeScreening (pas une colonne) | non |  |
| tradeTax | — | lien vers FinTradeTax (pas une colonne) | non |  |
| tradeCapacity | — | liste de FinTradeCapacityCheck (pas une colonne) | non |  |
| tradeOrders | — | liste de FinTradeOrder (pas une colonne) | non |  |
| tradeFlows | — | liste de FinTradeFlow (pas une colonne) | non |  |
| tradeMessages | — | liste de FinTradeBankMessage (pas une colonne) | non |  |
| tradeInstruments | — | liste de FinTradeInstrument (pas une colonne) | non |  |
| tradeGuarantees | — | liste de FinTradeGuarantee (pas une colonne) | non |  |
| tradeSecurities | — | liste de FinTradeSecurity (pas une colonne) | non |  |
| clearanceAuditById | clearanceAuditById | texte | non |  |
| clearanceAuditAt | clearanceAuditAt | date et heure | non |  |
| clearanceAuditNote | clearanceAuditNote | texte | non | 300 caractères au plus |
| tradeIncidents | — | liste de FinTradeIncident (pas une colonne) | non |  |
| tradeWithholdings | — | liste de FinTradeWithholding (pas une colonne) | non |  |

Unicité : businessId, reference.

Index de recherche : projectId ; counterpartyId ; itemId.

## FinBusinessOperationCost

Table : `fin_business_operation_costs`

Commentaire du code : P13-05, lot D: a cost of an operation, in its own currency (DEC-015).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| operationId | operationId | texte | oui |  |
| operation | — | lien vers FinBusinessOperation (pas une colonne) | oui | lien par operationId ; supprimé avec la fiche liée |
| kind | kind | texte | oui | 20 caractères au plus |
| label | label | texte | non | 200 caractères au plus |
| amount | amount | nombre décimal | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| rate | rate | nombre décimal | non |  |
| rateDate | rateDate | date et heure | non |  |
| rateSource | rateSource | texte | non | 120 caractères au plus |
| paidAt | paidAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : operationId.

## FinBusinessOperationPiece

Table : `fin_business_operation_pieces`

Commentaire du code : P13-05, lot D: a document of an operation's file (ECR-0356, ECR-0368).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| operationId | operationId | texte | oui |  |
| operation | — | lien vers FinBusinessOperation (pas une colonne) | oui | lien par operationId ; supprimé avec la fiche liée |
| kind | kind | texte | oui | 30 caractères au plus |
| status | status | texte | oui | par défaut : "missing" ; 12 caractères au plus |
| reference | reference | texte | non | 80 caractères au plus |
| note | note | texte | non | 300 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Unicité : operationId, kind.

## FinBusinessOwnerMove

Table : `fin_business_owner_moves`

Commentaire du code : 2026-12-20: the owner's own money put in or taken out, and the opening cash — never receipts nor turnover.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| kind | kind | texte | oui | 16 caractères au plus |
| value | value | nombre décimal | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| movedAt | movedAt | date et heure | oui |  |
| method | method | texte | non | 20 caractères au plus |
| note | note | texte | non | 300 caractères au plus |
| byUserId | byUserId | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| deletedAt | deletedAt | date et heure | non |  |

Index de recherche : businessId, movedAt.

## FinBusinessPassport

Table : `fin_business_passports`

Commentaire du code : P13-05, lot F bis: the financial passport of the organisation (FAC-010, ECR-0107): a dated, numbered snapshot; `completeness` explains its index; provisional without validated books. Never a credit rating.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| number | number | nombre entier | oui |  |
| periodFrom | periodFrom | date et heure | oui |  |
| periodTo | periodTo | date et heure | oui |  |
| items | items | données structurées (JSON) | oui |  |
| content | content | données structurées (JSON) | oui |  |
| completeness | completeness | données structurées (JSON) | oui |  |
| provisional | provisional | oui / non | oui | par défaut : true |
| status | status | texte | oui | par défaut : "draft" ; 10 caractères au plus |
| preparedById | preparedById | texte | non |  |
| publishedById | publishedById | texte | non |  |
| publishedAt | publishedAt | date et heure | non |  |
| revokedAt | revokedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| shares | — | liste de FinBusinessShare (pas une colonne) | non |  |

Unicité : businessId, number.

## FinBusinessPayment

Table : `fin_business_payments`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| documentId | documentId | texte | oui |  |
| document | — | lien vers FinBusinessDocument (pas une colonne) | oui | lien par documentId ; supprimé avec la fiche liée |
| value | value | nombre décimal | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| foreignValue | foreignValue | nombre décimal | non |  |
| rate | rate | nombre décimal | non |  |
| rateDate | rateDate | date et heure | non |  |
| receivedAt | receivedAt | date et heure | oui |  |
| method | method | texte | non | 20 caractères au plus |
| note | note | texte | non | 300 caractères au plus |
| scope | scope | texte | oui | par défaut : "business" ; 20 caractères au plus |
| source | source | texte | oui | 20 caractères au plus |
| sourceRef | sourceRef | texte | non | 200 caractères au plus |
| status | status | texte | oui | 20 caractères au plus |
| consentUses | consentUses | données structurées (JSON) | oui | par défaut : "[]" |
| effectiveAt | effectiveAt | date et heure | oui | par défaut : date de création |
| collectedAt | collectedAt | date et heure | oui | par défaut : date de création |
| version | version | nombre entier | oui | par défaut : 1 |
| archivedAt | archivedAt | date et heure | non |  |
| deletedAt | deletedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| bankLine | — | lien vers FinLedgerBankLine (pas une colonne) | non |  |

Index de recherche : businessId, receivedAt ; documentId.

## FinBusinessPositionSkill

Table : `fin_business_position_skills`

Commentaire du code : R61-3 (MES-0577, MES-0580): what a position requires — a skill, the level (1 to 4, as an employee's skill) and the weight the organisation gives it in the competence index. The position is the employee's own text, matched case-blind.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| position | position | texte | oui | 120 caractères au plus |
| positionKey | positionKey | texte | oui | 120 caractères au plus |
| skill | skill | texte | oui | 120 caractères au plus |
| level | level | nombre entier | oui |  |
| weight | weight | nombre décimal | oui | par défaut : 1 |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Unicité : businessId, positionKey, skill.

## FinBusinessProductionSite

Table : `fin_business_production_sites`

Commentaire du code : ---- Lot P (2026-12-06): the PMI's production (public_cible, ECR-0110 to ECR-0115, ECR-0234/0235/0239) ---- ECR-0110: site > atelier > ligne. A line has its hourly capacity and its calendar; any level its manager and its cost centre.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| parentId | parentId | texte | non |  |
| parent | — | lien vers FinBusinessProductionSite (pas une colonne) | non | lien par parentId ; supprimé avec la fiche liée |
| children | — | liste de FinBusinessProductionSite (pas une colonne) | non |  |
| kind | kind | texte | oui | 10 caractères au plus |
| name | name | texte | oui | 250 caractères au plus |
| capacityPerHour | capacityPerHour | nombre entier | non |  |
| calendar | calendar | texte | non | 20 caractères au plus |
| manager | manager | texte | non | 160 caractères au plus |
| costCenter | costCenter | texte | non | 60 caractères au plus |
| archivedAt | archivedAt | date et heure | non |  |
| version | version | nombre entier | oui | par défaut : 1 |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| workOrders | — | liste de FinBusinessWorkOrder (pas une colonne) | non |  |
| downtimes | — | liste de FinBusinessDowntime (pas une colonne) | non |  |
| capacityPlans | — | liste de FinBusinessCapacityPlan (pas une colonne) | non |  |
| energyReadings | — | liste de FinBusinessEnergyReading (pas une colonne) | non |  |
| capexProjects | — | liste de FinBusinessCapexProject (pas une colonne) | non |  |

Unicité : businessId, parentId, name.

Index de recherche : parentId.

## FinBusinessProject

Table : `fin_business_projects`

Commentaire du code : P13-05, lot E: a project in Algeria followed from abroad (ECR-0374).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| fxScenarios | — | liste de FinBusinessFxScenario (pas une colonne) | non |  |
| projectRisks | — | liste de FinBusinessProjectRisk (pas une colonne) | non |  |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| name | name | texte | oui | 160 caractères au plus |
| nature | nature | texte | oui | 20 caractères au plus |
| location | location | texte | non | 160 caractères au plus |
| managerName | managerName | texte | non | 160 caractères au plus |
| budget | budget | nombre décimal | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| fundsConfirmed | fundsConfirmed | nombre décimal | oui | par défaut : 0 |
| targetAt | targetAt | date et heure | non |  |
| status | status | texte | oui | par défaut : "planned" ; 12 caractères au plus |
| note | note | texte | non | 300 caractères au plus |
| phase | phase | texte | oui | par défaut : "draft" ; 12 caractères au plus |
| phaseBefore | phaseBefore | texte | non | 12 caractères au plus |
| phaseNote | phaseNote | texte | non | 300 caractères au plus |
| phaseAt | phaseAt | date et heure | non |  |
| qualification | qualification | données structurées (JSON) | non |  |
| charter | charter | données structurées (JSON) | non |  |
| baseline | baseline | données structurées (JSON) | non |  |
| baselineAt | baselineAt | date et heure | non |  |
| missions | missions | données structurées (JSON) | non |  |
| tradeFile | tradeFile | données structurées (JSON) | non |  |
| modelFile | modelFile | données structurées (JSON) | non |  |
| originProjectId | originProjectId | texte | non | 36 caractères au plus |
| capacity | capacity | données structurées (JSON) | non |  |
| modelArchive | modelArchive | données structurées (JSON) | non |  |
| budgetPlan | budgetPlan | données structurées (JSON) | non |  |
| alertConfig | alertConfig | données structurées (JSON) | non |  |
| delegation | delegation | données structurées (JSON) | non |  |
| operations | — | liste de FinBusinessOperation (pas une colonne) | non |  |
| kind | kind | texte | non | 24 caractères au plus |
| code | code | texte | non | 40 caractères au plus |
| clientName | clientName | texte | non | 160 caractères au plus |
| expectedRevenue | expectedRevenue | nombre décimal | non |  |
| annualGain | annualGain | nombre décimal | non |  |
| startAt | startAt | date et heure | non |  |
| budgetApprovedAt | budgetApprovedAt | date et heure | non |  |
| budgetApprovedById | budgetApprovedById | texte | non |  |
| dossier | dossier | données structurées (JSON) | non |  |
| remainingToDo | remainingToDo | nombre décimal | non |  |
| initialWorkingCapital | initialWorkingCapital | nombre décimal | non |  |
| costCenterId | costCenterId | texte | non |  |
| costCenter | — | lien vers FinBusinessCostCenter (pas une colonne) | non | lien par costCenterId ; vidé si la fiche liée est supprimée |
| version | version | nombre entier | oui | par défaut : 1 |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| milestones | — | liste de FinBusinessProjectMilestone (pas une colonne) | non |  |
| expenses | — | liste de FinBusinessProjectExpense (pas une colonne) | non |  |
| shares | — | liste de FinBusinessProjectShare (pas une colonne) | non |  |
| purchaseOrders | — | liste de FinBusinessPurchaseOrder (pas une colonne) | non |  |
| ledgerEntries | — | liste de FinLedgerEntry (pas une colonne) | non |  |
| fundings | — | liste de FinBusinessProjectFunding (pas une colonne) | non |  |
| guests | — | liste de FinProjectGuest (pas une colonne) | non |  |
| workPackages | — | liste de FinProjectWorkPackage (pas une colonne) | non |  |
| tasks | — | liste de FinProjectTask (pas une colonne) | non |  |
| pieces | — | liste de FinProjectPiece (pas une colonne) | non |  |
| obligations | — | liste de FinProjectObligation (pas une colonne) | non |  |
| reviews | — | liste de FinProjectReview (pas une colonne) | non |  |
| changes | — | liste de FinProjectChange (pas une colonne) | non |  |
| allocations | — | liste de FinProjectAllocation (pas une colonne) | non |  |
| hseItems | — | liste de FinProjectHseItem (pas une colonne) | non |  |
| firmMandates | — | liste de FinProjectFirmMandate (pas une colonne) | non |  |
| missionInvoices | — | liste de FinProjectMissionInvoice (pas une colonne) | non |  |

Index de recherche : businessId ; costCenterId ; originProjectId.

## FinBusinessProjectExpense

Table : `fin_business_project_expenses`

Commentaire du code : P13-05, lot E: an expense, justified then validated by another person (DEC-018).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| projectId | projectId | texte | oui |  |
| project | — | lien vers FinBusinessProject (pas une colonne) | oui | lien par projectId ; supprimé avec la fiche liée |
| label | label | texte | oui | 200 caractères au plus |
| supplier | supplier | texte | non | 160 caractères au plus |
| amount | amount | nombre décimal | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| rate | rate | nombre décimal | non |  |
| rateDate | rateDate | date et heure | non |  |
| rateSource | rateSource | texte | non | 120 caractères au plus |
| spentAt | spentAt | date et heure | oui |  |
| proofRef | proofRef | texte | non | 160 caractères au plus |
| status | status | texte | oui | par défaut : "to_justify" ; 12 caractères au plus |
| createdById | createdById | texte | oui |  |
| validatedById | validatedById | texte | non |  |
| validatedAt | validatedAt | date et heure | non |  |
| rejectionNote | rejectionNote | texte | non | 300 caractères au plus |
| paidAt | paidAt | date et heure | non |  |
| stage | stage | texte | oui | par défaut : "invoiced" ; 10 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : projectId.

## FinBusinessProjectFunding

Table : `fin_business_project_fundings`

Commentaire du code : test.txt D2 (2026-12-20, SIM-130 / SIM-180 / CMP-062): a source of the project's financing plan — own funds sent from abroad or in dinars, a partner, a bank loan, an Islamic financing, a leasing, a public scheme — with its state (planned, confirmed, received), its expected date and, for a debt, its indicative cost. FINCLUDIA moves no money.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| projectId | projectId | texte | oui |  |
| project | — | lien vers FinBusinessProject (pas une colonne) | oui | lien par projectId ; supprimé avec la fiche liée |
| kind | kind | texte | oui | 14 caractères au plus |
| label | label | texte | oui | 160 caractères au plus |
| amount | amount | nombre décimal | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| rate | rate | nombre décimal | non |  |
| rateDate | rateDate | date et heure | non |  |
| rateSource | rateSource | texte | non | 120 caractères au plus |
| status | status | texte | oui | par défaut : "planned" ; 9 caractères au plus |
| expectedAt | expectedAt | date et heure | non |  |
| annualCostRate | annualCostRate | nombre décimal | non |  |
| durationMonths | durationMonths | nombre entier | non |  |
| note | note | texte | non | 300 caractères au plus |
| createdById | createdById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| followups | — | liste de FinProjectFundingFollowup (pas une colonne) | non |  |
| snapshots | — | liste de FinProjectFundingSnapshot (pas une colonne) | non |  |

Index de recherche : projectId.

## FinBusinessProjectMilestone

Table : `fin_business_project_milestones`

Commentaire du code : P13-05, lot E: a weighted milestone, declared then accepted (ECR-0375).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| projectId | projectId | texte | oui |  |
| project | — | lien vers FinBusinessProject (pas une colonne) | oui | lien par projectId ; supprimé avec la fiche liée |
| label | label | texte | oui | 200 caractères au plus |
| weight | weight | nombre entier | oui |  |
| dueAt | dueAt | date et heure | non |  |
| status | status | texte | oui | par défaut : "planned" ; 12 caractères au plus |
| proofRef | proofRef | texte | non | 160 caractères au plus |
| declaredById | declaredById | texte | non |  |
| decidedById | decidedById | texte | non |  |
| decidedAt | decidedAt | date et heure | non |  |
| hypothesisId | hypothesisId | texte | non |  |
| hypothesis | — | lien vers FinBusinessHypothesis (pas une colonne) | non | lien par hypothesisId ; vidé si la fiche liée est supprimée |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| missionInvoices | — | liste de FinProjectMissionInvoice (pas une colonne) | non |  |

Index de recherche : projectId ; hypothesisId.

## FinBusinessProjectRisk

Table : `fin_business_project_risks`

Commentaire du code : ECR-0182 (2026-12-07) « Risques, incidents et arbitrages projet », common to every public: a risk (or an incident, a risk that happened) of a project or of the activity, rated probability × impact on the scale of the trade register, with its mitigation and its owner; actions assigned; an escalation, then the arbitration that answers it; closed with a reason.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| kind | kind | texte | oui | par défaut : "risk" ; 10 caractères au plus |
| scope | scope | texte | oui | 160 caractères au plus |
| projectId | projectId | texte | non |  |
| project | — | lien vers FinBusinessProject (pas une colonne) | non | lien par projectId ; vidé si la fiche liée est supprimée |
| title | title | texte | oui | 200 caractères au plus |
| description | description | texte | non | 1000 caractères au plus |
| category | category | texte | oui | 20 caractères au plus |
| probability | probability | nombre entier | oui |  |
| impact | impact | nombre entier | oui |  |
| mitigation | mitigation | texte | non | 1000 caractères au plus |
| residualProbability | residualProbability | nombre entier | non |  |
| residualImpact | residualImpact | nombre entier | non |  |
| blocker | blocker | oui / non | oui | par défaut : false |
| evidence | evidence | texte | non | 300 caractères au plus |
| ownerName | ownerName | texte | oui | 160 caractères au plus |
| occurredAt | occurredAt | date et heure | non |  |
| reviewAt | reviewAt | date et heure | non |  |
| status | status | texte | oui | par défaut : "open" ; 10 caractères au plus |
| escalatedAt | escalatedAt | date et heure | non |  |
| escalationNote | escalationNote | texte | non | 500 caractères au plus |
| escalatedById | escalatedById | texte | non |  |
| decision | decision | texte | non | 1000 caractères au plus |
| decidedAt | decidedAt | date et heure | non |  |
| decidedById | decidedById | texte | non |  |
| closedAt | closedAt | date et heure | non |  |
| closeNote | closeNote | texte | non | 500 caractères au plus |
| version | version | nombre entier | oui | par défaut : 1 |
| createdById | createdById | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| actions | — | liste de FinBusinessProjectRiskAction (pas une colonne) | non |  |

Index de recherche : businessId, status ; projectId.

## FinBusinessProjectRiskAction

Table : `fin_business_project_risk_actions`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| riskId | riskId | texte | oui |  |
| risk | — | lien vers FinBusinessProjectRisk (pas une colonne) | oui | lien par riskId ; supprimé avec la fiche liée |
| label | label | texte | oui | 255 caractères au plus |
| ownerName | ownerName | texte | oui | 160 caractères au plus |
| dueAt | dueAt | date et heure | non |  |
| doneAt | doneAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : riskId.

## FinBusinessProjectShare

Table : `fin_business_project_shares`

Commentaire du code : P13-05, lot E: access to one project, for a purpose, until a date (CNV-14).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| projectId | projectId | texte | oui |  |
| project | — | lien vers FinBusinessProject (pas une colonne) | oui | lien par projectId ; supprimé avec la fiche liée |
| memberId | memberId | texte | oui |  |
| member | — | lien vers FinOrganizationMember (pas une colonne) | oui | lien par memberId ; supprimé avec la fiche liée |
| access | access | texte | oui | 12 caractères au plus |
| purpose | purpose | texte | oui | 200 caractères au plus |
| endsAt | endsAt | date et heure | non |  |
| revokedAt | revokedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : projectId ; memberId.

## FinBusinessPurchaseOrder

Table : `fin_business_purchase_orders`

Commentaire du code : ---- Lot Q (2026-12-06): the purchasing chain — ECR-0258 suppliers, ECR-0259 orders, ECR-0260 receptions ---- ECR-0259 « Créer ; approuver ; recevoir ; annuler » — « Engagement = quantité commandée × coût engagé ».

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| contactId | contactId | texte | oui |  |
| contact | — | lien vers FinBusinessContact (pas une colonne) | oui | lien par contactId ; suppression : Restrict |
| number | number | texte | oui | 20 caractères au plus |
| status | status | texte | oui | par défaut : "draft" ; 10 caractères au plus |
| orderedAt | orderedAt | date et heure | oui |  |
| expectedAt | expectedAt | date et heure | non |  |
| paymentTerms | paymentTerms | texte | non | 14 caractères au plus |
| category | category | texte | non | 30 caractères au plus |
| project | project | texte | non | 120 caractères au plus |
| projectId | projectId | texte | non |  |
| linkedProject | — | lien vers FinBusinessProject (pas une colonne) | non | lien par projectId ; vidé si la fiche liée est supprimée |
| costCenter | costCenter | texte | non | 60 caractères au plus |
| note | note | texte | non | 300 caractères au plus |
| createdById | createdById | texte | non |  |
| approvedById | approvedById | texte | non |  |
| approvedAt | approvedAt | date et heure | non |  |
| cancelledAt | cancelledAt | date et heure | non |  |
| cancelReason | cancelReason | texte | non | 300 caractères au plus |
| version | version | nombre entier | oui | par défaut : 1 |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| lines | — | liste de FinBusinessPurchaseOrderLine (pas une colonne) | non |  |
| receptions | — | liste de FinBusinessReception (pas une colonne) | non |  |
| invoices | — | liste de FinBusinessDocument (pas une colonne) | non |  |

Unicité : businessId, number.

Index de recherche : businessId, status ; contactId ; projectId.

## FinBusinessPurchaseOrderLine

Table : `fin_business_purchase_order_lines`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| orderId | orderId | texte | oui |  |
| order | — | lien vers FinBusinessPurchaseOrder (pas une colonne) | oui | lien par orderId ; supprimé avec la fiche liée |
| position | position | nombre entier | oui |  |
| itemId | itemId | texte | non |  |
| item | — | lien vers FinBusinessItem (pas une colonne) | non | lien par itemId ; vidé si la fiche liée est supprimée |
| label | label | texte | oui | 200 caractères au plus |
| quantity | quantity | nombre décimal | oui |  |
| unitPrice | unitPrice | nombre décimal | oui |  |
| amount | amount | nombre décimal | oui |  |
| receptions | — | liste de FinBusinessReceptionLine (pas une colonne) | non |  |

Index de recherche : orderId ; itemId.

## FinBusinessQualityCheck

Table : `fin_business_quality_checks`

Commentaire du code : ECR-0115 / ECR-0239: a quality check of an order — processed, scrapped, reworked, and why.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| workOrderId | workOrderId | texte | oui |  |
| workOrder | — | lien vers FinBusinessWorkOrder (pas une colonne) | oui | lien par workOrderId ; supprimé avec la fiche liée |
| checkedAt | checkedAt | date et heure | oui |  |
| processed | processed | nombre décimal | oui |  |
| scrap | scrap | nombre décimal | oui |  |
| rework | rework | nombre décimal | oui | par défaut : 0 |
| cause | cause | texte | non | 20 caractères au plus |
| note | note | texte | non | 300 caractères au plus |
| createdById | createdById | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : businessId ; workOrderId.

## FinBusinessQualityCost

Table : `fin_business_quality_costs`

Commentaire du code : ECR-0116: what the scrap values do not say — rework hours and their cost, claims, the quality budget.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| month | month | texte | oui | 7 caractères au plus |
| scrapCost | scrapCost | nombre décimal | non |  |
| reworkHours | reworkHours | nombre décimal | non |  |
| hourlyCost | hourlyCost | nombre décimal | non |  |
| claimsCost | claimsCost | nombre décimal | non |  |
| qualityBudget | qualityBudget | nombre décimal | non |  |
| note | note | texte | non | 300 caractères au plus |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Unicité : businessId, month.

## FinBusinessReception

Table : `fin_business_receptions`

Commentaire du code : ECR-0260 « Réceptionner ; refuser ; rattacher pièce » — « Écart quantité = commandé − accepté ».

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| orderId | orderId | texte | oui |  |
| order | — | lien vers FinBusinessPurchaseOrder (pas une colonne) | oui | lien par orderId ; supprimé avec la fiche liée |
| number | number | texte | oui | 20 caractères au plus |
| receivedAt | receivedAt | date et heure | oui |  |
| proof | proof | texte | oui | 120 caractères au plus |
| note | note | texte | non | 300 caractères au plus |
| createdById | createdById | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| lines | — | liste de FinBusinessReceptionLine (pas une colonne) | non |  |

Unicité : businessId, number.

Index de recherche : orderId.

## FinBusinessReceptionLine

Table : `fin_business_reception_lines`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| receptionId | receptionId | texte | oui |  |
| reception | — | lien vers FinBusinessReception (pas une colonne) | oui | lien par receptionId ; supprimé avec la fiche liée |
| orderLineId | orderLineId | texte | oui |  |
| orderLine | — | lien vers FinBusinessPurchaseOrderLine (pas une colonne) | oui | lien par orderLineId ; supprimé avec la fiche liée |
| received | received | nombre décimal | oui |  |
| accepted | accepted | nombre décimal | oui |  |
| lotRef | lotRef | texte | non | 60 caractères au plus |
| defect | defect | texte | non | 300 caractères au plus |
| stockMoveId | stockMoveId | texte | non | unique |
| stockMove | — | lien vers FinBusinessStockMove (pas une colonne) | non | lien par stockMoveId ; vidé si la fiche liée est supprimée |

Index de recherche : receptionId ; orderLineId.

## FinBusinessRecurringContract

Table : `fin_business_recurring_contracts`

Commentaire du code : ECR-0253 (2026-12-07): recurring invoicing. A contract with a client, its period and its price; « générer brouillons » turns each period due into a DRAFT invoice of the ordinary invoicing cycle (issued there).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| contactId | contactId | texte | oui |  |
| contact | — | lien vers FinBusinessContact (pas une colonne) | oui | lien par contactId ; supprimé avec la fiche liée |
| contract | contract | texte | oui | 250 caractères au plus |
| periodicity | periodicity | texte | oui | 12 caractères au plus |
| amountExcl | amountExcl | nombre entier | oui |  |
| taxAmount | taxAmount | nombre entier | oui | par défaut : 0 |
| nextIssueOn | nextIssueOn | date et heure | oui |  |
| endsOn | endsOn | date et heure | non |  |
| status | status | texte | oui | par défaut : "actif" ; 10 caractères au plus |
| version | version | nombre entier | oui | par défaut : 1 |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| runs | — | liste de FinBusinessRecurringRun (pas une colonne) | non |  |
| mrrEvents | — | liste de FinBusinessMrrEvent (pas une colonne) | non |  |

Index de recherche : businessId, status ; contactId.

## FinBusinessRecurringRun

Table : `fin_business_recurring_runs`

Commentaire du code : One period of a contract turned into a draft: the unique key makes « générer » safe to replay.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| contractId | contractId | texte | oui |  |
| contract | — | lien vers FinBusinessRecurringContract (pas une colonne) | oui | lien par contractId ; supprimé avec la fiche liée |
| periodOn | periodOn | date et heure | oui |  |
| documentId | documentId | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Unicité : contractId, periodOn.

## FinBusinessReminder

Table : `fin_business_reminders`

Commentaire du code : P13-05, lot B (FAC-008): a reminder sent for an unpaid invoice. It changes no balance.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| documentId | documentId | texte | oui |  |
| document | — | lien vers FinBusinessDocument (pas une colonne) | oui | lien par documentId ; supprimé avec la fiche liée |
| channel | channel | texte | oui | 12 caractères au plus |
| sentAt | sentAt | date et heure | oui |  |
| note | note | texte | non | 300 caractères au plus |
| nextActionAt | nextActionAt | date et heure | non |  |
| ownerUserId | ownerUserId | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : businessId ; documentId.

## FinBusinessReport

Table : `fin_business_reports`

Commentaire du code : ECR-0149 / ECR-0151 (2026-12-07): a generated report — an immutable snapshot (its parameters and its result), numbered, versioned per report, shared by short links.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| number | number | nombre entier | oui |  |
| title | title | texte | oui | 160 caractères au plus |
| kind | kind | texte | oui | 12 caractères au plus |
| templateId | templateId | texte | non |  |
| template | — | lien vers FinBusinessReportTemplate (pas une colonne) | non | lien par templateId ; vidé si la fiche liée est supprimée |
| version | version | nombre entier | oui |  |
| params | params | données structurées (JSON) | oui |  |
| result | result | données structurées (JSON) | oui |  |
| createdById | createdById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| shares | — | liste de FinBusinessReportShare (pas une colonne) | non |  |

Unicité : businessId, number.

Index de recherche : businessId, kind ; templateId.

## FinBusinessReportShare

Table : `fin_business_report_shares`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| reportId | reportId | texte | oui |  |
| report | — | lien vers FinBusinessReport (pas une colonne) | oui | lien par reportId ; supprimé avec la fiche liée |
| recipient | recipient | texte | oui | 160 caractères au plus |
| tokenHash | tokenHash | texte | oui | unique ; 64 caractères au plus |
| expiresAt | expiresAt | date et heure | oui |  |
| revokedAt | revokedAt | date et heure | non |  |
| createdById | createdById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| accesses | — | liste de FinBusinessReportShareAccess (pas une colonne) | non |  |

Index de recherche : reportId.

## FinBusinessReportShareAccess

Table : `fin_business_report_share_accesses`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| shareId | shareId | texte | oui |  |
| share | — | lien vers FinBusinessReportShare (pas une colonne) | oui | lien par shareId ; supprimé avec la fiche liée |
| kind | kind | texte | oui | 4 caractères au plus |
| accessedAt | accessedAt | date et heure | oui | par défaut : date de création |

Index de recherche : shareId.

## FinBusinessReportTemplate

Table : `fin_business_report_templates`

Commentaire du code : ECR-0150 (2026-12-07): a report model — a source and only pre-approved columns, groupings, filters and aggregations (never a free query).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| name | name | texte | oui | 120 caractères au plus |
| source | source | texte | oui | 10 caractères au plus |
| definition | definition | données structurées (JSON) | oui |  |
| version | version | nombre entier | oui | par défaut : 1 |
| createdById | createdById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| reports | — | liste de FinBusinessReport (pas une colonne) | non |  |

Unicité : businessId, name.

## FinBusinessRetentionRule

Table : `fin_business_retention_rules`

Commentaire du code : R60-10 (SRV-0039): how long an organisation keeps each type of vault document. No duration is given by the platform: a type with no row has no duration (« à définir ») and its documents cannot be purged.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| docType | docType | texte | oui | 14 caractères au plus |
| years | years | nombre entier | oui |  |
| updatedById | updatedById | texte | oui |  |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Unicité : businessId, docType.

## FinBusinessRisk

Table : `fin_business_risks`

Commentaire du code : P13-05, lot D bis: the register of international trade risks (ECR-0370). level = probability × impact (1..5 each, scale version `scaleVersion`).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| operationId | operationId | texte | non |  |
| operation | — | lien vers FinBusinessOperation (pas une colonne) | non | lien par operationId ; vidé si la fiche liée est supprimée |
| category | category | texte | oui | 20 caractères au plus |
| country | country | texte | non | 80 caractères au plus |
| counterparty | counterparty | texte | oui | 255 caractères au plus |
| description | description | texte | non | 500 caractères au plus |
| probability | probability | nombre entier | oui |  |
| impact | impact | nombre entier | oui |  |
| exposure | exposure | nombre décimal | non |  |
| guaranteedAmount | guaranteedAmount | nombre décimal | non |  |
| currency | currency | texte | non | 3 caractères au plus |
| guarantee | guarantee | texte | non | 255 caractères au plus |
| evidenceRef | evidenceRef | texte | non | 255 caractères au plus |
| reviewAt | reviewAt | date et heure | oui |  |
| status | status | texte | oui | par défaut : "open" ; 10 caractères au plus |
| scaleVersion | scaleVersion | nombre entier | oui | par défaut : 1 |
| version | version | nombre entier | oui | par défaut : 1 |
| createdById | createdById | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| actions | — | liste de FinBusinessRiskAction (pas une colonne) | non |  |
| reviews | — | liste de FinBusinessRiskReview (pas une colonne) | non |  |

Index de recherche : businessId, status ; operationId.

## FinBusinessRiskAction

Table : `fin_business_risk_actions`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| riskId | riskId | texte | oui |  |
| risk | — | lien vers FinBusinessRisk (pas une colonne) | oui | lien par riskId ; supprimé avec la fiche liée |
| label | label | texte | oui | 255 caractères au plus |
| ownerName | ownerName | texte | oui | 160 caractères au plus |
| dueAt | dueAt | date et heure | non |  |
| doneAt | doneAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : riskId.

## FinBusinessRiskReview

Table : `fin_business_risk_reviews`

Commentaire du code : Every rating of a risk, kept (the initial one, each reassessment, the closing).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| riskId | riskId | texte | oui |  |
| risk | — | lien vers FinBusinessRisk (pas une colonne) | oui | lien par riskId ; supprimé avec la fiche liée |
| probability | probability | nombre entier | oui |  |
| impact | impact | nombre entier | oui |  |
| level | level | nombre entier | oui |  |
| note | note | texte | non | 300 caractères au plus |
| evidenceRef | evidenceRef | texte | non | 255 caractères au plus |
| reviewedById | reviewedById | texte | non |  |
| reviewedAt | reviewedAt | date et heure | oui | par défaut : date de création |

Index de recherche : riskId.

## FinBusinessRoundScenario

Table : `fin_business_round_scenarios`

Commentaire du code : ---- Startups — capital et investisseurs (2026-12-07, test.txt section 2) ---------------------------------- ECR-0068 / ECR-0218 « Valorisation et dilution »: a round, simulated and kept to compare. « Valorisation après = avant + apport ; part des nouveaux investisseurs = apport / après. » Minor units.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| label | label | texte | oui | 120 caractères au plus |
| preMoney | preMoney | nombre décimal | oui |  |
| amount | amount | nombre décimal | oui |  |
| optionPool | optionPool | nombre décimal | oui | par défaut : 0 |
| dilutionCap | dilutionCap | nombre décimal | non |  |
| note | note | texte | non | 300 caractères au plus |
| version | version | nombre entier | oui | par défaut : 1 |
| createdById | createdById | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : businessId.

## FinBusinessSalesDelivery

Table : `fin_business_sales_deliveries`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| orderId | orderId | texte | oui |  |
| order | — | lien vers FinBusinessSalesOrder (pas une colonne) | oui | lien par orderId ; supprimé avec la fiche liée |
| number | number | texte | oui | 20 caractères au plus |
| deliveredAt | deliveredAt | date et heure | oui |  |
| lines | lines | données structurées (JSON) | oui |  |
| carrier | carrier | texte | non | 120 caractères au plus |
| createdById | createdById | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| moves | — | liste de FinBusinessStockMove (pas une colonne) | non |  |

Unicité : businessId, number.

Index de recherche : orderId.

## FinBusinessSalesOrder

Table : `fin_business_sales_orders`

Commentaire du code : ECR-0262 « Créer ; réserver ; livrer ; facturer ».

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| contactId | contactId | texte | oui |  |
| contact | — | lien vers FinBusinessContact (pas une colonne) | oui | lien par contactId ; suppression : Restrict |
| number | number | texte | oui | 20 caractères au plus |
| status | status | texte | oui | par défaut : "draft" ; 10 caractères au plus |
| orderedAt | orderedAt | date et heure | oui |  |
| wantedAt | wantedAt | date et heure | non |  |
| carrier | carrier | texte | non | 120 caractères au plus |
| project | project | texte | non | 120 caractères au plus |
| note | note | texte | non | 300 caractères au plus |
| confirmedAt | confirmedAt | date et heure | non |  |
| cancelledAt | cancelledAt | date et heure | non |  |
| cancelReason | cancelReason | texte | non | 300 caractères au plus |
| createdById | createdById | texte | non |  |
| version | version | nombre entier | oui | par défaut : 1 |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| lines | — | liste de FinBusinessSalesOrderLine (pas une colonne) | non |  |
| deliveries | — | liste de FinBusinessSalesDelivery (pas une colonne) | non |  |
| invoices | — | liste de FinBusinessDocument (pas une colonne) | non |  |

Unicité : businessId, number.

Index de recherche : businessId, status.

## FinBusinessSalesOrderLine

Table : `fin_business_sales_order_lines`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| orderId | orderId | texte | oui |  |
| order | — | lien vers FinBusinessSalesOrder (pas une colonne) | oui | lien par orderId ; supprimé avec la fiche liée |
| position | position | nombre entier | oui |  |
| itemId | itemId | texte | non |  |
| item | — | lien vers FinBusinessItem (pas une colonne) | non | lien par itemId ; vidé si la fiche liée est supprimée |
| label | label | texte | oui | 200 caractères au plus |
| quantity | quantity | nombre décimal | oui |  |
| unitPrice | unitPrice | nombre décimal | oui |  |
| discountRate | discountRate | nombre décimal | oui | par défaut : 0 |
| amount | amount | nombre décimal | oui |  |
| delivered | delivered | nombre décimal | oui | par défaut : 0 |
| invoiced | invoiced | nombre décimal | oui | par défaut : 0 |

Index de recherche : orderId.

## FinBusinessServiceProfile

Table : `fin_business_service_profiles`

Commentaire du code : R57-1 (ECR-0026 « Rentabilité par prestation », ECR-0197 « Rentabilité horaire », profession libérale): what one unit of a service costs directly and takes in time. A service is an invoice line label; the key is its lowercase trimmed label.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| label | label | texte | oui | 200 caractères au plus |
| labelKey | labelKey | texte | oui | 200 caractères au plus |
| directCost | directCost | nombre entier | non |  |
| minutesPerUnit | minutesPerUnit | nombre décimal | non |  |
| targetHourly | targetHourly | nombre entier | non |  |
| note | note | texte | non | 300 caractères au plus |
| version | version | nombre entier | oui | par défaut : 1 |
| history | history | données structurées (JSON) | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| purchaseLines | — | liste de FinBusinessDocumentLine (pas une colonne) | non |  |

Unicité : businessId, labelKey.

## FinBusinessShare

Table : `fin_business_shares`

Commentaire du code : A passport or a batch shared with a financer's space: with consent, until a date, revocable; every opening is recorded (ECR-0012).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| kind | kind | texte | oui | 10 caractères au plus |
| passportId | passportId | texte | non |  |
| passport | — | lien vers FinBusinessPassport (pas une colonne) | non | lien par passportId ; supprimé avec la fiche liée |
| batchId | batchId | texte | non |  |
| batch | — | lien vers FinBusinessFinancingBatch (pas une colonne) | non | lien par batchId ; supprimé avec la fiche liée |
| spaceId | spaceId | texte | oui |  |
| space | — | lien vers FinPartnerSpace (pas une colonne) | oui | lien par spaceId ; supprimé avec la fiche liée |
| consentAt | consentAt | date et heure | oui |  |
| expiresAt | expiresAt | date et heure | oui |  |
| revokedAt | revokedAt | date et heure | non |  |
| createdById | createdById | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| accesses | — | liste de FinBusinessShareAccess (pas une colonne) | non |  |

Index de recherche : businessId ; spaceId.

## FinBusinessShareAccess

Table : `fin_business_share_accesses`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| shareId | shareId | texte | oui |  |
| share | — | lien vers FinBusinessShare (pas une colonne) | oui | lien par shareId ; supprimé avec la fiche liée |
| userId | userId | texte | non |  |
| accessedAt | accessedAt | date et heure | oui | par défaut : date de création |

Index de recherche : shareId.

## FinBusinessShareholder

Table : `fin_business_shareholders`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| name | name | texte | oui | 250 caractères au plus |
| category | category | texte | oui | 12 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| issues | — | liste de FinBusinessShareIssue (pas une colonne) | non |  |

Index de recherche : businessId.

## FinBusinessShareIssue

Table : `fin_business_share_issues`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| shareholderId | shareholderId | texte | oui |  |
| shareholder | — | lien vers FinBusinessShareholder (pas une colonne) | oui | lien par shareholderId ; supprimé avec la fiche liée |
| shares | shares | nombre entier | oui |  |
| issuedOn | issuedOn | date et heure | oui |  |
| pricePerShare | pricePerShare | nombre entier | non |  |
| note | note | texte | non | 300 caractères au plus |
| authorId | authorId | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : businessId ; shareholderId.

## FinBusinessSkill

Table : `fin_business_skills`

Commentaire du code : A skill and its level, 1 to 4 (ECR-0275).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| employeeId | employeeId | texte | oui |  |
| employee | — | lien vers FinBusinessEmployee (pas une colonne) | oui | lien par employeeId ; supprimé avec la fiche liée |
| skill | skill | texte | oui | 120 caractères au plus |
| level | level | nombre entier | oui |  |
| assessedAt | assessedAt | date et heure | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Unicité : employeeId, skill.

## FinBusinessStamp

Table : `fin_business_stamps`

Commentaire du code : G1 (2026-12-21): the stamp of an organisation. One row per image ever uploaded: a replacement or a removal closes the previous one (validTo) instead of erasing it, because a document already issued keeps the stamp of its date.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| validFrom | validFrom | date et heure | oui | par défaut : date de création |
| validTo | validTo | date et heure | non |  |
| sha256 | sha256 | texte | oui | 64 caractères au plus |
| createdById | createdById | texte | oui |  |
| removedById | removedById | texte | non |  |
| file | — | lien vers Media (pas une colonne) | non |  |

Index de recherche : businessId, validFrom.

## FinBusinessStatusChange

Table : `fin_business_status_changes`

Commentaire du code : AE correctifs T12 (2026-12-20): the status changes of an organisation (same organisation, new status from a date).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| fromPublic | fromPublic | texte | non | 10 caractères au plus |
| toPublic | toPublic | texte | oui | 10 caractères au plus |
| fromStatus | fromStatus | texte | non | 30 caractères au plus |
| toStatus | toStatus | texte | oui | 30 caractères au plus |
| fromRegime | fromRegime | texte | non | 8 caractères au plus |
| toRegime | toRegime | texte | non | 8 caractères au plus |
| fromLegalForm | fromLegalForm | texte | non | 40 caractères au plus |
| toLegalForm | toLegalForm | texte | non | 40 caractères au plus |
| effectiveAt | effectiveAt | date et heure | oui |  |
| reason | reason | texte | oui | 300 caractères au plus |
| byUserId | byUserId | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : businessId, effectiveAt.

## FinBusinessStockMove

Table : `fin_business_stock_moves`

Commentaire du code : P13-05, lot C (CNV-16): an entry is a lot; losses and exits name their lot.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| itemId | itemId | texte | oui |  |
| item | — | lien vers FinBusinessItem (pas une colonne) | oui | lien par itemId ; supprimé avec la fiche liée |
| lotId | lotId | texte | non |  |
| lot | — | lien vers FinBusinessStockMove (pas une colonne) | non | lien par lotId ; suppression : Restrict |
| drawn | — | liste de FinBusinessStockMove (pas une colonne) | non |  |
| kind | kind | texte | oui | 10 caractères au plus |
| lotRef | lotRef | texte | non | 60 caractères au plus |
| quantity | quantity | nombre décimal | oui |  |
| totalCost | totalCost | nombre décimal | non |  |
| movedAt | movedAt | date et heure | oui |  |
| documentId | documentId | texte | non |  |
| document | — | lien vers FinBusinessDocument (pas une colonne) | non | lien par documentId ; vidé si la fiche liée est supprimée |
| note | note | texte | non | 300 caractères au plus |
| operationId | operationId | texte | non |  |
| operation | — | lien vers FinBusinessOperation (pas une colonne) | non | lien par operationId ; vidé si la fiche liée est supprimée |
| workOrderId | workOrderId | texte | non |  |
| workOrder | — | lien vers FinBusinessWorkOrder (pas une colonne) | non | lien par workOrderId ; vidé si la fiche liée est supprimée |
| receptionLine | — | lien vers FinBusinessReceptionLine (pas une colonne) | non |  |
| depotId | depotId | texte | non |  |
| depot | — | lien vers FinBusinessDepot (pas une colonne) | non | lien par depotId ; suppression : Restrict |
| deliveryId | deliveryId | texte | non |  |
| delivery | — | lien vers FinBusinessSalesDelivery (pas une colonne) | non | lien par deliveryId ; vidé si la fiche liée est supprimée |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : businessId ; itemId ; lotId ; documentId ; operationId ; workOrderId.

## FinBusinessStockSnapshot

Table : `fin_business_stock_snapshots`

Commentaire du code : TST-00149: a verified, frozen picture of the stock per depot, with its SHA-256.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| takenAt | takenAt | date et heure | oui | par défaut : date de création |
| figures | figures | données structurées (JSON) | oui |  |
| fingerprint | fingerprint | texte | oui | 64 caractères au plus |
| createdById | createdById | texte | oui |  |

Index de recherche : businessId.

## FinBusinessSupplyOffer

Table : `fin_business_supply_offers`

Commentaire du code : ECR-0086 / ECR-0121 (2026-12-07): a supplier's offer for an item — price, transport and other documented costs per unit (« coût rendu »), lead time, minimum quantity. Compared to plan the replenishment.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| itemId | itemId | texte | oui |  |
| item | — | lien vers FinBusinessItem (pas une colonne) | oui | lien par itemId ; supprimé avec la fiche liée |
| contactId | contactId | texte | oui |  |
| contact | — | lien vers FinBusinessContact (pas une colonne) | oui | lien par contactId ; supprimé avec la fiche liée |
| unitPrice | unitPrice | nombre entier | oui |  |
| transport | transport | nombre entier | oui | par défaut : 0 |
| otherCosts | otherCosts | nombre entier | oui | par défaut : 0 |
| leadDays | leadDays | nombre entier | oui |  |
| minQty | minQty | nombre décimal | non |  |
| validUntil | validUntil | date et heure | non |  |
| note | note | texte | non | 300 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Unicité : itemId, contactId.

Index de recherche : businessId.

## FinBusinessTask

Table : `fin_business_tasks`

Commentaire du code : test.txt « partiel » (2026-12-19): the tasks of an organisation (origin = a checklist action of the référentiel).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| title | title | texte | oui | 200 caractères au plus |
| origin | origin | texte | non | 40 caractères au plus |
| owner | owner | texte | non | 120 caractères au plus |
| dueAt | dueAt | date et heure | non |  |
| status | status | texte | oui | par défaut : "todo" ; 16 caractères au plus |
| note | note | texte | non | 500 caractères au plus |
| doneAt | doneAt | date et heure | non |  |
| createdById | createdById | texte | oui |  |
| version | version | nombre entier | oui | par défaut : 1 |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : businessId, status.

## FinBusinessTimesheet

Table : `fin_business_timesheets`

Commentaire du code : P13-05, lot H: hours worked by day, approved by another person (ECR-0274).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| employeeId | employeeId | texte | oui |  |
| employee | — | lien vers FinBusinessEmployee (pas une colonne) | oui | lien par employeeId ; supprimé avec la fiche liée |
| workedOn | workedOn | date et heure | oui |  |
| hours | hours | nombre décimal | oui |  |
| overtimeHours | overtimeHours | nombre décimal | oui | par défaut : 0 |
| nightHours | nightHours | nombre décimal | oui | par défaut : 0 |
| holidayHours | holidayHours | nombre décimal | oui | par défaut : 0 |
| note | note | texte | non | 300 caractères au plus |
| status | status | texte | oui | par défaut : "submitted" ; 12 caractères au plus |
| createdById | createdById | texte | oui |  |
| decidedById | decidedById | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Unicité : employeeId, workedOn.

## FinBusinessTraining

Table : `fin_business_trainings`

Commentaire du code : The training plan (ECR-0276).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| employeeId | employeeId | texte | non |  |
| employee | — | lien vers FinBusinessEmployee (pas une colonne) | non | lien par employeeId ; vidé si la fiche liée est supprimée |
| title | title | texte | oui | 160 caractères au plus |
| provider | provider | texte | non | 160 caractères au plus |
| plannedAt | plannedAt | date et heure | oui |  |
| cost | cost | nombre décimal | non |  |
| status | status | texte | oui | par défaut : "planned" ; 12 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : businessId.

## FinBusinessTransition

Table : `fin_business_transitions`

Commentaire du code : ECR-0051 (2026-12-07) « Passage à une structure supérieure » (Auto-entrepreneurs, Micro-importation). One profile per organisation: the annual turnover (centimes, NULL = not known, never 0 by default), where it comes from (entered, or the issued invoices of the year), the development project, the headcount and the current status, read from a versioned list (TRANSITION_STATUS_LIST_VERSION).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui | unique |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| annualRevenue | annualRevenue | nombre décimal | non |  |
| revenueSource | revenueSource | texte | oui | par défaut : "saisi" ; 10 caractères au plus |
| revenueYear | revenueYear | nombre entier | oui |  |
| project | project | texte | non | 250 caractères au plus |
| headcount | headcount | nombre entier | non |  |
| currentStatus | currentStatus | texte | oui | 30 caractères au plus |
| statusListVersion | statusListVersion | texte | oui | 20 caractères au plus |
| targetStatus | targetStatus | texte | non | 30 caractères au plus |
| version | version | nombre entier | oui | par défaut : 1 |
| createdById | createdById | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| items | — | liste de FinBusinessTransitionItem (pas une colonne) | non |  |

## FinBusinessTransitionItem

Table : `fin_business_transition_items`

Commentaire du code : A line of the transition sheet of one target structure: a step (démarche) or a document to obtain, with the indicative administrative cost the person enters (centimes; never a cost of the platform's own).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| transitionId | transitionId | texte | oui |  |
| transition | — | lien vers FinBusinessTransition (pas une colonne) | oui | lien par transitionId ; supprimé avec la fiche liée |
| target | target | texte | oui | 30 caractères au plus |
| kind | kind | texte | oui | 10 caractères au plus |
| label | label | texte | oui | 250 caractères au plus |
| status | status | texte | oui | par défaut : "todo" ; 10 caractères au plus |
| custom | custom | oui / non | oui | par défaut : false |
| position | position | nombre entier | oui |  |
| cost | cost | nombre décimal | non |  |
| doneAt | doneAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : transitionId, target.

## FinBusinessVacancy

Table : `fin_business_vacancies`

Commentaire du code : Recruitment (ECR-0277): a position and its candidates.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| title | title | texte | oui | 160 caractères au plus |
| department | department | texte | non | 120 caractères au plus |
| contract | contract | texte | oui | 12 caractères au plus |
| openedAt | openedAt | date et heure | oui |  |
| status | status | texte | oui | par défaut : "open" ; 12 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| candidates | — | liste de FinBusinessCandidate (pas une colonne) | non |  |

Index de recherche : businessId.

## FinBusinessValueProposition

Table : `fin_business_value_propositions`

Commentaire du code : ---- Lot S (2026-12-07): Startups — modèle et capital (public_cible 04, ECR-0057, ECR-0058, ECR-0209, ECR-0069) ---- ECR-0057: the value proposition. Each « Enregistrer » keeps a new version (« Comparer versions »); its proofs are hypotheses of the validation workshop. Nothing is scored: a benefit with no validated proof is shown as an hypothesis.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| version | version | nombre entier | oui |  |
| segment | segment | texte | oui | 250 caractères au plus |
| problem | problem | texte | oui | 250 caractères au plus |
| benefit | benefit | texte | oui | 250 caractères au plus |
| evidence | evidence | données structurées (JSON) | oui |  |
| authorId | authorId | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Unicité : businessId, version.

## FinBusinessVaultDoc

Table : `fin_business_vault_docs`

Commentaire du code : ECR-0006 (2026-12-07): the organisation's document vault — typed, dated, versioned (sha256 of each file), confidential or not, with an end of validity (reminder 30 days before) and an optional third party.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| docType | docType | texte | oui | 14 caractères au plus |
| title | title | texte | oui | 160 caractères au plus |
| docDate | docDate | date et heure | non |  |
| expiresAt | expiresAt | date et heure | non |  |
| confidential | confidential | oui / non | oui | par défaut : false |
| contactId | contactId | texte | non |  |
| contact | — | lien vers FinBusinessContact (pas une colonne) | non | lien par contactId ; vidé si la fiche liée est supprimée |
| note | note | texte | non | 300 caractères au plus |
| status | status | texte | oui | par défaut : "actif" ; 8 caractères au plus |
| revokedAt | revokedAt | date et heure | non |  |
| revokeReason | revokeReason | texte | non | 300 caractères au plus |
| version | version | nombre entier | oui | par défaut : 0 |
| legalHold | legalHold | oui / non | oui | par défaut : false |
| holdReason | holdReason | texte | non | 300 caractères au plus |
| holdAt | holdAt | date et heure | non |  |
| createdById | createdById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| file | — | lien vers Media (pas une colonne) | non |  |
| versions | — | liste de FinBusinessVaultVersion (pas une colonne) | non |  |
| firmPieces | — | liste de FinFirmPiece (pas une colonne) | non |  |
| engagementOf | — | liste de FinFirmMandate (pas une colonne) | non |  |

Index de recherche : businessId, docType ; contactId.

## FinBusinessVaultVersion

Table : `fin_business_vault_versions`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| docId | docId | texte | oui |  |
| doc | — | lien vers FinBusinessVaultDoc (pas une colonne) | oui | lien par docId ; supprimé avec la fiche liée |
| version | version | nombre entier | oui |  |
| originalName | originalName | texte | oui | 255 caractères au plus |
| sizeBytes | sizeBytes | nombre entier | oui |  |
| sha256 | sha256 | texte | oui | 64 caractères au plus |
| uploadedById | uploadedById | texte | oui |  |
| uploadedAt | uploadedAt | date et heure | oui | par défaut : date de création |

Unicité : docId, version.

## FinBusinessWcSnapshot

Table : `fin_business_wc_snapshots`

Commentaire du code : ECR-0084 / ECR-0122 (2026-12-07): the working capital (BFR), as measured on a day — its history, compared. « BFR = stock + créances − dettes fournisseurs » (+ matières / encours / finis for an industry), with the other items added by hand (« les autres postes ajoutables en avancé »). Amounts: minor units.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| takenAt | takenAt | date et heure | oui |  |
| stock | stock | nombre décimal | non |  |
| stockDeclared | stockDeclared | oui / non | oui | par défaut : false |
| rawMaterials | rawMaterials | nombre décimal | non |  |
| workInProgress | workInProgress | nombre décimal | non |  |
| finishedGoods | finishedGoods | nombre décimal | non |  |
| receivables | receivables | nombre décimal | non |  |
| payables | payables | nombre décimal | non |  |
| otherAssets | otherAssets | nombre décimal | oui | par défaut : 0 |
| otherLiabilities | otherLiabilities | nombre décimal | oui | par défaut : 0 |
| total | total | nombre décimal | non |  |
| cash | cash | nombre décimal | non |  |
| sales30 | sales30 | nombre décimal | oui | par défaut : 0 |
| note | note | texte | non | 300 caractères au plus |
| createdById | createdById | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : businessId, takenAt.

## FinBusinessWebhook

Table : `fin_business_webhooks`

Commentaire du code : SRV-0166 (24/12): the signed notifications an organisation asks for, fed by the event queue; one delivery per event and address (anti-duplicate), sent in order, tried again with a growing delay, given up after 8 tries and replayable by hand.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| url | url | texte | oui | 500 caractères au plus |
| secret | secret | texte | oui | 255 caractères au plus |
| actions | actions | données structurées (JSON) | non |  |
| active | active | oui / non | oui | par défaut : true |
| createdById | createdById | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| revokedAt | revokedAt | date et heure | non |  |
| deliveries | — | liste de FinBusinessWebhookDelivery (pas une colonne) | non |  |

Index de recherche : businessId.

## FinBusinessWebhookDelivery

Table : `fin_business_webhook_deliveries`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| webhookId | webhookId | texte | oui |  |
| webhook | — | lien vers FinBusinessWebhook (pas une colonne) | oui | lien par webhookId ; supprimé avec la fiche liée |
| eventSeq | eventSeq | nombre entier | oui |  |
| eventId | eventId | texte | oui | 36 caractères au plus |
| status | status | texte | oui | par défaut : "pending" ; 10 caractères au plus |
| attempts | attempts | nombre entier | oui | par défaut : 0 |
| httpStatus | httpStatus | nombre entier | non |  |
| error | error | texte | non | 300 caractères au plus |
| nextAttemptAt | nextAttemptAt | date et heure | oui | par défaut : date de création |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| deliveredAt | deliveredAt | date et heure | non |  |

Unicité : webhookId, eventId.

Index de recherche : status, nextAttemptAt ; webhookId, eventSeq.

## FinBusinessWorkOrder

Table : `fin_business_work_orders`

Commentaire du code : ECR-0112 / ECR-0234: planned → running → done (closed with its proof), or cancelled.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| number | number | texte | oui | 30 caractères au plus |
| productId | productId | texte | oui |  |
| product | — | lien vers FinBusinessItem (pas une colonne) | oui | lien par productId ; supprimé avec la fiche liée |
| bomId | bomId | texte | non |  |
| bom | — | lien vers FinBusinessBom (pas une colonne) | non | lien par bomId ; vidé si la fiche liée est supprimée |
| workshopId | workshopId | texte | oui |  |
| workshop | — | lien vers FinBusinessProductionSite (pas une colonne) | oui | lien par workshopId ; supprimé avec la fiche liée |
| targetQuantity | targetQuantity | nombre décimal | oui |  |
| startAt | startAt | date et heure | oui |  |
| dueAt | dueAt | date et heure | oui |  |
| status | status | texte | oui | par défaut : "planned" ; 10 caractères au plus |
| plannedMachineHours | plannedMachineHours | nombre décimal | non |  |
| actualMachineHours | actualMachineHours | nombre décimal | non |  |
| goodQuantity | goodQuantity | nombre décimal | non |  |
| scrapQuantity | scrapQuantity | nombre décimal | non |  |
| proof | proof | texte | non | 300 caractères au plus |
| launchedAt | launchedAt | date et heure | non |  |
| closedAt | closedAt | date et heure | non |  |
| cancelledAt | cancelledAt | date et heure | non |  |
| version | version | nombre entier | oui | par défaut : 1 |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| moves | — | liste de FinBusinessStockMove (pas une colonne) | non |  |
| qualityChecks | — | liste de FinBusinessQualityCheck (pas une colonne) | non |  |

Unicité : businessId, number.

Index de recherche : businessId, status ; productId ; workshopId ; bomId.

## FinCaseRecord

Table : `fin_case_records`

Commentaire du code : One person's answer to an integrative case, graded on its grid after reading the correction: each criterion met (1), partly (0.5) or not (0).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| caseId | caseId | texte | oui |  |
| academyCase | — | lien vers FinAcademyCase (pas une colonne) | oui | lien par caseId ; supprimé avec la fiche liée |
| answer | answer | texte | oui | texte long |
| ratings | ratings | données structurées (JSON) | non |  |
| criticalError | criticalError | oui / non | oui | par défaut : false |
| score | score | nombre entier | non |  |
| validatedAt | validatedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Unicité : userId, caseId.

Index de recherche : caseId.

## FinCategory

Table : `fin_categories`

Commentaire du code : ---- FINCLUDIA common financial data model (P6-02) --------------------------- THE METADATA SOCLE. The client's onglet "04_Donnees_Objets" lists the metadata every important financial datum must carry; it is written once here and repeated identically by every financial table of Phase 6, so a reader finds the same columns with the same meaning everywhere: scope String @default("personal") @db.VarChar(20) // perimetre source String @db.VarChar(20) // how it got in sourceRef String? @db.VarChar(200) // reference_source status String @db.VarChar(20) // reel/declare/fictif... confidence String? @db.VarChar(10) // "lorsque pertinent" consentUses Json @default("[]") // usages autorises effectiveAt DateTime // date_effet collectedAt DateTime @default(now()) // date_collecte version Int @default(1) archivedAt DateTime? // hidden, still there deletedAt DateTime? // logical delete plus `value` (an INTEGER amount, smallest unit) and `currency` (ISO 4217) on every table that carries an amount. The allowed values of each vocabulary are in constants/finData.js, validated by zod AND by a SQL CHECK. A row that feeds a history is never erased: `deletedAt` is set and a `FinChange` row says what happened. Physical deletion is reserved for a row nothing has used yet, and for the account-wide erasure the privacy text promises (P6-01 point 9, ON DELETE CASCADE below). A category of the client's reference (onglet "03_Categories"), or one a user made. Three shapes, and nothing else (the consistency control enforces it): - standard: userId null, `key` set, `baseKey` null -- global, read-only - own: userId set, `key` null, `baseKey` null -- the user's own label - override: userId set, `key` null, `baseKey` set -- this user renames or hides (archivedAt) the standard row of that key, for themselves only; the standard row itself is never touched. A category names a line, it is not a line: it carries the socle except `value`, `currency` and `confidence`, which would be null on every row.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | non |  |
| user | — | lien vers User (pas une colonne) | non | lien par userId ; supprimé avec la fiche liée |
| family | family | texte | oui | 20 caractères au plus |
| key | key | texte | non | unique ; 80 caractères au plus |
| baseKey | baseKey | texte | non | 80 caractères au plus |
| label | label | texte | oui | 80 caractères au plus |
| group | group | texte | non | 60 caractères au plus |
| icon | icon | texte | non | 16 caractères au plus |
| color | color | texte | non | 9 caractères au plus |
| essential | essential | oui / non | non |  |
| recurrence | recurrence | texte | non | 40 caractères au plus |
| suggestedFor | suggestedFor | données structurées (JSON) | oui | par défaut : "[]" |
| scope | scope | texte | oui | par défaut : "personal" ; 20 caractères au plus |
| source | source | texte | oui | 20 caractères au plus |
| sourceRef | sourceRef | texte | non | 200 caractères au plus |
| status | status | texte | oui | 20 caractères au plus |
| consentUses | consentUses | données structurées (JSON) | oui | par défaut : "[]" |
| effectiveAt | effectiveAt | date et heure | oui | par défaut : date de création |
| collectedAt | collectedAt | date et heure | oui | par défaut : date de création |
| version | version | nombre entier | oui | par défaut : 1 |
| archivedAt | archivedAt | date et heure | non |  |
| deletedAt | deletedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| finIncomes | — | liste de FinIncome (pas une colonne) | non |  |
| finTransactions | — | liste de FinTransaction (pas une colonne) | non |  |
| finEnvelopes | — | liste de FinEnvelope (pas une colonne) | non |  |
| finRecurrences | — | liste de FinRecurrence (pas une colonne) | non |  |
| finProvisions | — | liste de FinProvision (pas une colonne) | non |  |
| finAssets | — | liste de FinAsset (pas une colonne) | non |  |
| finSharedExpenses | — | liste de FinSharedExpense (pas une colonne) | non |  |
| finTagsAuto | — | liste de FinTag (pas une colonne) | non |  |

Unicité : userId, baseKey.

Index de recherche : userId, family.

## FinChange

Table : `fin_changes`

Commentaire du code : The correction trail. One row per thing that happened to a financial datum, in the account that owns it: what object, which field, the value before and the value after. `reason` is the sentence the person typed if the interface asked for one — never required, never invented. Only the owner ever writes financial data (self-service; an administrator has no screen that edits someone's money), so the actor is always the account in `userId` and there is no second identity to keep here.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| entity | entity | texte | oui | 40 caractères au plus |
| entityId | entityId | texte | oui |  |
| action | action | texte | oui | 20 caractères au plus |
| field | field | texte | non | 40 caractères au plus |
| before | before | données structurées (JSON) | non |  |
| after | after | données structurées (JSON) | non |  |
| reason | reason | texte | non | 200 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : entity, entityId, createdAt ; userId, createdAt.

## FinChild

Table : `fin_children`

Commentaire du code : A household's child (P6-15, famille): MINIMAL data on purpose — a first name and a birth year, never a full birth date, never a national id or anything that identifies the child outside this one household's planning.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| spaceId | spaceId | texte | oui |  |
| space | — | lien vers FinSpace (pas une colonne) | oui | lien par spaceId ; supprimé avec la fiche liée |
| firstName | firstName | texte | oui | 60 caractères au plus |
| birthYear | birthYear | nombre entier | oui |  |
| note | note | texte | non | 300 caractères au plus |
| archivedAt | archivedAt | date et heure | non |  |
| deletedAt | deletedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : spaceId, deletedAt.

## FinClosingEvent

Table : `fin_closing_events`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| fileId | fileId | texte | oui |  |
| file | — | lien vers FinClosingFile (pas une colonne) | oui | lien par fileId ; supprimé avec la fiche liée |
| actorId | actorId | texte | oui |  |
| actorKind | actorKind | texte | oui | 10 caractères au plus |
| action | action | texte | oui | 30 caractères au plus |
| fromStatus | fromStatus | texte | non | 14 caractères au plus |
| toStatus | toStatus | texte | non | 14 caractères au plus |
| fingerprint | fingerprint | texte | non | 64 caractères au plus |
| comment | comment | texte | non | 500 caractères au plus |
| proof | proof | texte | non | 300 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : fileId.

## FinClosingFile

Table : `fin_closing_files`

Commentaire du code : complement 3, 03 « Circuit de validation des dossiers comptables »: the closing file of a year — pre-control, review by cycles, visa 1, visa 2 (another person, the same version), the holder's authorisation, the filing with its acknowledgement or rejection, the payments, the archiving. A visa names the fingerprint of the books it covered: a later change of the validated entries voids it.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| year | year | nombre entier | oui |  |
| status | status | texte | oui | par défaut : "saisie" ; 14 caractères au plus |
| cycles | cycles | données structurées (JSON) | oui |  |
| controls | controls | données structurées (JSON) | non |  |
| controlledAt | controlledAt | date et heure | non |  |
| visa1ById | visa1ById | texte | non |  |
| visa1At | visa1At | date et heure | non |  |
| visa1Fingerprint | visa1Fingerprint | texte | non | 64 caractères au plus |
| visa1Comment | visa1Comment | texte | non | 500 caractères au plus |
| visa2ById | visa2ById | texte | non |  |
| visa2At | visa2At | date et heure | non |  |
| visa2Fingerprint | visa2Fingerprint | texte | non | 64 caractères au plus |
| visa2Comment | visa2Comment | texte | non | 500 caractères au plus |
| approvedById | approvedById | texte | non |  |
| approvedAt | approvedAt | date et heure | non |  |
| approvedFingerprint | approvedFingerprint | texte | non | 64 caractères au plus |
| declaration | declaration | texte | non | 12 caractères au plus |
| filedAt | filedAt | date et heure | non |  |
| filingRef | filingRef | texte | non | 80 caractères au plus |
| filingProof | filingProof | texte | non | 300 caractères au plus |
| rejectReason | rejectReason | texte | non | 500 caractères au plus |
| dueAmount | dueAmount | nombre décimal | non |  |
| paidAmount | paidAmount | nombre décimal | oui | par défaut : 0 |
| payments | payments | données structurées (JSON) | oui |  |
| archivedAt | archivedAt | date et heure | non |  |
| version | version | nombre entier | oui | par défaut : 1 |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| events | — | liste de FinClosingEvent (pas une colonne) | non |  |
| proofs | — | liste de FinClosingProof (pas une colonne) | non |  |

Unicité : businessId, year.

## FinClosingProof

Table : `fin_closing_proofs`

Commentaire du code : C12 (2026-12-21): the proofs of a closing are FILES (doc 03 §06): the acknowledgement of receipt of the return (DGI, CNAS) and the proof of payment. Each one is a document of the organisation's vault (content sniffed, fingerprinted) and stays attached to the closing file of its year. The filing text alone is no longer the only proof.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| fileId | fileId | texte | oui |  |
| file | — | lien vers FinClosingFile (pas une colonne) | oui | lien par fileId ; supprimé avec la fiche liée |
| kind | kind | texte | oui | 8 caractères au plus |
| label | label | texte | oui | 160 caractères au plus |
| vaultDocId | vaultDocId | texte | oui |  |
| sha256 | sha256 | texte | oui | 64 caractères au plus |
| side | side | texte | oui | 4 caractères au plus |
| createdById | createdById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : fileId.

## FinCohortEmployerAccess

Table : `fin_cohort_employer_access`

Commentaire du code : SRV-0142 (2026-12-24): a cohort an institution opens to an employer, which then reads its aggregates only.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| cohortId | cohortId | texte | oui |  |
| cohort | — | lien vers FinPartnerCohort (pas une colonne) | oui | lien par cohortId ; supprimé avec la fiche liée |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| grantedById | grantedById | texte | oui |  |
| grantedAt | grantedAt | date et heure | oui | par défaut : date de création |
| revokedAt | revokedAt | date et heure | non |  |

Unicité : cohortId, businessId.

Index de recherche : businessId.

## FinConsent

Table : `fin_consents`

Commentaire du code : A consent the person explicitly accepted, with the exact version of the text at the time (P6-01 point 9): re-accepting after a text changes adds a new row, it never overwrites the old one — the account's consent history stays intact exactly like the profile transitions above.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| textKey | textKey | texte | oui | 40 caractères au plus |
| version | version | texte | oui | 20 caractères au plus |
| acceptedAt | acceptedAt | date et heure | oui | par défaut : date de création |

Index de recherche : userId, textKey.

## FinContactBankAccount

Table : `fin_contact_bank_accounts`

Commentaire du code : plan.txt lot L1 (2026-12-24): the bank details of a counterparty, never updated — a change is a new row and the former one is « replaced »; a new row is checked by ANOTHER person, through an independent channel, with its proof (SOC-F003).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| contactId | contactId | texte | oui |  |
| contact | — | lien vers FinBusinessContact (pas une colonne) | oui | lien par contactId ; supprimé avec la fiche liée |
| accountNumber | accountNumber | texte | oui | 40 caractères au plus |
| swift | swift | texte | non | 11 caractères au plus |
| bankName | bankName | texte | oui | 120 caractères au plus |
| country | country | texte | non | 2 caractères au plus |
| currency | currency | texte | non | 3 caractères au plus |
| status | status | texte | oui | par défaut : "pending" ; 10 caractères au plus |
| method | method | texte | non | 10 caractères au plus |
| proofDocId | proofDocId | texte | non |  |
| verifiedById | verifiedById | texte | non |  |
| verifiedAt | verifiedAt | date et heure | non |  |
| replacedAt | replacedAt | date et heure | non |  |
| createdById | createdById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : contactId, status ; businessId.

## FinDebt

Table : `fin_debts`

Commentaire du code : ---- Debts (P6-10), screens C13-C14 ------------------------------------------ A declared debt: what is left to pay, the instalment, and — when the client knows it — a rate or a known total cost (an informal loan may have neither).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| label | label | texte | oui | 80 caractères au plus |
| lender | lender | texte | non | 120 caractères au plus |
| purpose | purpose | texte | non | 200 caractères au plus |
| assetFinanced | assetFinanced | texte | non | 120 caractères au plus |
| outstandingPrincipal | outstandingPrincipal | nombre décimal | oui |  |
| monthlyInstalment | monthlyInstalment | nombre décimal | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| rate | rate | nombre décimal | non |  |
| knownTotalCost | knownTotalCost | nombre décimal | non |  |
| dueDate | dueDate | date et heure | non |  |
| direction | direction | texte | oui | par défaut : "owed" ; 5 caractères au plus |
| debtType | debtType | texte | non | 4 caractères au plus |
| budgetEnvelopeId | budgetEnvelopeId | texte | non | 191 caractères au plus |
| accountId | accountId | texte | non |  |
| account | — | lien vers FinAccount (pas une colonne) | non | lien par accountId ; vidé si la fiche liée est supprimée |
| note | note | texte | non | 300 caractères au plus |
| scope | scope | texte | oui | par défaut : "personal" ; 20 caractères au plus |
| source | source | texte | oui | 20 caractères au plus |
| sourceRef | sourceRef | texte | non | 200 caractères au plus |
| status | status | texte | oui | 20 caractères au plus |
| confidence | confidence | texte | non | 10 caractères au plus |
| consentUses | consentUses | données structurées (JSON) | oui | par défaut : "[]" |
| effectiveAt | effectiveAt | date et heure | oui | par défaut : date de création |
| collectedAt | collectedAt | date et heure | oui | par défaut : date de création |
| version | version | nombre entier | oui | par défaut : 1 |
| archivedAt | archivedAt | date et heure | non |  |
| deletedAt | deletedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| payments | — | liste de FinDebtPayment (pas une colonne) | non |  |

Index de recherche : userId, deletedAt.

## FinDebtPayment

Table : `fin_debt_payments`

Commentaire du code : One payment against one debt, so the outstanding principal is a FACT (declared, then paid down) rather than something recomputed from a standalone instalment figure that may have changed since.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| debtId | debtId | texte | oui |  |
| debt | — | lien vers FinDebt (pas une colonne) | oui | lien par debtId ; supprimé avec la fiche liée |
| amount | amount | nombre décimal | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| paidAt | paidAt | date et heure | oui |  |
| note | note | texte | non | 300 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| deletedAt | deletedAt | date et heure | non |  |

Index de recherche : debtId ; userId, deletedAt.

## FinEbeAdjustment

Table : `fin_ebe_adjustments`

Commentaire du code : TST/IND-0389: a restatement of the operating surplus (EBE) of a year, declared with its reason and its evidence, approved by another person than its author; only approved ones go into the « EBITDA reconstitué ».

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| year | year | nombre entier | oui |  |
| label | label | texte | oui | 160 caractères au plus |
| amount | amount | nombre décimal | oui |  |
| justification | justification | texte | oui | 400 caractères au plus |
| proofRef | proofRef | texte | non | 160 caractères au plus |
| status | status | texte | oui | par défaut : "proposed" ; 10 caractères au plus |
| createdById | createdById | texte | oui |  |
| decidedById | decidedById | texte | non |  |
| decidedAt | decidedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : businessId, year.

## FinEnvelope

Table : `fin_envelopes`

Commentaire du code : What one period plans for one category. `value` is the planned amount; `cap` is the client's optional « plafond », a ceiling the person sets for themselves — passing it is SIGNALLED, never refused, because the money has already been spent and refusing it would only make the figure wrong. `categoryId` is nullable like everywhere else in Phase 6 (SetNull), but an envelope without a category makes no sense, so the service never creates one: the column is nullable only so erasing an account cannot be blocked.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| budgetId | budgetId | texte | oui |  |
| budget | — | lien vers FinBudget (pas une colonne) | oui | lien par budgetId ; supprimé avec la fiche liée |
| categoryId | categoryId | texte | non |  |
| category | — | lien vers FinCategory (pas une colonne) | non | lien par categoryId ; vidé si la fiche liée est supprimée |
| categoryGroup | categoryGroup | texte | non | 60 caractères au plus |
| accountId | accountId | texte | non |  |
| account | — | lien vers FinAccount (pas une colonne) | non | lien par accountId ; vidé si la fiche liée est supprimée |
| kind | kind | texte | oui | 10 caractères au plus |
| value | value | nombre décimal | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| cap | cap | nombre décimal | non |  |
| recurring | recurring | oui / non | oui | par défaut : true |
| note | note | texte | non | 300 caractères au plus |
| scope | scope | texte | oui | par défaut : "personal" ; 20 caractères au plus |
| source | source | texte | oui | 20 caractères au plus |
| sourceRef | sourceRef | texte | non | 200 caractères au plus |
| status | status | texte | oui | 20 caractères au plus |
| confidence | confidence | texte | non | 10 caractères au plus |
| consentUses | consentUses | données structurées (JSON) | oui | par défaut : "[]" |
| effectiveAt | effectiveAt | date et heure | oui | par défaut : date de création |
| collectedAt | collectedAt | date et heure | oui | par défaut : date de création |
| version | version | nombre entier | oui | par défaut : 1 |
| archivedAt | archivedAt | date et heure | non |  |
| deletedAt | deletedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : budgetId ; userId, deletedAt ; accountId ; categoryId.

## FinExchangeRate

Table : `fin_exchange_rates`

Commentaire du code : P10-05 — the official exchange rates (Banque d'Algérie), one per currency and reference date: how many dinars for ONE unit. Entered by an administrator (no authorised automatic source); the counter-value of a foreign-currency account uses the latest rate on or before the day, and says its date.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| currency | currency | texte | oui | 3 caractères au plus |
| rate | rate | nombre décimal | oui |  |
| referenceDate | referenceDate | date et heure | oui |  |
| source | source | texte | oui | 200 caractères au plus |
| licence | licence | texte | non | 160 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Unicité : currency, referenceDate.

## FinExportJob

Table : `fin_export_jobs`

Commentaire du code : SRV-0020 / SRV-0155 / ECR-0016 (2026-12-24): an export taken in the background — asked, built by the server, kept encrypted, announced « prêt », downloaded by the person or through a signed link that expires.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| kind | kind | texte | oui | 20 caractères au plus |
| format | format | texte | oui | par défaut : "csv" ; 8 caractères au plus |
| params | params | données structurées (JSON) | oui |  |
| status | status | texte | oui | par défaut : "pending" ; 10 caractères au plus |
| failure | failure | texte | non | 60 caractères au plus |
| requestedById | requestedById | texte | oui |  |
| storageKey | storageKey | texte | non | 60 caractères au plus |
| fileName | fileName | texte | non | 120 caractères au plus |
| bytes | bytes | nombre entier | non |  |
| rowCount | rowCount | nombre entier | non |  |
| fingerprint | fingerprint | texte | non | 64 caractères au plus |
| readyAt | readyAt | date et heure | non |  |
| expiresAt | expiresAt | date et heure | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : businessId, createdAt.

## FinExportSchedule

Table : `fin_export_schedules`

Commentaire du code : ECR-0016 « Planifier » (24/12): an export taken again at each due date, at the first visit after it (the host sleeps).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| kind | kind | texte | oui | 20 caractères au plus |
| format | format | texte | oui | par défaut : "csv" ; 8 caractères au plus |
| params | params | données structurées (JSON) | oui |  |
| frequency | frequency | texte | oui | 14 caractères au plus |
| requestedById | requestedById | texte | oui |  |
| nextRunAt | nextRunAt | date et heure | oui |  |
| lastRunAt | lastRunAt | date et heure | non |  |
| active | active | oui / non | oui | par défaut : true |
| stopReason | stopReason | texte | non | 20 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : businessId, active, nextRunAt.

## FinFeatureFlag

Table : `fin_feature_flags`

Commentaire du code : SRV-0165 (24/12): a module switched off (or on again) for one public or for all (« * »), versioned, each change kept with who, when and why — the platform's feature flags, read by resolveOrganization.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| module | module | texte | oui | 40 caractères au plus |
| publicKey | publicKey | texte | oui | par défaut : "*" ; 10 caractères au plus |
| enabled | enabled | oui / non | oui | par défaut : true |
| version | version | nombre entier | oui | par défaut : 1 |
| note | note | texte | non | 300 caractères au plus |
| updatedById | updatedById | texte | non |  |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| changes | — | liste de FinFeatureFlagChange (pas une colonne) | non |  |

Unicité : module, publicKey.

## FinFeatureFlagChange

Table : `fin_feature_flag_changes`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| flagId | flagId | texte | oui |  |
| flag | — | lien vers FinFeatureFlag (pas une colonne) | oui | lien par flagId ; supprimé avec la fiche liée |
| version | version | nombre entier | oui |  |
| enabled | enabled | oui / non | oui |  |
| note | note | texte | non | 300 caractères au plus |
| changedById | changedById | texte | non |  |
| changedAt | changedAt | date et heure | oui | par défaut : date de création |

Index de recherche : flagId, version.

## FinFirmAnomaly

Table : `fin_firm_anomalies`

Commentaire du code : A gap found by a control or noted by the firm (ECR-0131).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| mandateId | mandateId | texte | oui |  |
| mandate | — | lien vers FinFirmMandate (pas une colonne) | oui | lien par mandateId ; supprimé avec la fiche liée |
| source | source | texte | oui | 10 caractères au plus |
| code | code | texte | oui | 40 caractères au plus |
| fingerprint | fingerprint | texte | oui | 160 caractères au plus |
| label | label | texte | oui | 240 caractères au plus |
| amount | amount | nombre décimal | non |  |
| period | period | texte | non | 7 caractères au plus |
| status | status | texte | oui | par défaut : "open" ; 10 caractères au plus |
| assignedMemberId | assignedMemberId | texte | non |  |
| closedNote | closedNote | texte | non | texte long |
| closedById | closedById | texte | non |  |
| closedAt | closedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Unicité : mandateId, fingerprint.

## FinFirmApiToken

Table : `fin_firm_api_tokens`

Commentaire du code : complement 3, espace cabinet partie 06 « API, jetons à portée limitée »: a token acts with the rights of the member who made it (the same mandates, the same scopes), never more. Only its sha256 is kept.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| spaceId | spaceId | texte | oui |  |
| space | — | lien vers FinPartnerSpace (pas une colonne) | oui | lien par spaceId ; supprimé avec la fiche liée |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| name | name | texte | oui | 80 caractères au plus |
| prefix | prefix | texte | oui | 12 caractères au plus |
| tokenHash | tokenHash | texte | oui | unique ; 64 caractères au plus |
| scopes | scopes | données structurées (JSON) | oui |  |
| expiresAt | expiresAt | date et heure | non |  |
| revokedAt | revokedAt | date et heure | non |  |
| lastUsedAt | lastUsedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : spaceId.

## FinFirmEvent

Table : `fin_firm_events`

Commentaire du code : The firm's audit trail (PRT-030 « journal de révision »): never updated.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| spaceId | spaceId | texte | oui |  |
| businessId | businessId | texte | oui |  |
| actorId | actorId | texte | oui |  |
| action | action | texte | oui | 40 caractères au plus |
| objectId | objectId | texte | non |  |
| details | details | données structurées (JSON) | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : spaceId, createdAt ; businessId.

## FinFirmHandover

Table : `fin_firm_handovers`

Commentaire du code : C11 (2026-12-21): the end of an engagement. The firm hands the whole dossier back to the client (what it holds: pieces, anomalies, validated reviews, messages, closings, missions — never its internal times and fees), the mandate is revoked at the same moment, and this record is the proof of the hand-over (« procès-verbal de remise »): who, when and the fingerprint of what was handed. The firm keeps the record and the journal, nothing else.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| mandateId | mandateId | texte | oui | unique |
| mandate | — | lien vers FinFirmMandate (pas une colonne) | oui | lien par mandateId ; supprimé avec la fiche liée |
| spaceId | spaceId | texte | oui |  |
| businessId | businessId | texte | oui |  |
| createdById | createdById | texte | oui |  |
| note | note | texte | non | 300 caractères au plus |
| sha256 | sha256 | texte | oui | 64 caractères au plus |
| counts | counts | données structurées (JSON) | oui |  |
| content | content | données structurées (JSON) | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : businessId ; spaceId.

## FinFirmInvitation

Table : `fin_firm_invitations`

Commentaire du code : 2026-12-20 (complement 3, 02 §02 « Le dirigeant invite le cabinet ou accepte une invitation ; aucune lecture avant consentement »): the firm invites a client by its e-mail. Nothing is readable until the client accepts and gives the mandate itself (scopes, dates, consent).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| spaceId | spaceId | texte | oui |  |
| space | — | lien vers FinPartnerSpace (pas une colonne) | oui | lien par spaceId ; supprimé avec la fiche liée |
| email | email | texte | oui | 254 caractères au plus |
| entityName | entityName | texte | oui | 160 caractères au plus |
| contactName | contactName | texte | non | 120 caractères au plus |
| mission | mission | texte | oui | 240 caractères au plus |
| status | status | texte | oui | par défaut : "pending" ; 9 caractères au plus |
| createdById | createdById | texte | oui |  |
| businessId | businessId | texte | non |  |
| business | — | lien vers FinBusiness (pas une colonne) | non | lien par businessId ; vidé si la fiche liée est supprimée |
| mandateId | mandateId | texte | non | unique |
| mandate | — | lien vers FinFirmMandate (pas une colonne) | non | lien par mandateId ; vidé si la fiche liée est supprimée |
| decidedById | decidedById | texte | non |  |
| decidedAt | decidedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : spaceId, status ; email, status ; businessId.

## FinFirmMandate

Table : `fin_firm_mandates`

Commentaire du code : R23 (2026-11-30): accounting firms — the « Partenaire comptable » screens of the professionals' referential (ECR-0129 to 0133, PRT-001, PRT-030, DRT-008, DRT-020, DRT-021). An organisation gives a firm a MANDATE (scope, purpose, dates, revocable); the firm reaches nothing of it without one in force, checked on every request, and never another client's data.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| spaceId | spaceId | texte | oui |  |
| space | — | lien vers FinPartnerSpace (pas une colonne) | oui | lien par spaceId ; supprimé avec la fiche liée |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| documents | documents | oui / non | oui | par défaut : true |
| finance | finance | oui / non | oui | par défaut : false |
| financing | financing | oui / non | oui | par défaut : false |
| payroll | payroll | oui / non | oui | par défaut : false |
| filing | filing | oui / non | oui | par défaut : false |
| purpose | purpose | texte | oui | 240 caractères au plus |
| startsAt | startsAt | date et heure | oui |  |
| endsAt | endsAt | date et heure | non |  |
| revokedAt | revokedAt | date et heure | non |  |
| grantedById | grantedById | texte | oui |  |
| assignedMemberId | assignedMemberId | texte | non |  |
| leadMemberId | leadMemberId | texte | non |  |
| reviewerMemberId | reviewerMemberId | texte | non |  |
| expertMemberId | expertMemberId | texte | non |  |
| backupMemberId | backupMemberId | texte | non |  |
| confirmedRegime | confirmedRegime | texte | non | 8 caractères au plus |
| dossierStatus | dossierStatus | texte | oui | par défaut : "to_start" ; 12 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| pieces | — | liste de FinFirmPiece (pas une colonne) | non |  |
| engagementDocId | engagementDocId | texte | non |  |
| engagementDoc | — | lien vers FinBusinessVaultDoc (pas une colonne) | non | lien par engagementDocId ; vidé si la fiche liée est supprimée |
| messages | — | liste de FinFirmMessage (pas une colonne) | non |  |
| invitation | — | lien vers FinFirmInvitation (pas une colonne) | non |  |
| anomalies | — | liste de FinFirmAnomaly (pas une colonne) | non |  |
| reviews | — | liste de FinFirmReview (pas une colonne) | non |  |
| missions | — | liste de FinFirmMission (pas une colonne) | non |  |
| handover | — | lien vers FinFirmHandover (pas une colonne) | non |  |

Index de recherche : spaceId ; businessId ; engagementDocId.

## FinFirmMessage

Table : `fin_firm_messages`

Commentaire du code : 2026-12-20 (complement 3, 02 §03 « Communication : messagerie dossier, demandes de pièces, commentaires, notifications ; historique horodaté »): one thread per mandate, between the client and the firm. A message may comment a piece. Never edited, never deleted: the timestamped history is the proof.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| mandateId | mandateId | texte | oui |  |
| mandate | — | lien vers FinFirmMandate (pas une colonne) | oui | lien par mandateId ; supprimé avec la fiche liée |
| side | side | texte | oui | 6 caractères au plus |
| authorId | authorId | texte | oui |  |
| body | body | texte | oui | texte long |
| pieceId | pieceId | texte | non |  |
| piece | — | lien vers FinFirmPiece (pas une colonne) | non | lien par pieceId ; vidé si la fiche liée est supprimée |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : mandateId, createdAt ; pieceId.

## FinFirmMission

Table : `fin_firm_missions`

Commentaire du code : ECR-0263 / ECR-0230 « Créer centre ; Affecter » — a cost centre, a project or a product line. test.txt D1 (2026-12-16): the full-cost calculation of a year (SCF manual, chapter 09 « Comptabilité analytique »): the centres (auxiliary, principal), their distribution keys and units of work, the products and their direct costs. A management calculation, never an entry: it is reconciled with the books, not posted. complement 3, 02 part 04 « Gestion des missions et honoraires »: a mission of a mandate, its planning (tasks), the time spent and the fees — the firm's own business, never the client's books.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| mandateId | mandateId | texte | oui |  |
| mandate | — | lien vers FinFirmMandate (pas une colonne) | oui | lien par mandateId ; supprimé avec la fiche liée |
| kind | kind | texte | oui | 20 caractères au plus |
| title | title | texte | oui | 160 caractères au plus |
| status | status | texte | oui | par défaut : "planned" ; 12 caractères au plus |
| startsAt | startsAt | date et heure | non |  |
| endsAt | endsAt | date et heure | non |  |
| leadMemberId | leadMemberId | texte | non |  |
| feeMode | feeMode | texte | oui | par défaut : "forfait" ; 10 caractères au plus |
| feeAmount | feeAmount | nombre décimal | non |  |
| hourlyRate | hourlyRate | nombre décimal | non |  |
| tasks | tasks | données structurées (JSON) | oui |  |
| closingNote | closingNote | texte | non | 500 caractères au plus |
| closedAt | closedAt | date et heure | non |  |
| createdById | createdById | texte | oui |  |
| version | version | nombre entier | oui | par défaut : 1 |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| timeEntries | — | liste de FinFirmTimeEntry (pas une colonne) | non |  |

Index de recherche : mandateId.

## FinFirmPiece

Table : `fin_firm_pieces`

Commentaire du code : A supporting document the firm asks for (ECR-0130).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| mandateId | mandateId | texte | oui |  |
| mandate | — | lien vers FinFirmMandate (pas une colonne) | oui | lien par mandateId ; supprimé avec la fiche liée |
| period | period | texte | oui | 7 caractères au plus |
| kind | kind | texte | oui | 12 caractères au plus |
| label | label | texte | oui | 200 caractères au plus |
| dueAt | dueAt | date et heure | non |  |
| status | status | texte | oui | par défaut : "requested" ; 12 caractères au plus |
| origin | origin | texte | oui | par défaut : "firm" ; 6 caractères au plus |
| vaultDocId | vaultDocId | texte | non |  |
| vaultDoc | — | lien vers FinBusinessVaultDoc (pas une colonne) | non | lien par vaultDocId ; vidé si la fiche liée est supprimée |
| duplicateReason | duplicateReason | texte | non | 300 caractères au plus |
| reference | reference | texte | non | 80 caractères au plus |
| amount | amount | nombre décimal | non |  |
| documentDate | documentDate | date et heure | non |  |
| entryId | entryId | texte | non |  |
| entry | — | lien vers FinLedgerEntry (pas une colonne) | non | lien par entryId ; vidé si la fiche liée est supprimée |
| messages | — | liste de FinFirmMessage (pas une colonne) | non |  |
| answer | answer | texte | non | texte long |
| answeredAt | answeredAt | date et heure | non |  |
| note | note | texte | non | texte long |
| createdById | createdById | texte | oui |  |
| decidedById | decidedById | texte | non |  |
| decidedAt | decidedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : mandateId ; vaultDocId ; entryId.

## FinFirmPortfolioSnapshot

Table : `fin_firm_portfolio_snapshots`

Commentaire du code : TST-00130: a verified, frozen picture of the client portfolio of an accounting firm, with its SHA-256.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| spaceId | spaceId | texte | oui |  |
| space | — | lien vers FinPartnerSpace (pas une colonne) | oui | lien par spaceId ; supprimé avec la fiche liée |
| takenAt | takenAt | date et heure | oui | par défaut : date de création |
| figures | figures | données structurées (JSON) | oui |  |
| fingerprint | fingerprint | texte | oui | 64 caractères au plus |
| createdById | createdById | texte | oui |  |

Index de recherche : spaceId.

## FinFirmReview

Table : `fin_firm_reviews`

Commentaire du code : The firm's annotated financial review of a client (ECR-0132): the figures as read that day, the note, and the validation by ANOTHER person (DRT-008).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| mandateId | mandateId | texte | oui |  |
| mandate | — | lien vers FinFirmMandate (pas une colonne) | oui | lien par mandateId ; supprimé avec la fiche liée |
| period | period | texte | oui | 7 caractères au plus |
| figures | figures | données structurées (JSON) | oui |  |
| note | note | texte | oui | texte long |
| status | status | texte | oui | par défaut : "draft" ; 10 caractères au plus |
| authorId | authorId | texte | oui |  |
| validatedById | validatedById | texte | non |  |
| validatedAt | validatedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : mandateId.

## FinFirmTimeEntry

Table : `fin_firm_time_entries`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| missionId | missionId | texte | oui |  |
| mission | — | lien vers FinFirmMission (pas une colonne) | oui | lien par missionId ; supprimé avec la fiche liée |
| memberId | memberId | texte | oui |  |
| day | day | date et heure | oui |  |
| hours | hours | nombre décimal | oui |  |
| activity | activity | texte | oui | 120 caractères au plus |
| status | status | texte | oui | par défaut : "submitted" ; 10 caractères au plus |
| validatedById | validatedById | texte | non |  |
| validatedAt | validatedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : missionId ; memberId.

## FinFirmWebhook

Table : `fin_firm_webhooks`

Commentaire du code : « Webhooks signés, idempotence, journal d'erreurs ».

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| spaceId | spaceId | texte | oui |  |
| space | — | lien vers FinPartnerSpace (pas une colonne) | oui | lien par spaceId ; supprimé avec la fiche liée |
| url | url | texte | oui | 500 caractères au plus |
| secret | secret | texte | oui | 255 caractères au plus |
| events | events | données structurées (JSON) | oui |  |
| active | active | oui / non | oui | par défaut : true |
| createdById | createdById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| deliveries | — | liste de FinFirmWebhookDelivery (pas une colonne) | non |  |

Index de recherche : spaceId.

## FinFirmWebhookDelivery

Table : `fin_firm_webhook_deliveries`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| webhookId | webhookId | texte | oui |  |
| webhook | — | lien vers FinFirmWebhook (pas une colonne) | oui | lien par webhookId ; supprimé avec la fiche liée |
| eventId | eventId | texte | oui |  |
| event | event | texte | oui | 40 caractères au plus |
| businessId | businessId | texte | non |  |
| payload | payload | données structurées (JSON) | oui |  |
| status | status | texte | oui | par défaut : "pending" ; 10 caractères au plus |
| httpStatus | httpStatus | nombre entier | non |  |
| error | error | texte | non | 300 caractères au plus |
| attempts | attempts | nombre entier | oui | par défaut : 0 |
| nextAttemptAt | nextAttemptAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| deliveredAt | deliveredAt | date et heure | non |  |

Unicité : webhookId, eventId.

Index de recherche : webhookId, createdAt.

## FinFlow

Table : `fin_flows`

Commentaire du code : "Moteur de parcours" — a state machine: parcours_id / étape_id / réponses possibles / étape_suivante, in the client's own words.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| key | key | texte | oui | unique ; 60 caractères au plus |
| name | name | texte | oui | 150 caractères au plus |
| status | status | texte | oui | par défaut : "draft" |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| steps | — | liste de FinFlowStep (pas une colonne) | non |  |

## FinFlowStep

Table : `fin_flow_steps`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| flowId | flowId | texte | oui |  |
| flow | — | lien vers FinFlow (pas une colonne) | oui | lien par flowId ; supprimé avec la fiche liée |
| stepKey | stepKey | texte | oui | 60 caractères au plus |
| prompt | prompt | texte | oui | texte long |
| options | options | données structurées (JSON) | oui | par défaut : "[]" |
| position | position | nombre entier | oui | par défaut : 0 |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Unicité : flowId, stepKey.

## FinGoal

Table : `fin_goals`

Commentaire du code : ---- Financial goals (P6-08), screens C09-C11 -------------------------------- A savings goal: a target, a date, and how much is already set aside. The client's catalogue of templates (constants/finGoal.js) only supplies a label and an icon key — never a suggested amount, which the client explicitly forbids ("valeurs d'exemple non présélectionnées comme recommandation").

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| label | label | texte | oui | 80 caractères au plus |
| templateKey | templateKey | texte | non | 40 caractères au plus |
| icon | icon | texte | non | 16 caractères au plus |
| color | color | texte | non | 7 caractères au plus |
| target | target | nombre décimal | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| targetDate | targetDate | date et heure | non |  |
| allocated | allocated | nombre décimal | oui | par défaut : 0 |
| monthlyContribution | monthlyContribution | nombre décimal | non |  |
| progressStatus | progressStatus | texte | oui | par défaut : "active" ; 10 caractères au plus |
| accountId | accountId | texte | non |  |
| account | — | lien vers FinAccount (pas une colonne) | non | lien par accountId ; vidé si la fiche liée est supprimée |
| rate | rate | nombre décimal | non |  |
| priority | priority | nombre entier | oui | par défaut : 0 |
| note | note | texte | non | 300 caractères au plus |
| scope | scope | texte | oui | par défaut : "personal" ; 20 caractères au plus |
| source | source | texte | oui | 20 caractères au plus |
| sourceRef | sourceRef | texte | non | 200 caractères au plus |
| status | status | texte | oui | 20 caractères au plus |
| confidence | confidence | texte | non | 10 caractères au plus |
| consentUses | consentUses | données structurées (JSON) | oui | par défaut : "[]" |
| effectiveAt | effectiveAt | date et heure | oui | par défaut : date de création |
| collectedAt | collectedAt | date et heure | oui | par défaut : date de création |
| version | version | nombre entier | oui | par défaut : 1 |
| archivedAt | archivedAt | date et heure | non |  |
| deletedAt | deletedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : userId, deletedAt.

## FinIdempotencyKey

Table : `fin_idempotency_keys`

Commentaire du code : Idempotency-Key (DEC-005): the first answer to a creation, replayed.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| key | key | texte | oui | 120 caractères au plus |
| route | route | texte | oui | 200 caractères au plus |
| statusCode | statusCode | nombre entier | oui |  |
| body | body | texte | oui | texte long |
| fingerprint | fingerprint | texte | oui | par défaut : "" ; 64 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Unicité : userId, key.

Index de recherche : createdAt.

## FinIncome

Table : `fin_incomes`

Commentaire du code : ---- FINCLUDIA "Mon argent" (P6-04) and onboarding (P6-03) ------------------- Both reuse the metadata socle documented above FinCategory: the same columns, with the same meaning, plus `value` and `currency` where there is an amount. Amounts are INTEGERS in the smallest unit of the currency, and the currency is always stored next to its amount — nothing is ever converted without a dated rate, so a mixed-currency total answers "not computable" instead of guessing. A recurring resource (client object "Revenu": propriétaire, type, montant, devise, fréquence, date_début, source, statut). `frequency` is NOT nullable on purpose: the client's own error case for screen ET01 is « fréquence manquante pour ressource périodique », and a yearly grant counted monthly would be a twelve-fold lie. A ONE-OFF amount is not a resource — it is a transaction, below.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| label | label | texte | oui | 80 caractères au plus |
| categoryId | categoryId | texte | non |  |
| category | — | lien vers FinCategory (pas une colonne) | non | lien par categoryId ; vidé si la fiche liée est supprimée |
| value | value | nombre décimal | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| frequency | frequency | texte | oui | 20 caractères au plus |
| startDate | startDate | date et heure | oui |  |
| endDate | endDate | date et heure | non |  |
| scope | scope | texte | oui | par défaut : "personal" ; 20 caractères au plus |
| source | source | texte | oui | 20 caractères au plus |
| sourceRef | sourceRef | texte | non | 200 caractères au plus |
| status | status | texte | oui | 20 caractères au plus |
| confidence | confidence | texte | non | 10 caractères au plus |
| consentUses | consentUses | données structurées (JSON) | oui | par défaut : "[]" |
| effectiveAt | effectiveAt | date et heure | oui | par défaut : date de création |
| collectedAt | collectedAt | date et heure | oui | par défaut : date de création |
| version | version | nombre entier | oui | par défaut : 1 |
| archivedAt | archivedAt | date et heure | non |  |
| deletedAt | deletedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : userId, deletedAt ; categoryId.

## FinInstitutionAllocation

Table : `fin_institution_allocations`

Commentaire du code : Places of a purchase given to a cohort: a learner who accepts takes one of them.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| purchaseId | purchaseId | texte | oui |  |
| purchase | — | lien vers FinInstitutionPurchase (pas une colonne) | oui | lien par purchaseId ; supprimé avec la fiche liée |
| cohortId | cohortId | texte | oui |  |
| cohort | — | lien vers FinPartnerCohort (pas une colonne) | oui | lien par cohortId ; supprimé avec la fiche liée |
| places | places | nombre entier | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Unicité : purchaseId, cohortId.

Index de recherche : cohortId.

## FinInstitutionAttendance

Table : `fin_institution_attendance`

Commentaire du code : Who attended a session: marked by the institution, which invited the person.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| sessionId | sessionId | texte | oui |  |
| session | — | lien vers FinInstitutionSession (pas une colonne) | oui | lien par sessionId ; supprimé avec la fiche liée |
| memberId | memberId | texte | oui |  |
| member | — | lien vers FinPartnerCohortMember (pas une colonne) | oui | lien par memberId ; supprimé avec la fiche liée |
| present | present | oui / non | oui |  |
| markedAt | markedAt | date et heure | oui | par défaut : date de création |

Unicité : sessionId, memberId.

Index de recherche : memberId.

## FinInstitutionLog

Table : `fin_institution_logs`

Commentaire du code : What was done on the offers and places of an institution (abonnement.modification.validee.v1).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| spaceId | spaceId | texte | oui |  |
| space | — | lien vers FinPartnerSpace (pas une colonne) | oui | lien par spaceId ; supprimé avec la fiche liée |
| actorId | actorId | texte | non |  |
| action | action | texte | oui | 40 caractères au plus |
| objectId | objectId | texte | non |  |
| details | details | données structurées (JSON) | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : spaceId, createdAt.

## FinInstitutionOffer

Table : `fin_institution_offers`

Commentaire du code : ECR-0143 (2026-12-07) « Gérer les offres et places attribuées » (Institution). The institutional offers are written and priced by an administrator (never invented): a price per place, in centimes, for a duration.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| name | name | texte | oui | 160 caractères au plus |
| description | description | texte | non | 1000 caractères au plus |
| unitAmount | unitAmount | nombre entier | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| durationMonths | durationMonths | nombre entier | oui |  |
| active | active | oui / non | oui | par défaut : true |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| purchases | — | liste de FinInstitutionPurchase (pas une colonne) | non |  |

## FinInstitutionPurchase

Table : `fin_institution_purchases`

Commentaire du code : One purchase of places = one invoice. The offer's name, price and currency are COPIED: changing the offer later never changes an invoice. The rights are in force once paid, from startsAt to endsAt.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| spaceId | spaceId | texte | oui |  |
| space | — | lien vers FinPartnerSpace (pas une colonne) | oui | lien par spaceId ; suppression : Restrict |
| offerId | offerId | texte | oui |  |
| offer | — | lien vers FinInstitutionOffer (pas une colonne) | oui | lien par offerId ; suppression : Restrict |
| offerName | offerName | texte | oui | 160 caractères au plus |
| unitAmount | unitAmount | nombre entier | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| places | places | nombre entier | oui |  |
| amount | amount | nombre entier | oui |  |
| startsAt | startsAt | date et heure | oui |  |
| endsAt | endsAt | date et heure | oui |  |
| contractRef | contractRef | texte | oui | 120 caractères au plus |
| responsible | responsible | texte | oui | 160 caractères au plus |
| kind | kind | texte | oui | par défaut : "purchase" ; 10 caractères au plus |
| extendsId | extendsId | texte | non |  |
| status | status | texte | oui | par défaut : "invoiced" ; 10 caractères au plus |
| invoiceNumber | invoiceNumber | texte | oui | unique ; 30 caractères au plus |
| paidAt | paidAt | date et heure | non |  |
| cancelledAt | cancelledAt | date et heure | non |  |
| cancelNote | cancelNote | texte | non | 300 caractères au plus |
| version | version | nombre entier | oui | par défaut : 1 |
| createdById | createdById | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| allocations | — | liste de FinInstitutionAllocation (pas une colonne) | non |  |

Index de recherche : spaceId, status.

## FinInstitutionSession

Table : `fin_institution_sessions`

Commentaire du code : P13-05, lot I bis (ECR-0294): a training session of an institution, for one cohort.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| spaceId | spaceId | texte | oui |  |
| space | — | lien vers FinPartnerSpace (pas une colonne) | oui | lien par spaceId ; supprimé avec la fiche liée |
| cohortId | cohortId | texte | oui |  |
| cohort | — | lien vers FinPartnerCohort (pas une colonne) | oui | lien par cohortId ; supprimé avec la fiche liée |
| formationId | formationId | texte | non |  |
| formation | — | lien vers Formation (pas une colonne) | non | lien par formationId ; vidé si la fiche liée est supprimée |
| title | title | texte | oui | 160 caractères au plus |
| trainerName | trainerName | texte | oui | 160 caractères au plus |
| trainerUserId | trainerUserId | texte | non | 36 caractères au plus |
| startsAt | startsAt | date et heure | oui |  |
| endsAt | endsAt | date et heure | oui |  |
| location | location | texte | non | 200 caractères au plus |
| status | status | texte | oui | par défaut : "planned" ; 10 caractères au plus |
| createdById | createdById | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| attendance | — | liste de FinInstitutionAttendance (pas une colonne) | non |  |

Index de recherche : spaceId ; cohortId ; formationId ; trainerUserId.

## FinInsuranceCover

Table : `fin_insurance_covers`

Commentaire du code : F3c: a cover of the catalogue of the insurers (PRT-008), kept by the administration with its source and date. FINCLUDIA sells no insurance.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| insurer | insurer | texte | oui | 160 caractères au plus |
| product | product | texte | oui | 160 caractères au plus |
| guarantees | guarantees | données structurées (JSON) | oui |  |
| exclusions | exclusions | données structurées (JSON) | oui |  |
| premiumRate | premiumRate | nombre décimal | non |  |
| costNote | costNote | texte | non | 300 caractères au plus |
| source | source | texte | oui | 200 caractères au plus |
| sourceDate | sourceDate | date et heure | oui |  |
| active | active | oui / non | oui | par défaut : true |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| quotes | — | liste de FinInsuranceQuote (pas une colonne) | non |  |

## FinInsuranceQuote

Table : `fin_insurance_quotes`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| coverId | coverId | texte | oui |  |
| cover | — | lien vers FinInsuranceCover (pas une colonne) | oui | lien par coverId ; supprimé avec la fiche liée |
| operationId | operationId | texte | non |  |
| insuredValue | insuredValue | nombre décimal | non |  |
| currency | currency | texte | non | 3 caractères au plus |
| note | note | texte | non | 500 caractères au plus |
| status | status | texte | oui | par défaut : "requested" ; 10 caractères au plus |
| requestedById | requestedById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| handledAt | handledAt | date et heure | non |  |

Index de recherche : businessId ; coverId.

## FinIntent

Table : `fin_intents`

Commentaire du code : ---- FINCLUDIA deterministic assistant (P3-19) --------------------------------- Closed catalogue of intentions, taken as-is from the client's own file (FINCLUDIA_Cahier_des_Charges_Complet.xlsx, onglet "13_Chatbot"): the 8 codes, their example phrasing and their allowed answer are the client's, not invented.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| code | code | texte | oui | unique ; 40 caractères au plus |
| label | label | texte | oui | 120 caractères au plus |
| exampleQuery | exampleQuery | texte | oui | 200 caractères au plus |
| keywords | keywords | données structurées (JSON) | oui | par défaut : "[]" |
| responseTemplate | responseTemplate | texte | oui | texte long |
| deepLinkPath | deepLinkPath | texte | non | 200 caractères au plus |
| translations | translations | données structurées (JSON) | non |  |
| status | status | texte | oui | par défaut : "draft" |
| position | position | nombre entier | oui | par défaut : 0 |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

## FinLedgerAccount

Table : `fin_ledger_accounts`

Commentaire du code : The organisation's own sub-accounts, under a root of the SCF (ECR-0243).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| code | code | texte | oui | 10 caractères au plus |
| label | label | texte | oui | 160 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Unicité : businessId, code.

## FinLedgerAnomalyLog

Table : `fin_ledger_anomaly_log`

Commentaire du code : MES-0473 (2026-12-23): an accounting anomaly found by the checks, written once, closed when it is no longer found, reopened if it comes back. The correction rate of the organisation (CAL-0262) is read from it.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| key | key | texte | oui |  |
| kind | kind | texte | oui | 20 caractères au plus |
| entryId | entryId | texte | non |  |
| number | number | texte | non | 40 caractères au plus |
| firstSeenAt | firstSeenAt | date et heure | oui | par défaut : date de création |
| resolvedAt | resolvedAt | date et heure | non |  |

Unicité : businessId, key.

Index de recherche : businessId, resolvedAt.

## FinLedgerAsset

Table : `fin_ledger_assets`

Commentaire du code : A fixed asset and its straight-line depreciation.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| label | label | texte | oui | 160 caractères au plus |
| category | category | texte | oui | 20 caractères au plus |
| account | account | texte | oui | 10 caractères au plus |
| acquiredAt | acquiredAt | date et heure | oui |  |
| cost | cost | nombre décimal | oui |  |
| durationMonths | durationMonths | nombre entier | oui |  |
| disposedAt | disposedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : businessId.

## FinLedgerBankCheck

Table : `fin_ledger_bank_checks`

Commentaire du code : A bank or cash reconciliation (ECR-0246).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| account | account | texte | oui | 10 caractères au plus |
| checkedAt | checkedAt | date et heure | oui |  |
| statementBalance | statementBalance | nombre décimal | oui |  |
| bookBalance | bookBalance | nombre décimal | oui |  |
| note | note | texte | non | 300 caractères au plus |
| createdById | createdById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : businessId.

## FinLedgerBankLine

Table : `fin_ledger_bank_lines`

Commentaire du code : A bank statement line, matched to at most one line of the books.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| account | account | texte | oui | 10 caractères au plus |
| date | date | date et heure | oui |  |
| label | label | texte | oui | 200 caractères au plus |
| amount | amount | nombre décimal | oui |  |
| importKey | importKey | texte | oui | 120 caractères au plus |
| matchedLineId | matchedLineId | texte | non | unique |
| matchedLine | — | lien vers FinLedgerLine (pas une colonne) | non | lien par matchedLineId ; vidé si la fiche liée est supprimée |
| matchedPaymentId | matchedPaymentId | texte | non | unique |
| matchedPayment | — | lien vers FinBusinessPayment (pas une colonne) | non | lien par matchedPaymentId ; vidé si la fiche liée est supprimée |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Unicité : businessId, importKey.

Index de recherche : businessId, account.

## FinLedgerEntry

Table : `fin_ledger_entries`

Commentaire du code : An accounting entry (ECR-0244, 0247): manual, proposed or imported; draft then validated.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| journal | journal | texte | oui | 4 caractères au plus |
| number | number | texte | oui | 40 caractères au plus |
| date | date | date et heure | oui |  |
| label | label | texte | oui | 200 caractères au plus |
| status | status | texte | oui | par défaut : "draft" ; 12 caractères au plus |
| source | source | texte | oui | par défaut : "manual" ; 10 caractères au plus |
| sourceKey | sourceKey | texte | non | 80 caractères au plus |
| createdById | createdById | texte | oui |  |
| validatedById | validatedById | texte | non |  |
| validatedAt | validatedAt | date et heure | non |  |
| projectId | projectId | texte | non |  |
| project | — | lien vers FinBusinessProject (pas une colonne) | non | lien par projectId ; vidé si la fiche liée est supprimée |
| version | version | nombre entier | oui | par défaut : 1 |
| proofRequired | proofRequired | oui / non | oui | par défaut : false |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| lines | — | liste de FinLedgerLine (pas une colonne) | non |  |
| pieces | — | liste de FinFirmPiece (pas une colonne) | non |  |

Unicité : businessId, sourceKey.

Index de recherche : businessId, date ; projectId.

## FinLedgerLine

Table : `fin_ledger_lines`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| entryId | entryId | texte | oui |  |
| entry | — | lien vers FinLedgerEntry (pas une colonne) | oui | lien par entryId ; supprimé avec la fiche liée |
| position | position | nombre entier | oui |  |
| account | account | texte | oui | 10 caractères au plus |
| label | label | texte | non | 200 caractères au plus |
| debit | debit | nombre décimal | oui | par défaut : 0 |
| credit | credit | nombre décimal | oui | par défaut : 0 |
| bankLine | — | lien vers FinLedgerBankLine (pas une colonne) | non |  |

Index de recherche : entryId.

## FinLedgerMapping

Table : `fin_ledger_mappings`

Commentaire du code : An account of another software and its SCF account (ECR-0243).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| sourceCode | sourceCode | texte | oui | 20 caractères au plus |
| sourceLabel | sourceLabel | texte | oui | 200 caractères au plus |
| account | account | texte | non | 10 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Unicité : businessId, sourceCode.

## FinLedgerPeriod

Table : `fin_ledger_periods`

Commentaire du code : A closed month (ECR-0248), reopened only with a reason.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| period | period | texte | oui | 7 caractères au plus |
| status | status | texte | oui | par défaut : "closed" ; 8 caractères au plus |
| closedById | closedById | texte | oui |  |
| closedAt | closedAt | date et heure | oui |  |
| reopenReason | reopenReason | texte | non | 300 caractères au plus |
| reopenedById | reopenedById | texte | non |  |
| reopenedAt | reopenedAt | date et heure | non |  |
| snapshot | snapshot | données structurées (JSON) | non |  |
| snapshotHash | snapshotHash | texte | non | 64 caractères au plus |
| snapshotVersion | snapshotVersion | nombre entier | oui | par défaut : 0 |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Unicité : businessId, period.

## FinLedgerYear

Table : `fin_ledger_years`

Commentaire du code : A closed fiscal year.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| year | year | nombre entier | oui |  |
| result | result | nombre décimal | oui |  |
| closedById | closedById | texte | oui |  |
| closedAt | closedAt | date et heure | oui | par défaut : date de création |

Unicité : businessId, year.

## FinMission

Table : `fin_missions`

Commentaire du code : A pedagogical mission (P8-17): a short series of choices on a FICTIVE sum, whose contents are written by the client and entered by an administrator. See constants/finMissions.js for the scoring rule, which is the same for every one.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| slug | slug | texte | oui | unique ; 80 caractères au plus |
| title | title | texte | oui | 120 caractères au plus |
| summary | summary | texte | oui | 500 caractères au plus |
| profiles | profiles | données structurées (JSON) | oui | par défaut : "[]" |
| startingAmount | startingAmount | nombre décimal | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| steps | steps | données structurées (JSON) | oui |  |
| badges | badges | données structurées (JSON) | oui | par défaut : "[]" |
| status | status | texte | oui | par défaut : "draft" ; 10 caractères au plus |
| position | position | nombre entier | oui | par défaut : 0 |
| version | version | nombre entier | oui | par défaut : 1 |
| publishedAt | publishedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| attempts | — | liste de FinMissionAttempt (pas une colonne) | non |  |

Index de recherche : status, position.

## FinMissionAttempt

Table : `fin_mission_attempts`

Commentaire du code : One play of a mission. Kept (the last few per person) so a badge can be shown and a mission replayed; it holds only the choices and the computed result.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| missionId | missionId | texte | oui |  |
| mission | — | lien vers FinMission (pas une colonne) | oui | lien par missionId ; supprimé avec la fiche liée |
| choices | choices | données structurées (JSON) | oui |  |
| result | result | données structurées (JSON) | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : userId, missionId.

## FinNotification

Table : `fin_notifications`

Commentaire du code : ---- Notifications (P6-18), screen C24 --------------------------------------- In-app only for now: « canal in-app d'abord ; e-mail / push selon P6-01 » — the client's own order, and e-mail/push are a reserve exactly like every other P6-01 placeholder in this schema. `type` is a closed catalogue (constants/finNotification.js), never free text: the server decides what a notification says, through i18n keys and `params`, so nothing typed by anyone ends up rendered as a notification.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| type | type | texte | oui | 40 caractères au plus |
| category | category | texte | oui | 20 caractères au plus |
| priority | priority | texte | oui | 20 caractères au plus |
| params | params | données structurées (JSON) | oui | par défaut : "{}" |
| link | link | texte | non | 200 caractères au plus |
| referenceId | referenceId | texte | non | 191 caractères au plus |
| read | read | oui / non | oui | par défaut : false |
| readAt | readAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : userId, read, createdAt ; userId, type, referenceId.

## FinOccurrence

Table : `fin_occurrences`

Commentaire du code : What happened to ONE occurrence of a recurrence (P8-11): confirmed (with the movement it created), not received, or postponed to another day. An occurrence with no row here is simply still expected. One row per recurrence and due date, so a salary can never be credited twice (QA-P05).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| recurrenceId | recurrenceId | texte | oui |  |
| recurrence | — | lien vers FinRecurrence (pas une colonne) | oui | lien par recurrenceId ; supprimé avec la fiche liée |
| dueDate | dueDate | date et heure | oui |  |
| outcome | outcome | texte | oui | 12 caractères au plus |
| postponedTo | postponedTo | date et heure | non |  |
| transactionId | transactionId | texte | non | 191 caractères au plus |
| scope | scope | texte | oui | par défaut : "personal" ; 20 caractères au plus |
| source | source | texte | oui | 20 caractères au plus |
| status | status | texte | oui | 20 caractères au plus |
| confidence | confidence | texte | non | 10 caractères au plus |
| consentUses | consentUses | données structurées (JSON) | oui | par défaut : "[]" |
| effectiveAt | effectiveAt | date et heure | oui | par défaut : date de création |
| collectedAt | collectedAt | date et heure | oui | par défaut : date de création |
| version | version | nombre entier | oui | par défaut : 1 |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Unicité : recurrenceId, dueDate.

Index de recherche : userId.

## FinOnboarding

Table : `fin_onboardings`

Commentaire du code : Where someone is in the progressive onboarding (P6-03, screens C03, LY01, ET01, SA01, EP01). One per account. `answers` holds what was answered, keyed by question (constants/ finOnboarding.js), with a skipped question recorded AS skipped rather than absent — « Passer » is a real answer and must not look like a question nobody reached. The resource answers also become real FinIncome rows; the amounts whose own table does not exist yet (épargne disponible, mensualités de dette, montant de l'objectif) stay here as DECLARED values until P6-05, P6-08 and P6-11 give them one, and the first budget is computed from them through the versioned engine like any other figure.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui | unique |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| currency | currency | texte | oui | 3 caractères au plus |
| answers | answers | données structurées (JSON) | oui | par défaut : "{}" |
| fictional | fictional | oui / non | oui | par défaut : false |
| completedAt | completedAt | date et heure | non |  |
| scope | scope | texte | oui | par défaut : "personal" ; 20 caractères au plus |
| source | source | texte | oui | 20 caractères au plus |
| sourceRef | sourceRef | texte | non | 200 caractères au plus |
| status | status | texte | oui | 20 caractères au plus |
| confidence | confidence | texte | non | 10 caractères au plus |
| consentUses | consentUses | données structurées (JSON) | oui | par défaut : "[]" |
| effectiveAt | effectiveAt | date et heure | oui | par défaut : date de création |
| collectedAt | collectedAt | date et heure | oui | par défaut : date de création |
| version | version | nombre entier | oui | par défaut : 1 |
| archivedAt | archivedAt | date et heure | non |  |
| deletedAt | deletedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

## FinOperationBankItem

Table : `fin_operation_bank_items`

Commentaire du code : TST-00198, TST-00199 (2026-12-24): the bank file of an international operation — its domiciliation and its payment guarantees (documentary credit, documentary collection, bank guarantee, advance payment). Default rules, to confirm.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| operationId | operationId | texte | oui |  |
| operation | — | lien vers FinBusinessOperation (pas une colonne) | oui | lien par operationId ; supprimé avec la fiche liée |
| kind | kind | texte | oui | 20 caractères au plus |
| bank | bank | texte | oui | 120 caractères au plus |
| reference | reference | texte | non | 60 caractères au plus |
| amount | amount | nombre décimal | non |  |
| currency | currency | texte | non | 3 caractères au plus |
| issuedAt | issuedAt | date et heure | non |  |
| expiresAt | expiresAt | date et heure | non |  |
| status | status | texte | oui | par défaut : "requested" ; 12 caractères au plus |
| note | note | texte | non | 300 caractères au plus |
| pieceIds | pieceIds | données structurées (JSON) | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : operationId.

## FinOperationDispute

Table : `fin_operation_disputes`

Commentaire du code : TST-00250 (2026-12-24): the dispute dossier of an international operation.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| operationId | operationId | texte | oui |  |
| operation | — | lien vers FinBusinessOperation (pas une colonne) | oui | lien par operationId ; supprimé avec la fiche liée |
| kind | kind | texte | oui | 12 caractères au plus |
| subject | subject | texte | oui | 200 caractères au plus |
| openedAt | openedAt | date et heure | oui |  |
| amountClaimed | amountClaimed | nombre décimal | non |  |
| currency | currency | texte | non | 3 caractères au plus |
| status | status | texte | oui | par défaut : "open" ; 12 caractères au plus |
| outcome | outcome | texte | non | 500 caractères au plus |
| settledAmount | settledAmount | nombre décimal | non |  |
| resolvedAt | resolvedAt | date et heure | non |  |
| pieceIds | pieceIds | données structurées (JSON) | non |  |
| timeline | timeline | données structurées (JSON) | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : operationId.

## FinOperationGuest

Table : `fin_operation_guests`

Commentaire du code : F3a: a forwarder or a carrier invited on ONE operation (PRT-025, DRT-033): a link, no account; it ends with the shipment.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| operationId | operationId | texte | oui |  |
| operation | — | lien vers FinBusinessOperation (pas une colonne) | oui | lien par operationId ; supprimé avec la fiche liée |
| role | role | texte | oui | 10 caractères au plus |
| name | name | texte | oui | 160 caractères au plus |
| organisation | organisation | texte | non | 160 caractères au plus |
| email | email | texte | non | 190 caractères au plus |
| tokenHash | tokenHash | texte | oui | unique ; 64 caractères au plus |
| consentAt | consentAt | date et heure | oui |  |
| expiresAt | expiresAt | date et heure | oui |  |
| revokedAt | revokedAt | date et heure | non |  |
| createdById | createdById | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| events | — | liste de FinOperationGuestEvent (pas une colonne) | non |  |

Index de recherche : operationId.

## FinOperationGuestEvent

Table : `fin_operation_guest_events`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| guestId | guestId | texte | oui |  |
| guest | — | lien vers FinOperationGuest (pas une colonne) | oui | lien par guestId ; supprimé avec la fiche liée |
| kind | kind | texte | oui | 10 caractères au plus |
| milestone | milestone | texte | non | 10 caractères au plus |
| occurredAt | occurredAt | date et heure | non |  |
| note | note | texte | non | 300 caractères au plus |
| vaultDocId | vaultDocId | texte | non |  |
| sha256 | sha256 | texte | non | 64 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : guestId.

## FinOperationInsurance

Table : `fin_operation_insurances`

Commentaire du code : test.txt F3b (2026-12-22): the insurance policy joined to an import-export operation (PRT-026), and its claim, if any.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| operationId | operationId | texte | oui |  |
| operation | — | lien vers FinBusinessOperation (pas une colonne) | oui | lien par operationId ; supprimé avec la fiche liée |
| insurer | insurer | texte | oui | 160 caractères au plus |
| policyNumber | policyNumber | texte | oui | 80 caractères au plus |
| coverage | coverage | texte | oui | 300 caractères au plus |
| insuredAmount | insuredAmount | nombre décimal | non |  |
| currency | currency | texte | non | 3 caractères au plus |
| startsAt | startsAt | date et heure | non |  |
| expiresAt | expiresAt | date et heure | oui |  |
| claimStatus | claimStatus | texte | oui | par défaut : "none" ; 10 caractères au plus |
| claimNote | claimNote | texte | non | 500 caractères au plus |
| claimAmount | claimAmount | nombre décimal | non |  |
| vaultDocId | vaultDocId | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : operationId.

## FinOrganizationJournal

Table : `fin_organization_journal`

Commentaire du code : The journal of an organisation (ECR-0008): append only.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| actorId | actorId | texte | non |  |
| actor | — | lien vers User (pas une colonne) | non | lien par actorId ; vidé si la fiche liée est supprimée |
| action | action | texte | oui | 60 caractères au plus |
| objectType | objectType | texte | oui | 40 caractères au plus |
| objectId | objectId | texte | non | 191 caractères au plus |
| details | details | données structurées (JSON) | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| outbox | — | lien vers FinOutboxEvent (pas une colonne) | non |  |

Index de recherche : businessId, createdAt.

## FinOrganizationMandate

Table : `fin_organization_mandates`

Commentaire du code : What a member may reach, for what purpose, from when to when (DEC-008).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| memberId | memberId | texte | oui |  |
| member | — | lien vers FinOrganizationMember (pas une colonne) | oui | lien par memberId ; supprimé avec la fiche liée |
| scope | scope | texte | oui | 20 caractères au plus |
| purpose | purpose | texte | oui | 200 caractères au plus |
| startsAt | startsAt | date et heure | oui |  |
| endsAt | endsAt | date et heure | non |  |
| revokedAt | revokedAt | date et heure | non |  |
| grantedById | grantedById | texte | non |  |
| grantedBy | — | lien vers User (pas une colonne) | non | lien par grantedById ; vidé si la fiche liée est supprimée |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : memberId ; businessId.

## FinOrganizationMember

Table : `fin_organization_members`

Commentaire du code : A person in an organisation, with one role (tab 22_AUTORISATIONS). An invitation is a member « invited » by e-mail; « revoked » is kept.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| userId | userId | texte | non |  |
| user | — | lien vers User (pas une colonne) | non | lien par userId ; supprimé avec la fiche liée |
| email | email | texte | oui | 254 caractères au plus |
| role | role | texte | oui | 40 caractères au plus |
| status | status | texte | oui | 12 caractères au plus |
| invitedById | invitedById | texte | non |  |
| invitedBy | — | lien vers User (pas une colonne) | non | lien par invitedById ; vidé si la fiche liée est supprimée |
| expiresAt | expiresAt | date et heure | non |  |
| acceptedAt | acceptedAt | date et heure | non |  |
| revokedAt | revokedAt | date et heure | non |  |
| version | version | nombre entier | oui | par défaut : 1 |
| projectShares | — | liste de FinBusinessProjectShare (pas une colonne) | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| mandates | — | liste de FinOrganizationMandate (pas une colonne) | non |  |

Unicité : businessId, email.

Index de recherche : userId, status ; email, status.

## FinOutboxEvent

Table : `fin_outbox_events`

Commentaire du code : SRV-0005, 0030, 0045, 0102 (24/12): the durable event of each journaled action, written in the same statement as its journal line (never one without the other). « seq » is the global order; the version of an object is its rank among the events of the same object. « publishedAt »: handed to the subscribers (or to none), after the transaction.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| seq | seq | nombre entier | oui | identifiant ; par défaut : autoincrement() |
| eventId | eventId | texte | oui | unique ; par défaut : identifiant généré |
| journalId | journalId | texte | oui | unique |
| journal | — | lien vers FinOrganizationJournal (pas une colonne) | oui | lien par journalId ; supprimé avec la fiche liée |
| businessId | businessId | texte | oui |  |
| action | action | texte | oui | 60 caractères au plus |
| aggregateType | aggregateType | texte | oui | 40 caractères au plus |
| aggregateId | aggregateId | texte | non | 191 caractères au plus |
| actorId | actorId | texte | non |  |
| occurredAt | occurredAt | date et heure | oui | par défaut : date de création |
| publishedAt | publishedAt | date et heure | non |  |

Index de recherche : publishedAt, seq ; businessId, seq ; businessId, aggregateType, aggregateId, seq.

## FinPaperInstrument

Table : `fin_paper_instruments`

Commentaire du code : An instrument the person chose to practise with, and the simulated price THEY stated. `markedAt` dates that price, exactly as a real asset's valuation is dated in P6-11: a price nobody can date is a price nobody can check.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| portfolioId | portfolioId | texte | oui |  |
| portfolio | — | lien vers FinPaperPortfolio (pas une colonne) | oui | lien par portfolioId ; supprimé avec la fiche liée |
| label | label | texte | oui | 80 caractères au plus |
| markPrice | markPrice | nombre décimal | oui |  |
| markedAt | markedAt | date et heure | oui |  |
| note | note | texte | non | 300 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| trades | — | liste de FinPaperTrade (pas une colonne) | non |  |

Unicité : portfolioId, label.

## FinPaperPortfolio

Table : `fin_paper_portfolios`

Commentaire du code : ---- FINCLUDIA paper portfolio (P6-12) --------------------------------------- Fictional from end to end: « badge SIMULATION permanent, aucune exécution, aucune valeur fictive dans le patrimoine réel ». P6-11 forbids the reverse too, so the two can never meet. There is no instrument catalogue and no price table, because the client has supplied neither and its own rule for this task forbids inventing them (« uniquement des données fournies ou validées par le client »). The person names the instrument and states the simulated price themselves — their own simulation, not reference data the platform publishes.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui | unique |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| capital | capital | nombre décimal | oui |  |
| cash | cash | nombre décimal | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| feeRate | feeRate | nombre décimal | oui | par défaut : 0.01 |
| resetAt | resetAt | date et heure | oui | par défaut : date de création |
| source | source | texte | oui | 20 caractères au plus |
| status | status | texte | oui | 20 caractères au plus |
| version | version | nombre entier | oui | par défaut : 1 |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| instruments | — | liste de FinPaperInstrument (pas une colonne) | non |  |
| trades | — | liste de FinPaperTrade (pas une colonne) | non |  |

## FinPaperTrade

Table : `fin_paper_trades`

Commentaire du code : One fictional decision. This table IS the client's « journal de décisions »: what was done, at what simulated price, with what fee — and `note`, which is WHY. The reason is the point of the journal; the amounts are the easy part.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| portfolioId | portfolioId | texte | oui |  |
| portfolio | — | lien vers FinPaperPortfolio (pas une colonne) | oui | lien par portfolioId ; supprimé avec la fiche liée |
| instrumentId | instrumentId | texte | oui |  |
| instrument | — | lien vers FinPaperInstrument (pas une colonne) | oui | lien par instrumentId ; supprimé avec la fiche liée |
| kind | kind | texte | oui | 10 caractères au plus |
| quantity | quantity | nombre entier | oui |  |
| unitPrice | unitPrice | nombre décimal | oui |  |
| fee | fee | nombre décimal | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| decidedAt | decidedAt | date et heure | oui |  |
| note | note | texte | non | 300 caractères au plus |
| status | status | texte | oui | 20 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : portfolioId, decidedAt ; instrumentId.

## FinPartnerAnnotation

Table : `fin_partner_annotations`

Commentaire du code : R57-3 (ECR-0135 « annoter »): a note the financer keeps on one figure or proof of a consented file. It stays on the financer's side: the organisation does not read it.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| requestId | requestId | texte | oui |  |
| request | — | lien vers FinPartnerRequest (pas une colonne) | oui | lien par requestId ; supprimé avec la fiche liée |
| target | target | texte | oui | 40 caractères au plus |
| body | body | texte | oui | 500 caractères au plus |
| authorId | authorId | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : requestId.

## FinPartnerCohort

Table : `fin_partner_cohorts`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| seatAllocations | — | liste de FinInstitutionAllocation (pas une colonne) | non |  |
| employerAccess | — | liste de FinCohortEmployerAccess (pas une colonne) | non |  |
| sessions | — | liste de FinInstitutionSession (pas une colonne) | non |  |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| programId | programId | texte | oui |  |
| program | — | lien vers FinPartnerProgram (pas une colonne) | oui | lien par programId ; supprimé avec la fiche liée |
| name | name | texte | oui | 160 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| formations | — | liste de FinPartnerCohortFormation (pas une colonne) | non |  |
| members | — | liste de FinPartnerCohortMember (pas une colonne) | non |  |

Index de recherche : programId.

## FinPartnerCohortFormation

Table : `fin_partner_cohort_formations`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| cohortId | cohortId | texte | oui |  |
| cohort | — | lien vers FinPartnerCohort (pas une colonne) | oui | lien par cohortId ; supprimé avec la fiche liée |
| formationId | formationId | texte | oui |  |
| formation | — | lien vers Formation (pas une colonne) | oui | lien par formationId ; supprimé avec la fiche liée |
| dueAt | dueAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Unicité : cohortId, formationId.

## FinPartnerCohortMember

Table : `fin_partner_cohort_members`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| attendance | — | liste de FinInstitutionAttendance (pas une colonne) | non |  |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| cohortId | cohortId | texte | oui |  |
| cohort | — | lien vers FinPartnerCohort (pas une colonne) | oui | lien par cohortId ; supprimé avec la fiche liée |
| email | email | texte | oui | 254 caractères au plus |
| userId | userId | texte | non |  |
| user | — | lien vers User (pas une colonne) | non | lien par userId ; vidé si la fiche liée est supprimée |
| status | status | texte | oui | par défaut : "invited" ; 10 caractères au plus |
| invitedAt | invitedAt | date et heure | oui | par défaut : date de création |
| consentAt | consentAt | date et heure | non |  |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Unicité : cohortId, email.

Index de recherche : userId ; email.

## FinPartnerMessage

Table : `fin_partner_messages`

Commentaire du code : A request for a document, a comment, or an answer (ECR-0288).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| requestId | requestId | texte | oui |  |
| request | — | lien vers FinPartnerRequest (pas une colonne) | oui | lien par requestId ; supprimé avec la fiche liée |
| side | side | texte | oui | 12 caractères au plus |
| kind | kind | texte | oui | 10 caractères au plus |
| body | body | texte | oui | texte long |
| dueAt | dueAt | date et heure | non |  |
| replyToId | replyToId | texte | non |  |
| replyTo | — | lien vers FinPartnerMessage (pas une colonne) | non | lien par replyToId ; suppression : Restrict |
| replies | — | liste de FinPartnerMessage (pas une colonne) | non |  |
| closedAt | closedAt | date et heure | non |  |
| authorId | authorId | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| vaultDocId | vaultDocId | texte | non |  |

Index de recherche : requestId.

## FinPartnerOffer

Table : `fin_partner_offers`

Commentaire du code : P13-05, lot G: an offer of a partner, kept by the administration (ECR-0159, 0160).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| partnerName | partnerName | texte | oui | 160 caractères au plus |
| partnerType | partnerType | texte | oui | 20 caractères au plus |
| title | title | texte | oui | 200 caractères au plus |
| description | description | texte | oui | texte long |
| authorization | authorization | texte | non | 160 caractères au plus |
| verifiedAt | verifiedAt | date et heure | non |  |
| wilayas | wilayas | données structurées (JSON) | oui |  |
| publics | publics | données structurées (JSON) | oui |  |
| conditions | conditions | texte | non | texte long |
| fees | fees | texte | non | 300 caractères au plus |
| sourceUrl | sourceUrl | texte | non | 300 caractères au plus |
| contactEmail | contactEmail | texte | non | 254 caractères au plus |
| validUntil | validUntil | date et heure | non |  |
| amountMin | amountMin | nombre décimal | non |  |
| amountMax | amountMax | nombre décimal | non |  |
| currency | currency | texte | non | 3 caractères au plus |
| durationMaxMonths | durationMaxMonths | nombre entier | non |  |
| active | active | oui / non | oui | par défaut : true |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| requests | — | liste de FinPartnerRequest (pas une colonne) | non |  |
| spaceId | spaceId | texte | non |  |
| space | — | lien vers FinPartnerSpace (pas une colonne) | non | lien par spaceId ; vidé si la fiche liée est supprimée |

## FinPartnerProgram

Table : `fin_partner_programs`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| spaceId | spaceId | texte | oui |  |
| space | — | lien vers FinPartnerSpace (pas une colonne) | oui | lien par spaceId ; supprimé avec la fiche liée |
| name | name | texte | oui | 160 caractères au plus |
| audience | audience | texte | non | 160 caractères au plus |
| objective | objective | texte | non | texte long |
| startsAt | startsAt | date et heure | oui |  |
| endsAt | endsAt | date et heure | non |  |
| budget | budget | nombre décimal | non |  |
| currency | currency | texte | non | 3 caractères au plus |
| milestones | milestones | données structurées (JSON) | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| cohorts | — | liste de FinPartnerCohort (pas une colonne) | non |  |

Index de recherche : spaceId.

## FinPartnerRequest

Table : `fin_partner_requests`

Commentaire du code : P13-05, lot G: a request of an organisation to a partner (ECR-0161).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| offerId | offerId | texte | oui |  |
| offer | — | lien vers FinPartnerOffer (pas une colonne) | oui | lien par offerId ; suppression : Restrict |
| motive | motive | texte | oui | 300 caractères au plus |
| amount | amount | nombre décimal | non |  |
| currency | currency | texte | non | 3 caractères au plus |
| message | message | texte | non | texte long |
| sharedItems | sharedItems | données structurées (JSON) | oui |  |
| consentAt | consentAt | date et heure | oui |  |
| status | status | texte | oui | par défaut : "sent" ; 12 caractères au plus |
| ranking | ranking | texte | non | 12 caractères au plus |
| history | history | données structurées (JSON) | oui |  |
| createdById | createdById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| messages | — | liste de FinPartnerMessage (pas une colonne) | non |  |
| annotations | — | liste de FinPartnerAnnotation (pas une colonne) | non |  |

Index de recherche : businessId ; offerId.

## FinPartnerSpace

Table : `fin_partner_spaces`

Commentaire du code : P13-05, lot I: the own space of a financer, an institution or a crowdfunding platform.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| seatPurchases | — | liste de FinInstitutionPurchase (pas une colonne) | non |  |
| seatLogs | — | liste de FinInstitutionLog (pas une colonne) | non |  |
| ownFormations | — | liste de Formation (pas une colonne) | non |  |
| institutionSessions | — | liste de FinInstitutionSession (pas une colonne) | non |  |
| businessShares | — | liste de FinBusinessShare (pas une colonne) | non |  |
| firmMandates | — | liste de FinFirmMandate (pas une colonne) | non |  |
| firmInvitations | — | liste de FinFirmInvitation (pas une colonne) | non |  |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| name | name | texte | oui | 160 caractères au plus |
| kind | kind | texte | oui | 12 caractères au plus |
| licences | licences | nombre entier | oui | par défaut : 0 |
| anonymityThreshold | anonymityThreshold | nombre entier | oui | par défaut : 5 |
| active | active | oui / non | oui | par défaut : true |
| requireMfa | requireMfa | oui / non | oui | par défaut : false |
| ownBusinessId | ownBusinessId | texte | non |  |
| apiTokens | — | liste de FinFirmApiToken (pas une colonne) | non |  |
| webhooks | — | liste de FinFirmWebhook (pas une colonne) | non |  |
| auditAppointments | — | liste de FinAuditAppointment (pas une colonne) | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| members | — | liste de FinPartnerSpaceMember (pas une colonne) | non |  |
| offers | — | liste de FinPartnerOffer (pas une colonne) | non |  |
| programs | — | liste de FinPartnerProgram (pas une colonne) | non |  |
| campaigns | — | liste de FinBusinessCampaign (pas une colonne) | non |  |
| projectMandates | — | liste de FinProjectFirmMandate (pas une colonne) | non |  |
| portfolioSnapshots | — | liste de FinFirmPortfolioSnapshot (pas une colonne) | non |  |

## FinPartnerSpaceMember

Table : `fin_partner_space_members`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| spaceId | spaceId | texte | oui |  |
| space | — | lien vers FinPartnerSpace (pas une colonne) | oui | lien par spaceId ; supprimé avec la fiche liée |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| role | role | texte | oui | par défaut : "member" ; 12 caractères au plus |
| quality | quality | texte | non | 20 caractères au plus |
| qualityRef | qualityRef | texte | non | 80 caractères au plus |
| qualityVerifiedAt | qualityVerifiedAt | date et heure | non |  |
| qualityVerifiedById | qualityVerifiedById | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Unicité : spaceId, userId.

Index de recherche : userId.

## FinPayrollCorrection

Table : `fin_payroll_corrections`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| slipId | slipId | texte | oui |  |
| slip | — | lien vers FinPayrollSlip (pas une colonne) | oui | lien par slipId ; supprimé avec la fiche liée |
| version | version | nombre entier | oui |  |
| reason | reason | texte | oui | 300 caractères au plus |
| variables | variables | données structurées (JSON) | oui |  |
| figures | figures | données structurées (JSON) | oui |  |
| deltas | deltas | données structurées (JSON) | oui |  |
| createdById | createdById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Unicité : slipId, version.

## FinPayrollRectifyRequest

Table : `fin_payroll_rectify_requests`

Commentaire du code : MES-0551 (24/12): a validated payslip is never rewritten — it is corrected by a versioned correction (bulletin rectificatif): the new variables, the figures recomputed with the run's rules, and the differences with the version before. SRV-0039 (24/12): the employee's right to have their bulletin rectified. The person asks from « Mes bulletins »; a payroll manager answers — treated (with the version of the corrective bulletin) or refused (with its reason).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| slipId | slipId | texte | oui |  |
| slip | — | lien vers FinPayrollSlip (pas une colonne) | oui | lien par slipId ; supprimé avec la fiche liée |
| userId | userId | texte | oui |  |
| motive | motive | texte | oui | 500 caractères au plus |
| status | status | texte | oui | par défaut : "open" ; 12 caractères au plus |
| answer | answer | texte | non | 500 caractères au plus |
| correctionVer | correctionVer | nombre entier | non |  |
| answeredById | answeredById | texte | non |  |
| answeredAt | answeredAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : businessId, status ; slipId.

## FinPayrollRun

Table : `fin_payroll_runs`

Commentaire du code : P13-05, lot G, second part: the monthly payroll run (ECR-0268), on default rules until confirmed (provisional), validated by another person.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| period | period | texte | oui | 7 caractères au plus |
| status | status | texte | oui | par défaut : "draft" ; 12 caractères au plus |
| provisional | provisional | oui / non | oui | par défaut : true |
| rules | rules | données structurées (JSON) | oui |  |
| preparedById | preparedById | texte | oui |  |
| validatedById | validatedById | texte | non |  |
| validatedAt | validatedAt | date et heure | non |  |
| controlledById | controlledById | texte | non |  |
| controlledAt | controlledAt | date et heure | non |  |
| controlNote | controlNote | texte | non | 300 caractères au plus |
| closedAt | closedAt | date et heure | non |  |
| frozenTotals | frozenTotals | données structurées (JSON) | non |  |
| version | version | nombre entier | oui | par défaut : 1 |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| slips | — | liste de FinPayrollSlip (pas une colonne) | non |  |

Unicité : businessId, period.

## FinPayrollSlip

Table : `fin_payroll_slips`

Commentaire du code : One bulletin: the month's variables and what the engine computed (ECR-0266, 0267).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| runId | runId | texte | oui |  |
| run | — | lien vers FinPayrollRun (pas une colonne) | oui | lien par runId ; supprimé avec la fiche liée |
| employeeId | employeeId | texte | oui |  |
| employee | — | lien vers FinBusinessEmployee (pas une colonne) | oui | lien par employeeId ; suppression : Restrict |
| baseSalary | baseSalary | nombre décimal | oui | par défaut : 0 |
| overtime | overtime | nombre décimal | oui | par défaut : 0 |
| bonuses | bonuses | nombre décimal | oui | par défaut : 0 |
| nonContributable | nonContributable | nombre décimal | oui | par défaut : 0 |
| absenceDeduction | absenceDeduction | nombre décimal | oui | par défaut : 0 |
| netDeductions | netDeductions | nombre décimal | oui | par défaut : 0 |
| irregularBonuses | irregularBonuses | nombre décimal | oui | par défaut : 0 |
| irgIrregular | irgIrregular | nombre décimal | oui | par défaut : 0 |
| overtimeHours | overtimeHours | nombre décimal | oui | par défaut : 0 |
| nightHours | nightHours | nombre décimal | oui | par défaut : 0 |
| holidayHours | holidayHours | nombre décimal | oui | par défaut : 0 |
| gross | gross | nombre décimal | oui | par défaut : 0 |
| contributionBase | contributionBase | nombre décimal | oui | par défaut : 0 |
| employeeContrib | employeeContrib | nombre décimal | oui | par défaut : 0 |
| taxable | taxable | nombre décimal | oui | par défaut : 0 |
| irg | irg | nombre décimal | oui | par défaut : 0 |
| net | net | nombre décimal | oui | par défaut : 0 |
| employerContrib | employerContrib | nombre décimal | oui | par défaut : 0 |
| socialWorks | socialWorks | nombre décimal | oui | par défaut : 0 |
| employerCost | employerCost | nombre décimal | oui | par défaut : 0 |
| anomalies | anomalies | données structurées (JSON) | oui |  |
| note | note | texte | non | 300 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| corrections | — | liste de FinPayrollCorrection (pas une colonne) | non |  |
| rectifyRequests | — | liste de FinPayrollRectifyRequest (pas une colonne) | non |  |

Unicité : runId, employeeId.

Index de recherche : employeeId.

## FinPayslip

Table : `fin_payslips`

Commentaire du code : A payslip the person chose to keep (P8-15, the client's answer D5: « historique »). Kept only with their explicit consent — P4-14 kept none, a payslip being sensitive. The lines as typed, and what the decoder made of them; the net feeds the monthly income only when the person confirms.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| period | period | texte | non | 20 caractères au plus |
| lines | lines | données structurées (JSON) | oui |  |
| gross | gross | nombre décimal | oui |  |
| value | value | nombre décimal | oui |  |
| declaredNet | declaredNet | nombre décimal | non |  |
| currency | currency | texte | oui | par défaut : "DZD" ; 3 caractères au plus |
| scope | scope | texte | oui | par défaut : "personal" ; 20 caractères au plus |
| source | source | texte | oui | 20 caractères au plus |
| status | status | texte | oui | 20 caractères au plus |
| confidence | confidence | texte | non | 10 caractères au plus |
| consentUses | consentUses | données structurées (JSON) | oui | par défaut : "[]" |
| effectiveAt | effectiveAt | date et heure | oui | par défaut : date de création |
| collectedAt | collectedAt | date et heure | oui | par défaut : date de création |
| version | version | nombre entier | oui | par défaut : 1 |
| deletedAt | deletedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : userId, deletedAt.

## FinPretest

Table : `fin_pretests`

Commentaire du code : The entry test of a path: one question per module, drawn from its bank. `questions`: [{ questionId, moduleId }]; `exempted`: the module ids exempted.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| formationId | formationId | texte | oui |  |
| formation | — | lien vers Formation (pas une colonne) | oui | lien par formationId ; supprimé avec la fiche liée |
| questions | questions | données structurées (JSON) | oui |  |
| score | score | nombre entier | non |  |
| exempted | exempted | données structurées (JSON) | non |  |
| startedAt | startedAt | date et heure | oui | par défaut : date de création |
| submittedAt | submittedAt | date et heure | non |  |

Index de recherche : userId, formationId.

## FinProfileTransition

Table : `fin_profile_transitions`

Commentaire du code : ---- FINCLUDIA publics (P3-18) ------------------------------------------------ Changing public is proposed, never forced: a user switches by their own action (ex. "étudiant" -> "jeune actif" at the first salary), and every switch is kept here so the account's own history is never lost.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| fromPublic | fromPublic | texte | non |  |
| toPublic | toPublic | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : userId, createdAt.

## FinProjectAllocation

Table : `fin_project_allocations`

Commentaire du code : test.txt V2-T: an existing invoice or payment allocated to a project (and a work package); never rewritten, reversed.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| projectId | projectId | texte | oui |  |
| project | — | lien vers FinBusinessProject (pas une colonne) | oui | lien par projectId ; supprimé avec la fiche liée |
| workPackageId | workPackageId | texte | non |  |
| sourceKind | sourceKind | texte | oui | 10 caractères au plus |
| sourceId | sourceId | texte | oui |  |
| amount | amount | nombre décimal | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| importKey | importKey | texte | non | 80 caractères au plus |
| status | status | texte | oui | par défaut : "active" ; 10 caractères au plus |
| note | note | texte | non | 300 caractères au plus |
| authorId | authorId | texte | oui |  |
| reversedAt | reversedAt | date et heure | non |  |
| reversedById | reversedById | texte | non |  |
| reverseReason | reverseReason | texte | non | 300 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Unicité : projectId, importKey.

Index de recherche : projectId ; sourceKind, sourceId.

## FinProjectChange

Table : `fin_project_changes`

Commentaire du code : test.txt V2-S: a change request; a new reference exists only once it is approved.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| projectId | projectId | texte | oui |  |
| project | — | lien vers FinBusinessProject (pas une colonne) | oui | lien par projectId ; supprimé avec la fiche liée |
| number | number | nombre entier | oui |  |
| title | title | texte | oui | 160 caractères au plus |
| reason | reason | texte | oui | 600 caractères au plus |
| impacts | impacts | données structurées (JSON) | non |  |
| proposal | proposal | données structurées (JSON) | non |  |
| status | status | texte | oui | par défaut : "submitted" ; 10 caractères au plus |
| requestedById | requestedById | texte | oui |  |
| decidedById | decidedById | texte | non |  |
| decidedAt | decidedAt | date et heure | non |  |
| decisionNote | decisionNote | texte | non | 300 caractères au plus |
| approvals | approvals | données structurées (JSON) | non |  |
| oldVersion | oldVersion | nombre entier | oui |  |
| newVersion | newVersion | nombre entier | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Unicité : projectId, number.

Index de recherche : projectId.

## FinProjectFirmMandate

Table : `fin_project_firm_mandates`

Commentaire du code : QUESTIONS_AU_CLIENT point 9 (2026-12-22): a firm's mandate limited to one project; it ends by itself at its end date.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| projectId | projectId | texte | oui |  |
| project | — | lien vers FinBusinessProject (pas une colonne) | oui | lien par projectId ; supprimé avec la fiche liée |
| spaceId | spaceId | texte | oui |  |
| space | — | lien vers FinPartnerSpace (pas une colonne) | oui | lien par spaceId ; supprimé avec la fiche liée |
| purpose | purpose | texte | oui | 20 caractères au plus |
| startsAt | startsAt | date et heure | oui |  |
| endsAt | endsAt | date et heure | oui |  |
| revokedAt | revokedAt | date et heure | non |  |
| grantedById | grantedById | texte | oui |  |
| assignees | assignees | données structurées (JSON) | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : projectId ; spaceId.

## FinProjectFundingFollowup

Table : `fin_project_funding_followups`

Commentaire du code : TST-00174: what the funder expects after the money (a report, a covenant, a use of funds, a repayment).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| fundingId | fundingId | texte | oui |  |
| funding | — | lien vers FinBusinessProjectFunding (pas une colonne) | oui | lien par fundingId ; supprimé avec la fiche liée |
| kind | kind | texte | oui | 14 caractères au plus |
| label | label | texte | oui | 200 caractères au plus |
| dueAt | dueAt | date et heure | oui |  |
| status | status | texte | oui | par défaut : "open" ; 8 caractères au plus |
| doneAt | doneAt | date et heure | non |  |
| evidence | evidence | texte | non | 300 caractères au plus |
| createdById | createdById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : fundingId.

## FinProjectFundingSnapshot

Table : `fin_project_funding_snapshots`

Commentaire du code : A verified, frozen picture of a funding at a date, with its SHA-256.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| fundingId | fundingId | texte | oui |  |
| funding | — | lien vers FinBusinessProjectFunding (pas une colonne) | oui | lien par fundingId ; supprimé avec la fiche liée |
| takenAt | takenAt | date et heure | oui | par défaut : date de création |
| figures | figures | données structurées (JSON) | oui |  |
| fingerprint | fingerprint | texte | oui | 64 caractères au plus |
| createdById | createdById | texte | oui |  |

Index de recherche : fundingId.

## FinProjectGuest

Table : `fin_project_guests`

Commentaire du code : test.txt D9 (2026-12-22): a guest of one project — « controller » (PRT-032, the mandated independent controller: accepts or refuses a proof, asks for a correction, reports) or « financer » (PRT-019: reads the project and returns a status; the platform grants nothing). No account: the link's secret only, shown once. Every action is kept.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| projectId | projectId | texte | oui |  |
| project | — | lien vers FinBusinessProject (pas une colonne) | oui | lien par projectId ; supprimé avec la fiche liée |
| role | role | texte | oui | 12 caractères au plus |
| name | name | texte | oui | 160 caractères au plus |
| organisation | organisation | texte | non | 160 caractères au plus |
| email | email | texte | non | 190 caractères au plus |
| purpose | purpose | texte | oui | 200 caractères au plus |
| tokenHash | tokenHash | texte | oui | unique ; 64 caractères au plus |
| consentAt | consentAt | date et heure | oui |  |
| expiresAt | expiresAt | date et heure | oui |  |
| revokedAt | revokedAt | date et heure | non |  |
| independenceAt | independenceAt | date et heure | non |  |
| independenceText | independenceText | texte | non | 600 caractères au plus |
| createdById | createdById | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| actions | — | liste de FinProjectGuestAction (pas une colonne) | non |  |

Index de recherche : projectId.

## FinProjectGuestAction

Table : `fin_project_guest_actions`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| guestId | guestId | texte | oui |  |
| guest | — | lien vers FinProjectGuest (pas une colonne) | oui | lien par guestId ; supprimé avec la fiche liée |
| expenseId | expenseId | texte | non |  |
| kind | kind | texte | oui | 14 caractères au plus |
| status | status | texte | non | 20 caractères au plus |
| note | note | texte | non | 500 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : guestId.

## FinProjectHseItem

Table : `fin_project_hse_items`

Commentaire du code : QUESTIONS_AU_CLIENT point 7 (2026-12-22): the HSE register of a project — risk, inspection, non-conformity, authorization.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| projectId | projectId | texte | oui |  |
| project | — | lien vers FinBusinessProject (pas une colonne) | oui | lien par projectId ; supprimé avec la fiche liée |
| kind | kind | texte | oui | 14 caractères au plus |
| label | label | texte | oui | 200 caractères au plus |
| category | category | texte | non | 20 caractères au plus |
| measure | measure | texte | non | 1000 caractères au plus |
| heldAt | heldAt | date et heure | non |  |
| result | result | texte | non | 500 caractères au plus |
| severity | severity | texte | non | 6 caractères au plus |
| correctiveAction | correctiveAction | texte | non | 1000 caractères au plus |
| expiresAt | expiresAt | date et heure | non |  |
| status | status | texte | oui | par défaut : "open" ; 6 caractères au plus |
| closedAt | closedAt | date et heure | non |  |
| createdById | createdById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : projectId, kind.

## FinProjectMissionInvoice

Table : `fin_project_mission_invoices`

Commentaire du code : TST-00084: an invoice of a professional's mission (a project), optionally the milestone it bills.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| projectId | projectId | texte | oui |  |
| project | — | lien vers FinBusinessProject (pas une colonne) | oui | lien par projectId ; supprimé avec la fiche liée |
| documentId | documentId | texte | oui | unique |
| document | — | lien vers FinBusinessDocument (pas une colonne) | oui | lien par documentId ; supprimé avec la fiche liée |
| milestoneId | milestoneId | texte | non |  |
| milestone | — | lien vers FinBusinessProjectMilestone (pas une colonne) | non | lien par milestoneId ; vidé si la fiche liée est supprimée |
| createdById | createdById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : projectId ; milestoneId.

## FinProjectObligation

Table : `fin_project_obligations`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| projectId | projectId | texte | oui |  |
| project | — | lien vers FinBusinessProject (pas une colonne) | oui | lien par projectId ; supprimé avec la fiche liée |
| ruleKey | ruleKey | texte | oui | 120 caractères au plus |
| period | period | texte | oui | 20 caractères au plus |
| trigger | trigger | texte | oui | 80 caractères au plus |
| label | label | texte | oui | 200 caractères au plus |
| dueAt | dueAt | date et heure | non |  |
| state | state | texte | oui | par défaut : "to_check" ; 12 caractères au plus |
| notApplicableReason | notApplicableReason | texte | non | 300 caractères au plus |
| pieceKey | pieceKey | texte | non | 120 caractères au plus |
| officialStatus | officialStatus | texte | non | 12 caractères au plus |
| officialRef | officialRef | texte | non | 200 caractères au plus |
| officialAt | officialAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Unicité : projectId, ruleKey, period, trigger.

Index de recherche : projectId.

## FinProjectPiece

Table : `fin_project_pieces`

Commentaire du code : test.txt V2-E: the pieces of a project, one row per version, and its obligations, one per rule, period and trigger.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| projectId | projectId | texte | oui |  |
| project | — | lien vers FinBusinessProject (pas une colonne) | oui | lien par projectId ; supprimé avec la fiche liée |
| pieceKey | pieceKey | texte | oui | 120 caractères au plus |
| version | version | nombre entier | oui | par défaut : 1 |
| label | label | texte | oui | 200 caractères au plus |
| authorId | authorId | texte | oui |  |
| confidentiality | confidentiality | texte | oui | par défaut : "internal" ; 12 caractères au plus |
| state | state | texte | oui | par défaut : "draft" ; 12 caractères au plus |
| proofRef | proofRef | texte | non | 200 caractères au plus |
| note | note | texte | non | 300 caractères au plus |
| fileKey | fileKey | texte | non | 255 caractères au plus |
| fileName | fileName | texte | non | 255 caractères au plus |
| fileMime | fileMime | texte | non | 100 caractères au plus |
| fileKind | fileKind | texte | non | 12 caractères au plus |
| fileSize | fileSize | nombre entier | non |  |
| fileSha256 | fileSha256 | texte | non | 64 caractères au plus |
| submittedAt | submittedAt | date et heure | non |  |
| acceptedAt | acceptedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Unicité : projectId, pieceKey, version.

Index de recherche : projectId.

## FinProjectReview

Table : `fin_project_reviews`

Commentaire du code : test.txt V2-Q: a review and its decision (continue, pivot, defer, stop); one row each, never rewritten.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| projectId | projectId | texte | oui |  |
| project | — | lien vers FinBusinessProject (pas une colonne) | oui | lien par projectId ; supprimé avec la fiche liée |
| kind | kind | texte | oui | 10 caractères au plus |
| decision | decision | texte | oui | 10 caractères au plus |
| reason | reason | texte | oui | 600 caractères au plus |
| evidence | evidence | texte | non | 300 caractères au plus |
| impacts | impacts | données structurées (JSON) | non |  |
| actions | actions | données structurées (JSON) | non |  |
| changeId | changeId | texte | non | 36 caractères au plus |
| authorId | authorId | texte | oui |  |
| decidedAt | decidedAt | date et heure | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : projectId, decidedAt.

## FinProjectTask

Table : `fin_project_tasks`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| projectId | projectId | texte | oui |  |
| project | — | lien vers FinBusinessProject (pas une colonne) | oui | lien par projectId ; supprimé avec la fiche liée |
| workPackageId | workPackageId | texte | non |  |
| workPackage | — | lien vers FinProjectWorkPackage (pas une colonne) | non | lien par workPackageId ; vidé si la fiche liée est supprimée |
| title | title | texte | oui | 200 caractères au plus |
| ownerName | ownerName | texte | non | 160 caractères au plus |
| validatorName | validatorName | texte | non | 160 caractères au plus |
| ownerId | ownerId | texte | non | 191 caractères au plus |
| validatorId | validatorId | texte | non | 191 caractères au plus |
| activityId | activityId | texte | non | 40 caractères au plus |
| priority | priority | texte | oui | par défaut : "normal" ; 10 caractères au plus |
| weight | weight | nombre décimal | oui | par défaut : 1 |
| durationDays | durationDays | nombre décimal | non |  |
| effortHours | effortHours | nombre décimal | non |  |
| proofRef | proofRef | texte | non | 200 caractères au plus |
| status | status | texte | oui | par défaut : "todo" ; 10 caractères au plus |
| statusNote | statusNote | texte | non | 300 caractères au plus |
| links | links | données structurées (JSON) | non |  |
| acceptedAt | acceptedAt | date et heure | non |  |
| recurrenceKey | recurrenceKey | texte | non | 120 caractères au plus |
| dependsOn | dependsOn | données structurées (JSON) | non |  |
| position | position | nombre entier | oui | par défaut : 0 |
| version | version | nombre entier | oui | par défaut : 1 |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Unicité : projectId, recurrenceKey.

Index de recherche : projectId, status ; workPackageId.

## FinProjectWorkPackage

Table : `fin_project_work_packages`

Commentaire du code : test.txt V2-D (2026-12-23): the work breakdown of a project (a package carries a deliverable) and its tasks (Kanban).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| projectId | projectId | texte | oui |  |
| project | — | lien vers FinBusinessProject (pas une colonne) | oui | lien par projectId ; supprimé avec la fiche liée |
| parentId | parentId | texte | non |  |
| parent | — | lien vers FinProjectWorkPackage (pas une colonne) | non | lien par parentId ; vidé si la fiche liée est supprimée |
| children | — | liste de FinProjectWorkPackage (pas une colonne) | non |  |
| title | title | texte | oui | 160 caractères au plus |
| deliverable | deliverable | texte | non | 300 caractères au plus |
| ownerName | ownerName | texte | non | 160 caractères au plus |
| ownerId | ownerId | texte | non | 191 caractères au plus |
| acceptance | acceptance | texte | non | 300 caractères au plus |
| targetCost | targetCost | nombre décimal | non |  |
| position | position | nombre entier | oui | par défaut : 0 |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| tasks | — | liste de FinProjectTask (pas une colonne) | non |  |

Index de recherche : projectId ; parentId.

## FinProvision

Table : `fin_provisions`

Commentaire du code : Money set aside month by month for a dated expense: school fees in September, an insurance premium in March (the client's « provisions de dépenses annuelles ou d'études »). A provision NEVER creates a realised expense — the client says so explicitly. `provisioned` is what has been put aside so far, and F045 computes what is left to put aside per month; neither is a movement, and neither enters a total of what was spent.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| label | label | texte | oui | 80 caractères au plus |
| categoryId | categoryId | texte | non |  |
| category | — | lien vers FinCategory (pas une colonne) | non | lien par categoryId ; vidé si la fiche liée est supprimée |
| value | value | nombre décimal | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| provisioned | provisioned | nombre décimal | oui | par défaut : 0 |
| targetDate | targetDate | date et heure | oui |  |
| reminderDays | reminderDays | données structurées (JSON) | oui | par défaut : "[7, 1]" |
| note | note | texte | non | 300 caractères au plus |
| scope | scope | texte | oui | par défaut : "personal" ; 20 caractères au plus |
| source | source | texte | oui | 20 caractères au plus |
| sourceRef | sourceRef | texte | non | 200 caractères au plus |
| status | status | texte | oui | 20 caractères au plus |
| confidence | confidence | texte | non | 10 caractères au plus |
| consentUses | consentUses | données structurées (JSON) | oui | par défaut : "[]" |
| effectiveAt | effectiveAt | date et heure | oui | par défaut : date de création |
| collectedAt | collectedAt | date et heure | oui | par défaut : date de création |
| version | version | nombre entier | oui | par défaut : 1 |
| archivedAt | archivedAt | date et heure | non |  |
| deletedAt | deletedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : userId, targetDate ; categoryId.

## FinPushSubscription

Table : `fin_push_subscriptions`

Commentaire du code : A browser that agreed to receive the person's notifications (P8-24, Web Push). One row per browser; the endpoint is the push service's own address for it and is secret enough that it is never sent to anybody else. Removed the moment the push service says the browser is gone (404 / 410) or the person turns it off.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| endpoint | endpoint | texte | oui | unique ; 700 caractères au plus |
| p256dh | p256dh | texte | oui | 200 caractères au plus |
| auth | auth | texte | oui | 100 caractères au plus |
| label | label | texte | oui | 80 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| lastSentAt | lastSentAt | date et heure | non |  |

Index de recherche : userId.

## FinRatioLimit

Table : `fin_ratio_limits`

Commentaire du code : test.txt E4 (2026-12-22) — ECR-0092 « Ratios de performance »: « Ratio franchit limite paramétrable : alerte ». One optional lower and upper limit per ratio, set by the organisation itself — no universal threshold is supplied.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| ratio | ratio | texte | oui | 40 caractères au plus |
| min | min | nombre décimal | non |  |
| max | max | nombre décimal | non |  |
| updatedById | updatedById | texte | non |  |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Unicité : businessId, ratio.

## FinRecurrence

Table : `fin_recurrences`

Commentaire du code : ---- FINCLUDIA calendar and recurring expenses (P6-07) ----------------------- Two tables, and deliberately NOT a third: a planned payment is already a movement marked `planned` in `fin_transactions` (P6-04), so the calendar reads it there. Copying planned events into their own table would be the double counting the client forbids — one row, one reading, « Marquer payé » flips it to real in place. A recurring expense or income the person confirmed: a subscription, a rent, a salary. Detection (ALG-04) only ever PROPOSES one; nothing is created without an explicit confirmation, and nothing is ever cancelled on anybody's behalf (« jamais de résiliation automatique » — this table has no notion of terminating a contract, only of no longer tracking it).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| label | label | texte | oui | 80 caractères au plus |
| incomeId | incomeId | texte | non | 191 caractères au plus |
| categoryId | categoryId | texte | non |  |
| category | — | lien vers FinCategory (pas une colonne) | non | lien par categoryId ; vidé si la fiche liée est supprimée |
| kind | kind | texte | oui | 10 caractères au plus |
| value | value | nombre décimal | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| frequency | frequency | texte | oui | 20 caractères au plus |
| nextDate | nextDate | date et heure | oui |  |
| endDate | endDate | date et heure | non |  |
| reminderDays | reminderDays | données structurées (JSON) | oui | par défaut : "[7, 1]" |
| detected | detected | oui / non | oui | par défaut : false |
| accountId | accountId | texte | non |  |
| account | — | lien vers FinAccount (pas une colonne) | non | lien par accountId ; vidé si la fiche liée est supprimée |
| creationMode | creationMode | texte | oui | par défaut : "confirm" ; 12 caractères au plus |
| weekendRule | weekendRule | texte | oui | par défaut : "previous" ; 10 caractères au plus |
| fundsNextMonth | fundsNextMonth | oui / non | oui | par défaut : false |
| occurrences | — | liste de FinOccurrence (pas une colonne) | non |  |
| note | note | texte | non | 300 caractères au plus |
| scope | scope | texte | oui | par défaut : "personal" ; 20 caractères au plus |
| source | source | texte | oui | 20 caractères au plus |
| sourceRef | sourceRef | texte | non | 200 caractères au plus |
| status | status | texte | oui | 20 caractères au plus |
| confidence | confidence | texte | non | 10 caractères au plus |
| consentUses | consentUses | données structurées (JSON) | oui | par défaut : "[]" |
| effectiveAt | effectiveAt | date et heure | oui | par défaut : date de création |
| collectedAt | collectedAt | date et heure | oui | par défaut : date de création |
| version | version | nombre entier | oui | par défaut : 1 |
| archivedAt | archivedAt | date et heure | non |  |
| deletedAt | deletedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : userId, nextDate ; categoryId ; incomeId.

## FinRegBulletin

Table : `fin_reg_bulletins`

Commentaire du code : ECR-0299: the bulletins sent, and which rules they carried.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| title | title | texte | oui | 200 caractères au plus |
| intro | intro | texte | non | texte long |
| ruleIds | ruleIds | données structurées (JSON) | oui |  |
| sentById | sentById | texte | oui |  |
| recipients | recipients | nombre entier | oui | par défaut : 0 |
| sentAt | sentAt | date et heure | oui | par défaut : date de création |

## FinRegEvent

Table : `fin_reg_events`

Commentaire du code : The journal of a rule: who wrote, submitted, approved, rejected, published.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| ruleId | ruleId | texte | oui |  |
| rule | — | lien vers FinRegRule (pas une colonne) | oui | lien par ruleId ; supprimé avec la fiche liée |
| actorId | actorId | texte | oui |  |
| action | action | texte | oui | 20 caractères au plus |
| comment | comment | texte | non | 500 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : ruleId, createdAt.

## FinRegParamEvent

Table : `fin_reg_param_events`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| versionId | versionId | texte | oui |  |
| version | — | lien vers FinRegParamVersion (pas une colonne) | oui | lien par versionId ; supprimé avec la fiche liée |
| actorId | actorId | texte | oui |  |
| action | action | texte | oui | 16 caractères au plus |
| comment | comment | texte | non | 500 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : versionId.

## FinRegParamVersion

Table : `fin_reg_param_versions`

Commentaire du code : R60-5 (SRV-0019, 0034, 0056, 0095, 0111, 0128, 0149, 0192): each regulatory value (barème) as a dated version that goes through four steps — project, legal review, approval, publication — by distinct people, and can be rolled back with a reason. draft \| review \| reviewed \| approved \| published \| rejected \| rolled_back

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| key | key | texte | oui | 20 caractères au plus |
| version | version | nombre entier | oui |  |
| value | value | texte | oui | 500 caractères au plus |
| effectiveFrom | effectiveFrom | date et heure | oui |  |
| source | source | texte | non | 300 caractères au plus |
| sourceRef | sourceRef | texte | non | 200 caractères au plus |
| note | note | texte | non | 500 caractères au plus |
| status | status | texte | oui | par défaut : "draft" ; 12 caractères au plus |
| authorId | authorId | texte | oui |  |
| reviewerId | reviewerId | texte | non |  |
| reviewedAt | reviewedAt | date et heure | non |  |
| approverId | approverId | texte | non |  |
| approvedAt | approvedAt | date et heure | non |  |
| publisherId | publisherId | texte | non |  |
| publishedAt | publishedAt | date et heure | non |  |
| rejectedReason | rejectedReason | texte | non | 500 caractères au plus |
| rolledBackById | rolledBackById | texte | non |  |
| rolledBackAt | rolledBackAt | date et heure | non |  |
| rollbackReason | rollbackReason | texte | non | 500 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| events | — | liste de FinRegParamEvent (pas une colonne) | non |  |

Unicité : key, version.

Index de recherche : key, status.

## FinRegReceipt

Table : `fin_reg_receipts`

Commentaire du code : ECR-0148: « accusé de lecture distinct de déclaration ou conformité accomplie ».

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| ruleId | ruleId | texte | oui |  |
| rule | — | lien vers FinRegRule (pas une colonne) | oui | lien par ruleId ; supprimé avec la fiche liée |
| userId | userId | texte | oui |  |
| readAt | readAt | date et heure | oui | par défaut : date de création |

Unicité : ruleId, userId.

## FinRegRule

Table : `fin_reg_rules`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| ruleKey | ruleKey | texte | oui | 20 caractères au plus |
| version | version | nombre entier | oui | par défaut : 1 |
| previousId | previousId | texte | non |  |
| reference | reference | texte | oui | 200 caractères au plus |
| article | article | texte | non | 120 caractères au plus |
| title | title | texte | oui | 200 caractères au plus |
| summary | summary | texte | oui | texte long |
| theme | theme | texte | oui | 20 caractères au plus |
| sourceId | sourceId | texte | non |  |
| source | — | lien vers FinRegSource (pas une colonne) | non | lien par sourceId ; vidé si la fiche liée est supprimée |
| sourceUrl | sourceUrl | texte | non | 500 caractères au plus |
| publishedOn | publishedOn | date et heure | non |  |
| effectiveFrom | effectiveFrom | date et heure | non |  |
| effectiveTo | effectiveTo | date et heure | non |  |
| publics | publics | données structurées (JSON) | oui |  |
| wilayas | wilayas | données structurées (JSON) | oui |  |
| conditions | conditions | données structurées (JSON) | non |  |
| status | status | texte | oui | par défaut : "draft" ; 12 caractères au plus |
| authorId | authorId | texte | oui |  |
| firstApproverId | firstApproverId | texte | non |  |
| firstApprovedAt | firstApprovedAt | date et heure | non |  |
| secondApproverId | secondApproverId | texte | non |  |
| secondApprovedAt | secondApprovedAt | date et heure | non |  |
| publishedAt | publishedAt | date et heure | non |  |
| publishedById | publishedById | texte | non |  |
| rejectedReason | rejectedReason | texte | non | 500 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| events | — | liste de FinRegEvent (pas une colonne) | non |  |
| receipts | — | liste de FinRegReceipt (pas une colonne) | non |  |

Unicité : ruleKey, version.

Index de recherche : status, effectiveFrom.

## FinRegSource

Table : `fin_reg_sources`

Commentaire du code : ---- R25 (2026-12-01): veille réglementaire ---------------------------------- The client's « Veille & conformité » (ECR-0144 to ECR-0148, ECR-0295 to ECR-0300): the official sources, the rules read from them, a human review with two approvers who are not the author (DRT-013, SRV-0134), then the publication — and only a published rule is ever shown to an organisation.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| name | name | texte | oui | 160 caractères au plus |
| authority | authority | texte | oui | 120 caractères au plus |
| url | url | texte | oui | 500 caractères au plus |
| frequencyDays | frequencyDays | nombre entier | oui | par défaut : 30 |
| lastCheckedAt | lastCheckedAt | date et heure | non |  |
| checkedById | checkedById | texte | non |  |
| contentHash | contentHash | texte | non | 64 caractères au plus |
| collectedAt | collectedAt | date et heure | non |  |
| changedAt | changedAt | date et heure | non |  |
| collectError | collectError | texte | non | 200 caractères au plus |
| active | active | oui / non | oui | par défaut : true |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| rules | — | liste de FinRegRule (pas une colonne) | non |  |

## FinRegSubscription

Table : `fin_reg_subscriptions`

Commentaire du code : ECR-0298: the personalised regulatory newsletter — themes, by email or not, with the consent and its date.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui | unique |
| themes | themes | données structurées (JSON) | oui |  |
| email | email | oui / non | oui | par défaut : false |
| consentAt | consentAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

## FinRiskMapEntry

Table : `fin_risk_map_entries`

Commentaire du code : test.txt E3 (2026-12-22): the risk map of the PME (ECR-0102). The probability is a number the person documents (its basis is required); the impact is an estimated amount; the exposure is their product — no universal threshold: the organisation says from which amount a risk is critical for it.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| family | family | texte | oui | 12 caractères au plus |
| title | title | texte | oui | 160 caractères au plus |
| probability | probability | nombre entier | oui |  |
| basis | basis | texte | oui | 250 caractères au plus |
| impactAmount | impactAmount | nombre décimal | oui |  |
| ownerUserId | ownerUserId | texte | non |  |
| actionPlan | actionPlan | texte | non | 250 caractères au plus |
| status | status | texte | oui | par défaut : "open" ; 8 caractères au plus |
| reviewAt | reviewAt | date et heure | non |  |
| closedAt | closedAt | date et heure | non |  |
| createdById | createdById | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : businessId, status.

## FinRiskMapSetting

Table : `fin_risk_map_settings`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| businessId | businessId | texte | oui | identifiant |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| criticalAmount | criticalAmount | nombre décimal | non |  |
| updatedById | updatedById | texte | non |  |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

## FinSettlement

Table : `fin_settlements`

Commentaire du code : A settlement one member declares having made to another. DECLARATIVE ONLY: no payment integration, and nothing here moves any money.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| spaceId | spaceId | texte | oui |  |
| space | — | lien vers FinSpace (pas une colonne) | oui | lien par spaceId ; supprimé avec la fiche liée |
| fromId | fromId | texte | oui |  |
| from | — | lien vers FinSpaceMember (pas une colonne) | oui | lien par fromId ; supprimé avec la fiche liée |
| toId | toId | texte | oui |  |
| to | — | lien vers FinSpaceMember (pas une colonne) | oui | lien par toId ; supprimé avec la fiche liée |
| value | value | nombre décimal | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| settledAt | settledAt | date et heure | oui |  |
| note | note | texte | non | 300 caractères au plus |
| recordedById | recordedById | texte | oui |  |
| recordedBy | — | lien vers FinSpaceMember (pas une colonne) | oui | lien par recordedById ; supprimé avec la fiche liée |
| transferId | transferId | texte | non | 36 caractères au plus |
| source | source | texte | oui | 20 caractères au plus |
| status | status | texte | oui | 20 caractères au plus |
| deletedAt | deletedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : spaceId, settledAt ; fromId ; toId.

## FinSharedExpense

Table : `fin_shared_expenses`

Commentaire du code : ---- FINCLUDIA shared expenses and settlements (P6-14) ----------------------- Screens P02 and P03, F041 / F042 / F043 and ALG-02. Everything lives inside a shared space (P6-13), in that space's currency: the engine never converts without a dated rate, so a space that mixed currencies could not total anything. A settlement is DECLARATIVE. Nothing in FINCLUDIA moves money — the client is explicit about it — so this table records what people say they have settled between themselves, and nothing else.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| spaceId | spaceId | texte | oui |  |
| space | — | lien vers FinSpace (pas une colonne) | oui | lien par spaceId ; supprimé avec la fiche liée |
| payerId | payerId | texte | oui |  |
| payer | — | lien vers FinSpaceMember (pas une colonne) | oui | lien par payerId ; supprimé avec la fiche liée |
| label | label | texte | oui | 80 caractères au plus |
| value | value | nombre décimal | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| occurredAt | occurredAt | date et heure | oui |  |
| splitMode | splitMode | texte | oui | 30 caractères au plus |
| categoryId | categoryId | texte | non |  |
| category | — | lien vers FinCategory (pas une colonne) | non | lien par categoryId ; vidé si la fiche liée est supprimée |
| note | note | texte | non | 300 caractères au plus |
| lifecycle | lifecycle | texte | oui | par défaut : "done" ; 12 caractères au plus |
| cancelledAt | cancelledAt | date et heure | non |  |
| usageUnit | usageUnit | texte | non | 30 caractères au plus |
| collectiveCategory | collectiveCategory | texte | non | 8 caractères au plus |
| subCategory | subCategory | texte | non | 40 caractères au plus |
| receipt | — | lien vers Media (pas une colonne) | non |  |
| advanceTransferId | advanceTransferId | texte | non | 36 caractères au plus |
| advanceOriginalValue | advanceOriginalValue | nombre décimal | non |  |
| personalCreated | personalCreated | oui / non | oui | par défaut : false |
| personalTransactionId | personalTransactionId | texte | non | unique |
| personalTransaction | — | lien vers FinTransaction (pas une colonne) | non | lien par personalTransactionId ; vidé si la fiche liée est supprimée |
| recordedById | recordedById | texte | oui |  |
| recordedBy | — | lien vers FinSpaceMember (pas une colonne) | oui | lien par recordedById ; supprimé avec la fiche liée |
| source | source | texte | oui | 20 caractères au plus |
| status | status | texte | oui | 20 caractères au plus |
| version | version | nombre entier | oui | par défaut : 1 |
| deletedAt | deletedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| shares | — | liste de FinSharedShare (pas une colonne) | non |  |

Index de recherche : spaceId, occurredAt ; payerId ; categoryId.

## FinSharedShare

Table : `fin_shared_shares`

Commentaire du code : One participant's share of one expense. The shares of an expense add up to its amount EXACTLY — the client states it as a rule, and it is checked by the service and by the consistency control. The payer may have no share at all (« payeur pouvant ne pas participer »), which is why this is a separate table rather than a column on the expense.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| expenseId | expenseId | texte | oui |  |
| expense | — | lien vers FinSharedExpense (pas une colonne) | oui | lien par expenseId ; supprimé avec la fiche liée |
| memberId | memberId | texte | oui |  |
| member | — | lien vers FinSpaceMember (pas une colonne) | oui | lien par memberId ; supprimé avec la fiche liée |
| share | share | nombre décimal | oui |  |
| weight | weight | nombre décimal | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Unicité : expenseId, memberId.

Index de recherche : memberId.

## FinSignature

Table : `fin_signatures`

Commentaire du code : 2026-12-19: a simple electronic signature and its proof (fin_signatures, migration 20270111130000_signatures).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| objectType | objectType | texte | oui | 16 caractères au plus |
| objectId | objectId | texte | oui | 36 caractères au plus |
| fingerprint | fingerprint | texte | oui | 64 caractères au plus |
| signerId | signerId | texte | oui |  |
| signer | — | lien vers User (pas une colonne) | oui | lien par signerId ; suppression : Restrict |
| signerName | signerName | texte | oui | 160 caractères au plus |
| signerRole | signerRole | texte | non | 40 caractères au plus |
| mode | mode | texte | oui | 8 caractères au plus |
| image | image | texte | non | texte long |
| confirmation | confirmation | texte | oui | 8 caractères au plus |
| ip | ip | texte | non | 64 caractères au plus |
| userAgent | userAgent | texte | non | 255 caractères au plus |
| signedAt | signedAt | date et heure | oui | par défaut : date de création |

Index de recherche : businessId, objectType, objectId ; signerId.

## FinSkillRecord

Table : `fin_skill_records`

Commentaire du code : One person's proof of competence for one module (Skills Passport).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| moduleId | moduleId | texte | oui |  |
| module | — | lien vers FinAcademyModule (pas une colonne) | oui | lien par moduleId ; supprimé avec la fiche liée |
| exerciseAnswer | exerciseAnswer | texte | oui | par défaut : "" ; texte long |
| exerciseSteps | exerciseSteps | données structurées (JSON) | non |  |
| exerciseScore | exerciseScore | nombre entier | non |  |
| exerciseVariant | exerciseVariant | données structurées (JSON) | non |  |
| gridScore | gridScore | nombre entier | non |  |
| autoScore | autoScore | nombre entier | non |  |
| missionStatus | missionStatus | texte | oui | par défaut : "todo" ; 10 caractères au plus |
| evidenceRef | evidenceRef | texte | oui | par défaut : "" ; 300 caractères au plus |
| qcmScore | qcmScore | nombre entier | non |  |
| criticalErrors | criticalErrors | nombre entier | oui | par défaut : 0 |
| masteryScore | masteryScore | nombre entier | non |  |
| validatedAt | validatedAt | date et heure | non |  |
| refreshDue | refreshDue | date et heure | non |  |
| contentVersion | contentVersion | texte | oui | 20 caractères au plus |
| exerciseSavedAt | exerciseSavedAt | date et heure | non |  |
| exempt | exempt | oui / non | oui | par défaut : false |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Unicité : userId, moduleId.

Index de recherche : moduleId.

## FinSmallEntityClosing

Table : `fin_small_entity_closings`

Commentaire du code : ECR-0073 (2026-12-07): tenir la caisse (Micro-entreprises). One cash day per date: its opening balance, the cash in and out, the counted balance at closing and the gap, explained. A closed day is never modified: a mistake is reversed by a correcting entry with its reason. test.txt C2 (2026-12-16): what a small entity keeping a cash accounting establishes at the closing of a year by an « inventaire extra-comptable » (arrêté du 26 juillet 2008, annexe 2): treasury, stocks, fixed assets, loans, contributions, receipts and expenses outside the invoices. Amounts in centimes, in `values`.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| year | year | nombre entier | oui |  |
| values | values | données structurées (JSON) | oui |  |
| updatedById | updatedById | texte | non |  |
| version | version | nombre entier | oui | par défaut : 1 |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Unicité : businessId, year.

## FinSnapshot

Table : `fin_snapshots`

Commentaire du code : What was true at a date, kept as it was (P8-24): a monthly report the person chose to keep, and the month's financial-health index. A snapshot is never recomputed — that is the point: a later correction of an old movement does not rewrite what the person saw then. One per (person, kind, month); keeping the same month again replaces it and says so (`version`).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| kind | kind | texte | oui | 10 caractères au plus |
| period | period | texte | oui | 7 caractères au plus |
| payload | payload | données structurées (JSON) | oui |  |
| version | version | nombre entier | oui | par défaut : 1 |
| capturedAt | capturedAt | date et heure | oui | par défaut : date de création |

Unicité : userId, kind, period.

## FinSpace

Table : `fin_spaces`

Commentaire du code : ---- FINCLUDIA shared spaces (P6-13) ----------------------------------------- The « À plusieurs » hub: a space, its members with their role, what each member chooses to share, and the invitations. The phase rule the whole design serves: « données privées par défaut ; rien n'entre dans un espace partagé sans action explicite ». So sharing is stored PER MEMBER, not per space: joining a space reveals nothing, and each person decides, kind by kind, what the others may see of theirs.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| kind | kind | texte | oui | 20 caractères au plus |
| label | label | texte | oui | 80 caractères au plus |
| currency | currency | texte | oui | 3 caractères au plus |
| splitRule | splitRule | texte | oui | par défaut : "equal" ; 30 caractères au plus |
| smallBalance | smallBalance | nombre décimal | oui | par défaut : 20000 |
| closedAt | closedAt | date et heure | non |  |
| note | note | texte | non | 300 caractères au plus |
| source | source | texte | oui | 20 caractères au plus |
| status | status | texte | oui | 20 caractères au plus |
| version | version | nombre entier | oui | par défaut : 1 |
| archivedAt | archivedAt | date et heure | non |  |
| deletedAt | deletedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| members | — | liste de FinSpaceMember (pas une colonne) | non |  |
| invitations | — | liste de FinSpaceInvite (pas une colonne) | non |  |
| expenses | — | liste de FinSharedExpense (pas une colonne) | non |  |
| budgets | — | liste de FinSpaceBudget (pas une colonne) | non |  |
| tasks | — | liste de FinSpaceTask (pas une colonne) | non |  |
| inflows | — | liste de FinSpaceInflow (pas une colonne) | non |  |
| settlements | — | liste de FinSettlement (pas une colonne) | non |  |
| goals | — | liste de FinSpaceGoal (pas une colonne) | non |  |
| children | — | liste de FinChild (pas une colonne) | non |  |
| provisions | — | liste de FinSpaceProvision (pas une colonne) | non |  |

Index de recherche : kind.

## FinSpaceBudget

Table : `fin_space_budgets`

Commentaire du code : A common budget (P9-05, COL-F06 / F07): one envelope per category and month of a space. It belongs to the space and touches NO personal budget (QC-06): the only thing it reads is the space's own shared expenses.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| spaceId | spaceId | texte | oui |  |
| space | — | lien vers FinSpace (pas une colonne) | oui | lien par spaceId ; supprimé avec la fiche liée |
| category | category | texte | oui | 8 caractères au plus |
| period | period | texte | oui | 7 caractères au plus |
| value | value | nombre décimal | oui |  |
| setById | setById | texte | oui |  |
| version | version | nombre entier | oui | par défaut : 1 |
| deletedAt | deletedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Unicité : spaceId, category, period.

Index de recherche : spaceId, period.

## FinSpaceGoal

Table : `fin_space_goals`

Commentaire du code : ---- Shared goals, children and provisions (P6-15) --------------------------- Colocation, couple, family: screens P05, CO02-CO06, CP02-CP04, FA02-FA06. A common goal or envelope belongs to the SPACE, not to one account — unlike `FinGoal` (P6-08), which is personal. That is the point: everyone who is a member sees it by construction, the same way a shared expense (P6-14) already does, rather than through the permission matrix (P6-13), which only ever governs PERSONAL data someone chooses to reveal.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| spaceId | spaceId | texte | oui |  |
| space | — | lien vers FinSpace (pas une colonne) | oui | lien par spaceId ; supprimé avec la fiche liée |
| label | label | texte | oui | 80 caractères au plus |
| target | target | nombre décimal | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| targetDate | targetDate | date et heure | non |  |
| note | note | texte | non | 300 caractères au plus |
| version | version | nombre entier | oui | par défaut : 1 |
| archivedAt | archivedAt | date et heure | non |  |
| deletedAt | deletedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| contributionEveryMonths | contributionEveryMonths | nombre entier | non |  |
| firstDueAt | firstDueAt | date et heure | non |  |
| contributions | — | liste de FinSpaceGoalContribution (pas une colonne) | non |  |
| shares | — | liste de FinSpaceGoalShare (pas une colonne) | non |  |

Index de recherche : spaceId, deletedAt.

## FinSpaceGoalContribution

Table : `fin_space_goal_contributions`

Commentaire du code : What one member actually put in — the FACT a common goal's progress is built from, rather than a single editable "allocated" number nobody can attribute (unlike a personal goal, several people pay into this one).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| spaceGoalId | spaceGoalId | texte | oui |  |
| spaceGoal | — | lien vers FinSpaceGoal (pas une colonne) | oui | lien par spaceGoalId ; supprimé avec la fiche liée |
| memberId | memberId | texte | oui |  |
| member | — | lien vers FinSpaceMember (pas une colonne) | oui | lien par memberId ; supprimé avec la fiche liée |
| amount | amount | nombre décimal | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| contributedAt | contributedAt | date et heure | oui |  |
| note | note | texte | non | 300 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| deletedAt | deletedAt | date et heure | non |  |

Index de recherche : spaceGoalId ; memberId.

## FinSpaceGoalShare

Table : `fin_space_goal_shares`

Commentaire du code : What one member is expected to put in at each due date of a common goal (P9-17).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| spaceGoalId | spaceGoalId | texte | oui |  |
| spaceGoal | — | lien vers FinSpaceGoal (pas une colonne) | oui | lien par spaceGoalId ; supprimé avec la fiche liée |
| memberId | memberId | texte | oui |  |
| member | — | lien vers FinSpaceMember (pas une colonne) | oui | lien par memberId ; supprimé avec la fiche liée |
| amount | amount | nombre décimal | oui |  |

Unicité : spaceGoalId, memberId.

Index de recherche : memberId.

## FinSpaceInflow

Table : `fin_space_inflows`

Commentaire du code : What comes INTO a space's common pot (P9-09, the client's rule A1): the opening balance, the contributions members make, other entries. Only a `confirmed` one counts; a planned contribution is a promise, not money. common resources = opening balance + confirmed contributions + other confirmed entries group balance = common resources - realised expenses

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| spaceId | spaceId | texte | oui |  |
| space | — | lien vers FinSpace (pas une colonne) | oui | lien par spaceId ; supprimé avec la fiche liée |
| kind | kind | texte | oui | 12 caractères au plus |
| memberId | memberId | texte | non |  |
| value | value | nombre décimal | oui |  |
| occurredAt | occurredAt | date et heure | oui |  |
| status | status | texte | oui | par défaut : "confirmed" ; 10 caractères au plus |
| note | note | texte | non | 300 caractères au plus |
| recordedById | recordedById | texte | oui |  |
| version | version | nombre entier | oui | par défaut : 1 |
| deletedAt | deletedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : spaceId, status.

## FinSpaceInvite

Table : `fin_space_invites`

Commentaire du code : An invitation to join a space. The token is the secret; it is stored HASHED, like a session or a password-reset token, so a leaked database does not hand over the ability to join somebody's household.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| spaceId | spaceId | texte | oui |  |
| space | — | lien vers FinSpace (pas une colonne) | oui | lien par spaceId ; supprimé avec la fiche liée |
| invitedById | invitedById | texte | oui |  |
| invitedBy | — | lien vers User (pas une colonne) | oui | lien par invitedById ; supprimé avec la fiche liée |
| tokenHash | tokenHash | texte | oui | unique ; 64 caractères au plus |
| role | role | texte | oui | 20 caractères au plus |
| status | status | texte | oui | par défaut : "pending" ; 20 caractères au plus |
| expiresAt | expiresAt | date et heure | oui |  |
| acceptedAt | acceptedAt | date et heure | non |  |
| acceptedById | acceptedById | texte | non |  |
| acceptedBy | — | lien vers User (pas une colonne) | non | lien par acceptedById ; vidé si la fiche liée est supprimée |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : spaceId, status.

## FinSpaceMember

Table : `fin_space_members`

Commentaire du code : One person in one space, with their role and what THEY share. `onDelete: Cascade` on both sides: a space that goes takes its memberships, and an account that is erased leaves none behind — the complete deletion the privacy text promises (P6-01 point 9).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| spaceId | spaceId | texte | oui |  |
| space | — | lien vers FinSpace (pas une colonne) | oui | lien par spaceId ; supprimé avec la fiche liée |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| role | role | texte | oui | 20 caractères au plus |
| sharing | sharing | données structurées (JSON) | oui | par défaut : "{}" |
| displayName | displayName | texte | non | 60 caractères au plus |
| joinedAt | joinedAt | date et heure | oui | par défaut : date de création |
| leftAt | leftAt | date et heure | non |  |
| paidExpenses | — | liste de FinSharedExpense (pas une colonne) | non |  |
| recordedExpenses | — | liste de FinSharedExpense (pas une colonne) | non |  |
| shares | — | liste de FinSharedShare (pas une colonne) | non |  |
| settlementsFrom | — | liste de FinSettlement (pas une colonne) | non |  |
| settlementsTo | — | liste de FinSettlement (pas une colonne) | non |  |
| recordedSettlements | — | liste de FinSettlement (pas une colonne) | non |  |
| goalContributions | — | liste de FinSpaceGoalContribution (pas une colonne) | non |  |
| goalShares | — | liste de FinSpaceGoalShare (pas une colonne) | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Unicité : spaceId, userId.

Index de recherche : userId.

## FinSpaceProvision

Table : `fin_space_provisions`

Commentaire du code : A household's annual or irregular expense, provisioned month by month (F045): school fees, an insurance renewal, a family trip. `alreadyProvisioned` is corrected as the household sets money aside; it is never recomputed from elsewhere, because nothing else in FINCLUDIA tracks it.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| spaceId | spaceId | texte | oui |  |
| space | — | lien vers FinSpace (pas une colonne) | oui | lien par spaceId ; supprimé avec la fiche liée |
| label | label | texte | oui | 80 caractères au plus |
| plannedAmount | plannedAmount | nombre décimal | oui |  |
| alreadyProvisioned | alreadyProvisioned | nombre décimal | oui | par défaut : 0 |
| currency | currency | texte | oui | 3 caractères au plus |
| targetDate | targetDate | date et heure | oui |  |
| note | note | texte | non | 300 caractères au plus |
| version | version | nombre entier | oui | par défaut : 1 |
| archivedAt | archivedAt | date et heure | non |  |
| deletedAt | deletedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : spaceId, deletedAt.

## FinSpaceTask

Table : `fin_space_tasks`

Commentaire du code : A task of a space (P9-06, tab 08 of the collective workbook): chores, bills to pay, errands. A module apart from the finances — it is linked to an expense or a bill for information only, and NEVER creates a financial movement (QC-07).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| spaceId | spaceId | texte | oui |  |
| space | — | lien vers FinSpace (pas une colonne) | oui | lien par spaceId ; supprimé avec la fiche liée |
| title | title | texte | oui | 120 caractères au plus |
| description | description | texte | non | 500 caractères au plus |
| category | category | texte | oui | 20 caractères au plus |
| assigneeId | assigneeId | texte | oui |  |
| participants | participants | données structurées (JSON) | oui | par défaut : "[]" |
| dueDate | dueDate | date et heure | non |  |
| priority | priority | texte | oui | par défaut : "normal" ; 10 caractères au plus |
| recurrence | recurrence | texte | oui | par défaut : "none" ; 10 caractères au plus |
| checklist | checklist | données structurées (JSON) | oui | par défaut : "[]" |
| weight | weight | nombre entier | oui | par défaut : 1 |
| status | status | texte | oui | par défaut : "todo" ; 10 caractères au plus |
| completedAt | completedAt | date et heure | non |  |
| reminderDays | reminderDays | nombre entier | non |  |
| linkedExpenseId | linkedExpenseId | texte | non |  |
| createdById | createdById | texte | oui |  |
| version | version | nombre entier | oui | par défaut : 1 |
| deletedAt | deletedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : spaceId, status ; spaceId, dueDate.

## FinStartupAcquisition

Table : `fin_startup_acquisitions`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| period | period | texte | oui | 7 caractères au plus |
| channel | channel | texte | oui | 80 caractères au plus |
| marketingBudget | marketingBudget | nombre décimal | oui |  |
| newPayers | newPayers | nombre entier | oui |  |
| clientsStart | clientsStart | nombre entier | oui |  |
| clientsLost | clientsLost | nombre entier | oui |  |
| clientMargin | clientMargin | nombre décimal | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Unicité : businessId, period, channel.

## FinStartupDecision

Table : `fin_startup_decisions`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| experimentId | experimentId | texte | non |  |
| milestoneId | milestoneId | texte | non |  |
| decision | decision | texte | oui | 500 caractères au plus |
| owner | owner | texte | oui | 120 caractères au plus |
| targetDate | targetDate | date et heure | non |  |
| status | status | texte | oui | par défaut : "open" ; 8 caractères au plus |
| closedAt | closedAt | date et heure | non |  |
| closeNote | closeNote | texte | non | 300 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : businessId.

## FinStartupExperiment

Table : `fin_startup_experiments`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| segmentId | segmentId | texte | non |  |
| hypothesisId | hypothesisId | texte | non |  |
| method | method | texte | oui | 12 caractères au plus |
| participants | participants | nombre entier | oui |  |
| criterion | criterion | texte | oui | 300 caractères au plus |
| target | target | nombre décimal | non |  |
| measured | measured | nombre décimal | non |  |
| observations | observations | texte | non | 1000 caractères au plus |
| proofDocumentId | proofDocumentId | texte | non | 191 caractères au plus |
| cost | cost | nombre décimal | non |  |
| heldAt | heldAt | date et heure | oui |  |
| decision | decision | texte | non | 10 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : businessId ; segmentId.

## FinStartupSegment

Table : `fin_startup_segments`

Commentaire du code : R56-11 (ECR-0054, 0056, 0065, 0071): the startup's learning loop — the customer segments, the interviews and experiments that test them, the acquisition and retention figures per channel, and the decisions taken from the evidence.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| name | name | texte | oui | 120 caractères au plus |
| size | size | nombre entier | non |  |
| sizeSource | sizeSource | texte | non | 300 caractères au plus |
| needs | needs | texte | non | 500 caractères au plus |
| channel | channel | texte | non | 120 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : businessId.

## FinTag

Table : `fin_tags`

Commentaire du code : A tag (« étiquette », P8-07, tab 07B): a name and a colour, across categories and accounts. `autoCategoryId` is the client's « option d'appliquer automatiquement aux nouveaux enregistrements similaires »: a new movement in that category, entered without a tag, receives it.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| name | name | texte | oui | 40 caractères au plus |
| color | color | texte | oui | 9 caractères au plus |
| autoCategoryId | autoCategoryId | texte | non |  |
| autoCategory | — | lien vers FinCategory (pas une colonne) | non | lien par autoCategoryId ; vidé si la fiche liée est supprimée |
| scope | scope | texte | oui | par défaut : "personal" ; 20 caractères au plus |
| source | source | texte | oui | 20 caractères au plus |
| status | status | texte | oui | 20 caractères au plus |
| confidence | confidence | texte | non | 10 caractères au plus |
| consentUses | consentUses | données structurées (JSON) | oui | par défaut : "[]" |
| effectiveAt | effectiveAt | date et heure | oui | par défaut : date de création |
| collectedAt | collectedAt | date et heure | oui | par défaut : date de création |
| version | version | nombre entier | oui | par défaut : 1 |
| archivedAt | archivedAt | date et heure | non |  |
| deletedAt | deletedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| transactions | — | liste de FinTransaction (pas une colonne) | non |  |

Index de recherche : userId, deletedAt.

## FinTaxFiling

Table : `fin_tax_filings`

Commentaire du code : R24 (2026-11-30): a declaration of the tax calendar marked as filed — by the organisation or its accounting firm — with its reference. One per obligation and period.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| obligation | obligation | texte | oui | 20 caractères au plus |
| period | period | texte | oui | 10 caractères au plus |
| filedAt | filedAt | date et heure | oui |  |
| reference | reference | texte | non | 80 caractères au plus |
| note | note | texte | non | 500 caractères au plus |
| byUserId | byUserId | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Unicité : businessId, obligation, period.

## FinTradeAllocation

Table : `fin_trade_allocations`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| flowId | flowId | texte | oui |  |
| flow | — | lien vers FinTradeFlow (pas une colonne) | oui | lien par flowId ; supprimé avec la fiche liée |
| documentId | documentId | texte | non |  |
| chargeKind | chargeKind | texte | non | 12 caractères au plus |
| amount | amount | nombre décimal | oui |  |
| idempotencyKey | idempotencyKey | texte | oui | unique ; 80 caractères au plus |
| createdById | createdById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : flowId.

## FinTradeAxisState

Table : `fin_trade_axis_states`

Commentaire du code : plan.txt lot L0 (2026-12-24): one row per axis of a trade file (SOC-F024), its state and since when.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| operationId | operationId | texte | oui |  |
| operation | — | lien vers FinBusinessOperation (pas une colonne) | oui | lien par operationId ; supprimé avec la fiche liée |
| axis | axis | texte | oui | 14 caractères au plus |
| state | state | texte | oui | 16 caractères au plus |
| since | since | date et heure | oui | par défaut : date de création |
| version | version | nombre entier | oui | par défaut : 1 |

Unicité : operationId, axis.

## FinTradeBankMessage

Table : `fin_trade_bank_messages`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| operationId | operationId | texte | non |  |
| operation | — | lien vers FinBusinessOperation (pas une colonne) | non | lien par operationId ; supprimé avec la fiche liée |
| format | format | texte | oui | 10 caractères au plus |
| sha256 | sha256 | texte | oui | 64 caractères au plus |
| content | content | texte | oui | texte long |
| parsed | parsed | données structurées (JSON) | oui |  |
| linkedType | linkedType | texte | non | 12 caractères au plus |
| linkedId | linkedId | texte | non |  |
| importedById | importedById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Unicité : businessId, sha256.

Index de recherche : operationId.

## FinTradeBill

Table : `fin_trade_bills`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| instrumentId | instrumentId | texte | oui |  |
| instrument | — | lien vers FinTradeInstrument (pas une colonne) | oui | lien par instrumentId ; supprimé avec la fiche liée |
| amount | amount | nombre décimal | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| acceptedAt | acceptedAt | date et heure | oui |  |
| dueAt | dueAt | date et heure | oui |  |
| acceptanceRef | acceptanceRef | texte | oui | 60 caractères au plus |
| avalRef | avalRef | texte | non | 60 caractères au plus |
| status | status | texte | oui | par défaut : "accepted" ; 10 caractères au plus |
| statusRef | statusRef | texte | non | 60 caractères au plus |
| statusDocId | statusDocId | texte | non |  |
| docId | docId | texte | oui |  |
| createdById | createdById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : instrumentId.

## FinTradeCapacityCheck

Table : `fin_trade_capacity_checks`

Commentaire du code : A dated check of the financial standing (RIS-F001 to F006, R3): its figures, its findings, « review » or « within » — never an approval, the bank decides.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| operationId | operationId | texte | oui |  |
| operation | — | lien vers FinBusinessOperation (pas une colonne) | oui | lien par operationId ; supprimé avec la fiche liée |
| checkedAt | checkedAt | date et heure | oui |  |
| netAssets | netAssets | nombre décimal | oui |  |
| capital | capital | nombre décimal | oui |  |
| ownFunds | ownFunds | nombre décimal | oui |  |
| outstanding | outstanding | données structurées (JSON) | oui |  |
| requestDa | requestDa | nombre décimal | oui |  |
| newCompany | newCompany | oui / non | oui | par défaut : false |
| result | result | texte | oui | 8 caractères au plus |
| findings | findings | données structurées (JSON) | oui |  |
| bankDecisionRef | bankDecisionRef | texte | non | 80 caractères au plus |
| proofDocId | proofDocId | texte | non |  |
| createdById | createdById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : operationId.

## FinTradeChecklistItem

Table : `fin_trade_checklist_items`

Commentaire du code : A task of the file, from the cahier's checklist: done by one person with its proof, checked by another (SOC-F020).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| operationId | operationId | texte | oui |  |
| operation | — | lien vers FinBusinessOperation (pas une colonne) | oui | lien par operationId ; supprimé avec la fiche liée |
| code | code | texte | oui | 10 caractères au plus |
| part | part | texte | oui | 3 caractères au plus |
| milestone | milestone | texte | oui | 12 caractères au plus |
| conditional | conditional | oui / non | oui | par défaut : false |
| status | status | texte | oui | par défaut : "todo" ; 10 caractères au plus |
| naReason | naReason | texte | non | 300 caractères au plus |
| plannedAt | plannedAt | date et heure | non |  |
| doneAt | doneAt | date et heure | non |  |
| preparedById | preparedById | texte | non |  |
| verifiedById | verifiedById | texte | non |  |
| verifiedAt | verifiedAt | date et heure | non |  |
| proofDocId | proofDocId | texte | non |  |
| proofRef | proofRef | texte | non | 80 caractères au plus |
| note | note | texte | non | 300 caractères au plus |
| version | version | nombre entier | oui | par défaut : 1 |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Unicité : operationId, code.

## FinTradeClock

Table : `fin_trade_clocks`

Commentaire du code : A dated limit of the file, independent of the others (SOC-F015), and the alert tiers already sent.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| operationId | operationId | texte | oui |  |
| operation | — | lien vers FinBusinessOperation (pas une colonne) | oui | lien par operationId ; supprimé avec la fiche liée |
| kind | kind | texte | oui | 20 caractères au plus |
| dueAt | dueAt | date et heure | oui |  |
| sourceRef | sourceRef | texte | non | 120 caractères au plus |
| ruleKey | ruleKey | texte | non | 20 caractères au plus |
| alertsSent | alertsSent | données structurées (JSON) | non |  |
| closedAt | closedAt | date et heure | non |  |
| createdById | createdById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : operationId ; dueAt.

## FinTradeContract

Table : `fin_trade_contracts`

Commentaire du code : A version of the contract or pro forma: a validated version is frozen, an amendment is the next version (SOC-F005).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| operationId | operationId | texte | oui |  |
| operation | — | lien vers FinBusinessOperation (pas une colonne) | oui | lien par operationId ; supprimé avec la fiche liée |
| version | version | nombre entier | oui |  |
| status | status | texte | oui | par défaut : "draft" ; 10 caractères au plus |
| reference | reference | texte | oui | 80 caractères au plus |
| amount | amount | nombre décimal | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| incoterm | incoterm | texte | non | 3 caractères au plus |
| incotermVersion | incotermVersion | texte | non | 4 caractères au plus |
| namedPlace | namedPlace | texte | non | 120 caractères au plus |
| paymentTerms | paymentTerms | texte | non | 200 caractères au plus |
| tolerancePct | tolerancePct | nombre décimal | non |  |
| lines | lines | données structurées (JSON) | non |  |
| docId | docId | texte | non |  |
| note | note | texte | non | 300 caractères au plus |
| createdById | createdById | texte | oui |  |
| validatedById | validatedById | texte | non |  |
| validatedAt | validatedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Unicité : operationId, version.

## FinTradeFlow

Table : `fin_trade_flows`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| operationId | operationId | texte | oui |  |
| operation | — | lien vers FinBusinessOperation (pas une colonne) | oui | lien par operationId ; supprimé avec la fiche liée |
| direction | direction | texte | oui | 6 caractères au plus |
| amount | amount | nombre décimal | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| valueDate | valueDate | date et heure | oui |  |
| bankRef | bankRef | texte | oui | 60 caractères au plus |
| uetr | uetr | texte | non | 36 caractères au plus |
| orderId | orderId | texte | non |  |
| originalFlowId | originalFlowId | texte | non |  |
| original | — | lien vers FinTradeFlow (pas une colonne) | non | lien par originalFlowId ; suppression : Restrict |
| returns | — | liste de FinTradeFlow (pas une colonne) | non |  |
| messageId | messageId | texte | non |  |
| rate | rate | nombre décimal | non |  |
| rateDate | rateDate | date et heure | non |  |
| rateSource | rateSource | texte | non | 200 caractères au plus |
| docId | docId | texte | oui |  |
| note | note | texte | non | 300 caractères au plus |
| createdById | createdById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| allocations | — | liste de FinTradeAllocation (pas une colonne) | non |  |

Unicité : businessId, bankRef.

Index de recherche : operationId.

## FinTradeGuarantee

Table : `fin_trade_guarantees`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| operationId | operationId | texte | oui |  |
| operation | — | lien vers FinBusinessOperation (pas une colonne) | oui | lien par operationId ; supprimé avec la fiche liée |
| direction | direction | texte | oui | 8 caractères au plus |
| type | type | texte | oui | 12 caractères au plus |
| beneficiary | beneficiary | texte | oui | 160 caractères au plus |
| bank | bank | texte | oui | 120 caractères au plus |
| externalRef | externalRef | texte | non | 60 caractères au plus |
| amount | amount | nombre décimal | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| contractPct | contractPct | nombre décimal | non |  |
| issuedAt | issuedAt | date et heure | non |  |
| expiresAt | expiresAt | date et heure | non |  |
| claimDeadline | claimDeadline | date et heure | non |  |
| rules | rules | texte | oui | par défaut : "local" ; 8 caractères au plus |
| counterOfId | counterOfId | texte | non |  |
| counterOf | — | lien vers FinTradeGuarantee (pas une colonne) | non | lien par counterOfId ; vidé si la fiche liée est supprimée |
| counters | — | liste de FinTradeGuarantee (pas une colonne) | non |  |
| status | status | texte | oui | par défaut : "draft" ; 10 caractères au plus |
| createdById | createdById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| acts | — | liste de FinTradeGuaranteeAct (pas une colonne) | non |  |
| calls | — | liste de FinTradeGuaranteeCall (pas une colonne) | non |  |

Index de recherche : operationId.

## FinTradeGuaranteeAct

Table : `fin_trade_guarantee_acts`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| guaranteeId | guaranteeId | texte | oui |  |
| guarantee | — | lien vers FinTradeGuarantee (pas une colonne) | oui | lien par guaranteeId ; supprimé avec la fiche liée |
| kind | kind | texte | oui | 8 caractères au plus |
| amountDelta | amountDelta | nombre décimal | non |  |
| newExpiry | newExpiry | date et heure | non |  |
| externalRef | externalRef | texte | oui | 60 caractères au plus |
| docId | docId | texte | oui |  |
| at | at | date et heure | oui |  |
| createdById | createdById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : guaranteeId.

## FinTradeGuaranteeCall

Table : `fin_trade_guarantee_calls`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| guaranteeId | guaranteeId | texte | oui |  |
| guarantee | — | lien vers FinTradeGuarantee (pas une colonne) | oui | lien par guaranteeId ; supprimé avec la fiche liée |
| receivedAt | receivedAt | date et heure | oui |  |
| amount | amount | nombre décimal | oui |  |
| extendOrPay | extendOrPay | oui / non | oui | par défaut : false |
| docId | docId | texte | oui |  |
| decision | decision | texte | oui | par défaut : "pending" ; 10 caractères au plus |
| decisionRef | decisionRef | texte | non | 60 caractères au plus |
| decisionDocId | decisionDocId | texte | non |  |
| decidedAt | decidedAt | date et heure | non |  |
| flowId | flowId | texte | non |  |
| createdById | createdById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : guaranteeId.

## FinTradeIncident

Table : `fin_trade_incidents`

Commentaire du code : plan.txt lot L3 (2026-12-24): an incident of the international-trade file (INC-F001 to INC-F011, the overpayment).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| operationId | operationId | texte | oui |  |
| operation | — | lien vers FinBusinessOperation (pas une colonne) | oui | lien par operationId ; supprimé avec la fiche liée |
| kind | kind | texte | oui | 24 caractères au plus |
| code | code | texte | non | 8 caractères au plus |
| severity | severity | texte | oui | par défaut : "medium" ; 6 caractères au plus |
| status | status | texte | oui | par défaut : "open" ; 12 caractères au plus |
| sourceKey | sourceKey | texte | oui | 120 caractères au plus |
| description | description | texte | non | 300 caractères au plus |
| ownerId | ownerId | texte | non |  |
| dueAt | dueAt | date et heure | non |  |
| decision | decision | texte | non | 300 caractères au plus |
| decisionRef | decisionRef | texte | non | 60 caractères au plus |
| decisionDocId | decisionDocId | texte | non |  |
| regularisedById | regularisedById | texte | non |  |
| regularisedAt | regularisedAt | date et heure | non |  |
| closedById | closedById | texte | non |  |
| closedAt | closedAt | date et heure | non |  |
| createdById | createdById | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Unicité : operationId, kind, sourceKey.

Index de recherche : operationId, status.

## FinTradeInstrument

Table : `fin_trade_instruments`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| operationId | operationId | texte | oui |  |
| operation | — | lien vers FinBusinessOperation (pas une colonne) | oui | lien par operationId ; supprimé avec la fiche liée |
| type | type | texte | oui | 10 caractères au plus |
| mode | mode | texte | oui | 12 caractères au plus |
| bank | bank | texte | oui | 120 caractères au plus |
| externalRef | externalRef | texte | non | 60 caractères au plus |
| amount | amount | nombre décimal | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| tolerancePct | tolerancePct | nombre décimal | oui | par défaut : 0 |
| partialAllowed | partialAllowed | oui / non | oui | par défaut : false |
| confirmed | confirmed | oui / non | oui | par défaut : false |
| confirmationRef | confirmationRef | texte | non | 60 caractères au plus |
| latestShipment | latestShipment | date et heure | non |  |
| expiresAt | expiresAt | date et heure | non |  |
| presentationDays | presentationDays | nombre entier | non |  |
| status | status | texte | oui | par défaut : "draft" ; 10 caractères au plus |
| version | version | nombre entier | oui | par défaut : 1 |
| proofDocId | proofDocId | texte | non |  |
| createdById | createdById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| versions | — | liste de FinTradeInstrumentVersion (pas une colonne) | non |  |
| presentations | — | liste de FinTradePresentation (pas une colonne) | non |  |
| bills | — | liste de FinTradeBill (pas une colonne) | non |  |

Index de recherche : operationId.

## FinTradeInstrumentVersion

Table : `fin_trade_instrument_versions`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| instrumentId | instrumentId | texte | oui |  |
| instrument | — | lien vers FinTradeInstrument (pas une colonne) | oui | lien par instrumentId ; supprimé avec la fiche liée |
| version | version | nombre entier | oui |  |
| changes | changes | données structurées (JSON) | oui |  |
| externalRef | externalRef | texte | non | 60 caractères au plus |
| status | status | texte | oui | par défaut : "proposed" ; 10 caractères au plus |
| decidedAt | decidedAt | date et heure | non |  |
| docId | docId | texte | non |  |
| createdById | createdById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Unicité : instrumentId, version.

## FinTradeMember

Table : `fin_trade_members`

Commentaire du code : The people of a file and their function there (sheet Habilitations, plan D8).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| operationId | operationId | texte | oui |  |
| operation | — | lien vers FinBusinessOperation (pas une colonne) | oui | lien par operationId ; supprimé avec la fiche liée |
| userId | userId | texte | oui |  |
| function | function | texte | oui | 12 caractères au plus |
| addedById | addedById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Unicité : operationId, userId, function.

## FinTradeOrder

Table : `fin_trade_orders`

Commentaire du code : plan.txt lot L2 (2026-12-24): the money of the international-trade file. An order is never a debit; only a flow confirmed by a bank advice counts, and a bank reference is recorded once.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| operationId | operationId | texte | oui |  |
| operation | — | lien vers FinBusinessOperation (pas une colonne) | oui | lien par operationId ; supprimé avec la fiche liée |
| accountId | accountId | texte | oui |  |
| amount | amount | nombre décimal | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| purpose | purpose | texte | oui | 200 caractères au plus |
| fees | fees | texte | oui | 3 caractères au plus |
| status | status | texte | oui | par défaut : "draft" ; 10 caractères au plus |
| docId | docId | texte | non |  |
| signatoryId | signatoryId | texte | non |  |
| createdById | createdById | texte | oui |  |
| signedById | signedById | texte | non |  |
| signedAt | signedAt | date et heure | non |  |
| sentAt | sentAt | date et heure | non |  |
| cancelReason | cancelReason | texte | non | 300 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : operationId.

## FinTradePresentation

Table : `fin_trade_presentations`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| instrumentId | instrumentId | texte | oui |  |
| instrument | — | lien vers FinTradeInstrument (pas une colonne) | oui | lien par instrumentId ; supprimé avec la fiche liée |
| instrumentVersion | instrumentVersion | nombre entier | oui |  |
| shippedAt | shippedAt | date et heure | non |  |
| presentedAt | presentedAt | date et heure | oui |  |
| deadlineAt | deadlineAt | date et heure | non |  |
| late | late | oui / non | oui | par défaut : false |
| amount | amount | nombre décimal | oui |  |
| documents | documents | données structurées (JSON) | oui |  |
| decision | decision | texte | oui | par défaut : "pending" ; 10 caractères au plus |
| decisionRef | decisionRef | texte | non | 60 caractères au plus |
| decisionAt | decisionAt | date et heure | non |  |
| decisionDocId | decisionDocId | texte | non |  |
| createdById | createdById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| reserves | — | liste de FinTradeReserve (pas une colonne) | non |  |

Index de recherche : instrumentId.

## FinTradeReserve

Table : `fin_trade_reserves`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| presentationId | presentationId | texte | oui |  |
| presentation | — | lien vers FinTradePresentation (pas une colonne) | oui | lien par presentationId ; supprimé avec la fiche liée |
| label | label | texte | oui | 300 caractères au plus |
| status | status | texte | oui | par défaut : "open" ; 10 caractères au plus |
| decisionRef | decisionRef | texte | non | 60 caractères au plus |
| decisionDocId | decisionDocId | texte | non |  |
| decidedAt | decidedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : presentationId.

## FinTradeScreening

Table : `fin_trade_screenings`

Commentaire du code : A compliance screening of a party, a bank, a country or the goods, on a dated list; a hit or a review is decided by another person with its reason — never concluded from the country alone (SOC-F007).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| operationId | operationId | texte | oui |  |
| operation | — | lien vers FinBusinessOperation (pas une colonne) | oui | lien par operationId ; supprimé avec la fiche liée |
| party | party | texte | oui | 12 caractères au plus |
| subject | subject | texte | oui | 160 caractères au plus |
| listVersion | listVersion | texte | oui | 60 caractères au plus |
| result | result | texte | oui | 8 caractères au plus |
| basis | basis | texte | non | 300 caractères au plus |
| decision | decision | texte | non | 8 caractères au plus |
| reason | reason | texte | non | 500 caractères au plus |
| createdById | createdById | texte | oui |  |
| deciderId | deciderId | texte | non |  |
| decidedAt | decidedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : operationId.

## FinTradeSecurity

Table : `fin_trade_securities`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| operationId | operationId | texte | oui |  |
| operation | — | lien vers FinBusinessOperation (pas une colonne) | oui | lien par operationId ; supprimé avec la fiche liée |
| instrumentId | instrumentId | texte | non |  |
| guaranteeId | guaranteeId | texte | non |  |
| kind | kind | texte | oui | 12 caractères au plus |
| rate | rate | nombre décimal | non |  |
| baseDa | baseDa | nombre décimal | non |  |
| amountDa | amountDa | nombre décimal | oui |  |
| externalRef | externalRef | texte | oui | 60 caractères au plus |
| docId | docId | texte | oui |  |
| blockedAt | blockedAt | date et heure | oui |  |
| releasedAt | releasedAt | date et heure | non |  |
| releaseRef | releaseRef | texte | non | 60 caractères au plus |
| releaseDocId | releaseDocId | texte | non |  |
| createdById | createdById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : operationId.

## FinTradeSignatory

Table : `fin_trade_signatories`

Commentaire du code : A person who signs for the company, the document of their powers and its end (SOC-F001).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| businessId | businessId | texte | oui |  |
| business | — | lien vers FinBusiness (pas une colonne) | oui | lien par businessId ; supprimé avec la fiche liée |
| name | name | texte | oui | 120 caractères au plus |
| position | position | texte | non | 120 caractères au plus |
| powerDocId | powerDocId | texte | non |  |
| validTo | validTo | date et heure | non |  |
| revokedAt | revokedAt | date et heure | non |  |
| createdById | createdById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : businessId.

## FinTradeTax

Table : `fin_trade_taxes`

Commentaire du code : The domiciliation tax of an import (TDB-F001 to F006): its base in DA at a dated fiscal rate, the rule applied (a simulation while the rule is not confirmed), the declaration, the receipt and the gap — never a refund made here.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| operationId | operationId | texte | oui | unique |
| operation | — | lien vers FinBusinessOperation (pas une colonne) | oui | lien par operationId ; supprimé avec la fiche liée |
| category | category | texte | oui | 12 caractères au plus |
| contractVersion | contractVersion | nombre entier | oui |  |
| baseCurrency | baseCurrency | texte | oui | 3 caractères au plus |
| baseAmount | baseAmount | nombre décimal | oui |  |
| fiscalRate | fiscalRate | nombre décimal | oui |  |
| fiscalRateDate | fiscalRateDate | date et heure | oui |  |
| fiscalRateSource | fiscalRateSource | texte | oui | 200 caractères au plus |
| baseDa | baseDa | nombre décimal | oui |  |
| ruleKey | ruleKey | texte | non | 20 caractères au plus |
| ratePct | ratePct | nombre décimal | oui |  |
| floorDa | floorDa | nombre décimal | non |  |
| simulation | simulation | oui / non | oui | par défaut : true |
| computedDa | computedDa | nombre décimal | oui |  |
| exemptionReason | exemptionReason | texte | non | 300 caractères au plus |
| exemptionDocId | exemptionDocId | texte | non |  |
| c25Ref | c25Ref | texte | non | 60 caractères au plus |
| declaredAt | declaredAt | date et heure | non |  |
| paidDa | paidDa | nombre décimal | non |  |
| receiptRef | receiptRef | texte | non | 60 caractères au plus |
| receiptDocId | receiptDocId | texte | non |  |
| paidAt | paidAt | date et heure | non |  |
| createdById | createdById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

## FinTradeTransition

Table : `fin_trade_transitions`

Commentaire du code : Every move of an axis, never changed (SOC-F022), with the external reference and the proof of a decision received.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| operationId | operationId | texte | oui |  |
| operation | — | lien vers FinBusinessOperation (pas une colonne) | oui | lien par operationId ; supprimé avec la fiche liée |
| axis | axis | texte | oui | 14 caractères au plus |
| fromState | fromState | texte | oui | 16 caractères au plus |
| toState | toState | texte | oui | 16 caractères au plus |
| actorId | actorId | texte | oui |  |
| reason | reason | texte | non | 500 caractères au plus |
| externalRef | externalRef | texte | non | 80 caractères au plus |
| proofDocId | proofDocId | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : operationId, createdAt.

## FinTradeWithholding

Table : `fin_trade_withholdings`

Commentaire du code : Mise en service: a withholding or justified deduction on an import of services (TLS-F003 to F009, CAL-024/025).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| operationId | operationId | texte | oui |  |
| operation | — | lien vers FinBusinessOperation (pas une colonne) | oui | lien par operationId ; supprimé avec la fiche liée |
| documentId | documentId | texte | non |  |
| scope | scope | texte | oui |  |
| tax | tax | texte | oui | 8 caractères au plus |
| currency | currency | texte | oui | 3 caractères au plus |
| baseAmount | baseAmount | nombre décimal | oui |  |
| amount | amount | nombre décimal | oui |  |
| ratePct | ratePct | nombre décimal | non |  |
| noteRef | noteRef | texte | oui | 60 caractères au plus |
| noteDocId | noteDocId | texte | oui |  |
| status | status | texte | oui | par défaut : "computed" ; 10 caractères au plus |
| paidDa | paidDa | nombre décimal | non |  |
| paidAt | paidAt | date et heure | non |  |
| receiptRef | receiptRef | texte | non | 60 caractères au plus |
| receiptDocId | receiptDocId | texte | non |  |
| justifiedById | justifiedById | texte | non |  |
| justifiedAt | justifiedAt | date et heure | non |  |
| createdById | createdById | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Unicité : operationId, scope, tax.

Index de recherche : operationId.

## FinTransaction

Table : `fin_transactions`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| sharedExpense | — | lien vers FinSharedExpense (pas une colonne) | non |  |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| kind | kind | texte | oui | 12 caractères au plus |
| accountId | accountId | texte | non |  |
| account | — | lien vers FinAccount (pas une colonne) | non | lien par accountId ; supprimé avec la fiche liée |
| transferId | transferId | texte | non | 36 caractères au plus |
| value | value | nombre décimal | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| occurredAt | occurredAt | date et heure | oui |  |
| categoryId | categoryId | texte | non |  |
| category | — | lien vers FinCategory (pas une colonne) | non | lien par categoryId ; vidé si la fiche liée est supprimée |
| subcategory | subcategory | texte | non | 60 caractères au plus |
| paymentMethod | paymentMethod | texte | non | 20 caractères au plus |
| tagId | tagId | texte | non |  |
| tag | — | lien vers FinTag (pas une colonne) | non | lien par tagId ; vidé si la fiche liée est supprimée |
| payer | payer | texte | non | 80 caractères au plus |
| place | place | texte | non | 120 caractères au plus |
| clearing | clearing | texte | oui | par défaut : "unchecked" ; 12 caractères au plus |
| note | note | texte | non | 300 caractères au plus |
| shared | shared | oui / non | oui | par défaut : false |
| planned | planned | oui / non | oui | par défaut : false |
| receipt | — | lien vers Media (pas une colonne) | non |  |
| scope | scope | texte | oui | par défaut : "personal" ; 20 caractères au plus |
| source | source | texte | oui | 20 caractères au plus |
| sourceRef | sourceRef | texte | non | 200 caractères au plus |
| status | status | texte | oui | 20 caractères au plus |
| confidence | confidence | texte | non | 10 caractères au plus |
| consentUses | consentUses | données structurées (JSON) | oui | par défaut : "[]" |
| effectiveAt | effectiveAt | date et heure | oui | par défaut : date de création |
| collectedAt | collectedAt | date et heure | oui | par défaut : date de création |
| version | version | nombre entier | oui | par défaut : 1 |
| archivedAt | archivedAt | date et heure | non |  |
| deletedAt | deletedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : userId, occurredAt ; userId, kind, value, occurredAt ; categoryId ; accountId ; transferId ; tagId.

## Formation

Table : `formations`

Commentaire du code : A training programme made of an ordered list of courses. The number of courses is NOT stored: it is count(courses), so it can never disagree with the real list (P2-02 "définir le nombre de cours").

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| ownerSpaceId | ownerSpaceId | texte | non |  |
| ownerSpace | — | lien vers FinPartnerSpace (pas une colonne) | non | lien par ownerSpaceId ; supprimé avec la fiche liée |
| institutionSessions | — | liste de FinInstitutionSession (pas une colonne) | non |  |
| academyCase | — | lien vers FinAcademyCase (pas une colonne) | non |  |
| pretests | — | liste de FinPretest (pas une colonne) | non |  |
| academyModules | — | liste de FinAcademyModule (pas une colonne) | non |  |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| slug | slug | texte | oui | unique |
| title | title | texte | oui |  |
| description | description | texte | oui | texte long |
| status | status | texte | oui | par défaut : "draft" |
| requiredAccessLevel | requiredAccessLevel | texte | oui | par défaut : "standard" |
| targetAccountTypes | targetAccountTypes | données structurées (JSON) | oui | par défaut : "[]" |
| educationProfiles | educationProfiles | données structurées (JSON) | oui | par défaut : "[]" |
| categoryId | categoryId | texte | non |  |
| category | — | lien vers FormationCategory (pas une colonne) | non | lien par categoryId ; vidé si la fiche liée est supprimée |
| coverImageId | coverImageId | texte | non | unique |
| coverImage | — | lien vers Media (pas une colonne) | non | lien par coverImageId ; vidé si la fiche liée est supprimée |
| certificationEnabled | certificationEnabled | oui / non | oui | par défaut : true |
| certificationTitle | certificationTitle | texte | non |  |
| certificationDescription | certificationDescription | texte | non | texte long |
| subtitle | subtitle | texte | non |  |
| level | level | texte | non |  |
| theme | theme | texte | non | 60 caractères au plus |
| objectives | objectives | données structurées (JSON) | oui | par défaut : "[]" |
| prerequisites | prerequisites | données structurées (JSON) | oui | par défaut : "[]" |
| createdById | createdById | texte | non |  |
| createdBy | — | lien vers User (pas une colonne) | non | lien par createdById ; vidé si la fiche liée est supprimée |
| publishedAt | publishedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| courses | — | liste de Course (pas une colonne) | non |  |
| sections | — | liste de Section (pas une colonne) | non |  |
| enrollments | — | liste de Enrollment (pas une colonne) | non |  |
| quizzes | — | liste de Quiz (pas une colonne) | non |  |
| finalQuiz | — | lien vers Quiz (pas une colonne) | non |  |
| partnerCohorts | — | liste de FinPartnerCohortFormation (pas une colonne) | non |  |

Index de recherche : status.

## FormationCategory

Table : `formation_categories`

Commentaire du code : --------------------------------------------------------------------------- E-Learning (P2-01) Conventions, same as User: - Status-like fields are plain strings validated in the application layer (constants in src/constants/elearning.js) AND guarded by CHECK constraints added by hand in the migration, so no code path can store an invalid value. - Only the model lives here. Endpoints belong to P2-02 (admin) and P2-03/P2-04 (learner), media handling to P2-06. ---------------------------------------------------------------------------

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| slug | slug | texte | oui | unique |
| name | name | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| formations | — | liste de Formation (pas une colonne) | non |  |

## ForumPost

Table : `forum_posts`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| threadId | threadId | texte | oui |  |
| thread | — | lien vers ForumThread (pas une colonne) | oui | lien par threadId ; supprimé avec la fiche liée |
| authorId | authorId | texte | oui |  |
| author | — | lien vers User (pas une colonne) | oui | lien par authorId ; supprimé avec la fiche liée |
| body | body | texte | oui | texte long |
| status | status | texte | oui | 12 caractères au plus |
| heldReason | heldReason | texte | non | 40 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| reports | — | liste de ForumReport (pas une colonne) | non |  |

Index de recherche : threadId ; authorId.

## ForumReport

Table : `forum_reports`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| threadId | threadId | texte | non |  |
| thread | — | lien vers ForumThread (pas une colonne) | non | lien par threadId ; supprimé avec la fiche liée |
| postId | postId | texte | non |  |
| post | — | lien vers ForumPost (pas une colonne) | non | lien par postId ; supprimé avec la fiche liée |
| reporterId | reporterId | texte | oui |  |
| reporter | — | lien vers User (pas une colonne) | oui | lien par reporterId ; supprimé avec la fiche liée |
| reason | reason | texte | oui | 20 caractères au plus |
| note | note | texte | non | 300 caractères au plus |
| status | status | texte | oui | par défaut : "open" ; 12 caractères au plus |
| decision | decision | texte | non | 12 caractères au plus |
| decisionNote | decisionNote | texte | non | 300 caractères au plus |
| decidedById | decidedById | texte | non |  |
| decidedAt | decidedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : status.

## ForumThread

Table : `forum_threads`

Commentaire du code : P13-05, lot G: the forum of mutual help (ECR-0156 to 0158).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| authorId | authorId | texte | oui |  |
| author | — | lien vers User (pas une colonne) | oui | lien par authorId ; supprimé avec la fiche liée |
| category | category | texte | oui | 20 caractères au plus |
| title | title | texte | oui | 200 caractères au plus |
| body | body | texte | oui | texte long |
| status | status | texte | oui | 12 caractères au plus |
| heldReason | heldReason | texte | non | 40 caractères au plus |
| replyCount | replyCount | nombre entier | oui | par défaut : 0 |
| lastActivityAt | lastActivityAt | date et heure | oui | par défaut : date de création |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| posts | — | liste de ForumPost (pas une colonne) | non |  |
| reports | — | liste de ForumReport (pas une colonne) | non |  |

Index de recherche : status, lastActivityAt ; authorId.

## GlossaryTerm

Table : `glossary_terms`

Commentaire du code : ---- "Apprendre" glossary and mini-guides (P2-08) ----------------------------- Both are written by an administrator (rule: nothing financial, legal or tariff-specific is invented — only general definitions), in one language, like articles and formations.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| slug | slug | texte | oui | unique |
| term | term | texte | oui | 120 caractères au plus |
| definition | definition | texte | oui | texte long |
| example | example | texte | non | texte long |
| simulatorKey | simulatorKey | texte | non | 60 caractères au plus |
| relatedTerms | relatedTerms | données structurées (JSON) | oui | par défaut : "[]" |
| level | level | texte | non |  |
| theme | theme | texte | non | 60 caractères au plus |
| status | status | texte | oui | par défaut : "draft" |
| language | language | texte | oui | par défaut : "fr" |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| revisions | — | liste de GlossaryTermRevision (pas une colonne) | non |  |

## GlossaryTermRevision

Table : `glossary_term_revisions`

Commentaire du code : A snapshot taken right before a term's definition changes (the client requires a history: "une définition remplacée garde son historique"), exactly the pattern already used for lessons (LessonRevision).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| termId | termId | texte | oui |  |
| term | — | lien vers GlossaryTerm (pas une colonne) | oui | lien par termId ; supprimé avec la fiche liée |
| definition | definition | texte | oui | texte long |
| example | example | texte | non | texte long |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : termId, createdAt.

## LearningFavorite

Table : `learning_favorites`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| kind | kind | texte | oui | 20 caractères au plus |
| refId | refId | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Unicité : userId, kind, refId.

Index de recherche : userId, createdAt.

## LessonBlock

Table : `lesson_blocks`

Commentaire du code : --------------------------------------------------------------------------- Content of a lesson as an ordered list of typed blocks (P3-12). The server validates `data` for each type (services/blocks.service.js): the browser never sends raw HTML that is stored as is. `courses.body` and the files attached before blocks existed are kept (expand / contract): a lesson WITHOUT blocks is still read the old way. ---------------------------------------------------------------------------

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| courseId | courseId | texte | oui |  |
| course | — | lien vers Course (pas une colonne) | oui | lien par courseId ; supprimé avec la fiche liée |
| type | type | texte | oui |  |
| position | position | nombre entier | oui |  |
| data | data | données structurées (JSON) | oui | par défaut : "{}" |
| mediaId | mediaId | texte | non |  |
| media | — | lien vers Media (pas une colonne) | non | lien par mediaId, courseId ; supprimé avec la fiche liée |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : courseId, position.

## LessonRevision

Table : `lesson_revisions`

Commentaire du code : Snapshot of the blocks of a lesson: history with restoration. Taken automatically (at most one every few minutes while editing) and on demand.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| courseId | courseId | texte | oui |  |
| course | — | lien vers Course (pas une colonne) | oui | lien par courseId ; supprimé avec la fiche liée |
| blocks | blocks | données structurées (JSON) | oui |  |
| label | label | texte | non |  |
| createdById | createdById | texte | non |  |
| createdBy | — | lien vers User (pas une colonne) | non | lien par createdById ; vidé si la fiche liée est supprimée |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : courseId, createdAt.

## Media

Table : `media`

Commentaire du code : A file (video, image, document). The file itself lives in PRIVATE storage: storageKey is an internal key, it must never be serialised to a client or used as a public URL (TASKS.md rule 4, P2-06 signed/temporary access).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| kind | kind | texte | oui |  |
| storageKey | storageKey | texte | oui | unique |
| originalName | originalName | texte | oui | 255 caractères au plus |
| mimeType | mimeType | texte | oui |  |
| sizeBytes | sizeBytes | nombre entier | oui |  |
| courseId | courseId | texte | non |  |
| course | — | lien vers Course (pas une colonne) | non | lien par courseId ; supprimé avec la fiche liée |
| uploadedById | uploadedById | texte | non |  |
| uploadedBy | — | lien vers User (pas une colonne) | non | lien par uploadedById ; vidé si la fiche liée est supprimée |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| coverOf | — | lien vers Formation (pas une colonne) | non |  |
| articleId | articleId | texte | non |  |
| article | — | lien vers Article (pas une colonne) | non | lien par articleId ; supprimé avec la fiche liée |
| articleCoverOf | — | lien vers Article (pas une colonne) | non |  |
| blocks | — | liste de LessonBlock (pas une colonne) | non |  |
| finTransactionId | finTransactionId | texte | non | unique |
| finTransaction | — | lien vers FinTransaction (pas une colonne) | non | lien par finTransactionId ; supprimé avec la fiche liée |
| sharedExpenseId | sharedExpenseId | texte | non | unique |
| sharedExpense | — | lien vers FinSharedExpense (pas une colonne) | non | lien par sharedExpenseId ; supprimé avec la fiche liée |
| businessDocumentId | businessDocumentId | texte | non | unique |
| businessDocument | — | lien vers FinBusinessDocument (pas une colonne) | non | lien par businessDocumentId ; supprimé avec la fiche liée |
| dataRoomDocId | dataRoomDocId | texte | non | unique |
| dataRoomDoc | — | lien vers FinBusinessDataRoomDoc (pas une colonne) | non | lien par dataRoomDocId ; supprimé avec la fiche liée |
| vaultDocId | vaultDocId | texte | non | unique |
| vaultDoc | — | lien vers FinBusinessVaultDoc (pas une colonne) | non | lien par vaultDocId ; supprimé avec la fiche liée |
| businessStampId | businessStampId | texte | non | unique |
| businessStamp | — | lien vers FinBusinessStamp (pas une colonne) | non | lien par businessStampId ; supprimé avec la fiche liée |

Unicité : id, courseId.

Index de recherche : courseId ; articleId.

## MiniGuide

Table : `mini_guides`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| slug | slug | texte | oui | unique |
| title | title | texte | oui | 150 caractères au plus |
| body | body | texte | oui | texte long |
| level | level | texte | non |  |
| theme | theme | texte | non | 60 caractères au plus |
| simulatorKey | simulatorKey | texte | non | 60 caractères au plus |
| status | status | texte | oui | par défaut : "draft" |
| language | language | texte | oui | par défaut : "fr" |
| position | position | nombre entier | oui | par défaut : 0 |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

## NewsletterDelivery

Table : `newsletter_deliveries`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| issueId | issueId | texte | oui |  |
| issue | — | lien vers NewsletterIssue (pas une colonne) | oui | lien par issueId ; supprimé avec la fiche liée |
| subscriberId | subscriberId | texte | oui |  |
| subscriber | — | lien vers NewsletterSubscriber (pas une colonne) | oui | lien par subscriberId ; supprimé avec la fiche liée |
| sentAt | sentAt | date et heure | non |  |
| error | error | texte | non | 300 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Unicité : issueId, subscriberId.

## NewsletterIssue

Table : `newsletter_issues`

Commentaire du code : SRV-0016, 0038, 0150, 0188 (24/12): an edition of the newsletter, frozen with its fingerprint, approved by a second administrator, then sent once to each confirmed subscriber (with a personal unsubscribe link).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| status | status | texte | oui | par défaut : "draft" ; 10 caractères au plus |
| messages | messages | données structurées (JSON) | oui |  |
| articles | articles | données structurées (JSON) | oui |  |
| fingerprint | fingerprint | texte | oui | 64 caractères au plus |
| preparedById | preparedById | texte | oui |  |
| preparedAt | preparedAt | date et heure | oui | par défaut : date de création |
| approvedById | approvedById | texte | non |  |
| approvedAt | approvedAt | date et heure | non |  |
| sentAt | sentAt | date et heure | non |  |
| cancelledAt | cancelledAt | date et heure | non |  |
| deliveries | — | liste de NewsletterDelivery (pas une colonne) | non |  |

Index de recherche : status.

## NewsletterSubscriber

Table : `newsletter_subscribers`

Commentaire du code : --------------------------------------------------------------------------- Newsletter (P3-05). Double opt-in: an address is only "confirmed" once its owner clicked the link sent to it; the confirmation date is the proof of consent. Links carry a signed token (HMAC) computed from the row id, so no token is stored. Deleting a row erases the person completely. ---------------------------------------------------------------------------

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| email | email | texte | oui | unique ; 254 caractères au plus |
| status | status | texte | oui | par défaut : "pending" |
| locale | locale | texte | oui | par défaut : "fr" |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| confirmedAt | confirmedAt | date et heure | non |  |
| unsubscribedAt | unsubscribedAt | date et heure | non |  |
| lastEmailAt | lastEmailAt | date et heure | non |  |
| deliveries | — | liste de NewsletterDelivery (pas une colonne) | non |  |

Index de recherche : status.

## PaymentEvent

Table : `payment_events`

Commentaire du code : Every notification received from a provider, once: the UNIQUE (provider, externalId) pair is what makes a replayed or duplicated notification a no-op. Only what is needed to audit the outcome is kept, never the raw payload (it may hold personal data).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| provider | provider | texte | oui | 30 caractères au plus |
| externalId | externalId | texte | oui | 191 caractères au plus |
| type | type | texte | oui | 60 caractères au plus |
| orderId | orderId | texte | non |  |
| order | — | lien vers PaymentOrder (pas une colonne) | non | lien par orderId ; vidé si la fiche liée est supprimée |
| outcome | outcome | texte | oui | 30 caractères au plus |
| receivedAt | receivedAt | date et heure | oui | par défaut : date de création |

Unicité : provider, externalId.

## PaymentOffer

Table : `payment_offers`

Commentaire du code : ---- Payment (P3-09): provider-independent base ------------------------------ What can be bought. Prices are entered by an administrator from the client's figures (never invented). Amounts are INTEGERS in the currency's smallest unit (centimes...): no floating point anywhere in money.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| name | name | texte | oui | 120 caractères au plus |
| description | description | texte | non | texte long |
| amount | amount | nombre entier | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| accessLevel | accessLevel | texte | oui | par défaut : "premium" ; 20 caractères au plus |
| isActive | isActive | oui / non | oui | par défaut : false |
| position | position | nombre entier | oui | par défaut : 0 |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| orders | — | liste de PaymentOrder (pas une colonne) | non |  |

## PaymentOrder

Table : `payment_orders`

Commentaire du code : One purchase attempt. Amount, currency and access level are COPIED from the offer when the order is created: changing an offer's price later never changes what an existing order is worth. Orders are kept for accounting: an offer or a user with orders cannot be deleted (RESTRICT).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; suppression : Restrict |
| offerId | offerId | texte | oui |  |
| offer | — | lien vers PaymentOffer (pas une colonne) | oui | lien par offerId ; suppression : Restrict |
| amount | amount | nombre entier | oui |  |
| currency | currency | texte | oui | 3 caractères au plus |
| accessLevel | accessLevel | texte | oui | 20 caractères au plus |
| status | status | texte | oui | par défaut : "pending" ; 20 caractères au plus |
| provider | provider | texte | oui | 30 caractères au plus |
| providerReference | providerReference | texte | non | unique ; 191 caractères au plus |
| paidAt | paidAt | date et heure | non |  |
| refundedAt | refundedAt | date et heure | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| events | — | liste de PaymentEvent (pas une colonne) | non |  |

Index de recherche : userId, createdAt ; status.

## PlatformSetting

Table : `platform_settings`

Commentaire du code : Small set of platform-wide switches an administrator can change without a deployment (P3-16): maintenance mode, public contact details, and any future key the admin panel adds. Free-form key/value on purpose: adding a new setting never needs a migration.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| key | key | texte | oui | identifiant |
| value | value | texte | oui | texte long |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

## Quiz

Table : `quizzes`

Commentaire du code : --------------------------------------------------------------------------- Quizzes (P3-13). A quiz is attached to a lesson, to a chapter or to the END of the formation (at most one per target). Correct answers, explanations and accepted answers NEVER leave the server before a learner has submitted an attempt; grading is done by the server. A REQUIRED quiz must be passed to finish the formation (and get the certificate). ---------------------------------------------------------------------------

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| academyModule | — | lien vers FinAcademyModule (pas une colonne) | non |  |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| formationId | formationId | texte | oui |  |
| formation | — | lien vers Formation (pas une colonne) | oui | lien par formationId ; supprimé avec la fiche liée |
| scope | scope | texte | oui |  |
| courseId | courseId | texte | non |  |
| course | — | lien vers Course (pas une colonne) | non | lien par courseId, formationId ; supprimé avec la fiche liée |
| sectionId | sectionId | texte | non |  |
| section | — | lien vers Section (pas une colonne) | non | lien par sectionId, formationId ; supprimé avec la fiche liée |
| finalFormationId | finalFormationId | texte | non | unique |
| finalOf | — | lien vers Formation (pas une colonne) | non | lien par finalFormationId ; supprimé avec la fiche liée |
| title | title | texte | oui |  |
| instructions | instructions | texte | oui | par défaut : "" ; texte long |
| passingScore | passingScore | nombre entier | oui | par défaut : 70 |
| gradingVersion | gradingVersion | nombre entier | oui | par défaut : 1 |
| maxAttempts | maxAttempts | nombre entier | non |  |
| shuffleQuestions | shuffleQuestions | oui / non | oui | par défaut : false |
| drawCount | drawCount | nombre entier | non |  |
| isRequired | isRequired | oui / non | oui | par défaut : false |
| showCorrection | showCorrection | oui / non | oui | par défaut : true |
| isComplete | isComplete | oui / non | oui | par défaut : false |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| questions | — | liste de QuizQuestion (pas une colonne) | non |  |
| attempts | — | liste de QuizAttempt (pas une colonne) | non |  |

Unicité : id, formationId ; courseId ; sectionId.

Index de recherche : formationId.

## QuizAttempt

Table : `quiz_attempts`

Commentaire du code : One try of a learner. Created when the learner starts (the questions are served then, without the answers), completed when the learner submits (graded by the server, once).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| quizId | quizId | texte | oui |  |
| formationId | formationId | texte | oui |  |
| quiz | — | lien vers Quiz (pas une colonne) | oui | lien par quizId, formationId ; supprimé avec la fiche liée |
| enrollmentId | enrollmentId | texte | oui |  |
| enrollment | — | lien vers Enrollment (pas une colonne) | oui | lien par enrollmentId, formationId ; supprimé avec la fiche liée |
| startedAt | startedAt | date et heure | oui | par défaut : date de création |
| submittedAt | submittedAt | date et heure | non |  |
| questionOrder | questionOrder | données structurées (JSON) | oui | par défaut : "[]" |
| gradingVersion | gradingVersion | nombre entier | oui | par défaut : 1 |
| choiceOrder | choiceOrder | données structurées (JSON) | non |  |
| criticalErrors | criticalErrors | nombre entier | non |  |
| score | score | nombre entier | non |  |
| earnedPoints | earnedPoints | nombre entier | non |  |
| totalPoints | totalPoints | nombre entier | non |  |
| passed | passed | oui / non | non |  |
| answers | — | liste de QuizAttemptAnswer (pas une colonne) | non |  |

Index de recherche : enrollmentId, quizId ; quizId.

## QuizAttemptAnswer

Table : `quiz_attempt_answers`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| attemptId | attemptId | texte | oui |  |
| attempt | — | lien vers QuizAttempt (pas une colonne) | oui | lien par attemptId ; supprimé avec la fiche liée |
| questionId | questionId | texte | oui |  |
| choiceIds | choiceIds | données structurées (JSON) | oui | par défaut : "[]" |
| text | text | texte | oui | par défaut : "" ; texte long |
| correct | correct | oui / non | oui |  |
| points | points | nombre entier | oui |  |

Unicité : attemptId, questionId.

## QuizChoice

Table : `quiz_choices`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| questionId | questionId | texte | oui |  |
| question | — | lien vers QuizQuestion (pas une colonne) | oui | lien par questionId ; supprimé avec la fiche liée |
| position | position | nombre entier | oui |  |
| text | text | texte | oui | texte long |
| isCorrect | isCorrect | oui / non | oui | par défaut : false |

Index de recherche : questionId, position.

## QuizQuestion

Table : `quiz_questions`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| quizId | quizId | texte | oui |  |
| quiz | — | lien vers Quiz (pas une colonne) | oui | lien par quizId ; supprimé avec la fiche liée |
| type | type | texte | oui |  |
| position | position | nombre entier | oui |  |
| prompt | prompt | texte | oui | par défaut : "" ; texte long |
| explanation | explanation | texte | oui | par défaut : "" ; texte long |
| points | points | nombre entier | oui | par défaut : 1 |
| acceptedAnswers | acceptedAnswers | données structurées (JSON) | oui | par défaut : "[]" |
| critical | critical | oui / non | oui | par défaut : false |
| choices | — | liste de QuizChoice (pas une colonne) | non |  |

Index de recherche : quizId, position.

## Section

Table : `sections`

Commentaire du code : A chapter of a formation (P3-11): groups lessons. A chapter that still contains lessons cannot be deleted (RESTRICT): progress lives on the lessons.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| formationId | formationId | texte | oui |  |
| formation | — | lien vers Formation (pas une colonne) | oui | lien par formationId ; supprimé avec la fiche liée |
| title | title | texte | oui |  |
| description | description | texte | non | texte long |
| position | position | nombre entier | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| courses | — | liste de Course (pas une colonne) | non |  |
| quizzes | — | liste de Quiz (pas une colonne) | non |  |

Unicité : id, formationId.

Index de recherche : formationId, position.

## SecurityEvent

Table : `security_events`

Commentaire du code : R56-12 (ECR-0015 « Paramètres et sécurité »): the access and security journal of an account — a sign-in, a changed password, two-factor turned on or off, a changed e-mail, sessions closed, data exported. Kept with the account, erased with it. No network address is kept: only what happened and when.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| kind | kind | texte | oui | 24 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : userId, createdAt.

## SimulationScenario

Table : `simulation_scenarios`

Commentaire du code : A simulation the user chose to keep (P4-16, screen C18). The client's rule for this screen is explicit: "hypothèses sauvegardées avec résultat" and "chaque simulateur porte version de formule". Hence three JSON columns instead of one: inputs what the person typed, in the units of the engine (centimes, decimal rates). The results are RECOMPUTED from these on every read-back, so a scenario is never a screenshot of numbers whose origin nobody can check. hypotheses the assumptions the simulation ran under (a monthly return, an inflation rate, an horizon), as the simulator returned them. versions { Fxxx: version } for every formula the result used. Why the versions are stored rather than looked up: a formula may change after the scenario was saved. Keeping the version it ran under is what lets the screen say, a year later, "this figure came from F021 version 1" instead of silently showing a different number under the same name.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| simulator | simulator | texte | oui |  |
| title | title | texte | oui | 120 caractères au plus |
| currency | currency | texte | oui | 3 caractères au plus |
| inputs | inputs | données structurées (JSON) | oui |  |
| hypotheses | hypotheses | données structurées (JSON) | non |  |
| versions | versions | données structurées (JSON) | oui | par défaut : "{}" |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

Index de recherche : userId, createdAt.

## Tag

Table : `tags`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| slug | slug | texte | oui | unique |
| name | name | texte | oui |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| articles | — | liste de ArticleTag (pas une colonne) | non |  |

## TechIncident

Table : `tech_incidents`

Commentaire du code : 2026-12-10: the technical incidents (server errors, slow answers, errors met by a browser), kept 30 days.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| kind | kind | texte | oui | 12 caractères au plus |
| method | method | texte | oui | 8 caractères au plus |
| route | route | texte | oui | 191 caractères au plus |
| status | status | nombre entier | non |  |
| durationMs | durationMs | nombre entier | non |  |
| message | message | texte | non | 300 caractères au plus |
| reference | reference | texte | non | 16 caractères au plus |
| page | page | texte | non | 191 caractères au plus |
| userId | userId | texte | non | 191 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : createdAt ; kind, createdAt.

## TechMetricHour

Table : `tech_metric_hours`

Commentaire du code : R60-7 (SRV-0022, 0069, 0158, 0207): the answers of the API counted by hour and by route (masked), kept 30 days, without personal data — to see the error rate and the latency, not who asked.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| hour | hour | date et heure | oui |  |
| method | method | texte | oui | 8 caractères au plus |
| route | route | texte | oui | 191 caractères au plus |
| count | count | nombre entier | oui | par défaut : 0 |
| errors5xx | errors5xx | nombre entier | oui | par défaut : 0 |
| errors4xx | errors4xx | nombre entier | oui | par défaut : 0 |
| sumMs | sumMs | nombre entier | oui | par défaut : 0 |
| maxMs | maxMs | nombre entier | oui | par défaut : 0 |
| under100 | under100 | nombre entier | oui | par défaut : 0 |
| under300 | under300 | nombre entier | oui | par défaut : 0 |
| under1000 | under1000 | nombre entier | oui | par défaut : 0 |
| under2000 | under2000 | nombre entier | oui | par défaut : 0 |
| over2000 | over2000 | nombre entier | oui | par défaut : 0 |

Unicité : hour, method, route.

Index de recherche : hour.

## ToolFavorite

Table : `tool_favorites`

Commentaire du code : A piece of "Apprendre" content someone kept (P2-08, the client's "favoris"). `kind` says which table `refId` points into ("course" \| "article" \| "term" \| "guide"), validated at the application layer against one closed list. No foreign key on purpose: four nullable columns, three of them always null, would be a worse model than one typed reference, and a favourite pointing at content that has since been deleted or unpublished is simply dropped when the list is read. The favourite tools of the single catalogue (P8-15, OUT-01). A code of constants/finToolsCatalogue.js, not a foreign key: the catalogue is a constant, and a code that leaves it simply stops being shown.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| code | code | texte | oui | 20 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Unicité : userId, code.

Index de recherche : userId, createdAt.

## TradeCountry

Table : `trade_countries`

Commentaire du code : R45-A (2026-12-14): the register of countries for international trade — FATF and EU lists, Algeria's agreements (EU association, GZALE, bilateral, ZLECAf) — maintained by an administrator (constants/tradeCountries.js).

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| iso | iso | texte | oui | identifiant ; 2 caractères au plus |
| nameFr | nameFr | texte | non | 120 caractères au plus |
| nameEn | nameEn | texte | non | 120 caractères au plus |
| nameAr | nameAr | texte | non | 120 caractères au plus |
| fatf | fatf | texte | oui | par défaut : "none" ; 12 caractères au plus |
| fatfMeasure | fatfMeasure | texte | non | 16 caractères au plus |
| euListed | euListed | oui / non | oui | par défaut : false |
| euSection | euSection | texte | non | 4 caractères au plus |
| euChange | euChange | texte | oui | par défaut : "none" ; 10 caractères au plus |
| euAgreement | euAgreement | oui / non | oui | par défaut : false |
| gzale | gzale | oui / non | oui | par défaut : false |
| bilateral | bilateral | oui / non | oui | par défaut : false |
| zlecafSigned | zlecafSigned | date et heure | non |  |
| zlecafRatified | zlecafRatified | date et heure | non |  |
| zlecafDgd | zlecafDgd | texte | non | 12 caractères au plus |
| note | note | texte | non | 500 caractères au plus |
| source | source | texte | non | 300 caractères au plus |
| verifiedAt | verifiedAt | date et heure | non |  |
| updatedById | updatedById | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

## TradeCountryChange

Table : `trade_country_changes`

Commentaire du code : Every change of the register, kept: the state before and after, who, and the validator's decision.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| iso | iso | texte | oui | 2 caractères au plus |
| action | action | texte | oui | 10 caractères au plus |
| before | before | données structurées (JSON) | non |  |
| after | after | données structurées (JSON) | non |  |
| decision | decision | texte | non | 300 caractères au plus |
| changedById | changedById | texte | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |

Index de recherche : iso, createdAt.

## User

Table : `users`

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| caseRecords | — | liste de FinCaseRecord (pas une colonne) | non |  |
| pretests | — | liste de FinPretest (pas une colonne) | non |  |
| skillRecords | — | liste de FinSkillRecord (pas une colonne) | non |  |
| finPushSubscriptions | — | liste de FinPushSubscription (pas une colonne) | non |  |
| finMissionAttempts | — | liste de FinMissionAttempt (pas une colonne) | non |  |
| finSnapshots | — | liste de FinSnapshot (pas une colonne) | non |  |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| email | email | texte | oui | unique ; 254 caractères au plus |
| passwordHash | passwordHash | texte | oui |  |
| mfaSecret | mfaSecret | texte | non | 255 caractères au plus |
| mfaPendingSecret | mfaPendingSecret | texte | non | 255 caractères au plus |
| mfaEnabledAt | mfaEnabledAt | date et heure | non |  |
| mfaLastStep | mfaLastStep | nombre entier | non |  |
| firmApiTokens | — | liste de FinFirmApiToken (pas une colonne) | non |  |
| securityEvents | — | liste de SecurityEvent (pas une colonne) | non |  |
| signatures | — | liste de FinSignature (pas une colonne) | non |  |
| name | name | texte | oui |  |
| firstName | firstName | texte | non | 60 caractères au plus |
| lastName | lastName | texte | non | 60 caractères au plus |
| proIdentity | — | lien vers UserProIdentity (pas une colonne) | non |  |
| accountType | accountType | texte | oui |  |
| spaces | spaces | données structurées (JSON) | non |  |
| solutions | solutions | données structurées (JSON) | non |  |
| grantedSpaces | grantedSpaces | données structurées (JSON) | non |  |
| accessLevel | accessLevel | texte | oui | par défaut : "standard" |
| role | role | texte | oui | par défaut : "user" |
| status | status | texte | oui | par défaut : "active" |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |
| finPublic | finPublic | texte | non |  |
| finSecondaryPublics | finSecondaryPublics | données structurées (JSON) | oui | par défaut : "[]" |
| finAgeRange | finAgeRange | texte | non |  |
| finCountry | finCountry | texte | non | 2 caractères au plus |
| finCurrency | finCurrency | texte | oui | par défaut : "DZD" ; 3 caractères au plus |
| finSituation | finSituation | texte | non |  |
| finMainIntention | finMainIntention | texte | non |  |
| finHorizon | finHorizon | texte | non |  |
| finOnboardedAt | finOnboardedAt | date et heure | non |  |
| finReserveTargetMonths | finReserveTargetMonths | nombre entier | non |  |
| finReserveMethod | finReserveMethod | texte | non | 10 caractères au plus |
| finCarryChoices | finCarryChoices | données structurées (JSON) | oui | par défaut : "{}" |
| finIncomeRegularity | finIncomeRegularity | texte | oui | par défaut : "stable" ; 10 caractères au plus |
| finFirstSteps | finFirstSteps | données structurées (JSON) | oui | par défaut : "{}" |
| finNotificationSettings | finNotificationSettings | données structurées (JSON) | oui | par défaut : "{}" |
| finProfileTransitions | — | liste de FinProfileTransition (pas une colonne) | non |  |
| finConsents | — | liste de FinConsent (pas une colonne) | non |  |
| finAuditLogs | — | liste de FinAuditLog (pas une colonne) | non |  |
| learningFavorites | — | liste de LearningFavorite (pas une colonne) | non |  |
| finCategories | — | liste de FinCategory (pas une colonne) | non |  |
| finChanges | — | liste de FinChange (pas une colonne) | non |  |
| finIncomes | — | liste de FinIncome (pas une colonne) | non |  |
| finTransactions | — | liste de FinTransaction (pas une colonne) | non |  |
| finAccounts | — | liste de FinAccount (pas une colonne) | non |  |
| finOccurrences | — | liste de FinOccurrence (pas une colonne) | non |  |
| finPayslips | — | liste de FinPayslip (pas une colonne) | non |  |
| toolFavorites | — | liste de ToolFavorite (pas une colonne) | non |  |
| finTags | — | liste de FinTag (pas une colonne) | non |  |
| sessions | — | liste de UserSession (pas une colonne) | non |  |
| finOnboarding | — | lien vers FinOnboarding (pas une colonne) | non |  |
| finBudgets | — | liste de FinBudget (pas une colonne) | non |  |
| finEnvelopes | — | liste de FinEnvelope (pas une colonne) | non |  |
| finRecurrences | — | liste de FinRecurrence (pas une colonne) | non |  |
| finProvisions | — | liste de FinProvision (pas une colonne) | non |  |
| finAssets | — | liste de FinAsset (pas une colonne) | non |  |
| finSpaceMemberships | — | liste de FinSpaceMember (pas une colonne) | non |  |
| finPaperPortfolio | — | lien vers FinPaperPortfolio (pas une colonne) | non |  |
| finSpaceInvitesSent | — | liste de FinSpaceInvite (pas une colonne) | non |  |
| finSpaceInvitesTaken | — | liste de FinSpaceInvite (pas une colonne) | non |  |
| finGoals | — | liste de FinGoal (pas une colonne) | non |  |
| finDebts | — | liste de FinDebt (pas une colonne) | non |  |
| finDebtPayments | — | liste de FinDebtPayment (pas une colonne) | non |  |
| finNotifications | — | liste de FinNotification (pas une colonne) | non |  |
| finBusinesses | — | liste de FinBusiness (pas une colonne) | non |  |
| finOrgMemberships | — | liste de FinOrganizationMember (pas une colonne) | non |  |
| finOrgInvitationsSent | — | liste de FinOrganizationMember (pas une colonne) | non |  |
| finOrgMandatesGranted | — | liste de FinOrganizationMandate (pas une colonne) | non |  |
| finOrgJournal | — | liste de FinOrganizationJournal (pas une colonne) | non |  |
| forumThreads | — | liste de ForumThread (pas une colonne) | non |  |
| forumPosts | — | liste de ForumPost (pas une colonne) | non |  |
| forumReports | — | liste de ForumReport (pas une colonne) | non |  |
| employeeRecords | — | liste de FinBusinessEmployee (pas une colonne) | non |  |
| finIdempotencyKeys | — | liste de FinIdempotencyKey (pas une colonne) | non |  |
| formationsCreated | — | liste de Formation (pas une colonne) | non |  |
| mediaUploaded | — | liste de Media (pas une colonne) | non |  |
| enrollments | — | liste de Enrollment (pas une colonne) | non |  |
| articlesAuthored | — | liste de Article (pas une colonne) | non |  |
| lessonRevisions | — | liste de LessonRevision (pas une colonne) | non |  |
| simulationScenarios | — | liste de SimulationScenario (pas une colonne) | non |  |
| paymentOrders | — | liste de PaymentOrder (pas une colonne) | non |  |
| partnerSpaces | — | liste de FinPartnerSpaceMember (pas une colonne) | non |  |
| cohortMemberships | — | liste de FinPartnerCohortMember (pas une colonne) | non |  |

## UserProIdentity

Table : `user_pro_identities`

Commentaire du code : 2026-12-12 (the client): the identity a professional account gives before it reaches its space — its company if created, its legal form (J01 to J21 of the « Référentiel Algérie 2026 »), NIF, NIS, social security number and trade register. One row per account, erased with it.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui | unique |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| companyCreated | companyCreated | oui / non | oui | par défaut : false |
| companyName | companyName | texte | non | 160 caractères au plus |
| legalForm | legalForm | texte | non | 4 caractères au plus |
| taxId | taxId | texte | non | 40 caractères au plus |
| statisticalId | statisticalId | texte | non | 40 caractères au plus |
| socialSecurityNumber | socialSecurityNumber | texte | non | 40 caractères au plus |
| tradeRegister | tradeRegister | texte | non | 40 caractères au plus |
| profile | profile | données structurées (JSON) | non |  |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| updatedAt | updatedAt | date et heure | oui | mis à jour à chaque modification |

## UserSession

Table : `user_sessions`

Commentaire du code : A signed-in device (P8-20, « appareils et sessions connectés »). The cookie carries this row's id (`jti`): revoking the row ends that session on its very next request. Only a coarse device label is kept — no address, no precise fingerprint — because the person needs to recognise a device, not be tracked.

| Champ | Colonne | Type | Obligatoire | Précisions |
| --- | --- | --- | --- | --- |
| id | id | texte | oui | identifiant ; par défaut : identifiant généré |
| userId | userId | texte | oui |  |
| user | — | lien vers User (pas une colonne) | oui | lien par userId ; supprimé avec la fiche liée |
| device | device | texte | oui | 120 caractères au plus |
| createdAt | createdAt | date et heure | oui | par défaut : date de création |
| lastSeenAt | lastSeenAt | date et heure | oui | par défaut : date de création |
| revokedAt | revokedAt | date et heure | non |  |

Index de recherche : userId, revokedAt.

