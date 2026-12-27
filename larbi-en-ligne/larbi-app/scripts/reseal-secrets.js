// SRV-0099 / SRV-0124 / SRV-0148 / SRV-0117 (2026-12-24): encrypts the values stored in clear before the encryption, and
// seals again under the current key the ones readable only with the old one.
//   npm run secrets:reseal            → counts only (nothing changed)
//   npm run secrets:reseal -- --apply → writes
// Run it once on the server after setting SECRETS_KEY, before going online. Running it again changes nothing.
import { prisma } from '../src/config/prisma.js';
import { resealSecrets } from '../src/services/resealSecrets.service.js';

const apply = process.argv.includes('--apply');
try {
  const out = await resealSecrets(prisma, { apply });
  console.log(JSON.stringify(out, null, 2));
  if (!apply && out.total > 0) console.log('Nothing was changed. Run again with --apply to encrypt them.');
} catch (err) {
  console.error(err);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
