import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { BellRing, Check, Download, FileText, Paperclip, Plus, Printer, Receipt, Send, Trash2, Undo2, UserPlus, X } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, ApiError } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount, formatDate } from '../../lib/format.js';
import { toMinorUnits } from '../../lib/money.js';
import { currentOrganisation, newIdempotencyKey } from '../../lib/organisation.js';
import { rateOrigin, useOfficialRate } from '../../lib/officialRate.js';
import Button from '../../components/ui/Button.jsx';
import { askConfirm } from '../../components/ui/ConfirmDialog.jsx';
import AmountField from '../../components/fincludia/AmountField.jsx';
import { organisationError } from './Organisation.jsx';
import { EXPENSE_CATEGORIES } from './Pilot.jsx';
import { CurrencySelect, RuledInput } from '../../components/fincludia/BusinessFields.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { CLIENT_CATEGORIES, CustomersSection, withCreditApproval } from './Customers.jsx';
import ThirdPartyLedger from './ThirdPartyLedger.jsx';
import { invoiceFrom } from '../../lib/invoiceLink.js';
import { PostEntryButton } from './PostEntryButton.jsx';
import { SignaturePanel, SignatureProof } from './SignaturePanel.jsx';
import StampZone from '../../components/business/StampZone.jsx';
import { proposalOfDocument } from './entryProposal.js';
import SalesMeasures, { measureValue } from './SalesMeasures.jsx';
import Margins from './Margins.jsx';

// P13-05, lot B (2026-11-23): selling and collecting, as the client's tab
// 19_CYCLE_FACTURE describes it. Quote → invoice (drafted, then issued with
// its number) → payment or credit note; reminders; export for the accountant.
// Every rule is the server's: this page offers only the steps the document
// can take now, and the person's role allows.

const REASONS = [
  // MI (2026-12-27): micro-import, session 1.
  'moduleNotForPublic',
  'operationKindNotAllowed',
  'tripMonthToChoose',
  'tripMonthInvalid',
  'tripsPerMonthExceeded',
  'tripConditionsNotMet',
  'tripRankTaken',
  'tripDateMissing',
  'tripDatesInverted',
  'customsGapReasonRequired',
  'beaAccountMissing',
  'accountMoveInvalid',
  'accountMoveOperationMissing',
  'accountInsufficient',
  'accountMoveDuplicate',
  'casnosBaseMissing',
  'casnosYearNotFound',
  'casnosPaymentDuplicate',
  'authorizationFutureDeposit',
  'authorizationBackdated',
  'authorizationDatesMissing',
  'authorizationTooLong',
  'authorizationDecided',
  'authorizationNotFound',
  'yearInvalid',
  // R63 (2026-12-27): micro-import correctifs, session 2.
  'duplicateSupplierInvoice',
  'cashDueToday',
  'termDueRequired',
  'mixedThirdParties',
  'advanceNeedsContact',
  'returnExceedsDelivered',
  'returnForSalesOnly',
  'lossCauseRequired',
  'lossOwnerOnly',
  'lossConfirmationRequired',
  'causeForLossOnly',
  'lotAlreadyDrawn',
  'allocationKeyZero',
  'allocationKeyInvalid',
  'lotTwice',
  'unknownLotCost',
  'markupOutOfRange',
  'releaseExceedsHeld',
  'releaseBeforeReception',
  'receptionLineNotFound',
  'smartFrozen',
  'planningFrozen',
  'noVatUnderIfu',
  'refundTooLarge',
  'openingExists',
  'withdrawalTooLarge',
  'moveNotFound',
  'amountTooLarge',
  'ifuNatureForSales',
  // ECR-0051: the move to a larger structure.
  'profileRequired',
  'targetNotAllowed',
  'noTarget',
  'statusUnknown',
  // ECR-0182: risks, incidents and arbitrations.
  'occurredAtRequired',
  'occurredInFuture',
  'openActions',
  'escalationPending',
  'nothingEscalated',
  'actionDone',
  'actionNotFound',
  // 2026-12-07: clients and their credit limit (ECR-0075).
  'creditLimitExceeded',
  'creditApprovalForbidden',
  'clientOnly',
  'clientNotFound',
  // ECR-0193: data sources.
  'sourceDisabled',
  'sourceNotFound',
  // 2026-12-07: management reports.
  'fieldNotAllowed',
  'aggregationNotAllowed',
  'countOnly',
  'groupingTwice',
  'measureRequired',
  'unknownSource',
  'currencyNotAvailable',
  'templateNameTaken',
  'templateNotFound',
  'reportNotFound',
  'shareCancelled',
  'shareNotFound',
  // 2026-12-07: the vault and the imports.
  'vaultRevoked',
  'confidentialNotAllowed',
  'expiresBeforeDate',
  'unsupportedFile',
  'fileTooLarge',
  'nothingToImport',
  'missingColumns',
  'tooManyRows',
  'unreadableFile',
  'importTypeNotAllowed',
  // 2026-12-07: capital and investors.
  'alreadyRevoked',
  'noFile',
  // Lot S (2026-12-07): value proposition, business model, shareholders' register.
  'proofUnknown',
  'offerUnknown',
  'capitalMissing',
  'sharesOverAuthorized',
  // ECR-0253: recurring invoicing.
  'endBeforeStart',
  'contractEnded',
  // ECR-0073: the cash register.
  'cashDayOpen',
  'cashDayExists',
  'cashDayClosed',
  'alreadyReversed',
  'reasonRequired',
  'gapNoteRequired',
  // ECR-0086 / ECR-0121 / ECR-0257.
  'nothingToOrder',
  'variantOfVariant',
  // R26: the validation workshop.
  'resultRequired',
  // R27: the creation path of a startup being created.
  'creationStepsLeft',
  'notInCreation',
  'stepCounted',
  'quoteNotAccepted',
  'depositExceedsQuote',
  // R25-04: the stock an invoice draws on.
  'notEnoughStock',
  'stockEntryPurchaseOnly',
  'clientRequired',
  'linesRequired',
  'supplierNumberRequired',
  'purchaseIsReceived',
  'documentIsFinal',
  'invalidTransition',
  'quoteExpired',
  'stateChanged',
  'notIssued',
  'creditExceedsInvoice',
  'creditBeforeInvoice',
  'nothingDue',
  'overpayment',
  'duplicateNumber',
  'datesOutOfOrder',
  'amountRangeInverted',
  'contactKindMismatch',
  'paymentBeforeIssue',
  'categoryForPurchases',
  'notEnoughStock',
  'lotRequired',
  'lotCostRequired',
  'lotNotFound',
  'itemNotFound',
  'duplicateItem',
  'moveBeforeLot',
  'futureBalance',
  'operationNotFound',
  'operationClosed',
  'rateRequired',
  'rateNotNeeded',
  'freightInIncoterm',
  'insuranceInIncoterm',
  'bankFileIncomplete',
  'actionProofRequired',
  'changeUnknown',
  'paymentUnknown',
  'paymentReused',
  'paymentCurrency',
  'effectiveBeforePrevious',
  'effectiveBeforeStatusChange',
  'transitionPrerequisites',
  'secondaryModelConfirm',
  'flowKeyReused',
  'flowEventReused',
  'officialStepNotAllowed',
  'officialProofRequired',
  'obligationNotApplicable',
  'imperativeObligation',
  'extensionNotForProfile',
  'modelTwice',
  'projectCodeTaken',
  'employerNotFound',
  'employerAmbiguous',
  'notAFirmMember',
  'managerOnly',
  'foreignInvoiceOnly',
  'foreignPaidSeparately',
  'rateAfterIssue',
  'rateNotApplicable',
  'exposureRequired',
  'consentRequired',
  'partnerNotAuthorized',
  'payslipNotFound',
  'refusalReasonRequired',
  'correctionMissing',
  'rectifyOpen',
  'invalidExpiry',
  'notPublished',
  'notEligible',
  'passportNotFound',
  'batchNotFound',
  'shareNotFound',
  'riskClosed',
  'riskNotFound',
  'sameCurrency',
  'namedPlaceRequired',
  'receiveByReception',
  'exportNotReceived',
  'alreadyReceived',
  'itemRequired',
  'netQuantityZero',
  'noCost',
  'duplicateReference',
  'projectNotFound',
  'projectAccessForbidden',
  'milestoneNotFound',
  'expenseNotFound',
  'proofRequired',
  'secondPersonRequired',
  'projectCancelled',
  'memberNotFound',
  'shareNotFound',
  'holdingNotFound',
  'simulatorNotFound',
  // Lot G, second part: payroll and accounting.
  'reportNotFound',
  'spaceNotFound',
  'messageNotFound',
  'accountNotFound',
  'overtimeAboveHours',
  'timesheetDecided',
  'timesheetNotFound',
  'skillNotFound',
  'trainingNotFound',
  'vacancyNotFound',
  'vacancyClosed',
  'candidateNotFound',
  'notAssetAccount',
  'assetNotFound',
  'yearClosed',
  'bankLineNotFound',
  'alreadyMatched',
  'invalidYear',
  'runExists',
  'noEmployee',
  'runNotFound',
  'runLocked',
  'slipNotFound',
  'negativeSlip',
  'unbalanced',
  'periodClosed',
  'draftsRemain',
  'unknownAccount',
  'debitOrCredit',
  'entryLocked',
  'entryNotFound',
  'alreadyReversed',
  'importInvalid',
  'emptyFile',
  'invalidAccount',
  'accountExists',
  'notCashAccount',
  'reasonRequired',
  'periodNotClosed',
  'mappingNotFound',
  // Lot P (2026-12-06): the PMI's production.
  'siteNotFound',
  'duplicateSite',
  'siteParentRequired',
  'siteParentKind',
  'siteHasNoParent',
  'capacityRequired',
  'siteHasOpenOrders',
  'componentIsProduct',
  'duplicateComponent',
  'duplicateBomVersion',
  'bomNotFound',
  'bomNotDraft',
  'workOrderNotFound',
  'workOrderWorkshop',
  'dueBeforeStart',
  'workOrderNotPlanned',
  'workOrderNotOpen',
  'workOrderHasConsumptions',
  'workOrderNotRunning',
  'closeBeforeStart',
  'closeNeedsQuantityAndProof',
  'consumesOwnProduct',
  'lotShortage',
  'returnExceedsDrawn',
  'workOrderNotLaunched',
  'scrapExceedsProcessed',
  'causeRequired',
  'figuresNotAllowed',
  'downtimeOnSite',
  'capacityOnSite',
  'capexNotFound',
  // Lot Q: the purchasing chain.
  'orderNotApproved',
  'orderClosed',
  'orderNotDraft',
  'orderPartlyReceived',
  'orderNotPartial',
  'cancelReasonRequired',
  'approvalNotAllowed',
  'versionConflict',
  'defectRequired',
  'acceptedExceedsReceived',
  'overReception',
  'nothingReceived',
  'receptionBeforeOrder',
  'expectedBeforeOrder',
  'lineTwice',
  'orderLineNotFound',
  'purchaseOrderNotFound',
  'riskNoteRequired',
  'documentsNotAllowed',
  'contactNotFound',
  // Lot Q, 2nd part: depots, customer orders, cost centres.
  'sameDepot',
  'notEnoughInDepot',
  'duplicateDepot',
  'depotNotFound',
  'orderNotConfirmed',
  'orderPartlyDelivered',
  'overDelivery',
  'nothingDelivered',
  'deliveryBeforeOrder',
  'nothingToInvoice',
  'salesOrderNotFound',
  'duplicateCostCenter',
  'costCenterNotFound',
  'keysNot100',
  'centerTwice',
  'documentNotFound',
  'cardEndsBeforeIssue',
  // test.txt D2: the financing plan of a project.
  'costOnlyForDebt',
  'fundsFromPlan',
  'fundingNotFound',
  // test.txt D1: « Investir en Algérie ».
  'formNotForInvest',
  'pieceNotInPath',
  'investEntriesMissing',
  'tooManyPublics',
  // SOC-F036 and GP-F14 (2026-12-23): the delegation of approvals and the Canvas taken from another project.
  'outsideDelegation',
  'ownChangeRequest',
  'alreadyApprovedByYou',
  'delegateNotManager',
  'delegateTwice',
  'canvasNotApproved',
  'canvasSameProject',
  'dossierRequired',
  'bmcFrozen',
  'holderOnly',
  'windowBeyondUnit',
  'memberUnknown',
  'activityUnknown',
  'factorUnknown',
  'ownerRequired',
  'notTheValidator',
  'ownTaskAccept',
];

