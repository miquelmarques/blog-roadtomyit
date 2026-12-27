import { Page } from '../domain/page.js';

const bySlug = (slug) => `slug=eq.${encodeURIComponent(slug)}`;

/** @implements {import('../domain/ports.js').PageRepository} */
export class SupabasePageRepository {
  #db;

  /** @param {import('../../shared/infrastructure/data-api.js').DataApi} db */
  constructor(db) {
    this.#db = db;
  }

  async find(slug) {
    const [row] = await this.#db.query(`pages?select=slug,title,content&${bySlug(slug)}`);
    return row ? new Page(row) : null;
  }

  async update({ slug, ...changes }) {
    const rows = await this.#db.query(`pages?select=slug&${bySlug(slug)}`, {
      method: 'PATCH',
      body: changes,
      headers: { Prefer: 'return=representation' },
    });
    return rows.length > 0;
  }
}
