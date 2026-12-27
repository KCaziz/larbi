import { AsyncLocalStorage } from 'node:async_hooks';

// 2026-12-27 (/admin/incidents, « le détail des demandes lentes »): what one answer has done so far — how many database
// queries it made and how long they took. Opened by watchRequests for every request, read by the database hook and by
// the slow-answer journal. Nothing personal is kept: two counters.
export const requestContext = new AsyncLocalStorage();

export const currentRequest = () => requestContext.getStore();
