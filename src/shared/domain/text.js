import { ValidationError } from './errors.js';

/* Valida un text que ve de fora. Postgres no accepta ni NUL ni surrogates solts. */
export function parseText(value, { field, max, required = false, multiline = false }) {
  if (value === undefined || value === null) value = '';
  if (typeof value !== 'string') throw new ValidationError(`El camp «${field}» ha de ser text.`);
  if (value.includes('\u0000') || !value.isWellFormed()) {
    throw new ValidationError(`El camp «${field}» conté caràcters no vàlids.`);
  }
  const text = multiline ? value.replace(/\r\n?/g, '\n') : value.replace(/\s+/g, ' ').trim();
  if (required && !text.trim()) throw new ValidationError(`El camp «${field}» és obligatori.`);
  // Per punts de codi, com char_length a Postgres.
  if ([...text].length > max) throw new ValidationError(`El camp «${field}» no pot superar els ${max} caràcters.`);
  return text;
}
