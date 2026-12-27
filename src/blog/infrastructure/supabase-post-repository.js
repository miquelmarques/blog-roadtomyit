import { Post } from '../domain/post.js';

const COLUMNS = 'select=id,title,date,tags,summary,content,status';
const ORDER = 'order=date.desc,created_at.desc,id.asc';
const byId = (id) => `id=eq.${encodeURIComponent(id)}`;
const toPost = (row) => new Post(row);

/** @implements {import('../domain/ports.js').PostRepository} */
export class SupabasePostRepository {
  #db;

  /** @param {import('../../shared/infrastructure/data-api.js').DataApi} db */
  constructor(db) {
    this.#db = db;
  }

  async listPublished() {
    return (await this.#db.query(`posts?${COLUMNS}&status=eq.published&${ORDER}`)).map(toPost);
  }

  async findPublished(id) {
    const [row] = await this.#db.query(`posts?${COLUMNS}&status=eq.published&${byId(id)}`);
    return row ? toPost(row) : null;
  }

  async listAll() {
    return (await this.#db.query(`posts?${COLUMNS}&${ORDER}`)).map(toPost);
  }

  async find(id) {
    const [row] = await this.#db.query(`posts?${COLUMNS}&${byId(id)}`);
    return row ? toPost(row) : null;
  }

  async add(post) {
    await this.#db.query('posts', { method: 'POST', body: post, headers: { Prefer: 'return=minimal' } });
  }

  async update({ id, ...changes }) {
    const rows = await this.#db.query(`posts?select=id&${byId(id)}`, {
      method: 'PATCH',
      body: changes,
      headers: { Prefer: 'return=representation' },
    });
    return rows.length > 0;
  }

  async remove(id) {
    const rows = await this.#db.query(`posts?select=id&${byId(id)}`, {
      method: 'DELETE',
      headers: { Prefer: 'return=representation' },
    });
    return rows.length > 0;
  }
}
