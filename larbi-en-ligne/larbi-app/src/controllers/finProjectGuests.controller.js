import { prisma } from '../config/prisma.js';
import { openGuest, declareIndependence, decideProof, fileReport, returnStatus } from '../services/finProjectGuests.service.js';

// test.txt D9: the guest's side — no account, the link's secret only.
export const getGuest = async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  res.json(await openGuest(prisma, req.params.secret));
};
export const postGuestIndependence = async (req, res) => res.json(await declareIndependence(prisma, req.params.secret, req.body));
export const postGuestDecision = async (req, res) => res.json(await decideProof(prisma, req.params.secret, req.body));
export const postGuestReport = async (req, res) => res.json(await fileReport(prisma, req.params.secret, req.body));
export const postGuestStatus = async (req, res) => res.json(await returnStatus(prisma, req.params.secret, req.body));
