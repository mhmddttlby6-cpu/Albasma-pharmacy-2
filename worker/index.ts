import type {
  AppsScriptPostOperation,
  AppsScriptResponseBody,
  Env,
  PublicAppsScriptSection,
} from './types';

const ALLOWED_APPS_SCRIPT_HOSTS = new Set<string>([
  'script.google.com',
  'script.googleusercontent.com',
]);

const MAX_REDIRECTS = 3;
const APPS_SCRIPT_TIMEOUT_MS = 8000;
const MAX_UPSTREAM_RESPONSE_BYTES = 2 * 1024 * 1024; // 2 MB
const MIN_SHARED_KEY_LENGTH = 16;

const SECURITY_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json; charset=utf-8',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

const PUBLIC_GET_ROUTES: Record<string, PublicAppsScriptSection | 'all'> = {
  '/api/catalog': 'all',
  '/api/products': 'products',
  '/api/categories': 'categories',
  '/api/offers': 'offers',
  '/api/settings': 'settings',
};

class WorkerProxyError extends Error {
  readonly status: number;
  readonly code: string;
  readonly safeMessage: string;

  constructor(status: number, code: string, safeMessage: string) {
    super(code);
    this.status = status;
    this.code = code;
    this.safeMessage = safeMessage;
  }
}

function jsonResponse(
  body: unknown,
  status = 200,
  cacheControl = 'no-store',
  extraHeaders?: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...SECURITY_HEADERS,
      'Cache-Control': cacheControl,
      ...(extraHeaders || {}),
    },
  });
}

function errorResponse(status: number, code: string, message: string): Response {
  return jsonResponse(
    {
      ok: false,
      error: {
        code,
        message,
      },
    },
    status,
    'no-store',
  );
}

function parseAndValidateAppsScriptUrl(rawUrl: string | undefined): URL {
  if (!rawUrl || typeof rawUrl !== 'string') {
    throw new WorkerProxyError(503, 'UPSTREAM_NOT_CONFIGURED', 'Backend service is not configured.');
  }

  const trimmed = rawUrl.trim();
  if (!trimmed || /\s/.test(trimmed)) {
    throw new WorkerProxyError(503, 'UPSTREAM_INVALID_CONFIG', 'Backend configuration is invalid.');
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new WorkerProxyError(503, 'UPSTREAM_INVALID_CONFIG', 'Backend configuration is invalid.');
  }

  if (parsed.protocol !== 'https:' || parsed.hostname !== 'script.google.com') {
    throw new WorkerProxyError(503, 'UPSTREAM_INVALID_CONFIG', 'Backend configuration is invalid.');
  }

  if (!parsed.pathname.startsWith('/macros/s/') || !parsed.pathname.endsWith('/exec')) {
    throw new WorkerProxyError(503, 'UPSTREAM_INVALID_CONFIG', 'Backend configuration is invalid.');
  }

  return parsed;
}

function validateRedirectUrl(location: string, currentUrl: URL, method: string): URL {
  let nextUrl: URL;
  try {
    nextUrl = new URL(location, currentUrl);
  } catch {
    throw new WorkerProxyError(502, 'UPSTREAM_REDIRECT_INVALID', 'Invalid upstream redirect.');
  }

  if (nextUrl.protocol !== 'https:' || !ALLOWED_APPS_SCRIPT_HOSTS.has(nextUrl.hostname)) {
    throw new WorkerProxyError(502, 'UPSTREAM_REDIRECT_BLOCKED', 'Blocked unexpected upstream redirect.');
  }

  // Only allow preserving POST body on same-host script.google.com redirects.
  if (method === 'POST' && nextUrl.hostname !== 'script.google.com') {
    throw new WorkerProxyError(502, 'UPSTREAM_REDIRECT_BLOCKED', 'Blocked cross-host POST redirect.');
  }

  return nextUrl;
}

