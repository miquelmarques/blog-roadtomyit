/* Client de l'API REST. La sessió va en una cookie HttpOnly: aquest codi no veu mai cap token. */

export class ApiError extends Error {
  constructor(status, message, fromApi = false) {
    super(message);
    this.status = status;
    this.fromApi = fromApi; // false: ha respost la xarxa, Access o el WAF
  }
}

async function request(method, path, body) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      // Amb aquesta capçalera, Cloudflare Access respon 401 en lloc de redirigir quan la seva sessió caduca.
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'No s\'ha pogut connectar amb el servidor.');
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (res.status === 401 && !data?.error) {
    // No és un 401 de l'API: l'ha respost Access. Amb estat 0 no es confon amb la sessió del blog.
    throw new ApiError(0, 'La sessió de Cloudflare Access ha caducat. Obre /admin en una altra pestanya per renovar-la i torna-ho a provar.');
  }
  if (!res.ok || data === null) throw new ApiError(res.status, data?.error ?? 'El servidor ha respost amb un error.', Boolean(data?.error));
  return data;
}

export const api = {
  get: (path) => request('GET', path),
  post: (path, body) => request('POST', path, body),
  put: (path, body) => request('PUT', path, body),
  delete: (path) => request('DELETE', path),
};
