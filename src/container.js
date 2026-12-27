import { ServiceUnavailableError } from './shared/domain/errors.js';
import { SupabaseHttp } from './shared/infrastructure/supabase-http.js';
import { DataApi } from './shared/infrastructure/data-api.js';
import { SupabasePostRepository } from './blog/infrastructure/supabase-post-repository.js';
import { SupabasePageRepository } from './blog/infrastructure/supabase-page-repository.js';
import { ReadBlog } from './blog/application/read-blog.js';
import { ManageBlog } from './blog/application/manage-blog.js';
import { SupabaseIdentityProvider } from './identity/infrastructure/supabase-identity-provider.js';
import { SupabaseLoginThrottle } from './identity/infrastructure/supabase-login-throttle.js';
import { ManageSession } from './identity/application/manage-session.js';

const CHECKS = {
  SUPABASE_URL: (v) => /^https:\/\/[a-z0-9.-]+\/?$|^http:\/\/localhost(:\d+)?\/?$/.test(v),
  // La clau secreta aquí se saltaria l'RLS a totes les lectures.
  SUPABASE_PUBLISHABLE_KEY: (v) => !v.startsWith('sb_secret_'),
  SUPABASE_SECRET_KEY: (v) => !v.startsWith('sb_publishable_'),
};

/* Diu el nom de la variable que falla, mai el valor: així es pot diagnosticar des de fora sense filtrar res. */
function readConfig(env) {
  const config = {};
  const problems = [];
  for (const [name, isValid] of Object.entries(CHECKS)) {
    const value = env[name];
    if (value === undefined || value === null || value === '') problems.push(`${name} (falta)`);
    else if (typeof value !== 'string') problems.push(`${name} (no és un secret de text)`);
    else if (!isValid(value.trim())) problems.push(`${name} (valor incorrecte)`);
    else config[name] = value.trim();
  }
  if (problems.length) {
    const message = `Configuració del servidor incompleta: ${problems.join(', ')}.`;
    console.error(message);
    throw new ServiceUnavailableError(message);
  }
  return config;
}

/* Arrel de composició: l'únic lloc on es connecten ports i adaptadors. */
export function buildContainer(env, { fetch } = {}) {
  const config = readConfig(env);

  const publicHttp = new SupabaseHttp({ url: config.SUPABASE_URL, key: config.SUPABASE_PUBLISHABLE_KEY, fetch });
  // La clau secreta se salta l'RLS. Només la fa servir el límit d'intents, mai el contingut.
  const secretHttp = new SupabaseHttp({ url: config.SUPABASE_URL, key: config.SUPABASE_SECRET_KEY, fetch });

  const repositories = (accessToken) => {
    const db = new DataApi(publicHttp, accessToken);
    return { posts: new SupabasePostRepository(db), pages: new SupabasePageRepository(db) };
  };

  return {
    readBlog: new ReadBlog(repositories()),
    manageBlog: (session) => new ManageBlog({
      actor: session,
      ...repositories(session.accessToken),
      newId: () => crypto.randomUUID(),
    }),
    sessions: new ManageSession({
      identity: new SupabaseIdentityProvider(publicHttp),
      throttle: new SupabaseLoginThrottle({ db: new DataApi(secretHttp), secret: config.SUPABASE_SECRET_KEY }),
    }),
  };
}
