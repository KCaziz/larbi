import { monitorEventLoopDelay, performance } from 'node:perf_hooks';
import v8 from 'node:v8';

// 2026-12-27 (/admin/incidents, « l'état du serveur en direct »): the memory of this copy of the server, the processor it
// used and how late it answered (a saturated server answers late to everybody) since the previous reading, how long it has
// been running and the answers in progress. Read by the page every few seconds; each reading starts a new period.

const delay = monitorEventLoopDelay({ resolution: 20 });
delay.enable();
let lastCpu = process.cpuUsage();
let lastAt = process.hrtime.bigint();
let lastElu = performance.eventLoopUtilization();
let inFlight = 0;

export const requestStarted = () => {
  inFlight += 1;
};
export const requestEnded = () => {
  inFlight = Math.max(0, inFlight - 1);
};

const mb = (bytes) => Math.round((bytes / 1_048_576) * 10) / 10;
const ms = (ns) => (Number.isFinite(ns) && ns > 0 ? Math.round(ns / 1e5) / 10 : 0);
const pct = (v) => Math.round(v * 1000) / 10;

export function serverState() {
  const now = process.hrtime.bigint();
  const elapsedUs = Number(now - lastAt) / 1000;
  const cpu = process.cpuUsage(lastCpu);
  const elu = performance.eventLoopUtilization(lastElu);
  const mem = process.memoryUsage();
  const heap = v8.getHeapStatistics();
  const state = {
    mesureLe: new Date(),
    periodeS: Math.round(elapsedUs / 1e5) / 10,
    // A share of one processor core: above 100 % only if the server used several.
    processeurPct: elapsedUs > 0 ? pct((cpu.user + cpu.system) / elapsedUs) : null,
    occupationPct: pct(elu.utilization),
    retardMs: { moyen: ms(delay.mean), p99: ms(delay.percentile(99)), max: ms(delay.max) },
    memoire: { totalMo: mb(mem.rss), tasUtiliseMo: mb(mem.heapUsed), tasReserveMo: mb(mem.heapTotal), limiteTasMo: mb(heap.heap_size_limit), externeMo: mb(mem.external) },
    demarreLe: new Date(Date.now() - process.uptime() * 1000),
    dureeS: Math.round(process.uptime()),
    demandesEnCours: inFlight,
    connexionsBaseMax: Number(process.env.DB_POOL_SIZE) || 5,
    node: process.version,
    processus: process.pid,
  };
  lastCpu = process.cpuUsage();
  lastAt = now;
  lastElu = performance.eventLoopUtilization();
  delay.reset();
  return state;
}
