/**
 * test.txt V2-J, models GP03 to GP10 (2026-12-23): what each model's project records and what is computed from it.
 * Each section is one requirement of the client's workbook (GPnn-F00x): its fields, and a pure check that reads them.
 * A check never invents: a missing input gives « non_calcule » (never 0), a rule nobody validated gives « a_verifier ».
 * Amounts are in centimes. The labels are in French, like the library of V2-K.
 */

const F = (key, label, type = 'text', extra = {}) => ({ key, label, type, ...extra });
const T = (k, l) => F(k, l, 'text');
const D = (k, l) => F(k, l, 'date');
const A = (k, l) => F(k, l, 'amount');
const N = (k, l) => F(k, l, 'int');
const P = (k, l) => F(k, l, 'pct');
const B = (k, l) => F(k, l, 'bool');
const S = (k, l, options) => F(k, l, 'select', { options });

const known = (v) => v !== null && v !== undefined && String(v).trim() !== '';
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const sumOf = (rows, key) => rows.reduce((s, r) => s + (num(r[key]) ?? 0), 0);
const pct = (a, b) => (b > 0 ? Math.round((a / b) * 10_000) / 100 : null);
const ok = (note, valeur = null, unite = null) => ({ etat: 'ok', valeur, unite, note });
const check = (note, valeur = null, unite = null) => ({ etat: 'a_verifier', valeur, unite, note });
const block = (note, valeur = null, unite = null) => ({ etat: 'bloque', valeur, unite, note });
const nc = (note) => ({ etat: 'non_calcule', valeur: null, unite: null, note });
const missing = (rec, keys) => keys.filter((k) => !known(rec[k]));
/** A record is complete when its required fields are given; otherwise the missing ones are named. */
const complete = (rec, keys, doneNote) => {
  const m = missing(rec, keys);
  return m.length === 0 ? ok(doneNote) : check(`À compléter : ${m.join(', ')}.`);
};
const lower = (v) => String(v).trim().toLowerCase();

const section = (id, title, fields, calc, list = false) => ({ id, title, fields, list, calc });

