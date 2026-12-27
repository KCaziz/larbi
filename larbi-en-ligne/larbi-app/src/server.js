import path from 'node:path';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { prisma } from './config/prisma.js';
import { mirrorStaticFiles, mirrorTarget } from './services/staticMirror.js';
import { startOutboxDispatcher } from './services/finOutbox.service.js';
import { startSourceCollector } from './services/finRegCollect.service.js';

const app = createApp();

const server = app.listen(env.port, () => {
  console.log(`[server] listening on port ${env.port} (${env.nodeEnv})`);
  // SRV-0005 / SRV-0166 (24/12): the durable events are published and the webhooks sent every 30 seconds.
  startOutboxDispatcher(prisma);
  // SRV-0015 (24/12): the official sources of the watch are read again once a day (checked every hour).
  startSourceCollector(prisma);
  // 2026-12-12: the site's files go to the domain's public folder, sent by the web server (see staticMirror.js).
  if (env.clientDir && env.isProduction) {
    setImmediate(() => {
      try {
        const target = mirrorTarget(path.resolve(env.clientDir, '..'));
        if (!target) return console.log('[static] no public folder for this application: Node serves the site files');
        const { copied, removed } = mirrorStaticFiles(env.clientDir, target);
        console.log(`[static] site files in ${target}: ${copied} copied, ${removed} old removed`);
      } catch (err) {
        console.error('[static] copy failed, Node keeps serving the site files:', err.message);
      }
    });
  }
});

async function shutdown(signal) {
  console.log(`[server] received ${signal}, shutting down...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
