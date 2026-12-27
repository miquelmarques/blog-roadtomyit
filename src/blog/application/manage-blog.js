import { ForbiddenError, NotFoundError } from '../../shared/domain/errors.js';
import { Post, parsePostId } from '../domain/post.js';
import { Page } from '../domain/page.js';

/* Casos d'ús d'administració. Sense un actor administrador no es pot ni construir. */
export class ManageBlog {
  #posts;
  #pages;
  #newId;

  /** @param {{ actor: { isAdmin: boolean }, posts: import('../domain/ports.js').PostRepository, pages: import('../domain/ports.js').PageRepository, newId: () => string }} deps */
  constructor({ actor, posts, pages, newId }) {
    if (actor?.isAdmin !== true) throw new ForbiddenError('Cal ser administrador.');
    this.#posts = posts;
    this.#pages = pages;
    this.#newId = newId;
  }

  listPosts() {
    return this.#posts.listAll();
  }

  async getPost(id) {
    const post = await this.#posts.find(parsePostId(id));
    if (!post) throw new NotFoundError('Entrada no trobada.');
    return post;
  }

  async createPost(data) {
    const post = new Post({ ...data, id: this.#newId() });
    await this.#posts.add(post);
    return post;
  }

  async updatePost(id, data) {
    const post = new Post({ ...data, id });
    if (!(await this.#posts.update(post))) throw new NotFoundError('Entrada no trobada.');
    return post;
  }

  async deletePost(id) {
    if (!(await this.#posts.remove(parsePostId(id)))) throw new NotFoundError('Entrada no trobada.');
  }

  async updatePage(slug, data) {
    const page = new Page({ ...data, slug });
    if (!(await this.#pages.update(page))) throw new NotFoundError('Pàgina no trobada.');
    return page;
  }
}