export const SHEETS = {
  GP03: [
    section('GP03-F001', 'Idéation : problème et segment', [T('problem', 'Problème'), T('beneficiary', 'Bénéficiaire'), T('hypothesis', 'Hypothèse'), T('competitors', 'Concurrents'), T('team', 'Équipe'), T('incubation', 'Contexte d’incubation')], (r) => complete(r, ['problem', 'beneficiary', 'hypothesis'], 'Fiche du projet innovant renseignée. Aucun statut de société ni label n’est exigé avant la création.')),
    section('GP03-F002', 'Entretiens utilisateurs', [T('id', 'Entretien'), D('date', 'Date'), T('segment', 'Segment'), B('consent', 'Consentement'), T('result', 'Résultat'), T('proof', 'Preuve anonymisée')], (rows) => {
      const ids = rows.filter((r) => known(r.id)).map((r) => lower(r.id));
      const distinct = new Set(ids);
      const valid = new Set(rows.filter((r) => known(r.id) && r.consent === true).map((r) => lower(r.id)));
      if (rows.length === 0) return nc('Aucun entretien saisi.');
      const dup = ids.length - distinct.size;
      return (dup > 0 || valid.size < distinct.size ? check : ok)(`${distinct.size} entretien(s) distinct(s)${dup > 0 ? `, ${dup} doublon(s) non recompté(s)` : ''} ; ${valid.size} avec consentement. Seuls ceux-là comptent.`, valid.size, 'entretiens');
    }, true),
    section('GP03-F003', 'Prototype : versions et propriété intellectuelle', [T('version', 'Version'), T('author', 'Auteur'), T('ip', 'Droits de propriété intellectuelle'), T('criteria', 'Critères de test'), T('mockup', 'Maquette ou pièce')], (rows) => {
      if (rows.length === 0) return nc('Aucune version saisie.');
      const bad = rows.filter((r) => !known(r.version) || !known(r.ip)).length;
      return bad > 0 ? check(`${bad} version(s) sans numéro ou sans droits documentés. Un test se rattache à la version réellement testée.`) : ok(`${rows.length} version(s) documentée(s), chacune avec ses droits.`, rows.length, 'versions');
    }, true),
    section('GP03-F004', 'Pilotes : intention d’achat', [T('testerId', 'Testeur'), T('version', 'Version testée'), T('result', 'Résultat'), B('intention', 'Intention d’achat'), A('cost', 'Coût'), T('proof', 'Preuve')], (rows) => {
      const qualified = new Set(rows.filter((r) => known(r.testerId) && known(r.result)).map((r) => lower(r.testerId)));
      const intentions = new Set(rows.filter((r) => known(r.testerId) && known(r.result) && r.intention === true).map((r) => lower(r.testerId)));
      if (qualified.size === 0) return nc('Aucun testeur qualifié : la conversion n’est pas calculée.');
      return ok(`${intentions.size} intention(s) valide(s) sur ${qualified.size} testeur(s) qualifié(s). Une intention n’est pas une vente.`, pct(intentions.size, qualified.size), '%');
    }, true),
    section('GP03-F005', 'Budget de test avant constitution', [A('budget', 'Budget de test'), A('spent', 'Dépensé (préconstitution)'), T('proof', 'Justificatif')], (r) => {
      if (num(r.budget) === null) return nc('Budget de test non saisi.');
      const left = r.budget - (num(r.spent) ?? 0);
      return (left < 0 ? block : ok)('Reste du budget de test. Ces dépenses restent avant constitution : aucune comptabilisation de société.', left, 'DZD');
    }),
    section('GP03-F006', 'Demande de reconnaissance ou de label', [T('type', 'Type de demande'), S('status', 'Statut', ['preparee', 'deposee', 'accusee', 'decidee']), D('filedAt', 'Date de dépôt'), T('decision', 'Décision')], (r) => (r.status === 'decidee' && known(r.decision) ? ok('Décision rendue et consignée.') : check('Demande sans décision : une demande n’est pas une décision, aucun avantage n’est présumé.'))),
    section('GP03-F007', 'Arbitrage : suite du projet', [S('choice', 'Décision', ['poursuite', 'pivot', 'differer', 'arret']), T('reason', 'Motif'), N('target', 'Intentions visées'), N('reached', 'Intentions obtenues'), T('validatedBy', 'Validé par')], (r) => {
      if (!known(r.choice)) return check('Aucune décision enregistrée.');
      const gap = num(r.target) !== null && num(r.reached) !== null ? r.target - r.reached : null;
      const base = gap !== null && gap > 0 ? `${r.reached} intention(s) sur ${r.target} visées : cible non atteinte, les résultats invalidés sont conservés. ` : '';
      return known(r.validatedBy) && known(r.reason) ? ok(`${base}Décision validée.`, gap, 'intentions') : check(`${base}Décision à valider par le porteur ou les fondateurs, avec son motif.`, gap, 'intentions');
    }),
    section('GP03-F008', 'Migration vers une startup en création', [T('gp04Ref', 'Projet de création lié'), D('migratedAt', 'Date'), B('costsValidated', 'Coûts admissibles validés'), T('proofs', 'Pièces et tests référencés')], (r) => (known(r.gp04Ref) && r.costsValidated === true ? ok('Projet lié ; les coûts admissibles sont repris après validation.') : check('La reprise des coûts attend leur validation et le projet de création lié.'))),
  ],
  GP04: [
    section('GP04-F001', 'Gouvernance : forme et accords', [T('form', 'Forme envisagée'), N('partners', 'Associés'), A('capitalSubscribed', 'Capital souscrit'), A('capitalPaid', 'Capital libéré'), T('mandatary', 'Mandataire'), B('ipAgreement', 'Accord sur la propriété intellectuelle')], (r) => {
      if (num(r.capitalSubscribed) === null) return nc('Capital souscrit non saisi.');
      const paid = num(r.capitalPaid) ?? 0;
      return paid > r.capitalSubscribed ? block('Le capital libéré dépasse le capital souscrit.') : ok(`Capital libéré : ${pct(paid, r.capitalSubscribed)} % du souscrit. Aucun statut de label n’est déduit.`, r.capitalSubscribed - paid, 'DZD');
    }),
    section('GP04-F002', 'Pièces de constitution', [T('piece', 'Pièce'), B('critical', 'Critique'), B('verified', 'Vérifiée'), T('proof', 'Preuve')], (rows) => {
      const critical = rows.filter((r) => r.critical === true);
      if (critical.length === 0) return nc('Aucune pièce critique saisie.');
      const done = critical.filter((r) => r.verified === true).length;
      return (done < critical.length ? check : ok)(`${done}/${critical.length} pièces critiques vérifiées ; une action qui les exige attend 100 %.`, pct(done, critical.length), '%');
    }, true),
    section('GP04-F003', 'Financements : promis et reçus', [T('id', 'Financement'), T('type', 'Type'), A('requested', 'Demandé'), A('agreed', 'Accordé'), A('received', 'Reçu'), T('condition', 'Condition')], (rows) => {
      if (rows.length === 0) return nc('Aucun financement saisi.');
      return ok('Seuls les fonds effectivement reçus alimentent la trésorerie réelle ; le promis reste promis.', sumOf(rows, 'received'), 'DZD');
    }, true),
    section('GP04-F004', 'Simulation de lancement', [A('cash', 'Trésorerie'), A('burn', 'Dépense mensuelle moyenne'), A('capex', 'Investissements'), A('opex', 'Charges d’exploitation')], (r) => {
      const cash = num(r.cash);
      const burn = num(r.burn);
      if (cash === null || burn === null) return nc('Trésorerie ou dépense mensuelle manquante.');
      return burn <= 0 ? nc('Dépense mensuelle nulle ou négative : l’autonomie n’est pas calculable.') : ok('Autonomie en mois (hypothèses versionnées, budget réel séparé).', Math.round((cash / burn) * 100) / 100, 'mois');
    }),
    section('GP04-F005', 'Développement et recette', [T('release', 'Version'), T('criteria', 'Critères'), B('accepted', 'Acceptée'), N('pilots', 'Pilotes'), N('pilotsAccepted', 'Pilotes acceptés')], (rows) => {
      const p = sumOf(rows, 'pilots');
      if (p === 0) return nc('Aucun pilote saisi.');
      return ok('Pilotes acceptés sur pilotes menés ; ils restent distincts par version.', pct(sumOf(rows, 'pilotsAccepted'), p), '%');
    }, true),
    section('GP04-F006', 'Demande de label startup', [S('status', 'Statut', ['preparee', 'deposee', 'accordee', 'refusee']), D('filedAt', 'Date de dépôt'), D('effectiveAt', 'Date d’effet'), T('proof', 'Preuve')], (r) => (r.status === 'accordee' && known(r.proof) ? ok('Label accordé, preuve déposée.') : check('Label non acquis : ni acquis ni fiscalité réduite ne sont présumés tant que la décision n’est pas prouvée.'))),
    section('GP04-F007', 'Transfert au dossier société', [B('constitutionProof', 'Preuve de constitution'), T('validatedBy', 'Visa'), T('target', 'Projet d’exploitation visé')], (r) => (r.constitutionProof === true && known(r.validatedBy) ? ok('Transfert possible : seules les données admissibles sont reprises, sans répéter les formalités.') : block('Sans preuve de constitution et visa, le passage au projet d’exploitation est refusé.'))),
  ],
  GP05: [
    section('GP05-F001', 'Portefeuille et capacité', [T('project', 'Projet'), N('hours', 'Heures nécessaires'), N('capacity', 'Capacité de l’équipe (heures)')], (rows) => {
      const need = sumOf(rows, 'hours');
      const cap = rows.map((r) => num(r.capacity)).find((c) => c !== null) ?? null;
      if (cap === null) return nc('Capacité de l’équipe non saisie.');
      return need > cap ? check(`${need} h demandées pour ${cap} h de capacité : heures à arbitrer.`, need - cap, 'heures') : ok(`${need} h pour ${cap} h de capacité.`, cap - need, 'heures');
    }, true),
    section('GP05-F002', 'Consommation et autonomie', [A('cash', 'Solde disponible'), A('inflows', 'Entrées opérationnelles mensuelles'), A('outflows', 'Sorties opérationnelles mensuelles')], (r) => {
      if ([r.cash, r.inflows, r.outflows].some((v) => num(v) === null)) return nc('Solde, entrées ou sorties manquants.');
      const burn = r.outflows - r.inflows;
      return burn <= 0 ? nc('Consommation nette nulle ou négative : l’autonomie n’est pas calculable. Le financement reste distinct.') : ok('Autonomie : solde divisé par la consommation nette mensuelle.', Math.round((r.cash / burn) * 100) / 100, 'mois');
    }),
    section('GP05-F003', 'Revenu récurrent', [A('mrrBefore', 'Récurrent mensuel précédent'), A('mrrNow', 'Récurrent mensuel actuel'), A('oneOff', 'Ventes ponctuelles (exclues)')], (r) => (num(r.mrrBefore) === null || num(r.mrrNow) === null ? nc('Revenu récurrent non renseigné.') : r.mrrBefore > 0 ? ok('Variation du revenu récurrent ; les ventes ponctuelles sont exclues.', pct(r.mrrNow - r.mrrBefore, r.mrrBefore), '%') : nc('Revenu précédent nul : variation non calculable.'))),
    section('GP05-F004', 'Coût d’acquisition', [A('cost', 'Coûts d’acquisition'), N('newCustomers', 'Nouveaux clients distincts')], (r) => (num(r.cost) === null || num(r.newCustomers) === null ? nc('Coûts ou nouveaux clients manquants.') : r.newCustomers > 0 ? ok('Coût d’acquisition par nouveau client distinct.', Math.round(r.cost / r.newCustomers), 'DZD') : nc('Aucun nouveau client : non calculable.'))),
    section('GP05-F005', 'Défauts et sprints', [N('openFirst', 'Défauts critiques ouverts (début)'), N('openLast', 'Défauts critiques ouverts (fin)')], (r) => (num(r.openFirst) === null || num(r.openLast) === null || r.openFirst === 0 ? nc('Deux mesures comparables sont nécessaires.') : ok('Variation du stock de défauts critiques ouverts ; l’historique n’est jamais supprimé.', pct(r.openLast - r.openFirst, r.openFirst), '%'))),
    section('GP05-F006', 'Coûts R&D et paie', [A('payroll', 'Paie du mois'), A('rd', 'Affecté à la R&D'), A('support', 'Affecté au support')], (r) => {
      if (num(r.payroll) === null) return nc('Paie non saisie.');
      const allocated = (num(r.rd) ?? 0) + (num(r.support) ?? 0);
      return allocated > r.payroll ? block('Les affectations dépassent la paie : refusé.') : ok(`${pct(allocated, r.payroll)} % de la paie affectée ; aucune capitalisation n’est présumée.`, r.payroll - allocated, 'DZD');
    }),
    section('GP05-F007', 'Label et scale-up', [S('status', 'Statut du label', ['acquis', 'expire', 'sans']), D('validUntil', 'Valide jusqu’au'), B('scaleUp', 'Extension scale-up demandée')], (r, now) => {
      const expired = r.status === 'expire' || (known(r.validUntil) && new Date(r.validUntil) < now);
      return expired ? check('Label expiré : aucune exonération automatique, l’extension scale-up reste une demande distincte.') : ok('Label en cours de validité, sans exonération automatique.');
    }),
    section('GP05-F008', 'Versions des hypothèses et cibles', [T('target', 'Cible'), T('oldValue', 'Ancienne valeur'), T('newValue', 'Nouvelle valeur'), B('approved', 'Approuvée'), D('effectiveAt', 'Date d’effet')], (rows) => {
      const open = rows.filter((r) => r.approved !== true).length;
      return rows.length === 0 ? nc('Aucune révision.') : open > 0 ? check(`${open} révision(s) à approuver ; l’ancienne cible est conservée.`) : ok('Révisions approuvées, anciennes cibles conservées.');
    }, true),
  ],
  GP06: [
    section('GP06-F001', 'Forme et régime réels', [T('form', 'Forme'), T('activity', 'Activité'), T('regime', 'Régime'), B('regimeConfirmed', 'Régime confirmé')], (r) => (r.regimeConfirmed === true && known(r.regime) ? ok('Régime confirmé.') : check('Régime non confirmé : il ne se déduit pas de la taille de l’entreprise, la règle applicable est à vérifier.'))),
    section('GP06-F002', 'Budget d’installation', [A('equipment', 'Matériel (investissement)'), A('stock', 'Stock initial'), A('rent', 'Loyer (charge)'), B('fundsConfirmed', 'Fonds confirmés')], (r) => {
      const total = (num(r.equipment) ?? 0) + (num(r.stock) ?? 0) + (num(r.rent) ?? 0);
      return r.fundsConfirmed === true ? ok('Investissement, stock et charge restent distincts.', total, 'DZD') : check('Fonds non confirmés : les achats conditionnels attendent.', total, 'DZD');
    }),
    section('GP06-F003', 'Réception et inventaire', [T('article', 'Article'), N('ordered', 'Prévues'), N('received', 'Reçues')], (rows) => {
      if (rows.length === 0) return nc('Aucune réception.');
      const gap = sumOf(rows, 'ordered') - sumOf(rows, 'received');
      return gap > 0 ? check('Écart conservé comme litige : aucun stock n’est inventé.', gap, 'unités') : ok('Commande et réception rapprochées.', 0, 'unités');
    }, true),
    section('GP06-F004', 'Rapprochement de la journée', [D('date', 'Date'), A('opening', 'Solde d’ouverture'), A('receipts', 'Encaissements'), A('outflows', 'Sorties'), A('counted', 'Solde compté')], (r) => {
      if ([r.opening, r.receipts, r.outflows, r.counted].some((v) => num(v) === null)) return nc('Journée incomplète.');
      const gap = r.counted - (r.opening + r.receipts - r.outflows);
      return gap === 0 ? ok('Solde compté conforme à l’attendu.', 0, 'DZD') : check('Écart entre le solde compté et l’attendu : à motiver.', gap, 'DZD');
    }),
    section('GP06-F005', 'Rotation du stock', [A('cogs', 'Coût des ventes'), A('averageStock', 'Stock moyen')], (r) => (num(r.cogs) === null || !(num(r.averageStock) > 0) ? nc('Stock moyen nul ou absent : rotation non calculable.') : ok('Rotation sur la période.', Math.round((r.cogs / r.averageStock) * 100) / 100, 'fois'))),
    section('GP06-F006', 'Besoin en fonds de roulement', [A('stock', 'Stock'), A('receivables', 'Créances d’exploitation'), A('payables', 'Dettes d’exploitation')], (r) => ([r.stock, r.receivables, r.payables].some((v) => num(v) === null) ? nc('Données d’exploitation incomplètes.') : ok('Stock + créances − dettes, hors trésorerie et dettes financières.', r.stock + r.receivables - r.payables, 'DZD'))),
    section('GP06-F007', 'Gestion RH conditionnelle', [N('employees', 'Salariés'), D('hireDate', 'Date d’embauche')], (r) => (num(r.employees) > 0 ? check('Module RH à activer : les règles sociales sont référencées, sans dupliquer les écritures.') : ok('Aucun salarié : module RH non activé.'))),
    section('GP06-F008', 'Nouvelle activité ou local', [B('currentValid', 'Situation actuelle valide'), B('changesActivity', 'Changement d’activité')], (r) => (r.currentValid === true && r.changesActivity !== true ? ok('Extension : la constitution n’est pas recommencée.') : check('Changement d’activité : requalification à vérifier.'))),
  ],
  GP07: [
    section('GP07-F001', 'Profession et pièces', [T('profession', 'Profession'), T('diploma', 'Diplôme'), B('approvalRequired', 'Agrément requis'), T('approvalProof', 'Preuve d’agrément ou d’assurance'), D('validUntil', 'Valide jusqu’au')], (r, now) => (r.approvalRequired === true && !known(r.approvalProof) ? block('Agrément requis et absent : le démarrage est bloqué.') : known(r.validUntil) && new Date(r.validUntil) < now ? check('Pièce expirée.') : ok('Prérequis de la profession renseignés ; aucun agrément non applicable n’est imposé.'))),
    section('GP07-F002', 'Lettre de mission', [T('client', 'Mandant'), T('mission', 'Mission'), A('fees', 'Honoraires'), B('signed', 'Signée')], (r) => (r.signed === true ? ok('Lettre signée : la prestation peut être facturée.', num(r.fees), 'DZD') : check('Lettre non signée : prestation non traitée comme recette.', 0, 'DZD'))),
    section('GP07-F003', 'Temps disponible', [N('billableHours', 'Heures facturables'), N('availableHours', 'Heures disponibles')], (r) => (num(r.billableHours) === null || !(num(r.availableHours) > 0) ? nc('Heures manquantes.') : ok('Taux d’occupation.', pct(r.billableHours, r.availableHours), '%'))),
    section('GP07-F004', 'Facturation et encaissement', [A('invoiced', 'Facturé'), A('received', 'Reçu')], (r) => (num(r.invoiced) === null ? nc('Rien de facturé.') : (r.received ?? 0) > r.invoiced ? block('Encaissement supérieur au facturé.') : ok('Créance restante, distincte du règlement partiel.', r.invoiced - (r.received ?? 0), 'DZD'))),
    section('GP07-F005', 'Taux horaire et marge', [A('netFees', 'Honoraires nets'), N('hours', 'Heures réelles'), A('costs', 'Charges attribuées')], (r) => (num(r.netFees) === null || !(num(r.hours) > 0) ? nc('Zéro heure ou honoraires absents : non calculable.') : ok('Taux horaire des honoraires nets.', Math.round(r.netFees / r.hours), 'DZD'))),
    section('GP07-F006', 'Isolement des dossiers', [T('clientId', 'Mandant'), T('file', 'Dossier'), S('visibility', 'Visibilité', ['privee', 'equipe'])], (rows) => (rows.length === 0 ? nc('Aucun dossier.') : check(`${rows.length} dossier(s) classé(s) ; l’isolement par mandant n’est pas encore contrôlé par la plateforme.`)), true),
    section('GP07-F007', 'Régime et registres', [T('regime', 'Régime'), B('confirmed', 'Confirmé')], (r) => (r.confirmed === true && known(r.regime) ? ok('Régime confirmé.') : check('Régime non confirmé : il ne se déduit pas de la seule profession.'))),
    section('GP07-F008', 'Clôture puis mission suivante', [A('balanceDue', 'Reste à recevoir'), B('accepted', 'Mission acceptée'), T('proof', 'Preuve')], (r) => (num(r.balanceDue) > 0 ? check('Mission close avec une créance ouverte : elle est conservée et suivie.', r.balanceDue, 'DZD') : ok('Mission soldée.'))),
  ],
  GP08: [
    section('GP08-F001', 'Comparaison des alternatives', [T('scenario', 'Scénario'), A('invest', 'Investissement'), A('gains', 'Gains nets attribuables'), N('horizon', 'Horizon (mois)')], (rows) => {
      const r = rows.find((x) => num(x.invest) > 0 && num(x.gains) !== null);
      return r ? ok('Rendement prévu sur l’horizon indiqué (gains prévus, non réalisés).', pct(r.gains - r.invest, r.invest), '%') : nc('Investissement ou gains manquants.');
    }, true),
    section('GP08-F002', 'Autorisation de l’investissement', [A('order', 'Commande'), A('delegation', 'Délégation'), B('budgetApproved', 'Budget approuvé')], (r) => (r.budgetApproved !== true ? block('Budget non approuvé : aucune commande.') : num(r.order) > (num(r.delegation) ?? 0) ? block('La commande dépasse la délégation.') : ok('Commande dans la délégation et le budget approuvé.'))),
    section('GP08-F003', 'Commande, réception, facture', [A('ordered', 'Engagé (commande)'), A('invoiced', 'Facturé'), A('paid', 'Payé')], (r) => (num(r.ordered) === null ? nc('Commande absente.') : ok('Engagé, coût constaté et payé restent trois notions distinctes ; la valeur est le reste à payer sur le facturé.', (num(r.invoiced) ?? 0) - (num(r.paid) ?? 0), 'DZD'))),
    section('GP08-F004', 'Coût final et gain', [A('budgetRef', 'Budget de référence'), A('realised', 'Réalisé'), A('engaged', 'Engagé restant'), A('notEngaged', 'Reste non engagé')], (r) => {
      if ([r.budgetRef, r.realised, r.engaged, r.notEngaged].some((v) => num(v) === null)) return nc('Données de coût final incomplètes.');
      const finalCost = r.realised + r.engaged + r.notEngaged;
      return finalCost > r.budgetRef ? check('Coût final prévu au-dessus du budget de référence : dépassement.', finalCost - r.budgetRef, 'DZD') : ok('Coût final dans le budget de référence.', finalCost - r.budgetRef, 'DZD');
    }),
    section('GP08-F005', 'Coûts communs ventilés', [A('source', 'Montant source'), T('lot', 'Lot'), P('share', 'Part (%)')], (rows) => {
      const source = rows.map((r) => num(r.source)).find((s) => s !== null);
      if (source === undefined || source === null) return nc('Montant source absent.');
      const total = rows.reduce((s, r) => s + (num(r.share) ?? 0), 0);
      return total > 100 ? block('Les parts dépassent 100 % de la source.') : ok('Part de la source ventilée entre les lots.', total, '%');
    }, true),
    section('GP08-F006', 'Livrables et réception', [T('criterion', 'Critère'), B('critical', 'Critique'), B('validated', 'Validé')], (rows) => {
      if (rows.length === 0) return nc('Aucun critère.');
      const done = rows.filter((r) => r.validated === true).length;
      const blocked = rows.some((r) => r.critical === true && r.validated !== true);
      return (blocked ? block : done < rows.length ? check : ok)(`${done}/${rows.length} critères validés${blocked ? ' ; une réserve critique interdit la mise en service' : ''}.`, pct(done, rows.length), '%');
    }, true),
    section('GP08-F007', 'Bénéfices réalisés', [A('invest', 'Investissement'), A('plannedGains', 'Gains prévus'), A('realisedGains', 'Gains réels mesurés')], (r) => (num(r.realisedGains) === null || !(num(r.invest) > 0) ? nc('Gains réels absents : aucun rendement réel n’est calculé sur des gains prévus.') : ok('Rendement réel sur gains mesurés.', pct(r.realisedGains - r.invest, r.invest), '%'))),
    section('GP08-F008', 'Adapter le projet au cash', [B('suspended', 'Projet suspendu'), N('openOrders', 'Commandes ouvertes')], (r) => (r.suspended === true && num(r.openOrders) > 0 ? check('Des commandes restent ouvertes : suspendre ne les efface pas.', r.openOrders, 'commandes') : ok('Aucun engagement ouvert à conserver.'))),
  ],
  GP09: [
    section('GP09-F001', 'Site et capacité', [T('site', 'Site'), S('authorization', 'Autorisations', ['a_verifier', 'obtenue', 'non_requise']), T('capacity', 'Capacité prévue')], (r) => (r.authorization === 'obtenue' || r.authorization === 'non_requise' ? ok('Autorisations traitées.') : check('Autorisations à vérifier : aucun permis n’est supposé.'))),
    section('GP09-F002', 'Spécification technique', [T('version', 'Version'), B('approved', 'Approuvée'), B('firmOrder', 'Commande ferme')], (r) => (r.firmOrder === true && r.approved !== true ? block('Commande ferme sur une spécification non approuvée : refusée.') : ok('Spécification versionnée.'))),
    section('GP09-F003', 'Achat, import et réception', [A('amount', 'Montant'), B('importApplicable', 'Importation'), B('followedByImport', 'Suivi dans le projet d’importation')], (r) => (r.importApplicable === true && r.followedByImport === true ? ok('Coût suivi par le projet d’importation : il n’est pas recompté ici.', 0, 'DZD') : ok('Coût suivi dans ce projet.', num(r.amount), 'DZD'))),
    section('GP09-F004', 'Contrôles et non-conformités', [T('criterion', 'Critère'), B('critical', 'Critique'), B('accepted', 'Accepté'), T('action', 'Action corrective')], (rows) => {
      if (rows.length === 0) return nc('Aucun critère.');
      const critical = rows.filter((r) => r.critical === true && r.accepted !== true).length;
      return (critical > 0 ? block : ok)(`${rows.filter((r) => r.accepted === true).length}/${rows.length} critères acceptés${critical > 0 ? ' ; mise en service interdite tant qu’un critère critique n’est pas levé' : ''}.`, critical, 'critiques ouverts');
    }, true),
    section('GP09-F005', 'Taux de rendement synthétique', [P('availability', 'Disponibilité (%)'), P('performance', 'Performance (%)'), P('quality', 'Qualité (%)')], (r) => ([r.availability, r.performance, r.quality].some((v) => num(v) === null) ? nc('Une des trois composantes manque.') : ok('Disponibilité × performance × qualité, sur les mêmes unités et la même période.', Math.round(((r.availability * r.performance * r.quality) / 10_000) * 100) / 100, '%'))),
    section('GP09-F006', 'Coût de production unitaire', [A('attributedCosts', 'Coûts attribués'), N('goodUnits', 'Unités bonnes')], (r) => (num(r.attributedCosts) === null || !(num(r.goodUnits) > 0) ? nc('Zéro unité bonne : non calculable.') : ok('Coût par unité bonne selon la convention analytique.', Math.round(r.attributedCosts / r.goodUnits), 'DZD'))),
    section('GP09-F007', 'Arrêt et remise en service', [N('days', 'Durée (jours)'), B('testValidated', 'Essai de remise en service validé')], (r) => (r.testValidated === true ? ok('Remise en service autorisée.') : block('Essai non validé : la remise en service est interdite.'))),
    section('GP09-F008', 'Transfert de la production', [P('trs', 'Taux de rendement (%)'), N('criticalReserves', 'Réserves critiques')], (r) => (num(r.criticalReserves) > 0 ? block('Des réserves critiques restent ouvertes : transfert bloqué.', r.criticalReserves, 'réserves') : ok('Aucune réserve critique : transfert possible.'))),
  ],
  GP10: [
    section('GP10-F001', 'Résidence et statut', [T('nationality', 'Nationalité'), T('taxResidence', 'Résidence fiscale'), T('exchangeResidence', 'Résidence de change')], (r) => (known(r.taxResidence) && known(r.exchangeResidence) ? ok('Résidences renseignées séparément.') : check('Résidence fiscale ou de change inconnue : elle ne se déduit jamais de la nationalité.'))),
    section('GP10-F002', 'Représentant local', [T('agent', 'Mandataire'), D('mandateEnd', 'Fin du mandat'), T('scope', 'Portée')], (r, now) => (known(r.mandateEnd) && new Date(r.mandateEnd) < now ? block('Mandat expiré : l’accès aux pièces est bloqué.') : known(r.mandateEnd) ? ok('Mandat en cours de validité.') : check('Durée du mandat à renseigner.'))),
    section('GP10-F003', 'Origine et nature des fonds', [T('id', 'Flux'), S('nature', 'Nature', ['apport', 'pret', 'facture', 'dividende']), A('amount', 'Montant (devise)'), T('currency', 'Devise'), N('rate', 'Taux illustratif (DA)'), B('received', 'Reçu')], (rows) => {
      const priced = rows.filter((r) => num(r.amount) !== null && num(r.rate) > 0);
      if (priced.length === 0) return nc('Aucun flux avec un taux daté.');
      return ok('Équivalent en dinars au taux illustratif ; un apport n’est jamais du chiffre d’affaires.', priced.reduce((s, r) => s + Math.round(r.amount * r.rate), 0), 'DZD');
    }, true),
    section('GP10-F004', 'Variation de contrevaleur', [A('amount', 'Montant comparable'), N('refRate', 'Taux de référence'), N('realRate', 'Taux réel')], (r) => (num(r.amount) === null || num(r.refRate) === null || num(r.realRate) === null ? nc('Montant ou taux manquant.') : ok('Écart de contrevaleur entre le taux de référence et le taux réel (même devise, même volume).', Math.round(r.amount * (r.realRate - r.refRate)), 'DZD'))),
    section('GP10-F005', 'Dossier d’implantation', [T('piece', 'Pièce'), B('critical', 'Critique'), B('verified', 'Vérifiée')], (rows) => {
      const critical = rows.filter((r) => r.critical === true);
      if (critical.length === 0) return nc('Aucune pièce critique.');
      const done = critical.filter((r) => r.verified === true).length;
      return (done < critical.length ? check : ok)(`${done}/${critical.length} pièces critiques vérifiées.`, pct(done, critical.length), '%');
    }, true),
    section('GP10-F006', 'Transferts : nature et pièces', [S('nature', 'Nature', ['contrat', 'facture', 'pret', 'dividende']), A('amount', 'Montant'), B('approved', 'Approuvé'), B('bankProof', 'Preuve bancaire')], (rows) => {
      const open = rows.filter((r) => r.approved === true && r.bankProof !== true).length;
      return rows.length === 0 ? nc('Aucun transfert.') : open > 0 ? check(`${open} transfert(s) approuvé(s) sans preuve bancaire ; aucun transfert ni avantage n’est présumé.`) : ok('Transferts appuyés par leurs pièces.');
    }, true),
    section('GP10-F007', 'Financement et implantation', [A('received', 'Fonds reçus'), A('traced', 'Fonds tracés')], (r) => (num(r.received) === null || num(r.traced) === null ? nc('Fonds reçus ou tracés manquants.') : r.traced > r.received ? block('Les fonds tracés dépassent les fonds reçus.') : ok('Fonds reçus non encore tracés.', r.received - r.traced, 'DZD'))),
    section('GP10-F008', 'Cession ou transfert', [B('decision', 'Décision institutionnelle'), T('proof', 'Preuve')], (r) => (r.decision === true ? ok('Décision consignée.') : block('Sans décision institutionnelle, aucun droit de transfert n’est présumé.'))),
  ],
};

export const SHEET_MODELS = Object.keys(SHEETS);
export const FIELD_TYPES = ['text', 'date', 'amount', 'int', 'pct', 'bool', 'select'];

/** What the screen needs to draw a section: its fields, never its calculation. */
export const describe = (model) => (SHEETS[model] ?? []).map(({ id, title, fields, list }) => ({ id, title, fields, list }));
