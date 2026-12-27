import { HttpError } from './httpError.js';

// Wraps an async handler: forwards errors to Express and turns the common
// Prisma "row not found / constraint" errors into clean HTTP errors.
export const asyncRoute = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch((err) => {
    if (err?.code === 'P2025') return next(new HttpError(404, 'Not found'));
    if (err?.code === 'P2002') return next(new HttpError(409, 'Already exists'));
    return next(err);
  });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// A year in an address is four digits: anything else is not a route (as `:year(\\d{4})` did).
export function yearParam(req, res, next, value) {
  return /^\d{4}$/.test(value) ? next() : next(new HttpError(404, 'Not found'));
}

// router.param handler: malformed ids are a 404, never reach the database.
export function uuidParam(req, res, next, value) {
  return UUID.test(value) ? next() : next(new HttpError(404, 'Not found'));
}
