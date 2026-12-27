import test from 'node:test';
import assert from 'node:assert/strict';
import { handleApi } from '../src/http/api.js';
import { ReadBlog } from '../src/blog/application/read-blog.js';
import { ManageBlog } from '../src/blog/application/manage-blog.js';
import { ManageSession } from '../src/identity/application/manage-session.js';
import { Post } from '../src/blog/domain/post.js';
import { Page } from '../src/blog/domain/page.js';

const ORIGIN = 'https://blog.test';
const ENTRY = { title: 'Nova', date: '2026-12-27', tags: ['a'], summary: '', content: 'x', status: 'draft' };

/* Aplicació real amb adaptadors en memòria. */
function setup() {
  const posts = new Map([
    ['pub', new Post({ ...ENTRY, id: 'pub', status: 'published' })],
    ['esb', new Post({ ...ENTRY, id: 'esb' })],
  ]);
  const pages = new Map([['sobre', new Page({ slug: 'sobre', title: 'Sobre mi', content: 'Hola' })]]);
  const published = (p) => p?.status === 'published';
  const repos = {
    posts: {
      listPublished: async () => [...posts.values()].filter(published),
      findPublished: async (id) => (published(posts.get(id)) ? posts.get(id) : null),
      listAll: async () => [...posts.values()],
      find: async (id) => posts.get(id) ?? null,
      add: async (p) => { posts.set(p.id, p); },
      update: async (p) => posts.has(p.id) && Boolean(posts.set(p.id, p)),
      remove: async (id) => posts.delete(id),
    },
    pages: {
      find: async (slug) => pages.get(slug) ?? null,
      update: async (p) => pages.has(p.slug) && Boolean(pages.set(p.slug, p)),
    },
  };

  const users = { admin: { id: '1', email: 'admin@x.cat', role: 'admin' }, altre: { id: '2', email: 'altre@x.cat', role: null } };
  const valid = new Map([['tok-admin', users.admin], ['tok-altre', users.altre]]);
  const attempts = new Map();
  const signedOut = [];
  const issue = (user, name) => {
    valid.set(`tok-${name}`, user);
    return { user, tokens: { accessToken: `tok-${name}`, refreshToken: `ref-${name}`, expiresIn: 3600 } };
  };
  const identity = {
    signIn: async (email, password) => {
      const name = email.split('@')[0];
      return users[name] && password === 'bona' ? issue(users[name], name) : null;
    },
    refresh: async (t) => (t === 'ref-admin' ? issue(users.admin, 'admin-nou') : null),
    getUser: async (t) => valid.get(t) ?? null,
    signOut: async (t) => { signedOut.push(t); valid.delete(t); },
  };
  const throttle = {
    consume: async (c) => { attempts.set(c, (attempts.get(c) ?? 0) + 1); return attempts.get(c) <= 10; },
    reset: async (c) => { attempts.delete(c); },
  };
  const container = {
    readBlog: new ReadBlog(repos),
    manageBlog: (actor) => new ManageBlog({ actor, ...repos, newId: () => 'nou-id' }),
    sessions: new ManageSession({ identity, throttle }),
  };

  const call = (method, path, { body, access, refresh, headers = {}, origin = ORIGIN } = {}) => {
    const cookie = [access && `__Host-rtm_access=${access}`, refresh && `__Host-rtm_refresh=${refresh}`].filter(Boolean).join('; ');
    return handleApi(new Request(ORIGIN + path, {
      method,
      headers: {
        ...(origin ? { Origin: origin } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...headers,
      },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    }), () => container);
  };
  return { call, posts, signedOut };
}

const ADMIN = { access: 'tok-admin' };

test('els esborranys no es veuen públicament', async () => {
  const { call } = setup();
  assert.deepEqual((await (await call('GET', '/api/posts')).json()).map((p) => p.id), ['pub']);
  assert.equal((await call('GET', '/api/posts/esb')).status, 404);
  assert.equal((await call('GET', '/api/admin/posts/esb', ADMIN)).status, 200);
});

test('cap ruta privada respon sense sessió d\'administrador', async () => {
  const { call, posts } = setup();
  const routes = [
    ['GET', '/api/session'], ['GET', '/api/admin/posts'], ['GET', '/api/admin/posts/esb'], ['HEAD', '/api/admin/posts'],
    ['POST', '/api/posts', ENTRY], ['PUT', '/api/posts/pub', ENTRY], ['DELETE', '/api/posts/pub'],
    ['PUT', '/api/pages/sobre', { title: 'x', content: 'x' }], ['GET', '/api/admin/posts/'],
  ];
  for (const [method, path, body] of routes) {
    assert.equal((await call(method, path, { body })).status, 401, `${method} ${path}`);
    assert.equal((await call(method, path, { body, access: 'fals' })).status, 401, `${method} ${path} fals`);
    assert.equal((await call(method, path, { body, access: 'tok-altre' })).status, 403, `${method} ${path} altre`);
  }
  assert.equal(posts.size, 2);
});

test('login: cookies protegides i sense tokens al cos', async () => {
  const { call } = setup();
  const res = await call('POST', '/api/session', { body: { email: 'admin@x.cat', password: 'bona' } });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { email: 'admin@x.cat' });
  const cookies = res.headers.getSetCookie();
  assert.equal(cookies.length, 2);
  for (const c of cookies) assert.match(c, /^__Host-.*Path=\/; HttpOnly; Secure; SameSite=Strict$/);
});

