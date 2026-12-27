import { buildContainer } from './container.js';
import { handleApi } from './http/api.js';

/* Punt d'entrada del Worker. Només rep /api/*: la resta són fitxers de public/ (vegeu wrangler.toml). */
export default {
  fetch: (request, env) => handleApi(request, () => buildContainer(env)),
};
