import { prisma } from '../config/prisma.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import * as mi from '../services/finMicroImport.service.js';
import { HttpError } from '../utils/httpError.js';

// MI-02 to MI-29 (le client, 2026-12-26): the micro-importer's file, trips, customs, BEA account, CASNOS and board.
const org = (req, action) => resolveOrganization(prisma, req, action);
// A year in an address is four digits, from 2000 to 2100.
const yearOf = (req) => {
  const year = Number(req.params.year);
  if (!/^\d{4}$/.test(req.params.year) || year < 2000 || year > 2100) throw new HttpError(400, 'Invalid year', { reason: 'yearInvalid' });
  return year;
};
// The BEA account number in clear only on the form, for whoever may change it.
const mayWrite = async (req) => {
  try {
    await org(req, 'trade.write');
    return true;
  } catch {
    return false;
  }
};

export const getProfile = async (req, res) => res.json(await mi.getProfile(prisma, await org(req, 'trade.read'), { reveal: req.query.reveal === '1' && (await mayWrite(req)) }));
export const putProfile = async (req, res) => res.json(await mi.putProfile(prisma, await org(req, 'trade.write'), req.body));
export const getAuthorizations = async (req, res) => res.json(await mi.listAuthorizations(prisma, await org(req, 'trade.read')));
export const postAuthorization = async (req, res) => res.status(201).json({ autorisation: await mi.addAuthorization(prisma, await org(req, 'trade.write'), req.body) });
export const postDecision = async (req, res) => res.json({ autorisation: await mi.decideAuthorization(prisma, await org(req, 'trade.write'), req.params.id, req.body) });
export const getTrip = async (req, res) => res.json(await mi.tripView(prisma, await org(req, 'trade.read'), req.params.id));
export const putTrip = async (req, res) => res.json(await mi.updateTrip(prisma, await org(req, 'trade.write'), req.params.id, req.body));
export const postConfirm = async (req, res) => res.json(await mi.confirmTrip(prisma, await org(req, 'trade.write'), req.params.id, req.body));
export const putCustoms = async (req, res) => res.json(await mi.putCustoms(prisma, await org(req, 'trade.write'), req.params.id, req.body));
export const getAccount = async (req, res) => res.json(await mi.listAccount(prisma, await org(req, 'trade.read')));
export const postAccountMove = async (req, res) => res.status(201).json({ mouvement: await mi.addAccountMove(prisma, await org(req, 'trade.write'), req.body) });
export const getCasnos = async (req, res) => res.json(await mi.listCasnos(prisma, await org(req, 'trade.read')));
export const putCasnos = async (req, res) => res.json({ annee: await mi.putCasnosYear(prisma, await org(req, 'trade.write'), yearOf(req), req.body) });
export const postCasnosPayment = async (req, res) => res.status(201).json({ annee: await mi.addCasnosPayment(prisma, await org(req, 'trade.write'), yearOf(req), req.body) });
export const getBoard = async (req, res) => res.json(await mi.microImportBoard(prisma, await org(req, 'trade.read'), req.query));
export const getYear = async (req, res) => res.json(await mi.microImportYear(prisma, await org(req, 'trade.read'), yearOf(req)));