// The publics under the IFU when their organisation names no regime (server: DEFAULT_REGIME_OF_PUBLIC).
const QUOTE_LIKE_TYPES = ['quote', 'proforma'];
const IFU_BY_DEFAULT = { 'PUB-02': 'ifu', 'PUB-05': 'ifu' };

export function invoicingError(t, err) {
  const reason = err instanceof ApiError ? err.details?.reason : null;
  if (REASONS.includes(reason)) return t(`business.inv.errors.${reason}`, err.details ?? {});
  return organisationError(t, err);
}

const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
// R25-04: a quote or a pro forma.
const isQuoteLike = (doc) => doc.docType === 'quote' || doc.docType === 'proforma';
const iso = (date) => new Date(`${date}T00:00:00.000Z`).toISOString();
const CHANNELS = ['email', 'telephone', 'sms', 'courrier', 'visite', 'autre'];

/** The business space's sales and purchases: contacts, documents, export. */
export function InvoicingSection({ business, documents, can, run, measures = null }) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState('all');
  const contacts = useApi('/fin/entreprise/tiers');
  const list = contacts.data?.tiers ?? [];
  // Lot D: a sale or a purchase may belong to an international operation.
  // Audit 2026-12-03: only where the public has international trade (the list is closed elsewhere).
  const operations = useApi(can('trade.read') ? '/fin/entreprise/operations' : null);
  const openOperations = (operations.data?.operations ?? []).filter((op) => op.status !== 'cancelled');
  // R25-04: a line can sell a stock item, a purchase can bring one in.
  const stock = useApi(can('stock.read') ? '/fin/entreprise/stock' : null);
  const items = (stock.data?.articles ?? stock.data?.items ?? (Array.isArray(stock.data) ? stock.data : [])).filter((item) => !item.archivedAt);
  const runAndReload = async (action, okKey) => {
    const done = await run(action, okKey);
    if (done) contacts.reload();
    return done;
  };

  const shown = documents.filter((doc) => {
    if (doc.docType === 'credit_note') return false;
    if (filter === 'quote') return isQuoteLike(doc) || doc.docType === 'proforma';
    if (filter === 'draft') return doc.docType === 'invoice' && doc.state === 'draft';
    if (filter === 'sale') return doc.docType === 'invoice' && doc.state === 'issued' && doc.kind === 'sale';
    if (filter === 'purchase') return doc.kind === 'purchase';
    return true;
  });

  return (
    <>
      <section aria-labelledby="business-contacts">
        <h2 id="business-contacts">
          <UserPlus size={18} aria-hidden="true" /> {t('business.inv.contactsTitle')}
        </h2>
        <Contacts contacts={list} canWrite={can('contacts.write')} canCredit={can('customers.credit')} canSeeBalances={can('finance.read')} currency={business.currency} run={runAndReload} />
      </section>

      {can('customers.read') && <CustomersSection can={can} run={runAndReload} />}
      {can('finance.read') && <ThirdPartyLedger business={business} can={can} run={runAndReload} />}

      <section aria-labelledby="business-documents">
        <div className="inv-heading">
          <h2 id="business-documents">
            <FileText size={18} aria-hidden="true" /> {t('business.documentsTitle')}
          </h2>
          <Button type="button" variant="ghost" onClick={() => exportCsv(t)}>
            <Download size={16} aria-hidden="true" />
            {t('business.inv.export')}
          </Button>
        </div>
        <p className="business-blocked-intro">{t('business.inv.intro')}</p>
        {/* R61-1: turnover, receivables, collections, unpaid and recovered rates, days late (MES of the sales screens). */}
        <SalesMeasures measures={measures} />
        <Margins currency={business.currency} />
        {can('documents.write') && <NewDocument business={business} contacts={list} operations={openOperations} items={items} can={can} run={runAndReload} />}

        <div className="inv-filters" role="group" aria-label={t('business.inv.filter')}>
          {['all', 'quote', 'draft', 'sale', 'purchase'].map((key) => (
            <button key={key} type="button" className={filter === key ? 'inv-filter is-on' : 'inv-filter'} aria-pressed={filter === key} onClick={() => setFilter(key)}>
              {t(`business.inv.filters.${key}`)}
            </button>
          ))}
        </div>

        {shown.length > 0 ? (
          <ul className="business-documents">
            {shown.map((doc) => (
              <DocumentCard key={doc.id} doc={doc} business={business} can={can} run={run} />
            ))}
          </ul>
        ) : (
          <p className="business-empty">{t('business.noDocuments')}</p>
        )}
      </section>
    </>
  );
}

