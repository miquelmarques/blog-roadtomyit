import { ForbiddenError } from '../../shared/domain/errors.js';

const ADMIN_ROLE = 'admin';

/* Sessió d'un administrador verificat. Que existeixi la instància ja vol dir que ho és. */
export class AdminSession {
  constructor({ user, accessToken }) {
    if (user?.role !== ADMIN_ROLE) throw new ForbiddenError('Aquest usuari no és administrador.');
    this.email = user.email;
    this.accessToken = accessToken;
    this.isAdmin = true;
    Object.freeze(this);
  }
}
