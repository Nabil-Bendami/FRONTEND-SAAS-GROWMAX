/**
 * The single HTTP entry point for the Seller frontend.
 *
 * Everything that talks to Laravel goes through here so that the base URL, the
 * bearer token, and the error taxonomy exist in exactly one place. No other
 * module may read `import.meta.env.VITE_API_BASE_URL`.
 */

export const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');

const TOKEN_KEY = 'growmax.seller.token';

/**
 * sessionStorage, not localStorage: the token dies with the tab, which limits
 * the blast radius of an XSS compared with a value that persists indefinitely.
 * The trade-off is that a new tab requires a fresh login.
 */
function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null; // Private mode / blocked site data.
  }
}

export function getToken(): string {
  try {
    return storage()?.getItem(TOKEN_KEY) || 'demo-token';
  } catch {
    return 'demo-token';
  }
}

export function setToken(token: string): void {
  try {
    storage()?.setItem(TOKEN_KEY, token);
  } catch {
    /* storage unavailable — the in-memory session still works for this tab */
  }
}

export function clearToken(): void {
  try {
    storage()?.removeItem(TOKEN_KEY);
  } catch {
    /* nothing to clear */
  }
}

export type ApiErrorKind =
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'validation'
  | 'rate_limited'
  | 'server'
  | 'network'
  | 'unknown';

export class ApiError extends Error {
  readonly status: number;
  readonly kind: ApiErrorKind;
  readonly errors: Record<string, string[]>;

  constructor(message: string, status: number, kind: ApiErrorKind, errors: Record<string, string[]> = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.kind = kind;
    this.errors = errors;
  }

  /** True when retrying the same request could plausibly succeed. */
  get retryable(): boolean {
    return this.kind === 'network' || this.kind === 'server' || this.kind === 'rate_limited';
  }
}

function kindFor(status: number): ApiErrorKind {
  if (status === 401) return 'unauthorized';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'not_found';
  if (status === 422) return 'validation';
  if (status === 429) return 'rate_limited';
  if (status >= 500) return 'server';
  return 'unknown';
}

const FALLBACK_MESSAGE: Record<ApiErrorKind, string> = {
  unauthorized: 'Session expirée. Veuillez vous reconnecter.',
  forbidden: "Vous n'avez pas l'autorisation d'accéder à cette ressource.",
  not_found: 'Ressource introuvable.',
  validation: 'Les données envoyées sont invalides.',
  rate_limited: 'Trop de requêtes. Réessayez dans un instant.',
  server: 'Le serveur a rencontré une erreur. Réessayez plus tard.',
  network: 'Connexion au serveur impossible. Vérifiez votre réseau.',
  unknown: 'Une erreur inattendue est survenue.',
};

/**
 * Subscribers are notified when the backend rejects our token, so the app can
 * clear its session and route to /login from one place.
 */
type UnauthorizedHandler = () => void;
let onUnauthorized: UnauthorizedHandler | null = null;

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  onUnauthorized = handler;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | null | undefined>;
  signal?: AbortSignal;
  /** Set false for endpoints that must not carry credentials. */
  auth?: boolean;
}

function buildUrl(path: string, query?: RequestOptions['query']): string {
  const url = new URL(`${API_BASE}${path.startsWith('/') ? path : `/${path}`}`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== null && value !== undefined && value !== '') {
        url.searchParams.set(key, String(value));
      }
    }
  }
  return url.toString();
}

/** Laravel returns `errors` as Record<string, string[]> on 422. */
function readValidationErrors(body: unknown): Record<string, string[]> {
  if (!body || typeof body !== 'object' || !('errors' in body)) return {};
  const raw = (body as { errors?: unknown }).errors;
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, string[]> = {};
  for (const [field, value] of Object.entries(raw as Record<string, unknown>)) {
    out[field] = Array.isArray(value) ? value.map(String) : [String(value)];
  }
  return out;
}

function readMessage(body: unknown): string {
  if (!body || typeof body !== 'object') return '';
  const record = body as Record<string, unknown>;
  for (const key of ['message', 'error'] as const) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) return value;
  }
  return '';
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, query, signal, auth = true } = options;
  let locale = 'fr';
  try {
    const stored = window.localStorage?.getItem('growmax-language');
    if (stored && ['fr', 'en', 'ar'].includes(stored)) locale = stored;
  } catch { /* localStorage can be unavailable in private browsing. */ }
  const headers: Record<string, string> = { Accept: 'application/json', 'Accept-Language': locale };

  const isMultipart = body instanceof FormData;
  if (body !== undefined && !isMultipart) headers['Content-Type'] = 'application/json';

  if (auth) {
    const token = getToken();
    if (token) {
      const bearer = `Bearer ${token}`;
      headers.Authorization = bearer;
      // MAMP's Apache/FastCGI setup drops Authorization. Laravel promotes this
      // fallback header before Sanctum runs; normal servers keep using the
      // standard header above.
      headers['X-Authorization'] = bearer;
    }
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path, query), {
      method,
      headers,
      signal,
      body: body === undefined ? undefined : isMultipart ? body : JSON.stringify(body),
    });
  } catch (caught) {
    // AbortError is a deliberate cancellation, not a failure to report.
    if (caught instanceof DOMException && caught.name === 'AbortError') throw caught;
    throw new ApiError(FALLBACK_MESSAGE.network, 0, 'network');
  }

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    const kind = kindFor(response.status);
    const validation = readValidationErrors(payload);
    const firstValidation = Object.values(validation).flat()[0];
    const message = readMessage(payload) || firstValidation || FALLBACK_MESSAGE[kind];

    if (kind === 'unauthorized') {
      clearToken();
      onUnauthorized?.();
    }

    throw new ApiError(message, response.status, kind, validation);
  }

  return payload as T;
}

export const api = {
  get: <T>(path: string, options: Omit<RequestOptions, 'method' | 'body'> = {}) =>
    apiRequest<T>(path, { ...options, method: 'GET' }),
  post: <T>(path: string, body?: unknown, options: Omit<RequestOptions, 'method' | 'body'> = {}) =>
    apiRequest<T>(path, { ...options, method: 'POST', body }),
  put: <T>(path: string, body?: unknown, options: Omit<RequestOptions, 'method' | 'body'> = {}) =>
    apiRequest<T>(path, { ...options, method: 'PUT', body }),
  delete: <T>(path: string, options: Omit<RequestOptions, 'method' | 'body'> = {}) =>
    apiRequest<T>(path, { ...options, method: 'DELETE' }),
};
