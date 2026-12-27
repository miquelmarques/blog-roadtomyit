import { SupabaseHttp } from './shared/infrastructure/supabase-http.js';
import { DataApi } from './shared/infrastructure/data-api.js';
import { SupabasePostRepository } from './blog/infrastructure/supabase-post-repository.js';
import { SupabasePageRepository } from './blog/infrastructure/supabase-page-repository.js';
import { ReadBlog } from './blog/application/read-blog.js';
import { ManageBlog } from './blog/application/manage-blog.js';
import { SupabaseIdentityProvider } from './identity/infrastructure/supabase-identity-provider.js';
import { SupabaseLoginThrottle } from './identity/infrastructure/supabase-login-throttle.js';
import { ManageSession } from './identity/application/manage-session.js';

const REQUIRED = ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SECRET_KEY'];

/* Arrel de composició: l'únic lloc on es connecten ports i adaptadors. */
export function buildContainer(env, { fetch } = {}) {
  const missing = REQUIRED.filter((name) => !env[name]);
  if (missing.length) throw new Error(`Falten variables d'entorn: ${missing.join(', ')}`);

  const publicHttp = new SupabaseHttp({ url: env.SUPABASE_URL, key: env.SUPABASE_PUBLISHABLE_KEY, fetch });
  // La clau secreta se salta l'RLS. Només la fa servir el límit d'intents, mai el contingut.
  const secretHttp = new SupabaseHttp({ url: env.SUPABASE_URL, key: env.SUPABASE_SECRET_KEY, fetch });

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
      throttle: new SupabaseLoginThrottle({ db: new DataApi(secretHttp), secret: env.SUPABASE_SECRET_KEY }),
    }),
  };
}
