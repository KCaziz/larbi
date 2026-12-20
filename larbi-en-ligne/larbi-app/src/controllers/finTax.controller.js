import { prisma } from '../config/prisma.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import { annualReturn, markFiled, returnCsv, setActivityStart, setRegime, setStartupLabel, taxCalendar, unmarkFiled } from '../services/finTax.service.js';
import { register, registerCsv } from '../services/finRegister.service.js';
import { createOwnerMove, deleteOwnerMove, listOwnerMoves, putProAccount } from '../services/finOwnerMoves.service.js';

// R24: the tax calendar and the annual return of an organisation — for its own
// accountants and, under a « finance » mandate, for its accounting firm.
const resolve = (req, action) => resolveOrganization(prisma, req, action);

export async function getTaxCalendar(req, res) {
  res.json(await taxCalendar(prisma, await resolve(req, 'tax.read'), req.query));
}

export async function putTaxRegime(req, res) {
  res.json(await setRegime(prisma, await resolve(req, 'tax.write'), req.body));
}

export async function putActivityStart(req, res) {
  res.json(await setActivityStart(prisma, await resolve(req, 'tax.write'), req.body));
}

export async function putStartupLabel(req, res) {
  res.json(await setStartupLabel(prisma, await resolve(req, 'tax.write'), req.body));
}

export async function postTaxFiling(req, res) {
  res.status(201).json({ declaration: await markFiled(prisma, await resolve(req, 'tax.write'), req.body) });
}

export async function deleteTaxFiling(req, res) {
  res.json(await unmarkFiled(prisma, await resolve(req, 'tax.write'), req.params.id));
}

export async function getAnnualReturn(req, res) {
  const ret = await annualReturn(prisma, await resolve(req, 'tax.read'), req.query);
  if (req.query.format === 'csv') {
    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.set('Content-Disposition', `attachment; filename="fincludia-liasse-${ret.annee}.csv"`);
    return res.send(returnCsv(ret));
  }
  return res.json(ret);
}

// 2026-12-19: the register of receipts and expenses (C01) of an organisation that keeps no accounts.
export async function getRegister(req, res) {
  const r = await register(prisma, await resolve(req, 'smallbooks.read'), req.query);
  if (req.query.format === 'csv') {
    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.set('Content-Disposition', `attachment; filename="fincludia-registre-${r.annee}.csv"`);
    return res.send(registerCsv(r));
  }
  return res.json(r);
}

// 2026-12-20: the owner's money in and out of the activity, the real cash, and the professional account.
export async function getOwnerMoves(req, res) {
  res.json(await listOwnerMoves(prisma, await resolve(req, 'smallbooks.read'), req.query));
}

export async function postOwnerMove(req, res) {
  res.status(201).json({ mouvement: await createOwnerMove(prisma, await resolve(req, 'payments.write'), req.body) });
}

export async function deleteOwnerMoveRoute(req, res) {
  res.json(await deleteOwnerMove(prisma, await resolve(req, 'payments.write'), req.params.id));
}

export async function putProAccountRoute(req, res) {
  res.json(await putProAccount(prisma, await resolve(req, 'org.update'), req.body));
}
