import { prisma } from '../config/prisma.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import { createOrgTask, deleteOrgTask, orgTasks, updateOrgTask } from '../services/finOrgTask.service.js';
import { referentielChecklist, setChecklistAction, setChecklistForm, setChecklistPublics } from '../services/finReferentiel.service.js';

// R44-07: the référentiel checklists — read by every member, kept by those who may change the company file.
export const getChecklist = async (req, res) => res.json(await referentielChecklist(prisma, await resolveOrganization(prisma, req, 'org.read')));
export const putChecklistPublics = async (req, res) => res.json(await setChecklistPublics(prisma, await resolveOrganization(prisma, req, 'org.update'), req.body.publics));
export const putChecklistAction = async (req, res) => res.json(await setChecklistAction(prisma, await resolveOrganization(prisma, req, 'org.update'), req.params.action, req.body));
export const putChecklistForm = async (req, res) => res.json(await setChecklistForm(prisma, await resolveOrganization(prisma, req, 'org.update'), req.body.forme));
// test.txt « partiel » (2026-12-19): the organisation's tasks (its own, the checklist actions left, the obligations due).
export const getOrgTasks = async (req, res) => res.json(await orgTasks(prisma, await resolveOrganization(prisma, req, 'org.read')));
export const postOrgTask = async (req, res) => res.status(201).json(await createOrgTask(prisma, await resolveOrganization(prisma, req, 'journey.write'), req.body));
export const putOrgTask = async (req, res) => res.json(await updateOrgTask(prisma, await resolveOrganization(prisma, req, 'journey.write'), req.params.task, req.body));
export const deleteOrgTaskOf = async (req, res) => res.json(await deleteOrgTask(prisma, await resolveOrganization(prisma, req, 'journey.write'), req.params.task));
