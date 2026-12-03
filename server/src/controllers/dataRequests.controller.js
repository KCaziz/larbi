import { prisma } from '../config/prisma.js';
import { answerDataRequest, createDataRequest, listDataRequests, myDataRequests } from '../services/dataRequests.service.js';

// R25-06: les demandes sur ses données (loi 18-07).
export const postDataRequest = async (req, res) => res.status(201).json({ request: await createDataRequest(prisma, req.user ?? null, req.body) });
export const getMyDataRequests = async (req, res) => res.json({ requests: await myDataRequests(prisma, req.user) });
export const getDataRequests = async (req, res) => res.json(await listDataRequests(prisma, req.query));
export const patchDataRequest = async (req, res) => res.json({ request: await answerDataRequest(prisma, req.user, req.params.id, req.body) });
