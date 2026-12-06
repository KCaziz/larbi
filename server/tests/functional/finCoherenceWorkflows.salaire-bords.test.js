import '../helpers/setup-env.js';
import { registerWorkflows } from '../helpers/coherenceWorkflows.js';

// Audit de cohérence, parcours (helpers/coherenceWorkflows.js) : Parcours — le salaire, Parcours — les bords.
registerWorkflows('Parcours — le salaire', 'Parcours — les bords');
