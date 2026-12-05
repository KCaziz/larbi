import { Router } from 'express';
import { idempotent } from '../middleware/idempotency.js';
import {
  getGoal,
  getGoalHistory,
  getGoalReferences,
  getGoals,
  patchGoal,
  postGoal,
  postGoalContribution,
  postGoalScenario,
  putGoalArchived,
  removeGoal,
} from '../controllers/finGoal.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { asyncRoute, uuidParam } from '../utils/asyncRoute.js';
import { archiveSchema, deleteSchema } from '../validation/finMoney.schemas.js';
import { createGoalSchema, goalContributionSchema, goalScenarioSchema, updateGoalSchema } from '../validation/finGoal.schemas.js';

// Financial goals (P6-08), screens C09-C11. Private data, no admin side.
const router = Router();
router.use(requireAuth);
router.param('id', uuidParam);

router.get('/goals/references', getGoalReferences);
router.get('/goals', asyncRoute(getGoals));
router.post('/goals', validateBody(createGoalSchema), asyncRoute(postGoal));
router.get('/goals/:id', asyncRoute(getGoal));
// P8-12: a real contribution (a transfer), and a scenario (read-only).
// 2026-12-05: a double click made two transfers — the same request is made once.
router.post('/goals/:id/contributions', validateBody(goalContributionSchema), asyncRoute(idempotent()), asyncRoute(postGoalContribution));
router.post('/goals/:id/scenario', validateBody(goalScenarioSchema), asyncRoute(postGoalScenario));
router.patch('/goals/:id', validateBody(updateGoalSchema), asyncRoute(patchGoal));
router.put('/goals/:id/archive', validateBody(archiveSchema), asyncRoute(putGoalArchived));
router.delete('/goals/:id', validateBody(deleteSchema), asyncRoute(removeGoal));
router.get('/goals/:id/historique', asyncRoute(getGoalHistory));

export default router;
