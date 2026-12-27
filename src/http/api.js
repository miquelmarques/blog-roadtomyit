import {
  DomainError, ForbiddenError, NotFoundError, ServiceUnavailableError, TooManyAttemptsError,
  UnauthenticatedError, ValidationError,
} from '../shared/domain/errors.js';
import { clearedCookies, readTokens, sessionCookies } from './cookies.js';

const MAX_BODY_BYTES = 512 * 1024;
const SAFE_METHODS = ['GET', 'HEAD'];

class HttpError extends Error {
  constructor(status, message, headers = {}) {
    super(message);
    this.status = status;
    this.headers = headers;
  }
}

const STATUS = new Map([
  [ValidationError, 422],
  [NotFoundError, 404],
  [UnauthenticatedError, 401],
  [ForbiddenError, 403],
  [TooManyAttemptsError, 429],
  [ServiceUnavailableError, 503],
]);

/* ---------- Rutes ---------- */

/* `admin: true` exigeix sessió abans d'executar el controlador, que rep els casos d'ús ja autoritzats. */
const ROUTES = [
  { path: /^\/api\/posts$/, methods: {
    GET: { run: ({ readBlog }) => readBlog.listPosts() },
    POST: { admin: true, status: 201, run: async ({ blog, body }) => blog.createPost(await body()) },
  } },
  { path: /^\/api\/posts\/([^/]+)$/, methods: {
    GET: { run: ({ readBlog, param }) => readBlog.getPost(param) },
    PUT: { admin: true, run: async ({ blog, param, body }) => blog.updatePost(param, await body()) },
    DELETE: { admin: true, status: 204, run: ({ blog, param }) => blog.deletePost(param) },
  } },
  { path: /^\/api\/admin\/posts$/, methods: {
    GET: { admin: true, run: ({ blog }) => blog.listPosts() },
  } },
  { path: /^\/api\/admin\/posts\/([^/]+)$/, methods: {
    GET: { admin: true, run: ({ blog, param }) => blog.getPost(param) },
  } },
  { path: /^\/api\/pages\/([^/]+)$/, methods: {
    GET: { run: ({ readBlog, param }) => readBlog.getPage(param) },
    PUT: { admin: true, run: async ({ blog, param, body }) => blog.updatePage(param, await body()) },
  } },
  { path: /^\/api\/session$/, methods: {
    GET: { admin: true, run: ({ session }) => ({ email: session.email }) },
    POST: { run: login },
    DELETE: { status: 204, run: logout },
  } },
];

async function login({ sessions, body, request, cookies }) {
  const { email, password } = await body();
  // Cloudflare sobreescriu CF-Connecting-IP: el client no la pot falsejar.
  const client = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  const { session, tokens } = await sessions.login({ email, password, client });
  cookies.push(...sessionCookies(tokens));
  return { email: session.email };
}

async function logout({ sessions, request, cookies }) {
  cookies.push(...clearedCookies());
  await sessions.logout(readTokens(request));
}

/* ---------- Peticions ---------- */

/* Defensa contra CSRF, a més de SameSite=Strict: les escriptures només des del mateix origen. */
function assertSameOrigin(request, url) {
  if (request.headers.get('Origin') !== url.origin) throw new HttpError(403, 'Origen no permès.');
}

async function readJson(request) {
  const type = (request.headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') throw new HttpError(415, 'El cos ha de ser application/json.');

  const chunks = [];
  let size = 0;
  if (request.body) {
    // Es talla durant la lectura: Content-Length pot faltar o mentir.
    for await (const chunk of request.body) {
      size += chunk.byteLength;
      if (size > MAX_BODY_BYTES) throw new HttpError(413, 'El contingut és massa gran.');
      chunks.push(chunk);
    }
  }
  let data;
  try {
    data = JSON.parse(await new Blob(chunks).text());
  } catch {
    throw new HttpError(400, 'El JSON no és vàlid.');
  }
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    throw new HttpError(400, 'El cos ha de ser un objecte JSON.');
  }
  return data;
}

function match(pathname, method) {
  const path = pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname;
  for (const route of ROUTES) {
    const found = route.path.exec(path);
    if (!found) continue;
    const action = Object.hasOwn(route.methods, method) ? route.methods[method] : null;
    if (!action) {
      throw new HttpError(405, 'Mètode no permès.', { Allow: Object.keys(route.methods).join(', ') });
    }
    return { action, param: found[1] };
  }
  throw new HttpError(404, 'Ruta no trobada.');
}

async function dispatch(request, buildContainer, cookies) {
  const url = new URL(request.url);
  const { action, param } = match(url.pathname, request.method === 'HEAD' ? 'GET' : request.method);
  if (!SAFE_METHODS.includes(request.method)) assertSameOrigin(request, url);

  const { readBlog, manageBlog, sessions } = buildContainer();
  const context = { request, param, cookies, readBlog, sessions, body: () => readJson(request) };

  if (action.admin) {
    const { session, renewed } = await sessions.resume(readTokens(request));
    if (renewed) cookies.push(...sessionCookies(renewed));
    context.session = session;
    context.blog = manageBlog(session);
  }
  return { status: action.status ?? 200, data: await action.run(context) };
}

/* ---------- Respostes ---------- */

function respond(status, data, { cookies = [], headers = {} } = {}) {
  const all = new Headers({
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
    'Referrer-Policy': 'no-referrer',
    ...headers,
  });
  for (const cookie of cookies) all.append('Set-Cookie', cookie);
  if (status === 204) return new Response(null, { status, headers: all });
  all.set('Content-Type', 'application/json; charset=utf-8');
  return new Response(JSON.stringify(data), { status, headers: all });
}

/** Adaptador d'entrada HTTP: Request → Response, sense dependre de Cloudflare. */
export async function handleApi(request, buildContainer) {
  const cookies = [];
  let response;
  try {
    const { status, data } = await dispatch(request, buildContainer, cookies);
    response = respond(status, data, { cookies });
  } catch (error) {
    if (error instanceof HttpError) {
      response = respond(error.status, { error: error.message }, { cookies, headers: error.headers });
    } else if (error instanceof DomainError) {
      const status = STATUS.get(error.constructor) ?? 400;
      const headers = status === 429 ? { 'Retry-After': '900' } : {};
      response = respond(status, { error: error.message }, { cookies, headers });
    } else {
      // El detall va al registre; al client, res d'intern.
      console.error('Error no controlat:', error?.stack ?? error);
      response = respond(500, { error: 'Error intern.' }, { cookies });
    }
  }
  return request.method === 'HEAD' ? new Response(null, response) : response;
}
