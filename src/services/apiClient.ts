/**
 * Minimal same-origin API client for the Cloudflare Worker (/api/*).
 * Never stores secrets or talks directly to Google Apps Script.
 */

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export interface ApiJsonResponse<T = unknown> {
  ok: boolean;
  data?: T;
  count?: number;
  exists?: boolean;
  authenticated?: boolean;
  configured?: boolean;
  expiresAt?: number;
  section?: string;
  op?: string;
  error?: {
    code?: string;
    message?: string;
  };
}

export async function apiRequest<T = unknown>(
  path: string,
  options?: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    signal?: AbortSignal;
  },
): Promise<ApiJsonResponse<T>> {
  const method = options?.method || 'GET';
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Requested-With': 'albasma-admin',
  };
  let body: string | undefined;
  if (options?.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(path, {
      method,
      headers,
      body,
      credentials: 'same-origin',
      signal: options?.signal,
    });
  } catch {
    throw new ApiClientError(0, 'BACKEND_UNAVAILABLE', 'تعذّر الاتصال بالخادم المركزي.');
  }

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('application/json')) {
    // e.g. GitHub Pages or local Vite dev server returning index.html for /api/*
    throw new ApiClientError(
      response.status,
      'BACKEND_UNAVAILABLE',
      'واجهة برمجة التطبيقات (/api) غير متاحة في بيئة الاستضافة الحالية.',
    );
  }

  let parsed: ApiJsonResponse<T>;
  try {
    parsed = (await response.json()) as ApiJsonResponse<T>;
  } catch {
    throw new ApiClientError(
      response.status,
      'INVALID_RESPONSE',
      'استجابة الخادم غير صالحة.',
    );
  }

  if (!response.ok || parsed.ok === false) {
    const errCode = parsed.error?.code || 'REQUEST_FAILED';
    const errMessage = parsed.error?.message || 'تعذّر إتمام الطلب.';
    throw new ApiClientError(response.status, errCode, errMessage);
  }

  return parsed;
}
