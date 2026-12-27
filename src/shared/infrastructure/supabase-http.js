import { ServiceUnavailableError } from '../domain/errors.js';

const TIMEOUT_MS = 10_000;

/* Client HTTP mínim per a Supabase (Auth i Data API). Una instància per clau. */
export class SupabaseHttp {
  #url;
  #key;
  #fetch;

  constructor({ url, key, fetch = (...args) => globalThis.fetch(...args) }) {
    this.#url = url.replace(/\/+$/, '');
    this.#key = key;
    this.#fetch = fetch;
  }

  /* Retorna { status, ok, data }. Els errors de xarxa i els 5xx es converteixen en ServiceUnavailableError. */
  async request(path, { method = 'GET', body, headers = {}, accessToken } = {}) {
    const finalHeaders = { apikey: this.#key, Accept: 'application/json', ...headers };
    // Les claus noves (sb_...) no són JWT i només van a «apikey»; les antigues també van a Authorization.
    const bearer = accessToken ?? (this.#key.startsWith('eyJ') ? this.#key : null);
    if (bearer) finalHeaders.Authorization = `Bearer ${bearer}`;
    if (body !== undefined) finalHeaders['Content-Type'] = 'application/json';

    let res;
    let text;
    try {
      res = await this.#fetch(this.#url + path, {
        method,
        headers: finalHeaders,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      text = await res.text();
    } catch (cause) {
      console.error('Supabase no respon:', method, path.split('?')[0], cause?.name);
      throw new ServiceUnavailableError('El servei no està disponible. Torna-ho a provar.');
    }

    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      /* resposta no JSON: es tracta només pel codi d'estat */
    }

    if (res.status >= 500) {
      console.error('Error de Supabase:', method, path.split('?')[0], res.status, data?.code ?? '');
      throw new ServiceUnavailableError('El servei no està disponible. Torna-ho a provar.');
    }
    return { status: res.status, ok: res.ok, data };
  }
}
