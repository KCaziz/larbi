import { z } from 'zod';
import { PROJECT_RISK_CATEGORIES, PROJECT_RISK_KINDS } from '../services/finProjectRisk.service.js';

// ECR-0182 (2026-12-07): risks, incidents and arbitrations of the projects and the activity.
const text = (max) => z.string().trim().min(1).max(max);
const optional = (max) => z.string().trim().max(max).optional().nullable();
const scale = z.number().int().min(1).max(5);
const date = z.coerce.date();
const version = z.number().int().min(1).optional();

export const createProjectRiskSchema = z
  .object({
    kind: z.enum(PROJECT_RISK_KINDS).optional(),
    scope: text(160),
    projectId: z.string().uuid().optional().nullable(),
    title: text(200),
    description: optional(1000),
    category: z.enum(PROJECT_RISK_CATEGORIES),
    probability: scale.optional(),
    impact: scale,
    mitigation: optional(1000),
    ownerName: text(160),
    occurredAt: date.optional().nullable(),
    reviewAt: date.optional().nullable(),
    residualProbability: scale.optional().nullable(),
    residualImpact: scale.optional().nullable(),
    blocker: z.boolean().optional(),
    evidence: optional(300),
  })
  .strict()
  .refine((b) => b.kind === 'incident' || b.probability !== undefined, { message: 'A risk needs its probability', path: ['probability'] });

export const updateProjectRiskSchema = z
  .object({ probability: scale.optional(), impact: scale.optional(), mitigation: optional(1000), ownerName: text(160).optional(), reviewAt: date.optional().nullable(), description: optional(1000), residualProbability: scale.optional().nullable(), residualImpact: scale.optional().nullable(), blocker: z.boolean().optional(), evidence: optional(300), version })
  .strict()
  .refine((b) => Object.keys(b).some((k) => k !== 'version'), { message: 'Nothing to change' });

export const projectRiskActionSchema = z.object({ label: text(255), ownerName: text(160), dueAt: date.optional().nullable() }).strict();
export const projectRiskNoteSchema = z.object({ note: z.string().trim().min(3).max(500) }).strict();
export const projectRiskDecisionSchema = z.object({ decision: z.string().trim().min(3).max(1000) }).strict();
