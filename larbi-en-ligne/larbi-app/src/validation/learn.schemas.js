import { z } from 'zod';

// R24: validating a part of a lesson. `answer`: the index of the chosen
// answer, for an exercise that asks a question; nothing for any other part.
export const partAnswerSchema = z.object({ answer: z.number().int().min(0).max(5).optional() }).strict();
