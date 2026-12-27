/**
 * Ports de sortida del context Blog. Els implementa la infraestructura.
 *
 * @typedef {object} PostRepository
 * @property {() => Promise<import('./post.js').Post[]>} listPublished  De la més nova a la més antiga.
 * @property {(id: string) => Promise<import('./post.js').Post | null>} findPublished
 * @property {() => Promise<import('./post.js').Post[]>} listAll        Inclou esborranys.
 * @property {(id: string) => Promise<import('./post.js').Post | null>} find
 * @property {(post: import('./post.js').Post) => Promise<void>} add
 * @property {(post: import('./post.js').Post) => Promise<boolean>} update  false si no existeix.
 * @property {(id: string) => Promise<boolean>} remove                      false si no existeix.
 *
 * @typedef {object} PageRepository
 * @property {(slug: string) => Promise<import('./page.js').Page | null>} find
 * @property {(page: import('./page.js').Page) => Promise<boolean>} update  false si no existeix.
 */
export {};