async function readBodyWithSizeLimit(response: Response, maxBytes: number): Promise<string> {
  const declaredLen = response.headers.get('Content-Length');
  if (declaredLen !== null) {
    const parsedLen = Number(declaredLen);
    if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
      throw new WorkerProxyError(502, 'UPSTREAM_RESPONSE_TOO_LARGE', 'Upstream response exceeded size limit.');
    }
  }

  if (!response.body) {
    return '';
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;

    totalBytes += value.byteLength;
    if (totalBytes > maxBytes) {
      await reader.cancel();
      throw new WorkerProxyError(502, 'UPSTREAM_RESPONSE_TOO_LARGE', 'Upstream response exceeded size limit.');
    }
    chunks.push(value);
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new TextDecoder('utf-8').decode(combined);
}

async function fetchAppsScriptJson<T = unknown>(
  initialUrl: URL,
  init: { method: 'GET' } | { method: 'POST'; body: string },
): Promise<AppsScriptResponseBody<T>> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), APPS_SCRIPT_TIMEOUT_MS);

  try {
    let currentUrl = initialUrl;
    let currentMethod: 'GET' | 'POST' = init.method;
    let currentBody: string | undefined = init.method === 'POST' ? init.body : undefined;

    for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount++) {
      const headers: Record<string, string> = {
        Accept: 'application/json',
      };
      if (currentMethod === 'POST') {
        headers['Content-Type'] = 'application/json';
      }

      const response = await fetch(currentUrl.toString(), {
        method: currentMethod,
        headers,
        body: currentMethod === 'POST' ? currentBody : undefined,
        redirect: 'manual',
        signal: controller.signal,
      });

      const status = response.status;
      if (status === 301 || status === 302 || status === 303 || status === 307 || status === 308) {
        if (redirectCount >= MAX_REDIRECTS) {
          throw new WorkerProxyError(502, 'UPSTREAM_TOO_MANY_REDIRECTS', 'Upstream redirected too many times.');
        }

        const location = response.headers.get('Location');
        if (!location) {
          throw new WorkerProxyError(502, 'UPSTREAM_REDIRECT_INVALID', 'Upstream redirect missing target.');
        }

        // Apps Script Web Apps respond to POST with 302/303 pointing to a GET response URL.
        const preservePost = status === 307 || status === 308;
        const nextMethod: 'GET' | 'POST' = preservePost ? currentMethod : 'GET';
        currentUrl = validateRedirectUrl(location, currentUrl, nextMethod);
        currentMethod = nextMethod;
        if (currentMethod === 'GET') {
          currentBody = undefined;
        }
        continue;
      }

      if (status < 200 || status >= 300) {
        throw new WorkerProxyError(502, 'UPSTREAM_HTTP_ERROR', 'Upstream service returned an error.');
      }

      const rawText = await readBodyWithSizeLimit(response, MAX_UPSTREAM_RESPONSE_BYTES);
      let parsed: unknown;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        throw new WorkerProxyError(502, 'UPSTREAM_INVALID_JSON', 'Upstream service returned invalid data.');
      }

      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new WorkerProxyError(502, 'UPSTREAM_INVALID_RESPONSE', 'Upstream service returned invalid data.');
      }

      const body = parsed as Partial<AppsScriptResponseBody<T>>;
      if (typeof body.ok !== 'boolean') {
        throw new WorkerProxyError(502, 'UPSTREAM_INVALID_RESPONSE', 'Upstream service returned invalid data.');
      }

      return body as AppsScriptResponseBody<T>;
    }

    throw new WorkerProxyError(502, 'UPSTREAM_TOO_MANY_REDIRECTS', 'Upstream redirected too many times.');
  } catch (err) {
    if (err instanceof WorkerProxyError) {
      throw err;
    }
    if (err instanceof Error && err.name === 'AbortError') {
      throw new WorkerProxyError(504, 'UPSTREAM_TIMEOUT', 'Upstream service timed out.');
    }
    throw new WorkerProxyError(502, 'UPSTREAM_UNAVAILABLE', 'Upstream service is temporarily unavailable.');
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Calls Apps Script public doGet(e) for allowlisted storefront sections only.
 * Never passes APPS_SCRIPT_SHARED_KEY in query strings or headers.
 */
async function callAppsScriptPublicGet<T = unknown>(
  env: Env,
  section: PublicAppsScriptSection | 'all',
): Promise<AppsScriptResponseBody<T>> {
  const targetUrl = parseAndValidateAppsScriptUrl(env.APPS_SCRIPT_URL);
  if (section !== 'all') {
    targetUrl.searchParams.set('section', section);
  }
  return fetchAppsScriptJson<T>(targetUrl, { method: 'GET' });
}

/**
 * Server-side authenticated helper for future protected admin routes (Phase 3+).
 * Strictly typed to operations already implemented in apps-script/Code.gs.
 * Intentionally NOT exposed to any public route in Phase 2 until admin authentication exists.
 */
export async function callAppsScriptPost<T = unknown>(
  env: Env,
  operation: AppsScriptPostOperation,
): Promise<AppsScriptResponseBody<T>> {
  const targetUrl = parseAndValidateAppsScriptUrl(env.APPS_SCRIPT_URL);
  const sharedKey = typeof env.APPS_SCRIPT_SHARED_KEY === 'string' ? env.APPS_SCRIPT_SHARED_KEY : '';
  if (!sharedKey || sharedKey.length < MIN_SHARED_KEY_LENGTH) {
    throw new WorkerProxyError(503, 'UPSTREAM_AUTH_NOT_CONFIGURED', 'Backend service is not configured.');
  }

  const body = JSON.stringify({
    key: sharedKey,
    section: operation.section,
    op: operation.op,
    payload: operation.payload || {},
  });

  return fetchAppsScriptJson<T>(targetUrl, { method: 'POST', body });
}

function mapAppsScriptErrorStatus(code: string): number {
  switch (code) {
    case 'UNAUTHORIZED':
      return 401;
    case 'FORBIDDEN':
      return 403;
    case 'NOT_FOUND':
    case 'SHEET_NOT_FOUND':
      return 404;
    case 'CONFLICT':
    case 'INSUFFICIENT_STOCK':
      return 409;
    case 'PAYLOAD_TOO_LARGE':
      return 413;
    case 'VALIDATION_ERROR':
    case 'INVALID_JSON':
    case 'INVALID_REQUEST':
    case 'INVALID_SECTION':
    case 'UNSUPPORTED_OP':
      return 400;
    case 'NOT_IMPLEMENTED':
      return 501;
    case 'LOCK_TIMEOUT':
      return 503;
    default:
      return 502;
  }
}

async function handleApiRequest(request: Request, env: Env, url: URL): Promise<Response> {
  const pathname = url.pathname.replace(/\/+$/, '') || '/';

  // 1. Simple Worker health check (does not expose secrets, URLs, or config state)
  if (pathname === '/api/health') {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    }
    return jsonResponse(
      {
        ok: true,
        service: 'albasma-pharmacy-worker',
        status: 'ok',
        timestamp: new Date().toISOString(),
      },
      200,
      'no-store',
    );
  }

  // 2. Public read-only storefront proxy routes backed by apps-script/Code.gs doGet(e)
  if (Object.prototype.hasOwnProperty.call(PUBLIC_GET_ROUTES, pathname)) {
    if (request.method !== 'GET') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    }

    const section = PUBLIC_GET_ROUTES[pathname];
    try {
      const upstream = await callAppsScriptPublicGet(env, section);
      if (!upstream.ok) {
        const errCode = upstream.error?.code || 'UPSTREAM_ERROR';
        return errorResponse(
          mapAppsScriptErrorStatus(errCode),
          errCode,
          'Unable to load storefront data right now.',
        );
      }

      // Only public, non-authenticated storefront responses may be cached briefly.
      return jsonResponse(upstream, 200, 'public, max-age=60, s-maxage=120');
    } catch (err) {
      if (err instanceof WorkerProxyError) {
        console.error('[worker]', err.code);
        return errorResponse(err.status, err.code, err.safeMessage);
      }
      console.error('[worker]', 'INTERNAL_ERROR');
      return errorResponse(500, 'INTERNAL_ERROR', 'Unexpected error occurred.');
    }
  }

  // Never fall back to SPA index.html for unknown /api/* paths
  return errorResponse(404, 'NOT_FOUND', 'API endpoint not found.');
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      return handleApiRequest(request, env, url);
    }

    // Fallback to static SPA assets (run_worker_first only invokes Worker for /api/*)
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