// The export is a file: fetched with the organisation of the page, then saved.
async function exportCsv(t) {
  try {
    const organisation = currentOrganisation();
    const response = await fetch(`${import.meta.env.VITE_API_URL || '/api'}/fin/entreprise/documents/export`, {
      credentials: 'include',
      cache: 'no-store',
      headers: organisation ? { 'X-Organisation': organisation } : {},
    });
    if (!response.ok) throw new Error(String(response.status));
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = `fincludia-pieces-${today()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  } catch {
    window.alert(t('business.inv.exportFailed'));
  }
}

// ---- clients and suppliers --------------------------------------------------

function Contacts({ contacts, canWrite, canCredit, canSeeBalances, currency, run }) {
  const { t, i18n } = useTranslation();
  // R63-08 (MI-23): what each client or supplier still owes, the same figure as the balances block.
  const balances = useApi(canSeeBalances ? '/fin/entreprise/tiers/soldes' : null);
  const dueOf = new Map((balances.data?.tiers ?? []).map((row) => [row.id, row]));
  const blank = (kind) => ({ kind, name: '', email: '', phone: '', taxId: '', tradeRegister: '', category: '', creditLimit: '' });
  const [form, setForm] = useState(() => blank('client'));
  const [key, setKey] = useState(newIdempotencyKey);
  const set = (field) => (event) => setForm((previous) => ({ ...previous, [field]: event.target.value }));

  return (
    <>
      {contacts.length > 0 ? (
        <ul className="inv-contacts">
          {contacts.map((contact) => (
            <li key={contact.id}>
              <span className="inv-badge">{t(`business.inv.contactKinds.${contact.kind}`)}</span>
              <strong>{contact.name}</strong>
              {contact.taxId && <span className="inv-muted">{t('business.inv.print.taxId')} {contact.taxId}</span>}
              {contact.tradeRegister && <span className="inv-muted">{t('business.inv.print.tradeRegister')} {contact.tradeRegister}</span>}
              {contact.email && <span className="inv-muted">{contact.email}</span>}
              {contact.phone && <span className="inv-muted">{contact.phone}</span>}
              {dueOf.get(contact.id)?.resteDu > 0 && (
                <span className="inv-badge">{t('business.inv.contactDue', { amount: formatAmount(i18n.language, dueOf.get(contact.id).resteDu, currency) })}</span>
              )}
              {contact.kind === 'client' && (
                // R63-04 (MI-17): an invoice opened from its client, back to this list once saved.
                <a className="inv-link" href={invoiceFrom({ client: contact.id })}>{t('business.inv.invoiceThisClient')}</a>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="business-empty">{t('business.inv.noContacts')}</p>
      )}
      {canWrite && (
        <form
          className="business-form inv-contact-form"
          onSubmit={async (event) => {
            event.preventDefault();
            const optional = ['email', 'phone', 'taxId', 'tradeRegister'].filter((field) => form[field].trim());
            const body = { kind: form.kind, name: form.name.trim(), ...Object.fromEntries(optional.map((field) => [field, form[field].trim()])) };
            // ECR-0075: a client's category and, for those who decide credit, its limit.
            if (form.kind === 'client' && form.category) body.category = form.category;
            if (form.kind === 'client' && canCredit && form.creditLimit !== '') body.creditLimit = toMinorUnits(form.creditLimit, currency, { allowZero: true });
            if (await run(() => api.post('/fin/entreprise/tiers', body, { idempotencyKey: key }), 'business.inv.contactCreated')) {
              setKey(newIdempotencyKey());
              setForm(blank(form.kind));
            }
          }}
        >
          <div className="business-form-row">
            <label>
              {fieldLabel(t('business.kind'))}
              <select value={form.kind} onChange={set('kind')}>
                <option value="client">{t('business.inv.contactKinds.client')}</option>
                <option value="supplier">{t('business.inv.contactKinds.supplier')}</option>
              </select>
            </label>
            <label>
              {fieldLabel(t('business.inv.contactName'))}
              <input id="contact-name" value={form.name} onChange={set('name')} maxLength={160} required />
            </label>
            <label>
              {fieldLabel(t('business.org.email'))}
              <input type="email" value={form.email} onChange={set('email')} maxLength={254} />
            </label>
            <label>
              {fieldLabel(t('business.inv.phone'))}
              <RuledInput kind="phone" value={form.phone} onChange={(phone) => setForm((p) => ({ ...p, phone }))} placeholder="0550 12 34 56" />
            </label>
          </div>
          <div className="business-form-row">
            <label>
              {fieldLabel(t('business.org.identity.taxId'))}
              <RuledInput kind="nif" value={form.taxId} onChange={(taxId) => setForm((p) => ({ ...p, taxId }))} placeholder="000216001234567" />
              <span className="fin-hint">{fieldLabel(t('fields.rules.nif'))}</span>
            </label>
            <label>
              {fieldLabel(t('business.org.identity.tradeRegister'))}
              <RuledInput kind="rc" value={form.tradeRegister} onChange={(tradeRegister) => setForm((p) => ({ ...p, tradeRegister }))} placeholder="16/00-0123456 B 12" />
              <span className="fin-hint">{fieldLabel(t('fields.rules.rc'))}</span>
            </label>
          </div>
          {form.kind === 'client' && (
            <div className="business-form-row">
              <label>
                {fieldLabel(t('customers.categoryOptional'))}
                <select value={form.category} onChange={set('category')}>
                  <option value="">{t('customers.noCategory')}</option>
                  {CLIENT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {t(`customers.categories.${c}`)}
                    </option>
                  ))}
                </select>
              </label>
              {canCredit && <AmountField id="contact-limit" label={t('customers.limitOptional')} currency={currency} value={form.creditLimit} onChange={(creditLimit) => setForm((p) => ({ ...p, creditLimit }))} />}
            </div>
          )}
          <Button type="submit" variant="secondary">
            <Plus size={16} aria-hidden="true" />
            {t('business.inv.addContact')}
          </Button>
        </form>
      )}
    </>
  );
}

// ---- a new quote or invoice -------------------------------------------------

const emptyLine = () => ({ label: '', quantity: '1', unitPrice: '', itemId: '' });

// R60-21 (MES-0044): the minimum break-even rate of the services of a quote, CAL-0105. A line whose label is a service declared in
// « Rentabilité » shows it; the indirect costs, the target contribution and the expected units are typed here, never guessed.
function MinimumRates({ lines, currency }) {
  const { t, i18n } = useTranslation();
  const [inputs, setInputs] = useState({ indirect: '', contribution: '', units: '' });
  const [rates, setRates] = useState([]);
  const labels = [...new Set(lines.map((l) => l.label.trim()).filter(Boolean))];
  const labelsKey = labels.join('\u0001');
  const indirect = inputs.indirect.trim() ? toMinorUnits(inputs.indirect, currency) : null;
  const contribution = inputs.contribution.trim() ? toMinorUnits(inputs.contribution, currency) : null;
  const units = Number(String(inputs.units).replace(',', '.'));
  useEffect(() => {
    if (!labels.length) {
      setRates([]);
      return undefined;
    }
    const timer = setTimeout(() => {
      api
        .post('/fin/entreprise/rentabilite/tarif-minimum', { prestations: labels, fraisIndirects: indirect, contributionCible: contribution, unites: units > 0 ? units : null })
        .then((r) => setRates(r.prestations ?? []))
        .catch(() => setRates([]));
    }, 500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [labelsKey, indirect, contribution, inputs.units]);
  const known = rates.filter((r) => r.raison !== 'noProfile');
  if (!known.length) return null;
  const set = (field) => (event) => setInputs((p) => ({ ...p, [field]: event.target.value }));
  return (
    <div className="business-note">
      <p>{t('business.inv.minRate.intro')}</p>
      <div className="inv-line">
        <AmountField id="min-indirect" label={t('business.inv.minRate.indirect')} currency={currency} value={inputs.indirect} onChange={(v) => setInputs((p) => ({ ...p, indirect: v }))} />
        <AmountField id="min-contribution" label={t('business.inv.minRate.contribution')} currency={currency} value={inputs.contribution} onChange={(v) => setInputs((p) => ({ ...p, contribution: v }))} />
        <label>
          {fieldLabel(t('business.inv.minRate.units'))}
          <input type="number" min="0.001" step="0.001" value={inputs.units} onChange={set('units')} />
        </label>
      </div>
      <ul>
        {known.map((r) => {
          const line = lines.find((l) => l.label.trim() === r.prestation);
          const price = line?.unitPrice ? toMinorUnits(line.unitPrice, currency) : null;
          return (
            <li key={r.prestation}>
              {r.prestation} :{' '}
              {r.tarifMinimum === null ? t(`business.inv.minRate.reason.${r.raison}`) : t('business.inv.minRate.value', { amount: formatAmount(i18n.language, r.tarifMinimum, currency) })}
              {r.tarifMinimum !== null && price !== null && price < r.tarifMinimum && <strong> {t('business.inv.minRate.below')}</strong>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function NewDocument({ business, contacts, operations = [], items = [], can, run }) {
  const { t, i18n } = useTranslation();
  // R25 (2026-12-01): the quick buttons of the business home open this form
  // with its type chosen (?nouveau=invoice|quote|purchase).
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const asked = params.get('nouveau');
  const [type, setType] = useState(['invoice', 'quote', 'purchase'].includes(asked) ? asked : 'invoice');
  // R63-04 (MI-17): opened from a client, a lot or a trip, the invoice keeps these references, and saving it goes
  // back where it was opened from (with its filters), never to another activity's home.
  const from = { client: params.get('client'), voyage: params.get('voyage'), article: params.get('article'), retour: params.get('retour') };
  const backTo = from.retour && from.retour.startsWith('/entreprise') && !from.retour.startsWith('//') ? from.retour : null;
  useEffect(() => {
    if (!asked) return;
    const field = document.getElementById('document-contact') ?? document.getElementById('document-type');
    field?.closest('form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    field?.focus({ preventScroll: true });
  }, [asked]);
  const [form, setForm] = useState({ contactId: '', number: '', label: '', issuedAt: today(), dueAt: '', validUntil: '', taxAmount: '', costExcl: '', amountExcl: '', category: '', costNature: '', ifuNature: '', paidNow: false, paidPart: '', method: 'especes', operationId: '', currency: business.currency, rate: '', rateDate: today(), rateSource: '', modalite: 'comptant', ...(from.client ? { contactId: from.client } : {}), ...(from.voyage ? { operationId: from.voyage } : {}) });
  // Lot D bis (FAC-013, FAC-014): an invoice in another currency, with its dated
  // rate; the official rate of the Banque d'Algérie is proposed when it is empty.
  const currency = type === 'quote' ? business.currency : form.currency.trim().toUpperCase() || business.currency;
  const foreign = type !== 'quote' && currency !== business.currency;
  const proposed = useOfficialRate(foreign ? currency : '', business.currency, form.rate, (official) => setForm((p) => (p.rate === '' ? { ...p, ...official } : p)));
  const rateValue = Number(String(form.rate).replace(',', '.'));
  const [lines, setLines] = useState([from.article ? { ...emptyLine(), itemId: from.article, label: items.find((i) => i.id === from.article)?.name ?? '' } : emptyLine()]);
  const [key, setKey] = useState(newIdempotencyKey);
  // R32-08 (2026-12-05): recording an invoice that already exists — its own number, and its scan.
  const fileInput = useRef(null);
  const set = (field) => (event) => setForm((previous) => ({ ...previous, [field]: event.target.value }));
  const purchase = type === 'purchase';
  // Under the IFU (auto-entrepreneur, micro-enterprise), a sale carries no VAT: the field is not offered.
  const noVat = !purchase && (business.taxRegime ?? IFU_BY_DEFAULT[business.publicKey]) === 'ifu';
  // 2026-12-20: under the general IFU (not the auto-entrepreneur), a sale says goods (5 %) or services (12 %).
  const mixedIfu = noVat && business.publicKey !== 'PUB-02';
  // R25-04: a pro forma follows the path of a quote.
  const quote = type === 'quote' || type === 'proforma';
  const wanted = purchase ? 'supplier' : 'client';
  const choices = contacts.filter((c) => c.kind === wanted);

  // What the lines add up to, as typed: shown, never sent (the server sums).
  const lineAmounts = lines.map((line) => {
    const price = toMinorUnits(line.unitPrice, currency, { allowZero: true });
    const quantity = Number(String(line.quantity).replace(',', '.'));
    return price === null || !(quantity > 0) ? null : Math.round(price * quantity);
  });
  const excl = purchase ? toMinorUnits(form.amountExcl, currency, { allowZero: true }) : lineAmounts.every((a) => a !== null) ? lineAmounts.reduce((s, a) => s + a, 0) : null;
  const tax = !noVat && form.taxAmount ? toMinorUnits(form.taxAmount, currency, { allowZero: true }) : 0;

  const submit = async (draft) => {
    const body = {
      ...(quote ? { docType: type } : {}),
      kind: purchase ? 'purchase' : 'sale',
      label: form.label.trim(),
      issuedAt: iso(form.issuedAt),
      ...(form.contactId ? { contactId: form.contactId } : {}),
      ...(purchase || (type === 'invoice' && form.number.trim()) ? { number: form.number.trim() } : {}),
      // R63-04 (MI-19): « Comptant » is due the day of the invoice; « À terme » sends its due date.
      ...(!quote && form.modalite === 'a_terme' && form.dueAt ? { dueAt: iso(form.dueAt) } : {}),
      ...(!quote && !foreign ? { modalite: form.modalite } : {}),
      ...(quote && form.validUntil ? { validUntil: iso(form.validUntil) } : {}),
      ...(purchase
        ? { amountExcl: excl, ...(form.stockItemId && Number(form.stockQuantity) > 0 ? { stockEntry: { itemId: form.stockItemId, quantity: Number(String(form.stockQuantity).replace(',', '.')) } } : {}) }
        : {
            lines: lines.map((line) => ({
              label: line.label.trim(),
              quantity: Number(String(line.quantity).replace(',', '.')),
              unitPrice: toMinorUnits(line.unitPrice, currency, { allowZero: true }),
              ...(line.itemId ? { itemId: line.itemId } : {}),
            })),
          }),
      taxAmount: tax ?? 0,
      ...(!purchase && form.costExcl ? { costExcl: toMinorUnits(form.costExcl, business.currency, { allowZero: true }) } : {}),
      ...(draft ? { draft: true } : {}),
      // Lot C: the family and nature of a purchase; paid in full right away.
      ...(!quote && form.operationId ? { operationId: form.operationId } : {}),
      ...(purchase && form.category ? { category: form.category } : {}),
      ...(purchase && form.costNature ? { costNature: form.costNature } : {}),
      ...(!purchase && mixedIfu && form.ifuNature ? { ifuNature: form.ifuNature } : {}),
      ...(!quote && !draft && !foreign && form.paidNow ? { reglement: { receivedAt: iso(form.issuedAt), method: form.method, ...(form.paidPart !== '' ? { value: toMinorUnits(form.paidPart, currency) } : {}) } } : {}),
      ...(foreign ? (() => { const origin = rateOrigin(form, { date: form.issuedAt, max: form.issuedAt }); return { exchange: { rate: rateValue, rateDate: iso(origin.rateDate), rateSource: origin.rateSource } }; })() : {}),
      currency,
    };
    const okKey = quote ? 'business.inv.quoteCreated' : draft ? 'business.inv.draftCreated' : 'business.documentCreated';
    const file = !quote ? fileInput.current?.files?.[0] : null;
    const create = async () => {
      // ECR-0075: beyond the client's credit limit, a sale on credit is approved or refused.
      const answer = await withCreditApproval((approved) => api.post('/fin/entreprise/documents', approved ? { ...body, approbationPlafond: true } : body, { idempotencyKey: approved ? newIdempotencyKey() : key }), { can, t, language: i18n.language, currency: business.currency });
      if (file && answer?.document?.id) await api.upload(`/fin/entreprise/documents/${answer.document.id}/justificatif`, file);
      return answer;
    };
    if (await run(create, okKey)) {
      if (backTo) {
        navigate(backTo);
        return;
      }
      setKey(newIdempotencyKey());
      if (fileInput.current) fileInput.current.value = '';
      setForm((previous) => ({ ...previous, number: '', label: '', dueAt: '', validUntil: '', taxAmount: '', costExcl: '', amountExcl: '', paidNow: false, paidPart: '', rate: '', rateSource: '', officialRate: undefined }));
      setLines([emptyLine()]);
    }
  };

  return (
    <form
      className="business-form inv-new"
      onSubmit={(event) => {
        event.preventDefault();
        submit(false);
      }}
    >
      <div className="business-form-row">
        <label>
          {fieldLabel(t('business.inv.type'))}
          <select id="document-type" value={type} onChange={(event) => setType(event.target.value)}>
            <option value="invoice">{t('business.inv.types.saleInvoice')}</option>
            <option value="quote">{t('business.inv.types.quote')}</option>
            <option value="proforma">{t('business.inv.types.proforma')}</option>
            <option value="purchase">{t('business.inv.types.purchaseInvoice')}</option>
          </select>
        </label>
        <label>
          {fieldLabel(t(purchase ? 'business.inv.supplier' : 'business.inv.client'))}
          <select id="document-contact" value={form.contactId} onChange={set('contactId')} required={quote}>
            <option value="">{t('business.inv.noContact')}</option>
            {choices.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        {purchase && (
          <label>
            {fieldLabel(t('business.inv.supplierNumber'))}
            <input value={form.number} onChange={set('number')} maxLength={40} required />
          </label>
        )}
        {type === 'invoice' && (
          <label>
            {fieldLabel(t('business.inv.ownNumber'))}
            <input value={form.number} onChange={set('number')} maxLength={40} placeholder={t('business.inv.ownNumberPlaceholder')} />
          </label>
        )}
        <label>
          {fieldLabel(t('business.label'))}
          <input id="document-label" value={form.label} onChange={set('label')} maxLength={200} required />
        </label>
      </div>
      {quote && choices.length === 0 && <p className="business-document-warning">{t('business.inv.addClientFirst')}</p>}

      {!quote && (
        <div className="business-form-row">
          <label>
            {fieldLabel(t('business.inv.fx.currency'))}
            <CurrencySelect id="document-currency" value={form.currency} onChange={(v) => setForm((p) => ({ ...p, currency: v }))} />
          </label>
          {foreign && (
            <>
              <label>
                {fieldLabel(t('business.trade.rateField', { from: currency, to: business.currency }))}
                <input id="document-rate" type="number" min="0.000001" step="any" value={form.rate} onChange={set('rate')} required />
              </label>
            </>
          )}
        </div>
      )}
      {foreign && <p className="inv-muted inv-note">{t(purchase ? 'business.inv.fx.importNote' : 'business.inv.fx.exportNote', { currency, base: business.currency })}</p>}
      {foreign && proposed && <p className="inv-muted inv-note">{t('business.trade.officialProposed')}</p>}

      <div className="business-form-row">
        <label>
          {fieldLabel(t('business.issuedAt'))}
          <DateInput value={form.issuedAt} onChange={set('issuedAt')} required />
        </label>
        {quote ? (
          <label>
            {fieldLabel(t('business.inv.validUntil'))}
            <DateInput value={form.validUntil} onChange={set('validUntil')} min={form.issuedAt} />
          </label>
        ) : (
          <>
            <label>
              {fieldLabel(t('business.inv.terms.label'))}
              <select value={form.modalite} onChange={set('modalite')}>
                <option value="comptant">{t('business.inv.terms.comptant')}</option>
                <option value="a_terme">{t('business.inv.terms.aTerme')}</option>
              </select>
              <small className="muted">{t(form.modalite === 'a_terme' ? 'business.inv.terms.aTermeHint' : 'business.inv.terms.comptantHint')}</small>
            </label>
            {form.modalite === 'a_terme' && (
              <label>
                {fieldLabel(t('business.dueAt'))}
                <DateInput value={form.dueAt} onChange={set('dueAt')} min={form.issuedAt} required />
              </label>
            )}
          </>
        )}
      </div>

      {purchase ? (
        <div className="business-form-row">
          <AmountField id="business-amount" label={t('business.amountExcl')} currency={currency} value={form.amountExcl} onChange={(value) => setForm((p) => ({ ...p, amountExcl: value }))} required />
          <label>
            {fieldLabel(t('business.pilot.family'))}
            <select id="document-category" value={form.category} onChange={set('category')}>
              <option value="">{t('business.pilot.categories.unclassified')}</option>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {t(`business.pilot.categories.${c}`)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {fieldLabel(t('business.pilot.nature'))}
            <select id="document-nature" value={form.costNature} onChange={set('costNature')}>
              <option value="">{t('business.pilot.natureDefault')}</option>
              <option value="fixed">{t('business.pilot.natures.fixed')}</option>
              <option value="variable">{t('business.pilot.natures.variable')}</option>
            </select>
          </label>
          {items.length > 0 && (
            <>
              <label>
                {fieldLabel(t('business.inv.stockEntry'))}
                <select id="document-stock-item" value={form.stockItemId ?? ''} onChange={set('stockItemId')}>
                  <option value="">{t('business.inv.noStockEntry')}</option>
                  {items.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
              {form.stockItemId && (
                <label>
                  {fieldLabel(t('business.inv.stockQuantity'))}
                  <input id="document-stock-quantity" type="number" min="0.001" step="0.001" value={form.stockQuantity ?? ''} onChange={set('stockQuantity')} required />
                </label>
              )}
            </>
          )}
        </div>
      ) : (
        <fieldset className="inv-lines">
          <legend>{fieldLabel(t('business.inv.lines'))}</legend>
          {lines.map((line, index) => (
            <div className="inv-line" key={index}>
              {items.length > 0 && (
                <label>
                  {fieldLabel(t('business.inv.stockItem'))}
                  <select
                    value={line.itemId}
                    onChange={(e) => {
                      const item = items.find((it) => it.id === e.target.value);
                      setLines((all) => all.map((l, i) => (i === index ? { ...l, itemId: e.target.value, label: item && !l.label ? item.name : l.label } : l)));
                    }}
                  >
                    <option value="">{t('business.inv.noStockItem')}</option>
                    {items.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} ({t('business.inv.inStock', { count: item.quantite ?? 0, unit: item.unit })})
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                {fieldLabel(t('business.inv.lineLabel'))}
                <input value={line.label} onChange={(e) => setLines((all) => all.map((l, i) => (i === index ? { ...l, label: e.target.value } : l)))} maxLength={200} required />
              </label>
              <label>
                {fieldLabel(t('business.inv.quantity'))}
                <input type="number" min="0.001" step="0.001" value={line.quantity} onChange={(e) => setLines((all) => all.map((l, i) => (i === index ? { ...l, quantity: e.target.value } : l)))} required />
              </label>
              <AmountField
                id={`line-price-${index}`}
                label={t('business.inv.unitPrice')}
                currency={currency}
                value={line.unitPrice}
                onChange={(value) => setLines((all) => all.map((l, i) => (i === index ? { ...l, unitPrice: value } : l)))}
                required
              />
              <span className="inv-line-amount">{lineAmounts[index] === null ? '—' : formatAmount(i18n.language, lineAmounts[index], currency)}</span>
              {lines.length > 1 && (
                <button type="button" className="inv-icon" aria-label={t('business.inv.removeLine')} onClick={() => setLines((all) => all.filter((_, i) => i !== index))}>
                  <X size={16} aria-hidden="true" />
                </button>
              )}
            </div>
          ))}
          <Button type="button" variant="ghost" onClick={() => setLines((all) => [...all, emptyLine()])}>
            <Plus size={16} aria-hidden="true" />
            {t('business.inv.addLine')}
          </Button>
          {type === 'quote' && <MinimumRates lines={lines} currency={currency} />}
        </fieldset>
      )}

      <div className="business-form-row">
        {noVat ? (
          <>
            <p className="inv-muted" id="business-no-vat">
              {t('business.inv.noVatUnderIfu')}
            </p>
            {mixedIfu && (
              <label>
                {fieldLabel(t('business.inv.ifuNature'))}
                <select id="document-ifu-nature" value={form.ifuNature} onChange={set('ifuNature')}>
                  <option value="">{t('business.inv.ifuNatures.profile')}</option>
                  <option value="biens">{t('business.inv.ifuNatures.biens')}</option>
                  <option value="services">{t('business.inv.ifuNatures.services')}</option>
                </select>
              </label>
            )}
          </>
        ) : (
          <AmountField id="business-tax" label={t('business.taxAmount')} currency={currency} value={form.taxAmount} onChange={(value) => setForm((p) => ({ ...p, taxAmount: value }))} hint={t(purchase && (business.taxRegime ?? IFU_BY_DEFAULT[business.publicKey]) === 'ifu' ? 'business.inv.taxHintIfuPurchase' : 'business.inv.taxHint')} />
        )}
        {!purchase && (
          <AmountField id="business-cost" label={t('business.inv.cost')} currency={business.currency} value={form.costExcl} onChange={(value) => setForm((p) => ({ ...p, costExcl: value }))} hint={t('business.inv.costHint')} />
        )}
      </div>

      {!quote && operations.length > 0 && (
        <div className="business-form-row">
          <label>
            {fieldLabel(t('business.trade.linkOperation'))}
            <select id="document-operation" value={form.operationId} onChange={set('operationId')}>
              <option value="">{t('business.trade.noOperation')}</option>
              {operations.map((op) => (
                <option key={op.id} value={op.id}>
                  {op.reference} · {op.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {!quote && !foreign && (
        <div className="business-form-row">
          <label className="pilot-check">
            <input id="document-paid-now" type="checkbox" checked={form.paidNow} onChange={(e) => setForm((p) => ({ ...p, paidNow: e.target.checked }))} />
            {fieldLabel(t(purchase ? 'business.pilot.paidNowPurchase' : 'business.pilot.paidNowSale'))}
          </label>
          {form.paidNow && (
            <label>
              {fieldLabel(t('business.pilot.method'))}
              <select value={form.method} onChange={set('method')}>
                {['especes', 'cheque', 'virement', 'carte', 'ccp', 'effet', 'autre'].map((m) => (
                  <option key={m} value={m}>
                    {t(`business.pilot.methods.${m}`)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {/* 2026-12-20 (the client): a part only — the rest stays due, listed with its share. Empty: the whole invoice. */}
          {form.paidNow && <AmountField id="document-paid-part" label={t('business.inv.paidPart')} currency={currency} value={form.paidPart} onChange={(paidPart) => setForm((p) => ({ ...p, paidPart }))} />}
        </div>
      )}

      <p className="inv-total">
        {t('business.inv.totalExcl')} <strong>{excl === null ? '—' : formatAmount(i18n.language, excl, currency)}</strong>
        {' · '}
        {t('business.inv.total')} <strong>{excl === null || tax === null ? '—' : formatAmount(i18n.language, excl + tax, currency)}</strong>
        {foreign && excl !== null && tax !== null && rateValue > 0 && (
          <>
            {' · '}
            {t('business.inv.fx.counterValue')} <strong>{formatAmount(i18n.language, Math.round(excl * rateValue) + Math.round(tax * rateValue), business.currency)}</strong>
          </>
        )}
      </p>

      {!quote && (
        <div className="business-form-row">
          <label>
            {fieldLabel(t('business.inv.attachFile'))}
            <input ref={fileInput} type="file" accept="image/*,application/pdf" />
          </label>
        </div>
      )}

      <div className="inv-actions">
        <Button type="submit" variant="secondary">
          <Plus size={16} aria-hidden="true" />
          {t(quote ? 'business.inv.createQuote' : purchase ? 'business.addDocument' : 'business.inv.issueInvoice')}
        </Button>
        {type === 'invoice' && !foreign && (
          <Button
            type="button"
            variant="ghost"
            onClick={(event) => {
              const formEl = event.currentTarget.form;
              if (formEl.reportValidity()) submit(true);
            }}
          >
            {t('business.inv.saveDraft')}
          </Button>
        )}
      </div>
    </form>
  );
}

// ---- one document -----------------------------------------------------------

function DocumentCard({ doc, business, can, run }) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(null); // 'credit' | 'reminder' | null
  const [printing, setPrinting] = useState(false);
  const money = (value) => formatAmount(i18n.language, value, doc.currency);
  const issued = doc.docType === 'invoice' && doc.state === 'issued';
  const settlement = doc.reglement;
  const write = can('documents.write');

  // No If-Match on a step: the server already moves a document only from the
  // state it expects, so a quick second click cannot act twice, and a list
  // still reloading would only turn a valid click into a refusal.
  const once = () => ({ idempotencyKey: newIdempotencyKey() });
  // Written out one by one: every address the page calls is one the server serves.
  const STEPS = {
    envoyer: () => api.post(`/fin/entreprise/documents/${doc.id}/envoyer`, {}, once()),
    accepter: () => api.post(`/fin/entreprise/documents/${doc.id}/accepter`, {}, once()),
    refuser: () => api.post(`/fin/entreprise/documents/${doc.id}/refuser`, {}, once()),
    facturer: () => api.post(`/fin/entreprise/documents/${doc.id}/facturer`, {}, once()),
    emettre: () => withCreditApproval((approved) => api.post(`/fin/entreprise/documents/${doc.id}/emettre`, approved ? { approbationPlafond: true } : {}, once()), { can, t, language: i18n.language, currency: business.currency }),
  };
  // R25-04: une facture d'acompte, deducted from the final invoice.
  const deposit = () => {
    const typed = window.prompt(t('business.inv.depositPrompt'));
    const amountExcl = typed ? toMinorUnits(typed, doc.currency) : null;
    if (!amountExcl) return;
    run(() => api.post(`/fin/entreprise/documents/${doc.id}/acompte`, { amountExcl }, once()), 'business.inv.depositOk');
  };
  const step = (name, okKey) => run(STEPS[name], okKey);
  const discard = async () => {
    if (!(await askConfirm(t('business.inv.discardConfirm')))) return;
    run(() => api.delete(`/fin/entreprise/documents/${doc.id}`), 'business.inv.discarded');
  };

  let stateLabel;
  let tone;
  if (isQuoteLike(doc)) {
    stateLabel = doc.expire ? t('business.inv.expired') : t(`business.inv.quoteStates.${doc.state}`);
    tone = doc.expire || doc.state === 'refused' ? 'overpaid' : doc.state === 'accepted' || doc.state === 'invoiced' ? 'paid' : 'partial';
  } else if (!issued) {
    stateLabel = t('business.inv.draft');
    tone = 'draft';
  } else {
    stateLabel = t(`business.states.${settlement.state}`);
    tone = settlement.state;
  }
  const typeLabel = doc.docType === 'proforma' ? t('business.inv.types.proforma') : isQuoteLike(doc) ? t('business.inv.types.quote') : doc.deposit ? t('business.inv.types.deposit') : t(doc.kind === 'sale' ? 'business.inv.types.saleInvoice' : 'business.inv.types.purchaseInvoice');

  return (
    <li className={`business-document business-document-${tone}`}>
      <div className="business-document-head">
        <span className="inv-badge">{typeLabel}</span>
        <strong>{doc.number ?? t('business.inv.noNumberYet')}</strong>
        <span>{doc.label}</span>
        {doc.contact && <span className="inv-muted">{doc.contact.name}</span>}
        <span className="business-document-state">{stateLabel}</span>
      </div>

      {doc.foreignCurrency && <ForeignSummary doc={doc} />}
      {doc.suivi && (
        // R63-05 (MI-20): settlement, due date and delay, read separately; a zero balance is never late.
        <p className="inv-muted business-document-tracking">
          {t(`business.inv.tracking.settlement.${doc.suivi.reglement}`)} · {t(`business.inv.tracking.due.${doc.suivi.exigibilite}`)}
          {doc.suivi.joursRetard > 0 && <> · {t('business.inv.tracking.late', { count: doc.suivi.joursRetard })}</>}
          {doc.suivi.partRestante !== null && doc.suivi.resteDu > 0 && <> · {t('business.inv.tracking.left', { amount: money(doc.suivi.resteDu), percent: Math.round(doc.suivi.partRestante * 100) })}</>}
          {doc.suivi.litige && <> · {t('business.inv.tracking.disputed')}</>}
        </p>
      )}
      <div className="business-document-amounts">
        <span>{money(doc.total)}</span>
        <span className="inv-muted">{formatDate(i18n.language, doc.issuedAt)}</span>
        {doc.dueAt && (
          <span className="inv-muted">
            {t('business.dueAt')} : {formatDate(i18n.language, doc.dueAt)}
          </span>
        )}
        {isQuoteLike(doc) && doc.validUntil && (
          <span className="inv-muted">
            {t('business.inv.validUntil')} : {formatDate(i18n.language, doc.validUntil)}
          </span>
        )}
        {issued && settlement.credited > 0 && (
          <span className="business-document-outstanding">
            {t('business.inv.credited')} {money(settlement.credited)}
          </span>
        )}
        {issued && settlement.outstanding >= 0 && (
          <span className="business-document-outstanding">
            {t('business.outstanding')} {money(settlement.outstanding)}
          </span>
        )}
        {/* R61-1 (MES-0050 to 0054): days late of what remains due, and the share recovered once due. */}
        {issued && doc.mesures && settlement.outstanding > 0 && doc.mesures.retard?.resultat > 0 && (
          <span className="business-document-warning" data-measure="retard">
            {t('salesMeasures.invoiceLate', { days: measureValue(t, i18n.language, doc.mesures.retard) })}
          </span>
        )}
        {issued && measureValue(t, i18n.language, doc.mesures?.encaissements) !== null && (
          <span className="inv-muted" data-measure="encaissements">
            {t('salesMeasures.invoiceCollected', { amount: measureValue(t, i18n.language, doc.mesures.encaissements) })}
          </span>
        )}
        {issued && measureValue(t, i18n.language, doc.mesures?.tauxRecouvrement) !== null && (
          <span className="inv-muted" data-measure="tauxRecouvrement">
            {t('salesMeasures.invoiceRecovered', { rate: measureValue(t, i18n.language, doc.mesures.tauxRecouvrement) })}
            {doc.mesures.tauxImpayeEchu?.resultat > 0 && ` · ${t('salesMeasures.invoiceUnpaid', { rate: measureValue(t, i18n.language, doc.mesures.tauxImpayeEchu) })}`}
          </span>
        )}
        {issued && settlement.outstanding < 0 && <span className="business-document-warning">{t('business.inv.toRefund', { amount: money(-settlement.outstanding) })}</span>}
        {/* 2026-12-20 (the client: « faciliter l'enregistrement de la facturation, de l'encaissement et du décaissement »):
            the rest of an invoice collected (or paid) today, in one click; a part goes through the form below. */}
        {issued && !doc.foreignCurrency && settlement.outstanding > 0 && can('payments.write') && <SettleRest doc={doc} rest={settlement.outstanding} run={run} />}
      </div>

      {doc.lines?.length > 0 && (
        <ul className="inv-line-list">
          {doc.lines.map((line) => (
            <li key={line.id}>
              <span>{line.label}</span>
              <span className="inv-muted">
                {line.quantity} × {money(line.unitPrice)}
              </span>
              <span>{money(line.amount)}</span>
            </li>
          ))}
        </ul>
      )}

      {doc.related && <p className="inv-muted inv-note">{t(doc.related.docType === 'proforma' ? 'business.inv.fromProforma' : doc.related.docType === 'quote' ? 'business.inv.fromQuote' : 'business.inv.fromInvoice', { number: doc.related.number ?? '' })}</p>}
      {/* R25-04: the down payments of its quote, already invoiced, deducted here. */}
      {doc.acomptes?.length > 0 && (
        <p className="inv-muted inv-note">
          {t('business.inv.depositsDeducted', { list: doc.acomptes.map((d) => `${d.number} (${formatAmount(i18n.language, d.total, doc.currency)})`).join(', ') })}
        </p>
      )}
      {doc.avoirs?.length > 0 && (
        <p className="inv-muted inv-note">
          {t('business.inv.creditNotes')} {doc.avoirs.map((c) => `${c.number} (${money(c.total)})`).join(', ')}
        </p>
      )}
      {doc.relances?.length > 0 && (
        <p className="inv-muted inv-note">
          {t('business.inv.lastReminder', {
            count: doc.relances.length,
            date: formatDate(i18n.language, doc.relances[0].sentAt),
            channel: t(`business.inv.channels.${doc.relances[0].channel}`),
          })}
          {doc.relances[0].nextActionAt && ` ${t('business.inv.nextAction', { date: formatDate(i18n.language, doc.relances[0].nextActionAt) })}`}
        </p>
      )}
      {settlement?.devisesIgnorees?.length > 0 && <p className="business-document-warning">{t('business.foreignPayments')}</p>}

      <div className="inv-actions">
        <Button type="button" variant="ghost" onClick={() => setPrinting(true)}>
          <Printer size={16} aria-hidden="true" />
          {t('business.inv.print.action')}
        </Button>
        {/* R32-08: the scan of the paper invoice, kept with it. */}
        {doc.attachment && (
          <Button type="button" variant="ghost" onClick={() => api.openFile(`/fin/entreprise/documents/${doc.id}/justificatif`).catch(() => window.alert(t('business.inv.fileFailed')))}>
            <Paperclip size={16} aria-hidden="true" />
            {t('business.inv.openFile', { name: doc.attachment.originalName })}
          </Button>
        )}
        {write && (
          <label className="btn btn-ghost inv-file-pick">
            <Paperclip size={16} aria-hidden="true" />
            {t(doc.attachment ? 'business.inv.replaceFile' : 'business.inv.addFile')}
            <input
              type="file"
              accept="image/*,application/pdf"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) run(() => api.upload(`/fin/entreprise/documents/${doc.id}/justificatif`, file), 'business.inv.fileAdded');
              }}
            />
          </label>
        )}
        {write && doc.attachment && (
          <Button
            type="button"
            variant="ghost"
            onClick={async () => {
              if (await askConfirm(t('business.inv.removeFileConfirm'))) run(() => api.delete(`/fin/entreprise/documents/${doc.id}/justificatif`), 'business.inv.fileRemoved');
            }}
          >
            <Trash2 size={16} aria-hidden="true" />
            {t('business.inv.removeFile')}
          </Button>
        )}
      </div>
      {printing && <PrintSheet doc={doc} business={business} onDone={() => setPrinting(false)} />}
      {doc.mentions && !doc.mentions.complete && (
        <p className="business-document-warning" role="status" data-measure="mentions">
          {t('business.inv.mentions.missing', { list: doc.mentions.manquantes.map((m) => t(`business.inv.mentions.keys.${m.partie}.${m.cle}`, { defaultValue: m.cle })).join(', ') })}
          {' '}
          {t('business.inv.mentions.notBlocking')}
        </p>
      )}

      {write && isQuoteLike(doc) && doc.state === 'draft' && <p className="fin-hint inv-note">{t('business.inv.sendHint')}</p>}
      {write && (
        <div className="inv-actions">
          {isQuoteLike(doc) && doc.state === 'draft' && (
            <Button type="button" variant="ghost" onClick={() => step('envoyer', 'business.inv.sent')}>
              <Send size={16} aria-hidden="true" />
              {t('business.inv.send')}
            </Button>
          )}
          {isQuoteLike(doc) && ['draft', 'sent'].includes(doc.state) && !doc.expire && (
            <Button type="button" variant="ghost" onClick={() => step('accepter', 'business.inv.acceptedOk')}>
              <Check size={16} aria-hidden="true" />
              {t('business.inv.accept')}
            </Button>
          )}
          {isQuoteLike(doc) && ['draft', 'sent'].includes(doc.state) && (
            <Button type="button" variant="ghost" onClick={() => step('refuser', 'business.inv.refusedOk')}>
              <X size={16} aria-hidden="true" />
              {t('business.inv.refuse')}
            </Button>
          )}
          {isQuoteLike(doc) && doc.state === 'accepted' && (
            <Button type="button" variant="ghost" onClick={deposit}>
              <Receipt size={16} aria-hidden="true" />
              {t('business.inv.toDeposit')}
            </Button>
          )}
          {isQuoteLike(doc) && doc.state === 'accepted' && (
            <Button type="button" variant="secondary" onClick={() => step('facturer', 'business.inv.invoicedOk')}>
              <FileText size={16} aria-hidden="true" />
              {t('business.inv.toInvoice')}
            </Button>
          )}
          {doc.docType === 'invoice' && doc.state === 'draft' && (
            <Button type="button" variant="secondary" onClick={() => step('emettre', 'business.inv.issuedOk')}>
              <Send size={16} aria-hidden="true" />
              {t('business.inv.issue')}
            </Button>
          )}
          {doc.state === 'draft' && (
            <Button type="button" variant="ghost" onClick={discard}>
              <Trash2 size={16} aria-hidden="true" />
              {t('business.inv.discard')}
            </Button>
          )}
          {issued && settlement.net > 0 && (
            <Button type="button" variant="ghost" aria-expanded={open === 'credit'} onClick={() => setOpen(open === 'credit' ? null : 'credit')}>
              <Undo2 size={16} aria-hidden="true" />
              {t('business.inv.creditNote')}
            </Button>
          )}
          {issued && doc.kind === 'sale' && settlement.outstanding > 0 && (
            <Button type="button" variant="ghost" aria-expanded={open === 'reminder'} onClick={() => setOpen(open === 'reminder' ? null : 'reminder')}>
              <BellRing size={16} aria-hidden="true" />
              {t('business.inv.remind')}
            </Button>
          )}
          {/* Lot F bis (FAC-011): a disputed invoice is never offered for financing. */}
          {issued && doc.kind === 'sale' && settlement.outstanding > 0 && (
            <Button
              type="button"
              variant="ghost"
              onClick={() =>
                run(() => api.post(`/fin/entreprise/documents/${doc.id}/litige`, { disputed: !doc.disputedAt }), doc.disputedAt ? 'business.inv.disputeCleared' : 'business.inv.disputeMarked')
              }
            >
              {doc.disputedAt ? t('business.inv.clearDispute') : t('business.inv.markDispute')}
            </Button>
          )}
        </div>
      )}
      {doc.disputedAt && <p className="business-document-warning">{t('business.inv.disputed', { date: formatDate(i18n.language, doc.disputedAt) })}</p>}
      {/* test.txt A5: the manual's scheme, proposed on the invoice itself. */}
      <PostEntryButton proposal={proposalOfDocument(doc, business.publicKey)} can={can} className="inv-post-entry" />
      {/* 2026-12-19: the simple electronic signatures of the document. */}
      {(doc.state !== 'draft' || QUOTE_LIKE_TYPES.includes(doc.docType)) && <SignaturePanel objet="document" id={doc.id} canSign={can('documents.write')} />}
      {/* RGL-0023 (24/12): the seal written at issuance, compared with the invoice as it is now. */}
      {doc.docType === 'invoice' && doc.state === 'issued' && <IssuanceSeal id={doc.id} />}

      {issued && settlement.outstanding > 0 && can('payments.write') && (
        <NewPayment doc={doc} run={run} />
      )}
      {open === 'credit' && <CreditNoteForm doc={doc} run={run} onDone={() => setOpen(null)} />}
      {open === 'reminder' && <ReminderForm doc={doc} business={business} run={run} onDone={() => setOpen(null)} />}
    </li>
  );
}

// The quote or invoice as a sheet to print or save as PDF (the browser's own
// « Save as PDF »). Only this sheet is printed; the page stays as it was.
function IssuanceSeal({ id }) {
  const { t, i18n } = useTranslation();
  const proof = useApi(`/fin/entreprise/documents/${id}/preuve-emission`);
  const p = proof.data;
  if (!p?.empreinteEmission) return null;
  return (
    <p className="inv-muted" data-seal={p.inchangee ? 'ok' : 'changed'}>
      {t(p.inchangee ? 'business.invoicing.sealOk' : 'business.invoicing.sealChanged', { date: new Date(p.emiseLe).toLocaleString(i18n.language), print: p.empreinteEmission.slice(0, 12) })}
    </p>
  );
}

function PrintSheet({ doc, business, onDone }) {
  const { t, i18n } = useTranslation();
  // Once per opening: the parent's callback changes at every render, and
  // following it would print again and again.
  const [finish] = useState(() => onDone);
  useEffect(() => {
    document.body.classList.add('printing-document');
    const done = () => finish();
    window.addEventListener('afterprint', done);
    const timer = window.setTimeout(() => window.print(), 80);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('afterprint', done);
      document.body.classList.remove('printing-document');
    };
  }, [finish]);

  // An invoice in another currency is printed in that currency (amounts back at
  // its rate), with its counter-value in the organisation's currency.
  const fx = doc.foreignCurrency ? { currency: doc.foreignCurrency, rate: doc.bookingRate } : null;
  const money = (value) => (fx ? formatAmount(i18n.language, Math.round(value / fx.rate), fx.currency) : formatAmount(i18n.language, value, doc.currency));
  // A total the invoice carries in its own currency is printed as it is, not converted back.
  const exact = (base, inCurrency) => (fx ? formatAmount(i18n.language, inCurrency ?? 0, fx.currency) : formatAmount(i18n.language, base, doc.currency));
  const date = (value) => formatDate(i18n.language, value);
  const title = doc.docType === 'proforma' ? t('business.inv.types.proforma') : isQuoteLike(doc) ? t('business.inv.print.quote') : doc.deposit ? t('business.inv.types.deposit') : doc.kind === 'purchase' ? t('business.inv.types.purchaseInvoice') : t('business.inv.print.invoice');
  const draft = doc.state === 'draft' && doc.docType === 'invoice';
  const ifuSale = doc.kind === 'sale' && !doc.taxAmount && !fx && (business.taxRegime ?? IFU_BY_DEFAULT[business.publicKey]) === 'ifu';
  const lines = doc.lines?.length > 0 ? doc.lines : [{ id: 'one', label: doc.label, quantity: 1, unitPrice: doc.amountExcl, amount: doc.amountExcl }];
  const settlement = doc.reglement;
  // What is due in the invoice's own currency (FAC-015), else in the organisation's.
  const due = settlement?.devise ?? settlement ?? { credited: 0, settled: 0, outstanding: 0 };
  const ids = [
    business.taxId && `${t('business.inv.print.taxId')} ${business.taxId}`,
    business.tradeRegister && `${t('business.inv.print.tradeRegister')} ${business.tradeRegister}`,
    business.statisticalId && `${t('business.inv.print.statisticalId')} ${business.statisticalId}`,
  ].filter(Boolean);

  return createPortal(
    <div className="print-sheet-root">
      <article className="print-sheet" dir={i18n.dir?.() ?? 'ltr'}>
        <header className="print-head">
          <div>
            <strong className="print-org">{business.tradeName || business.name}</strong>
            {business.tradeName && <div>{business.name}</div>}
            {business.activity && <div>{business.activity}</div>}
            {business.wilaya && <div>{business.wilaya}</div>}
            {ids.map((line) => (
              <div key={line} className="print-small">
                {line}
              </div>
            ))}
          </div>
          <div className="print-title">
            <h1>{title}</h1>
            <div>{doc.number ?? t('business.inv.noNumberYet')}</div>
            <div>
              {t('business.inv.print.date')} {date(doc.issuedAt)}
            </div>
            {doc.dueAt && (
              <div>
                {t('business.dueAt')} : {date(doc.dueAt)}
              </div>
            )}
            {isQuoteLike(doc) && doc.validUntil && (
              <div>
                {t('business.inv.validUntil')} : {date(doc.validUntil)}
              </div>
            )}
          </div>
        </header>
        {draft && <p className="print-draft">{t('business.inv.print.draft')}</p>}

        {doc.contact && (
          <section className="print-to">
            <div className="print-small">{t(doc.kind === 'sale' ? 'business.inv.print.to' : 'business.inv.print.from')}</div>
            <strong>{doc.contact.name}</strong>
            {doc.contact.address && <div>{doc.contact.address}</div>}
            {doc.contact.taxId && (
              <div className="print-small">
                {t('business.inv.print.taxId')} {doc.contact.taxId}
              </div>
            )}
          </section>
        )}

        <p className="print-object">{doc.label}</p>
        <table className="print-lines">
          <thead>
            <tr>
              <th scope="col">{t('business.inv.lineLabel')}</th>
              <th scope="col">{t('business.inv.quantity')}</th>
              <th scope="col">{t('business.inv.unitPrice')}</th>
              <th scope="col">{t('business.inv.print.amountExcl')}</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <tr key={line.id}>
                <td>{line.label}</td>
                <td>{line.quantity}</td>
                <td>{money(line.unitPrice)}</td>
                <td>{money(line.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <table className="print-totals">
          <tbody>
            {/* AE correctifs §7 (2026-12-20): under the IFU a sale shows the total to pay and the mention « TVA non
                applicable – régime IFU » — never a VAT line at 0 %, which would read as an exemption. */}
            {!ifuSale && (
              <tr>
                <th scope="row">{t('business.inv.totalExcl')}</th>
                <td>{exact(doc.amountExcl, doc.foreignAmountExcl)}</td>
              </tr>
            )}
            {!ifuSale && (
              <tr>
                <th scope="row">{t('business.taxAmount')}</th>
                <td>{exact(doc.taxAmount, doc.foreignTaxAmount)}</td>
              </tr>
            )}
            <tr className="print-grand">
              <th scope="row">{t('business.inv.total')}</th>
              <td>{exact(doc.total, (doc.foreignAmountExcl ?? 0) + (doc.foreignTaxAmount ?? 0))}</td>
            </tr>
            {due.credited > 0 && (
              <tr>
                <th scope="row">{t('business.inv.credited')}</th>
                <td>{exact(settlement.credited, due.credited)}</td>
              </tr>
            )}
            {due.settled > 0 && (
              <tr>
                <th scope="row">{t('business.inv.print.paid')}</th>
                <td>{exact(settlement.settled, due.settled)}</td>
              </tr>
            )}
            {settlement && (due.credited > 0 || due.settled > 0) && (
              <tr className="print-grand">
                <th scope="row">{t('business.inv.print.left')}</th>
                <td>{exact(Math.max(0, settlement.outstanding), Math.max(0, due.outstanding))}</td>
              </tr>
            )}
          </tbody>
        </table>
        {ifuSale && (
          <p className="print-small" id="print-ifu-mention">
            {t('business.inv.print.ifuMention')}
          </p>
        )}
        {fx && (
          <p className="print-small">
            {t('business.inv.fx.printRate', {
              amount: formatAmount(i18n.language, doc.total, doc.currency),
              rate: doc.bookingRate,
              currency: fx.currency,
              base: doc.currency,
              date: date(doc.rateDate),
              source: doc.rateSource || '—',
            })}
          </p>
        )}

        {doc.related?.number && <p className="print-small">{t('business.inv.fromQuote', { number: doc.related.number })}</p>}
        {doc.note && <p className="print-small">{doc.note}</p>}
        <StampZone at={doc.createdAt ?? doc.issuedAt} enabled={doc.state !== 'draft'} />
        <SignatureProof objet="document" id={doc.id} />
      </article>
    </div>,
    document.body,
  );
}

// FAC-014 / FAC-015: an invoice in another currency, followed in that currency.
// The counter-value stays at the rate of the invoice; what was collected is at
// the rate of each payment; the difference is the exchange gain or loss.
function ForeignSummary({ doc }) {
  const { t, i18n } = useTranslation();
  const fx = doc.reglement?.devise;
  const inCurrency = (value) => formatAmount(i18n.language, value, doc.foreignCurrency);
  const base = (value) => formatAmount(i18n.language, value, doc.currency);
  const total = (doc.foreignAmountExcl ?? 0) + (doc.foreignTaxAmount ?? 0);
  return (
    <div className="business-document-amounts inv-fx">
      <span>
        <strong>{inCurrency(total)}</strong>
      </span>
      <span className="inv-muted">{t('business.inv.fx.rateLine', { rate: doc.bookingRate, currency: doc.foreignCurrency, base: doc.currency, date: formatDate(i18n.language, doc.rateDate), source: doc.rateSource || '—' })}</span>
      {fx && fx.settled > 0 && <span className="business-document-outstanding">{t('business.inv.fx.settled', { amount: inCurrency(fx.settled) })}</span>}
      {fx && fx.outstanding > 0 && <span className="business-document-outstanding">{t('business.inv.fx.outstanding', { amount: inCurrency(fx.outstanding) })}</span>}
      {fx && fx.exchangeDifference !== 0 && (
        <span className="inv-muted">{t(fx.exchangeDifference > 0 ? 'business.inv.fx.gain' : 'business.inv.fx.loss', { amount: base(Math.abs(fx.exchangeDifference)) })}</span>
      )}
    </div>
  );
}

function SettleRest({ doc, rest, run }) {
  const { t, i18n } = useTranslation();
  const [key] = useState(newIdempotencyKey);
  const [busy, setBusy] = useState(false);
  const label = t(doc.kind === 'sale' ? 'business.inv.collectRest' : 'business.inv.payRest', { amount: formatAmount(i18n.language, rest, doc.currency) });
  return (
    <Button
      type="button"
      variant="secondary"
      disabled={busy}
      data-settle-rest={doc.id}
      onClick={async () => {
        setBusy(true);
        const body = { value: rest, currency: doc.currency, receivedAt: iso(today()) };
        await run(() => api.post(`/fin/entreprise/documents/${doc.id}/reglements`, body, { idempotencyKey: key }), 'business.paymentCreated');
        setBusy(false);
      }}
    >
      <Receipt size={16} aria-hidden="true" />
      {label}
    </Button>
  );
}

function NewPayment({ doc, run }) {
  if (doc.foreignCurrency) return <NewForeignPayment doc={doc} run={run} />;
  return <NewLocalPayment doc={doc} run={run} />;
}

// FAC-015: paid in the invoice's currency, converted at the dated rate of the day.
function NewForeignPayment({ doc, run }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({ value: '', receivedAt: today(), rate: '', rateDate: today(), rateSource: '' });
  const [key, setKey] = useState(newIdempotencyKey);
  const set = (field) => (event) => setForm((p) => ({ ...p, [field]: event.target.value }));
  const proposed = useOfficialRate(doc.foreignCurrency, doc.currency, form.rate, (official) => setForm((p) => (p.rate === '' ? { ...p, ...official } : p)));
  return (
    <form
      className="business-form business-payment"
      onSubmit={async (event) => {
        event.preventDefault();
        const body = {
          value: toMinorUnits(form.value, doc.foreignCurrency),
          currency: doc.foreignCurrency,
          receivedAt: iso(form.receivedAt),
          rate: Number(String(form.rate).replace(',', '.')),
          rateDate: iso(rateOrigin(form, { date: form.receivedAt, max: form.receivedAt }).rateDate),
        };
        if (await run(() => api.post(`/fin/entreprise/documents/${doc.id}/reglements`, body, { idempotencyKey: key }), 'business.paymentCreated')) {
          setKey(newIdempotencyKey());
          setForm((p) => ({ ...p, value: '', rate: '', officialRate: undefined }));
        }
      }}
    >
      <AmountField id={`payment-${doc.id}`} label={t('business.paymentAmount')} currency={doc.foreignCurrency} value={form.value} onChange={(v) => setForm((p) => ({ ...p, value: v }))} required />
      <label>
        {fieldLabel(t('business.paymentDate'))}
        <DateInput value={form.receivedAt} min={doc.issuedAt.slice(0, 10)} onChange={set('receivedAt')} required />
      </label>
      <label>
        {fieldLabel(t('business.trade.rateField', { from: doc.foreignCurrency, to: doc.currency }))}
        <input type="number" min="0.000001" step="any" value={form.rate} onChange={set('rate')} required />
      </label>
      {proposed && <p className="inv-muted inv-note">{t('business.trade.officialProposed')}</p>}
      <Button type="submit" variant="secondary">
        <Receipt size={16} aria-hidden="true" />
        {t('business.addPayment')}
      </Button>
    </form>
  );
}

function NewLocalPayment({ doc, run }) {
  const { t } = useTranslation();
  const [value, setValue] = useState('');
  const [receivedAt, setReceivedAt] = useState(today());
  const [reference, setReference] = useState('');
  const [key, setKey] = useState(newIdempotencyKey);

  return (
    <form
      className="business-form business-payment"
      onSubmit={async (event) => {
        event.preventDefault();
        // AE correctifs §3: the bank reference (optional) — the same one is refused a second time, so a statement line
        // already entered by hand is not counted twice.
        const body = { value: toMinorUnits(value, doc.currency), currency: doc.currency, receivedAt: iso(receivedAt), ...(reference.trim() ? { reference: reference.trim() } : {}) };
        if (await run(() => api.post(`/fin/entreprise/documents/${doc.id}/reglements`, body, { idempotencyKey: key }), 'business.paymentCreated')) {
          setKey(newIdempotencyKey());
          setValue('');
          setReference('');
        }
      }}
    >
      <AmountField id={`payment-${doc.id}`} label={t('business.paymentAmount')} currency={doc.currency} value={value} onChange={setValue} required />
      <label>
        {fieldLabel(t('business.paymentDate'))}
        <DateInput value={receivedAt} min={doc.issuedAt.slice(0, 10)} onChange={(event) => setReceivedAt(event.target.value)} required />
      </label>
      <label>
        {fieldLabel(t('business.paymentReference'))}
        <input value={reference} maxLength={60} onChange={(event) => setReference(event.target.value)} placeholder={t('business.paymentReferenceHint')} />
      </label>
      <Button type="submit" variant="secondary">
        <Receipt size={16} aria-hidden="true" />
        {t('business.addPayment')}
      </Button>
    </form>
  );
}

function CreditNoteForm({ doc, run, onDone }) {
  const { t, i18n } = useTranslation();
  const [amountExcl, setAmountExcl] = useState('');
  const [taxAmount, setTaxAmount] = useState('');
  const [issuedAt, setIssuedAt] = useState(today());
  const [number, setNumber] = useState('');
  const [label, setLabel] = useState('');
  const [key] = useState(newIdempotencyKey);
  const purchase = doc.kind === 'purchase';
  // R63-06 (MI-22): a discount moves no goods; an accepted return names the units that come back.
  const itemLines = !purchase ? (doc.lines ?? []).filter((l) => l.itemId) : [];
  const [motif, setMotif] = useState('remise');
  const [back, setBack] = useState({});
  // FAC-016: the credit note of a foreign-currency invoice is in that currency, at its rate.
  const cur = doc.foreignCurrency ?? doc.currency;
  const net = doc.foreignCurrency ? doc.reglement.devise.total - doc.reglement.devise.credited : doc.reglement.net;

  return (
    <form
      className="business-form business-payment inv-credit"
      onSubmit={async (event) => {
        event.preventDefault();
        const body = {
          issuedAt: iso(issuedAt),
          amountExcl: toMinorUnits(amountExcl, cur, { allowZero: true }),
          ...(taxAmount ? { taxAmount: toMinorUnits(taxAmount, cur, { allowZero: true }) } : {}),
          ...(label.trim() ? { label: label.trim() } : {}),
          ...(purchase ? { number: number.trim() } : {}),
          ...(itemLines.length > 0 ? { motif } : {}),
          ...(itemLines.length > 0 && motif === 'retour'
            ? { retour: itemLines.map((l) => ({ itemId: l.itemId, quantity: Number(String(back[l.id] ?? '').replace(',', '.')) })).filter((r) => r.quantity > 0) }
            : {}),
        };
        if (await run(() => api.post(`/fin/entreprise/documents/${doc.id}/avoirs`, body, { idempotencyKey: key }), 'business.inv.creditCreated')) onDone();
      }}
    >
      <p className="inv-note">{t('business.inv.creditIntro', { amount: formatAmount(i18n.language, net, cur) })}</p>
      {purchase && (
        <label>
          {fieldLabel(t('business.inv.supplierNumber'))}
          <input value={number} onChange={(e) => setNumber(e.target.value)} maxLength={40} required />
        </label>
      )}
      <label>
        {fieldLabel(t('business.inv.reason'))}
        <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={200} placeholder={doc.label} />
      </label>
      {itemLines.length > 0 && (
        <label>
          {fieldLabel(t('business.inv.creditKind.label'))}
          <select value={motif} onChange={(e) => setMotif(e.target.value)}>
            <option value="remise">{t('business.inv.creditKind.remise')}</option>
            <option value="retour">{t('business.inv.creditKind.retour')}</option>
          </select>
        </label>
      )}
      {motif === 'retour' &&
        itemLines.map((l) => (
          <label key={l.id}>
            {fieldLabel(t('business.inv.creditKind.returned', { label: l.label, max: l.quantity }))}
            <input type="number" min="0" max={l.quantity} step="0.001" value={back[l.id] ?? ''} onChange={(e) => setBack((p) => ({ ...p, [l.id]: e.target.value }))} />
          </label>
        ))}
      <AmountField id={`credit-${doc.id}`} label={t('business.amountExcl')} currency={cur} value={amountExcl} onChange={setAmountExcl} required />
      <AmountField id={`credit-tax-${doc.id}`} label={t('business.taxAmount')} currency={cur} value={taxAmount} onChange={setTaxAmount} />
      <label>
        {fieldLabel(t('business.issuedAt'))}
        <DateInput value={issuedAt} min={doc.issuedAt.slice(0, 10)} onChange={(e) => setIssuedAt(e.target.value)} required />
      </label>
      <Button type="submit" variant="secondary">
        <Undo2 size={16} aria-hidden="true" />
        {t('business.inv.issueCredit')}
      </Button>
    </form>
  );
}

// FAC-008: the reminder is PREPARED here and sent by the person, through
// their own channel; FINCLUDIA records it and changes no balance.
function ReminderForm({ doc, business, run, onDone }) {
  const { t, i18n } = useTranslation();
  const [channel, setChannel] = useState(doc.contact?.email ? 'email' : 'telephone');
  const [note, setNote] = useState('');
  const [nextActionAt, setNextActionAt] = useState('');
  const [ownerUserId, setOwnerUserId] = useState('');
  const [copied, setCopied] = useState(false);
  const [key] = useState(newIdempotencyKey);
  // TST-00054: the reminders already made, and the members one can entrust the next one to.
  const past = useApi(`/fin/entreprise/documents/${doc.id}/relances`);
  const members = past.data?.membres ?? [];
  const amount = formatAmount(i18n.language, doc.reglement.outstanding, doc.currency);
  const text = t(doc.dueAt ? 'business.inv.reminderText' : 'business.inv.reminderTextNoDue', {
    client: doc.contact?.name ?? t('business.inv.dearClient'),
    number: doc.number,
    date: formatDate(i18n.language, doc.issuedAt),
    due: formatDate(i18n.language, doc.dueAt),
    amount,
    organisation: business.tradeName || business.name,
  });
  const subject = t('business.inv.reminderSubject', { number: doc.number });

  return (
    <form
      className="business-form inv-reminder"
      onSubmit={async (event) => {
        event.preventDefault();
        const body = { channel, ...(note.trim() ? { note: note.trim() } : {}), ...(nextActionAt ? { nextActionAt: iso(nextActionAt) } : {}), ...(ownerUserId ? { ownerUserId } : {}) };
        if (await run(() => api.post(`/fin/entreprise/documents/${doc.id}/relances`, body, { idempotencyKey: key }), 'business.inv.reminderRecorded')) onDone();
      }}
    >
      <p className="inv-note">{t('business.inv.reminderIntro')}</p>
      <textarea className="inv-preview" readOnly value={text} rows={6} aria-label={t('business.inv.preview')} />
      <div className="inv-actions">
        <Button
          type="button"
          variant="ghost"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              setCopied(true);
            } catch {
              setCopied(false);
            }
          }}
        >
          {copied ? t('business.inv.copied') : t('business.inv.copy')}
        </Button>
        {doc.contact?.email && (
          <a className="inv-link" href={`mailto:${doc.contact.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`}>
            {t('business.inv.openMail')}
          </a>
        )}
      </div>
      <div className="business-form-row">
        <label>
          {fieldLabel(t('business.inv.channel'))}
          <select value={channel} onChange={(e) => setChannel(e.target.value)}>
            {CHANNELS.map((c) => (
              <option key={c} value={c}>
                {t(`business.inv.channels.${c}`)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {fieldLabel(t('business.inv.reminderNote'))}
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
        </label>
        <label>
          {fieldLabel(t('business.inv.nextActionAt'))}
          <DateInput value={nextActionAt} min={today()} onChange={(e) => setNextActionAt(e.target.value)} />
        </label>
        {members.length > 0 && (
          <label>
            {fieldLabel(t('business.inv.reminderOwner'))}
            <select value={ownerUserId} onChange={(e) => setOwnerUserId(e.target.value)}>
              <option value="">{t('business.inv.noOwner')}</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nom}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {past.data?.relances?.length > 0 && (
        <ul className="inv-note">
          {past.data.relances.map((r) => (
            <li key={r.id}>
              {t('business.inv.pastReminder', { date: formatDate(i18n.language, r.sentAt), channel: t(`business.inv.channels.${r.channel}`), owner: r.responsable?.nom ?? t('business.inv.noOwner') })}
            </li>
          ))}
        </ul>
      )}
      <Button type="submit" variant="secondary">
        <BellRing size={16} aria-hidden="true" />
        {t('business.inv.recordReminder')}
      </Button>
    </form>
  );
}

/** FAC-006: what clients still owe, by how late it is. */
export function AgingSection({ aging, currency }) {
  const { t, i18n } = useTranslation();
  if (!aging) return null;
  const rows = ['notDue', 'd30', 'd60', 'd90', 'over90', 'noDueDate'].filter((key) => aging[key] > 0);
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="business-aging">
      <h2 id="business-aging">{t('business.inv.agingTitle')}</h2>
      <ul className="business-late inv-aging">
        {rows.map((key) => (
          <li key={key} className={`inv-aging-${key}`}>
            <span className="business-late-label">{t(`business.inv.aging.${key}`)}</span>
            <span className="business-late-amount">{formatAmount(i18n.language, aging[key], currency)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
