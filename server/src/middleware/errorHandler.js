import { env } from '../config/env.js';
import { recordIncident, shortMessage } from '../services/techIncidents.service.js';

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  const statusCode = err.statusCode && err.statusCode >= 400 ? err.statusCode : 500;

  if (statusCode >= 500) {
    console.error(err);
    // Only a request that went through the application (watchRequests gave it a reference) is journaled.
    if (req.reference) recordIncident({ kind: 'server', method: req.method, route: req.originalUrl, status: statusCode, message: shortMessage(err), reference: req.reference, userId: req.user?.id });
  }

  res.status(statusCode).json({
    error: {
      message: statusCode >= 500 && env.isProduction ? 'Internal server error' : err.message,
      ...(err.details && statusCode < 500 ? { details: err.details } : {}),
      ...(statusCode >= 500 && req.reference ? { reference: req.reference } : {}),
      ...(env.isProduction ? {} : { stack: err.stack }),
    },
  });
}
