/* Errors de domini. La capa HTTP els tradueix a codis d'estat; aquí no se sap res d'HTTP. */

export class DomainError extends Error {
  constructor(message) {
    super(message);
    this.name = new.target.name;
  }
}

export class ValidationError extends DomainError {}
export class NotFoundError extends DomainError {}
export class UnauthenticatedError extends DomainError {}
export class ForbiddenError extends DomainError {}
export class TooManyAttemptsError extends DomainError {}
export class ServiceUnavailableError extends DomainError {}
