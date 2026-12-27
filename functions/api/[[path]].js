import { buildContainer } from '../../src/container.js';
import { handleApi } from '../../src/http/api.js';

/* Punt d'entrada de Cloudflare Pages per a /api/*. */
export const onRequest = ({ request, env }) => handleApi(request, () => buildContainer(env));
