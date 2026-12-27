import { ForbiddenError, UnauthenticatedError } from '../domain/errors.js';

/* Taules i funcions via Data API, amb la identitat de qui fa la petició: així hi actua l'RLS. */
export class DataApi {
  #http;
  #accessToken;

  constructor(http, accessToken) {
    this.#http = http;
    this.#accessToken = accessToken;
  }

  async query(path, options = {}) {
    const { status, ok, data } = await this.#http.request(`/rest/v1/${path}`, {
      ...options,
      accessToken: this.#accessToken,
    });
    if (ok) return data;
    if (status === 401 && this.#accessToken) throw new UnauthenticatedError('La sessió ha caducat.');
    if (status === 403) throw new ForbiddenError('No tens permís per fer aquesta operació.');
    throw new Error(`Data API ${status} ${data?.code ?? ''} a ${path.split('?')[0]}`);
  }
}