test('login: un usuari sense rol rep la mateixa resposta que una contrasenya dolenta', async () => {
  const { call, signedOut } = setup();
  const noRole = await call('POST', '/api/session', { body: { email: 'altre@x.cat', password: 'bona' } });
  const bad = await call('POST', '/api/session', { body: { email: 'admin@x.cat', password: 'dolenta' } });
  assert.equal(noRole.status, 401);
  assert.equal(bad.status, 401);
  assert.equal(await noRole.text(), await bad.text());
  assert.deepEqual(noRole.headers.getSetCookie(), []);
  assert.deepEqual(signedOut, ['tok-altre']);
});

test('login: es bloqueja després de 10 intents, també amb la contrasenya bona', async () => {
  const { call } = setup();
  const headers = { 'CF-Connecting-IP': '203.0.113.7' };
  const attempt = (password, h = headers) => call('POST', '/api/session', { body: { email: 'admin@x.cat', password }, headers: h });
  const statuses = (await Promise.all(Array.from({ length: 12 }, () => attempt('dolenta')))).map((r) => r.status);
  assert.equal(statuses.filter((s) => s === 401).length, 10);
  const blocked = await attempt('bona');
  assert.equal(blocked.status, 429);
  assert.ok(blocked.headers.get('Retry-After'));
  assert.equal((await attempt('bona', { 'CF-Connecting-IP': '203.0.113.8' })).status, 200);
});

test('la sessió caducada es renova i les cookies noves surten encara que l\'operació falli', async () => {
  const { call } = setup();
  const res = await call('GET', '/api/admin/posts/no-existeix', { access: 'caducat', refresh: 'ref-admin' });
  assert.equal(res.status, 404);
  assert.match(res.headers.getSetCookie()[0], /tok-admin-nou/);
});

test('logout revoca la sessió, també amb el token caducat', async () => {
  const { call, signedOut } = setup();
  const res = await call('DELETE', '/api/session', { access: 'caducat', refresh: 'ref-admin' });
  assert.equal(res.status, 204);
  assert.deepEqual(signedOut, ['tok-admin-nou']);
  assert.ok(res.headers.getSetCookie().every((c) => c.includes('Max-Age=0')));
});

test('CSRF: les escriptures des d\'un altre origen es rebutgen', async () => {
  const { call, posts } = setup();
  for (const origin of ['https://dolent.test', 'null', null]) {
    assert.equal((await call('DELETE', '/api/posts/pub', { ...ADMIN, origin })).status, 403);
  }
  assert.ok(posts.has('pub'));
});

test('cicle complet: crear, editar i esborrar', async () => {
  const { call, posts } = setup();
  const created = await call('POST', '/api/posts', { ...ADMIN, body: { ...ENTRY, id: 'pub' } });
  assert.equal(created.status, 201);
  assert.equal((await created.json()).id, 'nou-id'); // l'id del client s'ignora
  assert.equal((await call('PUT', '/api/posts/nou-id', { ...ADMIN, body: { ...ENTRY, id: 'pub', title: 'Canvi' } })).status, 200);
  assert.equal(posts.get('nou-id').title, 'Canvi');
  assert.equal(posts.get('pub').title, 'Nova');
  assert.equal((await call('DELETE', '/api/posts/nou-id', ADMIN)).status, 204);
  assert.equal((await call('DELETE', '/api/posts/nou-id', ADMIN)).status, 404);
  assert.equal((await call('PUT', '/api/pages/sobre', { ...ADMIN, body: { title: 'Jo', content: '' } })).status, 200);
});

test('peticions mal formades', async () => {
  const { call } = setup();
  const post = (body, headers) => call('POST', '/api/posts', { ...ADMIN, body, headers });
  assert.equal((await post('{')).status, 400);
  assert.equal((await post('[]')).status, 400);
  assert.equal((await post('null')).status, 400);
  assert.equal((await post({ ...ENTRY, title: '' })).status, 422);
  assert.equal((await post(ENTRY, { 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await post({ ...ENTRY, content: 'x'.repeat(600_000) })).status, 413);
  assert.equal((await call('PATCH', '/api/posts')).status, 405);
  assert.equal((await call('GET', '/api/res')).status, 404);
  assert.equal((await call('GET', '/api/posts/%E0%A4%A')).status, 404);
});

test('els errors interns no filtren detalls', async (t) => {
  t.mock.method(console, 'error', () => {});
  const res = await handleApi(new Request(`${ORIGIN}/api/posts`), () => { throw new Error('clau secreta'); });
  assert.equal(res.status, 500);
  assert.deepEqual(await res.json(), { error: 'Error intern.' });
});
