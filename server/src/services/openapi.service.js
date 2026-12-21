import { readFileSync } from 'node:fs';
import { z } from 'zod';

// SRV-0024 / 0119 / 0156 (2026-12-23): the description of the API, OpenAPI 3.1, built from the routes
// the server really serves — so it can never drift from them. The input of a route comes from its
// validation schema (validateBody / validateQuery keep it on the middleware); a route without a
// schema is listed without a body. Nothing is described by hand but the contracts shared by every
// route: the error answer, the headers, the quotas.
const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete'];

const version = () => {
  try {
    return JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version;
  } catch {
    return '0.0.0';
  }
};

// A mount point is stored by Express 4 as a regular expression: `^\/fin\/?(?=\/|$)` is "/fin".
function mountPath(layer) {
  if (layer.regexp?.fast_slash) return '';
  const source = layer.regexp?.source ?? '';
  const plain = source.replace(/^\^/, '').replace(/\\\/\?\(\?=\\\/\|\$\)$/, '').replace(/\\\//g, '/');
  return /[()[\]*+?|\\]/.test(plain) ? null : plain;
}

export function describeRoutes(stack, prefix = '') {
  const found = [];
  for (const layer of stack) {
    if (layer.route) {
      if (typeof layer.route.path !== 'string') continue;
      const handlers = layer.route.stack.map((entry) => entry.handle);
      const body = handlers.find((h) => h.bodySchema)?.bodySchema ?? null;
      const query = handlers.find((h) => h.querySchema)?.querySchema ?? null;
      for (const method of HTTP_METHODS) {
        if (layer.route.methods[method]) found.push({ method, path: prefix + layer.route.path, body, query });
      }
    } else if (layer.handle?.stack) {
      const mount = mountPath(layer);
      if (mount !== null) found.push(...describeRoutes(layer.handle.stack, prefix + mount));
    }
  }
  return found;
}

function jsonSchemaOf(schema) {
  try {
    const { $schema, ...rest } = z.toJSONSchema(schema, { unrepresentable: 'any', io: 'input' });
    return rest;
  } catch {
    return {};
  }
}

const openApiPath = (path) => (path.replace(/:([A-Za-z0-9_]+)\??/g, '{$1}') || '/').replace(/\/+$/, '') || '/';
const pathParams = (path) => [...path.matchAll(/:([A-Za-z0-9_]+)/g)].map((m) => ({ name: m[1], in: 'path', required: true, schema: { type: 'string' } }));

export function buildOpenApi(stack) {
  const paths = {};
  for (const route of describeRoutes(stack, '/api')) {
    const key = openApiPath(route.path);
    const operation = {
      operationId: `${route.method}_${key.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '')}`,
      parameters: pathParams(route.path),
      responses: { '2XX': { description: 'Success' }, '4XX': { $ref: '#/components/responses/Error' }, '5XX': { $ref: '#/components/responses/Error' } },
    };
    if (route.query) {
      const { properties = {}, required = [] } = jsonSchemaOf(route.query);
      for (const [name, schema] of Object.entries(properties)) operation.parameters.push({ name, in: 'query', required: required.includes(name), schema });
    }
    if (route.body) operation.requestBody = { required: true, content: { 'application/json': { schema: jsonSchemaOf(route.body) } } };
    if (!operation.parameters.length) delete operation.parameters;
    paths[key] = { ...paths[key], [route.method]: operation };
  }
  return {
    openapi: '3.1.0',
    info: {
      title: 'FINCLUDIA API',
      version: version(),
      description:
        'Built from the routes of the server. Every answer carries an `X-Reference` header (quote it to support). ' +
        'A creation accepts an `Idempotency-Key` header (kept one day, per person and address): sent twice, it is made once and the second answer is marked `Idempotent-Replayed: true`. ' +
        'An object that carries a `version` is changed with that version in the body or in `If-Match`: an older version is refused with 409. ' +
        'An organisation is chosen with the `X-Organisation` header. The API never answers 304 and never stores anything in a cache.',
    },
    servers: [{ url: '/' }],
    paths,
    components: {
      responses: {
        Error: {
          description: 'Stable error contract: an HTTP status and { error: { message, details?, reference? } }; `reference` only on a server error.',
          headers: { 'X-Reference': { schema: { type: 'string' } } },
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['error'],
                properties: { error: { type: 'object', required: ['message'], properties: { message: { type: 'string' }, details: { type: 'object' }, reference: { type: 'string' } } } },
              },
            },
          },
        },
      },
    },
  };
}
