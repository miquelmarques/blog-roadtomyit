import { DomainError, TooManyAttemptsError, UnauthenticatedError, ValidationError } from '../../shared/domain/errors.js';
import { AdminSession } from '../domain/admin-session.js';

const BAD_CREDENTIALS = 'El correu o la contrasenya no són correctes.';

export class ManageSession {
  #identity;
  #throttle;

  /** @param {{ identity: import('../domain/ports.js').IdentityProvider, throttle: import('../domain/ports.js').LoginThrottle }} deps */
  constructor({ identity, throttle }) {
    this.#identity = identity;
    this.#throttle = throttle;
  }

  async login({ email, password, client }) {
    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password
      || email.length > 254 || password.length > 200) {
      throw new ValidationError('Cal indicar el correu i la contrasenya.');
    }
    // Es compta abans de comprovar la contrasenya: peticions en paral·lel no se salten el límit.
    if (!(await this.#throttle.consume(client))) {
      throw new TooManyAttemptsError('Massa intents. Espera uns minuts i torna-ho a provar.');
    }

    const result = await this.#identity.signIn(email.trim(), password);
    if (!result) throw new UnauthenticatedError(BAD_CREDENTIALS);

    let session;
    try {
      session = new AdminSession({ user: result.user, accessToken: result.tokens.accessToken });
    } catch {
      // Mateix missatge que amb una contrasenya dolenta: no es confirma que el compte existeix.
      await this.#quietSignOut(result.tokens.accessToken);
      throw new UnauthenticatedError(BAD_CREDENTIALS);
    }
    await this.#throttle.reset(client);
    return { session, tokens: result.tokens };
  }

  /* Verifica la sessió contra el proveïdor i, si el token ha caducat, la renova. */
  async resume({ accessToken, refreshToken }) {
    const user = accessToken ? await this.#identity.getUser(accessToken) : null;
    if (user) return { session: new AdminSession({ user, accessToken }), renewed: null };

    const result = refreshToken ? await this.#identity.refresh(refreshToken) : null;
    if (!result) throw new UnauthenticatedError('Cal iniciar sessió.');
    const session = new AdminSession({ user: result.user, accessToken: result.tokens.accessToken });
    return { session, renewed: result.tokens };
  }

  /* Revoca la sessió al servidor, encara que el token d'accés hagi caducat o l'usuari ja no sigui administrador. */
  async logout({ accessToken, refreshToken }) {
    let token = accessToken && (await this.#identity.getUser(accessToken)) ? accessToken : null;
    if (!token && refreshToken) token = (await this.#identity.refresh(refreshToken))?.tokens.accessToken;
    if (token) await this.#identity.signOut(token);
  }

  async #quietSignOut(accessToken) {
    try {
      await this.#identity.signOut(accessToken);
    } catch (error) {
      if (!(error instanceof DomainError)) throw error;
    }
  }
}
