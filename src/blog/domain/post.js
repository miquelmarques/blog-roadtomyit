import { NotFoundError, ValidationError } from '../../shared/domain/errors.js';
import { parseText } from '../../shared/domain/text.js';

const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const STATUSES = ['draft', 'published'];
const MAX_TAGS = 10;

/* Els identificadors els genera el servidor: un de mal format no pot existir. */
export function parsePostId(value) {
  if (typeof value !== 'string' || !ID.test(value)) throw new NotFoundError('Entrada no trobada.');
  return value;
}

function parseDate(value) {
  const match = typeof value === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const date = match && new Date(`${value}T00:00:00Z`);
  // Date accepta 2026-02-31 i el desplaça; comparar amb l'original ho detecta.
  if (!match || match[1] === '0000' || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new ValidationError('La data no és vàlida.');
  }
  return value;
}

function parseTags(value) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new ValidationError('Les etiquetes han de ser una llista.');
  if (value.length > MAX_TAGS) throw new ValidationError(`Hi pot haver ${MAX_TAGS} etiquetes com a màxim.`);
  const tags = value.map((t) => parseText(t, { field: 'etiqueta', max: 30 }).toLowerCase()).filter(Boolean);
  if (tags.some((t) => t.includes(','))) throw new ValidationError('Les etiquetes no poden contenir comes.');
  return [...new Set(tags)];
}

function parseStatus(value) {
  if (!STATUSES.includes(value)) throw new ValidationError('L\'estat ha de ser «draft» o «published».');
  return value;
}

/* Agregat Entrada. No es pot construir amb dades invàlides i és immutable. */
export class Post {
  constructor({ id, title, date, tags, summary, content, status }) {
    this.id = parsePostId(id);
    this.title = parseText(title, { field: 'títol', max: 120, required: true });
    this.date = parseDate(date);
    this.tags = Object.freeze(parseTags(tags));
    this.summary = parseText(summary, { field: 'resum', max: 240 });
    this.content = parseText(content, { field: 'contingut', max: 100_000, multiline: true });
    this.status = parseStatus(status);
    Object.freeze(this);
  }
}
