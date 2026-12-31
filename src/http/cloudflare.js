import { clientNetwork } from '../identity/infrastructure/supabase-login-throttle.js';

/* Serveis de Cloudflare que fa servir l'API. Si fallen, el blog continua funcionant sense ells:
 * el límit que protegeix la contrasenya és a la base de dades i falla tancat. */

export function rateLimits(env) {
  const bindings = { api: env.API_LIMIT, auth: env.AUTH_LIMIT };
  return async (name, ip) => {
    try {
      return (await bindings[name].limit({ key: clientNetwork(ip) })).success;
    } catch (error) {
      console.error('Límit de peticions no disponible:', name, error?.message);
      return true;
    }
  };
}

export function edgeCache(cache) {
  const quietly = async (action) => {
    try {
      return await action();
    } catch (error) {
      console.error('Memòria cau no disponible:', error?.message);
      return null;
    }
  };
  return {
    get: (key) => quietly(async () => (await cache.match(key))?.json() ?? null),
    set: (key, data, seconds) => quietly(() => cache.put(key, Response.json(data, {
      headers: { 'Cache-Control': `public, max-age=${seconds}` },
    }))),
    remove: (keys) => quietly(() => Promise.all(keys.map((key) => cache.delete(key)))),
  };
}
