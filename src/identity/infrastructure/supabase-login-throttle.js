/* Una xarxa domèstica IPv6 disposa d'un /64 sencer: es limita la xarxa, no cada adreça. */
export function clientNetwork(ip) {
  if (!ip.includes(':')) return ip;
  const [head, tail = ''] = ip.toLowerCase().split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const zeros = ip.includes('::') ? Array(Math.max(0, 8 - left.length - right.length)).fill('0') : [];
  return [...left, ...zeros, ...right].slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':');
}

/** @implements {import('../domain/ports.js').LoginThrottle} */
export class SupabaseLoginThrottle {
  #db;
  #secret;

  /** @param {{ db: import('../../shared/infrastructure/data-api.js').DataApi, secret: string }} deps */
  constructor({ db, secret }) {
    this.#db = db;
    this.#secret = secret;
  }

  async consume(client) {
    return (await this.#rpc('consume_login_attempt', client)) === true;
  }

  async reset(client) {
    await this.#rpc('reset_login_attempts', client);
  }

  async #rpc(name, client) {
    return this.#db.query(`rpc/${name}`, { method: 'POST', body: { p_client: await this.#hash(client) } });
  }

  /* A la base de dades hi va un HMAC, no l'adreça IP. */
  async #hash(client) {
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw', encoder.encode(this.#secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
    );
    const mac = await crypto.subtle.sign('HMAC', key, encoder.encode(clientNetwork(client)));
    return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
}
