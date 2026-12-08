import { prisma } from '../config/prisma.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import { businessJourney, tickJourneyStep } from '../services/finBusinessJourney.service.js';

// R22-03: every member reads the journey of the organisation; those who move
// the business forward tick its steps.
export const getBusinessJourney = async (req, res) => res.json(await businessJourney(prisma, await resolveOrganization(prisma, req, 'org.read')));
export const putBusinessJourneyStep = async (req, res) => res.json(await tickJourneyStep(prisma, await resolveOrganization(prisma, req, 'journey.write'), req.params.key, req.body.done));
