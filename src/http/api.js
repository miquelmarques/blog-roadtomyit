import {
  DomainError, ForbiddenError, NotFoundError, ServiceUnavailableError, TooManyAttemptsError,
  UnauthenticatedError, ValidationError,
} from '../shared/domain/errors.js';
import { clearedCookies, readTokens, sessionCookies } from './cookies.js';

const MAX_BODY_BYTES = 512 * 1024;
const MAX_LOGIN_BYTES = 4 * 1024;
const CACHE_SECONDS = 60;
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

/* `admin: true` exigeix sessió abans d'executar el controlador, que rep els casos d'ús ja autoritzats.
 * `auth: true` marca les rutes públiques que criden el proveïdor d'identitat i tenen el límit estricte.
 * `cached: true` guarda la resposta: només per a dades públiques, iguals per a tothom. */
const ROUTES = [
  { path: /^\/api\/posts$/, methods: {
    GET: { cached: true, run: ({ readBlog }) => readBlog.listPosts() },
  } },
  { path: /^\/api\/posts\/([^/]+)$/, methods: {
    GET: { cached: true, run: ({ readBlog, param }) => readBlog.getPost(param) },
  } },
  { path: /^\/api\/pages\/([^/]+)$/, methods: {
    GET: { cached: true, run: ({ readBlog, param }) => readBlog.getPage(param) },
  } },
  // Tot el que és privat penja d'/api/admin: així Cloudflare Access ho pot cobrir amb una sola ruta.
  { path: /^\/api\/admin\/posts$/, methods: {
    GET: { admin: true, run: ({ blog }) => blog.listPosts() },
    POST: { admin: true, status: 201, run: async ({ blog, body }) => blog.createPost(await body()) },
  } },
  { path: /^\/api\/admin\/posts\/([^/]+)$/, methods: {
    GET: { admin: true, run: ({ blog, param }) => blog.getPost(param) },
    PUT: { admin: true, run: async ({ blog, param, body }) => blog.updatePost(param, await body()) },
    DELETE: { admin: true, status: 204, run: ({ blog, param }) => blog.deletePost(param) },
  } },
  { path: /^\/api\/admin\/pages\/([^/]+)$/, methods: {
    // Sense memòria cau: l'editor no pot partir d'un text antic.
    GET: { admin: true, run: ({ readBlog, param }) => readBlog.getPage(param) },
    PUT: { admin: true, run: async ({ blog, param, body }) => blog.updatePage(param, await body()) },
  } },
  { path: /^\/api\/session$/, methods: {
    GET: { admin: true, run: ({ session }) => ({ email: session.email }) },
    POST: { auth: true, run: login },
    DELETE: { auth: true, clearsSession: true, status: 204, run: logout },
  } },
];

async function login({ sessions, body, request, cookies }) {
  const { email, password } = await body(MAX_LOGIN_BYTES);
  // Cloudflare sobreescriu CF-Connecting-IP: el client no la pot falsejar.
  const client = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  const { session, tokens } = await sessions.login({ email, password, client });
  cookies.push(...sessionCookies(tokens));
  return { email: session.email };
}

async function logout({ sessions, request }) {
  await sessions.logout(readTokens(request));
}

/* ---------- Peticions ---------- */

/* Defensa contra CSRF, a més de SameSite=Strict: les escriptures només des del mateix origen. */
function assertSameOrigin(request, url) {
  if (request.headers.get('Origin') !== url.origin) throw new HttpError(403, 'Origen no permès.');
}

async function readJson(request, maxBytes = MAX_BODY_BYTES) {
  const type = (request.headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') throw new HttpError(415, 'El cos ha de ser application/json.');

  const chunks = [];
  let size = 0;
  if (request.body) {
    // Es talla durant la lectura: Content-Length pot faltar o mentir.
    for await (const chunk of request.body) {
      size += chunk.byteLength;
      if (size > maxBytes) throw new HttpError(413, 'El contingut és massa gran.');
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

const normalize = (pathname) => (pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname);

function match(path, method) {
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

async function assertWithinLimit(allow, name, request) {
  if (await allow(name, request.headers.get('CF-Connecting-IP') ?? 'unknown')) return;
  throw new HttpError(429, 'Massa peticions. Espera un minut i torna-ho a provar.', { 'Retry-After': '60' });
}

async function dispatch(request, buildContainer, cookies, { allow, cache }) {
  const url = new URL(request.url);
  const path = normalize(url.pathname);
  const { action, param } = match(path, request.method === 'HEAD' ? 'GET' : request.method);
  if (!SAFE_METHODS.includes(request.method)) assertSameOrigin(request, url);
  // Abans de qualsevol límit: sortir ha d'esborrar les cookies del navegador encara que la resta falli.
  if (action.clearsSession) cookies.push(...clearedCookies());
  await assertWithinLimit(allow, 'api', request);
  if (action.admin || action.auth) await assertWithinLimit(allow, 'auth', request);

  // La clau no porta la query: afegir ?x=1 no serveix per esquivar la memòria cau.
  const key = url.origin + path;
  if (action.cached) {
    const hit = await cache.get(key);
    if (hit) return { status: 200, data: hit };
  }

  const { readBlog, manageBlog, sessions } = buildContainer();
  const context = { request, param, cookies, readBlog, sessions, body: (maxBytes) => readJson(request, maxBytes) };

  if (action.admin) {
    const { session, renewed } = await sessions.resume(readTokens(request));
    if (renewed) cookies.push(...sessionCookies(renewed));
    context.session = session;
    context.blog = manageBlog(session);
  }
  try {
    const data = await action.run(context);
    if (action.cached) await cache.set(key, data, CACHE_SECONDS);
    return { status: action.status ?? 200, data };
  } finally {
    // També si falla: després d'un timeout, el canvi pot haver arribat igualment a la base de dades.
    // Només buida aquest centre de dades, i una lectura en curs la pot tornar a omplir: el màxim són CACHE_SECONDS.
    if (action.admin && !SAFE_METHODS.includes(request.method)) {
      await cache.remove([key.replace('/api/admin/', '/api/'), `${url.origin}/api/posts`]);
    }
  }
}

/* ---------- Respostes ---------- */

function respond(status, data, { cookies = [], headers = {} } = {}) {
  const all = new Headers({
    'Cache-Control': 'no-store',
    'Strict-Transport-Security': 'max-age=31536000',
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

const UNLIMITED = async () => true;
const NO_CACHE = { get: async () => null, set: async () => {}, remove: async () => {} };

/** Adaptador d'entrada HTTP: Request → Response, sense dependre de Cloudflare (vegeu cloudflare.js). */
export async function handleApi(request, buildContainer, { allow = UNLIMITED, cache = NO_CACHE } = {}) {
  const cookies = [];
  let response;
  try {
    const { status, data } = await dispatch(request, buildContainer, cookies, { allow, cache });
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
