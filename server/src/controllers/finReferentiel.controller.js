import { prisma } from '../config/prisma.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import { referentielChecklist, setChecklistAction, setChecklistForm, setChecklistPublics } from '../services/finReferentiel.service.js';

// R44-07: the référentiel checklists — read by every member, kept by those who may change the company file.
export const getChecklist = async (req, res) => res.json(await referentielChecklist(prisma, await resolveOrganization(prisma, req, 'org.read')));
export const putChecklistPublics = async (req, res) => res.json(await setChecklistPublics(prisma, await resolveOrganization(prisma, req, 'org.update'), req.body.publics));
export const putChecklistAction = async (req, res) => res.json(await setChecklistAction(prisma, await resolveOrganization(prisma, req, 'org.update'), req.params.action, req.body));
export const putChecklistForm = async (req, res) => res.json(await setChecklistForm(prisma, await resolveOrganization(prisma, req, 'org.update'), req.body.forme));
