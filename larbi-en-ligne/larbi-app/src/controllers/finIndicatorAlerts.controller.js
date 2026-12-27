import { prisma } from '../config/prisma.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import { createIndicatorAlert, deleteIndicatorAlert, listIndicatorAlerts, readIndicatorAlertEvent, updateIndicatorAlert } from '../services/finIndicatorAlerts.service.js';

// MES-0026, 0125, 0177 (R60-52): read like the dashboards, set by those who enter the indicators.
const as = (action) => (req) => resolveOrganization(prisma, req, action);

export const getIndicatorAlerts = async (req, res) => res.json(await listIndicatorAlerts(prisma, await as('finance.read')(req)));
export const postIndicatorAlert = async (req, res) => res.status(201).json({ alerte: await createIndicatorAlert(prisma, await as('indicators.write')(req), req.body) });
export const putIndicatorAlert = async (req, res) => res.json({ alerte: await updateIndicatorAlert(prisma, await as('indicators.write')(req), req.params.id, req.body) });
export const removeIndicatorAlert = async (req, res) => res.json(await deleteIndicatorAlert(prisma, await as('indicators.write')(req), req.params.id));
// The acknowledgement is open to whoever reads the dashboards: reading an alert is not changing it.
export const postIndicatorAlertRead = async (req, res) => res.json({ evenement: await readIndicatorAlertEvent(prisma, await as('finance.read')(req), req.params.id, req.params.eventId) });
