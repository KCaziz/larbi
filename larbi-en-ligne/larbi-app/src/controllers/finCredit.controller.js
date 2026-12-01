import { CREDIT_OFFERS } from '../constants/finCreditOffers.js';
import { SOURCE_PUBLICATION } from '../constants/finPublication.js';
import { checkAgainstOffer, compareFinancing, creditRules, simulate } from '../services/finCredit.service.js';
import { HttpError } from '../utils/httpError.js';
import { chosenBanks, selectionOf } from './comparator.controller.js';

// Simulateur de crédit (P4-02) et comparaison de financements (P4-15).
//
// Calcul pur, aucune écriture : la personne saisit son projet, le serveur
// calcule. Rien n'est conservé, et aucune offre n'est publiée — les 25 fiches
// du référentiel attendent le contrôle des brochures officielles.

export function getCreditRules(req, res) {
  res.json(creditRules());
}

export function postSimulate(req, res) {
  res.json(simulate(req.body));
}

// La liste des offres. Depuis le 2026-10-28, à la demande du client (P8-28),
// chaque fiche est montrée avec ses critères tels que la source les écrit, son
// statut déclaré et sa provenance — jamais comme vérifiée par FINCLUDIA.
// `publiable` garde son sens : une offre dont les critères permettent un
// calcul d'éligibilité, ce qu'aucune n'autorise encore.
//
// R25-07 (2026-12-01, the client): like the bank comparator, the fiches are
// only seen through a comparison — the person's own bank, then one or two
// others (?banques=a,b(,c), the establishments' slugs). Without a choice, the
// list of the establishments only.
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const bankSlug = (name) =>
  name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export function getOffers(req, res) {
  const { kind } = req.query;
  const ids = chosenBanks(req.query, (id) => SLUG.test(id));
  const ofKind = CREDIT_OFFERS.filter((row) => (kind ? row.kind === kind : true));
  const present = new Set(ofKind.map((row) => bankSlug(row.bank)));
  const banks = [...new Set(CREDIT_OFFERS.map((row) => row.bank))]
    .sort((a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base' }))
    .map((name) => ({ id: bankSlug(name), name, available: present.has(bankSlug(name)) }));
  const selection = ids.length > 0 ? selectionOf(ids, banks) : null;
  const rows = selection ? ofKind.filter((row) => ids.includes(bankSlug(row.bank))) : [];
  res.json({
    banques: banks,
    selection,
    offres: rows.map((row) => ({
      ref: row.ref,
      banque: row.bank,
      produit: row.product,
      type: row.kind,
      islamique: row.islamic,
      publiable: row.publishable,
      raisonNonPubliee: row.publishable ? null : row.blockedReason,
      criteres: {
        taux: row.rateText,
        duree: row.durationText,
        effort: row.dsrText,
        apport: row.downPaymentText,
        age: row.ageText,
        revenu: row.incomeText,
      },
      statutDeclare: row.declaredStatus,
      source: row.source,
    })),
    publiables: rows.filter((row) => row.publishable).length,
    total: ofKind.length,
    affichage: SOURCE_PUBLICATION,
  });
}

export function getOffer(req, res, next) {
  const checked = checkAgainstOffer(req.params.ref);
  if (!checked) return next(new HttpError(404, 'Not found'));
  return res.json(checked);
}

export function getComparison(req, res) {
  res.json(compareFinancing(req.query));
}
