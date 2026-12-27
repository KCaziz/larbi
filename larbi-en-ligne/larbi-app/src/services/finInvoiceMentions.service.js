/**
 * Point 16 de QUESTIONS_AU_CLIENT.md (24/12) — RGL-0003: « vérifier vendeur, client, date, numéro, désignations, quantités,
 * prix et taxes selon cas ».
 *
 * The answer we apply while the client has not given the exact list per profile: when an invoice of SALE is drawn up or issued,
 * the screen lists the mentions that are missing. It is a WARNING, never a block — issuing is not refused (the client has not
 * validated the list, and a refusal for a wrongly guessed mention would stop a real invoice).
 *
 * What is checked, and only what the application holds:
 *   - the seller: the name, the NIF, the trade register and the statistical number of the organisation (it keeps no seller
 *     address, so none is claimed missing);
 *   - the buyer: a client chosen on the invoice, and its NIF and address when the client file has them;
 *   - the number (given at issue), the date, the designation of each line, its quantity and its unit price, and the tax.
 * A purchase invoice, a quote and a credit note are not concerned: it is the seller who owes these mentions.
 *
 * PURE: nothing is read here, nothing is invented; the result says what is missing and for whom.
 */

const present = (value) => typeof value === 'string' ? value.trim() !== '' : value !== null && value !== undefined;

export function invoiceMentions({ business, document }) {
  if (!document || document.docType !== 'invoice' || document.kind !== 'sale' || document.deposit) return null;
  const missing = [];
  const need = (part, key, ok) => {
    if (!ok) missing.push({ partie: part, cle: key });
  };
  need('vendeur', 'name', present(business?.name));
  need('vendeur', 'taxId', present(business?.taxId));
  need('vendeur', 'tradeRegister', present(business?.tradeRegister));
  need('vendeur', 'statisticalId', present(business?.statisticalId));

  const contact = document.contact ?? null;
  need('client', 'contact', Boolean(document.contactId && contact));
  if (contact) {
    need('client', 'taxId', present(contact.taxId));
    need('client', 'address', present(contact.address));
  }

  need('facture', 'number', document.state === 'draft' ? true : present(document.number));
  need('facture', 'issuedAt', Boolean(document.issuedAt));

  const lines = document.lines ?? [];
  need('lignes', 'lines', lines.length > 0);
  for (const line of lines) {
    need('lignes', 'designation', present(line.label));
    need('lignes', 'quantity', typeof line.quantity === 'number' && line.quantity > 0);
    need('lignes', 'unitPrice', typeof line.unitPrice === 'number');
  }
  need('facture', 'tax', typeof document.taxAmount === 'number');

  // The same missing mention on several lines is said once.
  const seen = new Set();
  const unique = missing.filter((m) => !seen.has(`${m.partie}:${m.cle}`) && seen.add(`${m.partie}:${m.cle}`));
  return { manquantes: unique, complete: unique.length === 0, bloquant: false };
}
