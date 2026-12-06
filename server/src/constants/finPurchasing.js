// Lot Q (2026-12-06): the purchasing chain of the Micro-entreprise, the PME and the PMI, from the client's
// public_cible files (screens ECR-0258 « Fournisseurs et évaluations », ECR-0259 « Demande et commande
// d'achat », ECR-0260 « Réception, retour et contrôle »).

export const PURCHASE_ORDER_STATUSES = ['draft', 'approved', 'partial', 'received', 'cancelled'];
// Orders whose remaining quantities are committed (« engagé »): approved, not fully received.
export const COMMITTED_STATUSES = ['approved', 'partial'];

// CHP-02853 « Conditions paiement : liste de choix fermée issue du référentiel autorisé et versionné » — the
// list is not given. DEFAULT, modifiable by the client: cash, on order, then the usual terms in days.
export const PAYMENT_TERMS_VERSION = 1;
export const PAYMENT_TERMS = ['comptant', 'a_la_commande', '30j', '45j', '60j', '90j'];

// NOT-01078 « Quantité reçue ≠ commandée : écart réception ». Receiving MORE than ordered is not said. DEFAULT,
// modifiable: refused (the surplus is another order), so the commitment and the stock stay true.
export const OVER_RECEPTION_POLICY = 'refuse';

// ECR-0258 « Score fournisseur explicable » — the référentiel gives one ratio (« taux livraison conforme =
// livraisons conformes / reçues ») and asks for « retards ». DEFAULT, modifiable: the score is the mean of
// the conform-delivery rate and the on-time rate, both shown beside it; no score under one reception.
export const SUPPLIER_SCORE_WEIGHTS = { conformite: 0.5, ponctualite: 0.5 };
// A delivery received after the expected date is late (no tolerance by default, modifiable).
export const LATE_TOLERANCE_DAYS = 0;

// ---- Lot Q, 2nd part (2026-12-06): ECR-0261 depots, ECR-0262 customer orders, ECR-0263 / ECR-0230 ----

// A lot with no depot is in the main depot (the organisations had one before depots existed).
export const MAIN_DEPOT = 'principal';

// ECR-0261 « inventaire ; rapprocher » — how a gap is booked is not given. DEFAULT, modifiable: a shortfall is
// a loss of the oldest lots of the depot (the client's rule for losses: the remaining units carry the cost);
// a surplus is a lot valued at the item's average cost in that depot (zero when unknown, said).
export const INVENTORY_SURPLUS_COST = 'average';

// ECR-0261 « Couverture stock = stock vendable / ventes moyennes par période »: the average of the last 90 days.
export const COVERAGE_WINDOW_DAYS = 90;

export const SALES_ORDER_STATUSES = ['draft', 'confirmed', 'partial', 'delivered', 'cancelled'];
// Confirmed orders reserve their undelivered quantities (« réserver »).
export const RESERVING_STATUSES = ['confirmed', 'partial'];

// ECR-0263 / ECR-0230: what a centre is. DEFAULT list, modifiable.
export const COST_CENTER_KINDS = ['centre', 'projet', 'produit', 'client'];
