import { NotFoundError } from '../../shared/domain/errors.js';
import { parseText } from '../../shared/domain/text.js';

const SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/;

export function parsePageSlug(value) {
  if (typeof value !== 'string' || !SLUG.test(value)) throw new NotFoundError('Pàgina no trobada.');
  return value;
}

/* Agregat Pàgina: contingut fix del blog, com ara «Sobre mi». */
export class Page {
  constructor({ slug, title, content }) {
    this.slug = parsePageSlug(slug);
    this.title = parseText(title, { field: 'títol', max: 120, required: true });
    this.content = parseText(content, { field: 'contingut', max: 100_000, multiline: true });
    Object.freeze(this);
  }
}
