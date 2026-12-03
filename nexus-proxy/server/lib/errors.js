// Einheitliche Fehlerklasse für API und Proxy.
export class AppError extends Error {
  /**
   * @param {number} status HTTP-Status
   * @param {string} code maschinenlesbarer Code (wird im Client übersetzt)
   * @param {string} [message] Klartext (Fallback, Deutsch)
   * @param {object} [details]
   */
  constructor(status, code, message, details) {
    super(message || code);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (code, message, details) => new AppError(400, code, message, details);
export const unauthorized = (message = 'Bitte melde dich an.') => new AppError(401, 'UNAUTHORIZED', message);
export const forbidden = (message = 'Dafür fehlt dir die Berechtigung.') => new AppError(403, 'FORBIDDEN', message);
export const notFound = (message = 'Nicht gefunden.') => new AppError(404, 'NOT_FOUND', message);
export const conflict = (code, message) => new AppError(409, code, message);
