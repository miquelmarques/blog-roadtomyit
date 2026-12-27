import { NotFoundError } from '../../shared/domain/errors.js';
import { parsePostId } from '../domain/post.js';
import { parsePageSlug } from '../domain/page.js';

/* Casos d'ús públics: només contingut publicat. */
export class ReadBlog {
  #posts;
  #pages;

  /** @param {{ posts: import('../domain/ports.js').PostRepository, pages: import('../domain/ports.js').PageRepository }} deps */
  constructor({ posts, pages }) {
    this.#posts = posts;
    this.#pages = pages;
  }

  listPosts() {
    return this.#posts.listPublished();
  }

  async getPost(id) {
    const post = await this.#posts.findPublished(parsePostId(id));
    if (!post) throw new NotFoundError('Entrada no trobada.');
    return post;
  }

  async getPage(slug) {
    const page = await this.#pages.find(parsePageSlug(slug));
    if (!page) throw new NotFoundError('Pàgina no trobada.');
    return page;
  }
}
