// API-Client: JSON, CSRF-Token, einheitliche Fehler.
import { state, emit } from './store.js';

export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }

  /** Feldfehler aus Validierungsantworten: { feld: 'code' } */
  get fields() {
    return this.details?.fields || {};
  }
}

async function request(method, path, { body, raw, headers = {}, signal } = {}) {
  const opts = { method, headers: { Accept: 'application/json', ...headers }, credentials: 'same-origin', signal };
  if (method !== 'GET' && state.csrf) opts.headers['X-CSRF-Token'] = state.csrf;
  if (raw !== undefined) opts.body = raw;
  else if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch('/api' + path, opts);
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    emit('offline');
    throw new ApiError(0, 'NETWORK', 'Keine Verbindung zum Server.');
  }
  let data = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch { /* kein JSON */ }
  }
  if (!res.ok) {
    const e = data?.error || {};
    const err = new ApiError(res.status, e.code || 'ERROR', e.message || res.statusText, e.details);
    if (res.status === 401 && state.user && path !== '/auth/login') emit('session-expired');
    if (res.status === 503 && e.code === 'MAINTENANCE') emit('maintenance', e.details?.message || '');
    throw err;
  }
  return data;
}

export const api = {
  get: (path, opts) => request('GET', path, opts),
  post: (path, body, opts) => request('POST', path, { body, ...opts }),
  put: (path, body, opts) => request('PUT', path, { body, ...opts }),
  patch: (path, body, opts) => request('PATCH', path, { body, ...opts }),
  delete: (path, opts) => request('DELETE', path, opts),
  upload: (path, blob, contentType) => request('PUT', path, { raw: blob, headers: { 'Content-Type': contentType } }),
};
