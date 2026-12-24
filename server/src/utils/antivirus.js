import net from 'node:net';
import { promises as fs } from 'node:fs';
import { env } from '../config/env.js';

/**
 * SRV-0153 / SRV-0202 (2026-12-24) — the antivirus hook. A file is passed to a ClamAV daemon (CLAMD_HOST, CLAMD_PORT)
 * when one is configured, with the INSTREAM protocol; the answer is « clean », « infected » or, when no scanner is
 * configured or it cannot be reached, « unscanned » — never a silent « clean ». A scanner can be replaced by another
 * function with `useScanner` (tests, another product).
 */
let custom = null;
export const useScanner = (fn) => {
  custom = fn;
};

function instream(buffer, host, port, timeoutMs = 15000) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    let answer = '';
    const done = (verdict) => {
      socket.destroy();
      resolve(verdict);
    };
    socket.setTimeout(timeoutMs, () => done('unscanned'));
    socket.on('error', () => done('unscanned'));
    socket.on('data', (chunk) => {
      answer += chunk.toString('utf8');
    });
    socket.on('close', () => resolve(/FOUND/.test(answer) ? 'infected' : /OK/.test(answer) ? 'clean' : 'unscanned'));
    socket.on('connect', () => {
      socket.write('zINSTREAM\0');
      for (let i = 0; i < buffer.length; i += 65536) {
        const part = buffer.subarray(i, i + 65536);
        const size = Buffer.alloc(4);
        size.writeUInt32BE(part.length);
        socket.write(Buffer.concat([size, part]));
      }
      socket.write(Buffer.alloc(4));
    });
  });
}

/** « clean » | « infected » | « unscanned » for the bytes of a file. */
export async function scanBytes(buffer) {
  if (custom) return (await custom(buffer)) ?? 'unscanned';
  if (!env.clamdHost) return 'unscanned';
  return instream(buffer, env.clamdHost, env.clamdPort);
}

export async function scanFile(path) {
  if (!custom && !env.clamdHost) return 'unscanned';
  return scanBytes(await fs.readFile(path));
}
