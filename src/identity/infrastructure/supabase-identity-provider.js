import { TooManyAttemptsError } from '../../shared/domain/errors.js';

/* El rol surt d'app_metadata. user_metadata el pot editar el mateix usuari i no serveix per autoritzar. */
const toUser = (raw) => ({ id: raw.id, email: raw.email ?? '', role: raw.app_metadata?.role ?? null });

/** @implements {import('../domain/ports.js').IdentityProvider} */
export class SupabaseIdentityProvider {
  #http;

  /** @param {import('../../shared/infrastructure/supabase-http.js').SupabaseHttp} http */
  constructor(http) {
    this.#http = http;
  }

  signIn(email, password) {
    return this.#token('password', { email, password });
  }

  refresh(refreshToken) {
    return this.#token('refresh_token', { refresh_token: refreshToken });
  }

  async getUser(accessToken) {
    const res = await this.#http.request('/auth/v1/user', { accessToken });
    this.#checkRateLimit(res);
    return res.ok && res.data?.id ? toUser(res.data) : null;
  }

  async signOut(accessToken) {
    await this.#http.request('/auth/v1/logout?scope=local', { method: 'POST', accessToken });
  }

  async #token(grant, body) {
    const res = await this.#http.request(`/auth/v1/token?grant_type=${grant}`, { method: 'POST', body });
    this.#checkRateLimit(res);
    if (!res.ok || !res.data?.access_token || !res.data.user) return null;
    const { access_token: accessToken, refresh_token: refreshToken, expires_in: expiresIn, user } = res.data;
    return { user: toUser(user), tokens: { accessToken, refreshToken, expiresIn } };
  }

  #checkRateLimit({ status }) {
    if (status === 429) throw new TooManyAttemptsError('Massa peticions. Espera uns minuts i torna-ho a provar.');
  }
}
