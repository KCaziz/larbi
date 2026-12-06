import '../helpers/setup-env.js';
import { crossTenantShard } from '../helpers/crossTenantSuite.js';

// Part 3 of 4 of the audit « personne n'atteint les données d'un autre » (helpers/crossTenantSuite.js).
crossTenantShard(2, 4);
