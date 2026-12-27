import test from 'node:test';
import assert from 'node:assert/strict';
import { buildContainer } from '../src/container.js';
import { ServiceUnavailableError, UnauthenticatedError } from '../src/shared/domain/errors.js';

const env = { SUPABASE_URL: 'https://p.supabase.co/', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x', SUPABASE_SECRET_KEY: 'sb_secret_x' };

function setup(respond) {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url, ...init });
    return respond(url, init);
  };
  return { calls, container: buildContainer(env, { fetch }) };
}
const session = { isAdmin: true, accessToken: 'jwt-admin' };

test('la lectura pública va amb la clau publicable i filtra publicades', async () => {
  const { calls, container } = setup(() => Response.json([]));
  await container.readBlog.listPosts();
  assert.equal(calls[0].headers.apikey, 'sb_publishable_x');
  assert.equal(calls[0].headers.Authorization, undefined);
  assert.match(calls[0].url, /^https:\/\/p\.supabase\.co\/rest\/v1\/posts\?.*status=eq\.published/);
});

test('l\'administració fa servir el JWT de l\'usuari, mai la clau secreta', async () => {
  const { calls, container } = setup(() => Response.json([]));
  await container.manageBlog(session).listPosts();
  assert.equal(calls[0].headers.apikey, 'sb_publishable_x');
  assert.equal(calls[0].headers.Authorization, 'Bearer jwt-admin');
});

test('la clau secreta només arriba al límit d\'intents, que no rep la IP', async () => {
  const { calls, container } = setup((url) => (url.includes('/rpc/')
    ? Response.json(true)
    : Response.json({ error_code: 'invalid_credentials' }, { status: 400 })));
  await assert.rejects(
    container.sessions.login({ email: 'a@x.cat', password: 'x', client: '203.0.113.7' }),
    UnauthenticatedError,
  );
  assert.deepEqual(calls.map((c) => c.headers.apikey), ['sb_secret_x', 'sb_publishable_x']);
  assert.ok(!calls[0].body.includes('203.0.113.7'));
});

test('si Supabase cau, el login falla tancat i la sessió no es dona per bona', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { calls, container } = setup(() => new Response('', { status: 500 }));
  await assert.rejects(container.sessions.login({ email: 'a@x.cat', password: 'x', client: 'c' }), ServiceUnavailableError);
  assert.equal(calls.length, 1); // no s'arriba a provar la contrasenya
  await assert.rejects(container.sessions.resume({ accessToken: 'a', refreshToken: 'r' }), ServiceUnavailableError);
});

test('avisa si falta configuració', () => {
  assert.throws(() => buildContainer({}), /SUPABASE_URL/);
});
