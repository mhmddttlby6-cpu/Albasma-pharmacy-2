import {
  buildClearSessionCookieHeader,
  buildSessionCookieHeader,
  clearFailedLogins,
  constantTimeSecretEquals,
  createSessionToken,
  extractChatToken,
  generateChatAccessToken,
  generateConversationId,
  generateCustomerId,
  getAuthConfigStatus,
  isChatCreateRateLimited,
  isChatMessageRateLimited,
  isChatReadRateLimited,
  isChatRecoverRateLimited,
  isLoginRateLimited,
  isOrderBurstLimited,
  isOrderRateLimited,
  isUploadRateLimited,
  recordChatCreateAttempt,
  recordChatMessageAttempt,
  recordChatReadAttempt,
  recordChatRecoverAttempt,
  recordFailedLogin,
  recordOrderAttempt,
  recordOrderBurstAttempt,
  recordUploadAttempt,
  requireAdminSession,
  sha256Hex,
  verifyCsrfRequest,
} from './auth';
import type {
  AppsScriptPostOperation,
  AppsScriptResponseBody,
  Env,
  PublicAppsScriptSection,
} from './types';
import {
  asRecord,
  parseChatRecoveryCode,
  parseCustomerRecoveryCode,
  requireSafeId,
  requireStrictBoolean,
  ValidationError,
  validateCategoryPayload,
  validateChatAccessToken,
  validateChatLookupPayload,
  validateChatMessagePayload,
  validateChatPagination,
  validateChatStatus,
  validateChatUsername,
  validateCreateChatConversationPayload,
  validateGiftPointDecision,
  validateLinkLegacyConversationPayload,
  validateMediaEntityType,
  validateMediaUploadPayload,
  validateOfferPayload,
  validateOrderStatusUpdate,
  validateBrandPayload,
  validateProductBatchPayload,
  validateProductPayload,
  validateProductRelationPayload,
  validatePublicOrderPayload,
  validateReorderItemsPayload,
  validateSettingEntry,
  validateStockAdjustment,
  validateSubcategoryPayload,
  validateWhatsAppOrderPayload,
} from './validation';

const ALLOWED_APPS_SCRIPT_HOSTS = new Set<string>([
  'script.google.com',
  'script.googleusercontent.com',
]);

const MAX_REDIRECTS = 3;
const APPS_SCRIPT_TIMEOUT_MS = 15000; // Allow Apps Script cold starts (still below order/media 25s limit)
const APPS_SCRIPT_ORDER_TIMEOUT_MS = 25000; // Strictly above Apps Script ORDER_LOCK_TIMEOUT_MS (8000ms)
const APPS_SCRIPT_MEDIA_TIMEOUT_MS = 25000; // Allow Drive cold start + file write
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
  '/api/media': 'media',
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
  timeoutMs = APPS_SCRIPT_TIMEOUT_MS,
): Promise<AppsScriptResponseBody<T>> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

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
  options?: { timeoutMs?: number },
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

  return fetchAppsScriptJson<T>(
    targetUrl,
    { method: 'POST', body },
    options?.timeoutMs ?? APPS_SCRIPT_TIMEOUT_MS,
  );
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

const MAX_ADMIN_REQUEST_BYTES = 102400; // 100 KB
const MAX_MEDIA_UPLOAD_REQUEST_BYTES = 2900000; // ~2.9 MB strictly for base64 image upload

const SAFE_PASSTHROUGH_ERROR_CODES = new Set<string>([
  'VALIDATION_ERROR',
  'CONFLICT',
  'NOT_FOUND',
  'INSUFFICIENT_STOCK',
  'INVALID_REQUEST',
  'INVALID_JSON',
  'LOCK_TIMEOUT',
  'NOT_IMPLEMENTED',
  'PAYLOAD_TOO_LARGE',
  'DRIVE_UNAVAILABLE',
  'DRIVE_UPLOAD_FAILED',
]);

async function parseRequestJsonBody(request: Request, maxBytes = MAX_ADMIN_REQUEST_BYTES): Promise<unknown> {
  const declaredLen = request.headers.get('Content-Length');
  if (declaredLen !== null) {
    const parsedLen = Number(declaredLen);
    if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
      throw new WorkerProxyError(413, 'PAYLOAD_TOO_LARGE', 'Request body exceeds maximum allowed size.');
    }
  }
  const raw = await request.text();
  if (!raw.trim()) {
    throw new ValidationError('body', 'Request body is required.');
  }
  if (new TextEncoder().encode(raw).byteLength > maxBytes) {
    throw new WorkerProxyError(413, 'PAYLOAD_TOO_LARGE', 'Request body exceeds maximum allowed size.');
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw new ValidationError('body', 'Request body must be valid JSON.');
  }
}

function safeDecodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    throw new ValidationError('id', 'Invalid identifier encoding.');
  }
}

function mapAdminUpstreamResponse(upstream: AppsScriptResponseBody): Response {
  if (upstream.ok) {
    return jsonResponse(upstream, 200, 'no-store');
  }
  const errCode = upstream.error?.code || 'UPSTREAM_ERROR';
  const status = mapAppsScriptErrorStatus(errCode);
  let message = 'Unable to complete the requested operation.';
  if (errCode === 'INVALID_SECTION' || errCode === 'UNSUPPORTED_OP') {
    message = 'خدمة المحادثة غير مفعّلة في نسخة Google Apps Script المنشورة حالياً. يرجى تحديث نشر السكربت الخلفي.';
  } else if (errCode === 'UNAUTHORIZED') {
    message = 'تعذّر التحقق من مفتاح الاتصال مع الخادم الخلفي (APPS_SCRIPT_SHARED_KEY).';
  } else if (SAFE_PASSTHROUGH_ERROR_CODES.has(errCode) && upstream.error?.message) {
    message = upstream.error.message;
  }
  return errorResponse(status, errCode, message);
}

const CHAT_ARABIC_ERROR_MESSAGES: Record<string, string> = {
  INVALID_SECTION: 'خدمة المحادثة غير مفعّلة في نسخة الخادم الخلفي المنشورة حالياً. يرجى تحديث نشر Google Apps Script.',
  UNSUPPORTED_OP: 'عملية المحادثة غير مدعومة في نسخة الخادم الخلفي المنشورة حالياً. يرجى تحديث نشر Google Apps Script.',
  UNAUTHORIZED: 'تعذّر التحقق من اتصال خادم المحادثة. يرجى المحاولة لاحقاً أو إبلاغ الصيدلية.',
  FORBIDDEN: 'لا تملك صلاحية الوصول إلى هذه المحادثة.',
  NOT_FOUND: 'لم يتم العثور على هذه المحادثة على الخادم.',
  SHEET_NOT_FOUND: 'سجل المحادثات غير مهيأ بعد على الخادم الخلفي.',
  CONFLICT: 'حدث تعارض في معرف المحادثة أو الرسالة. يرجى المحاولة مجدداً.',
  LOCK_TIMEOUT: 'خادم المحادثات مشغول حالياً بطلبات أخرى. يرجى المحاولة بعد ثوانٍ.',
  PAYLOAD_TOO_LARGE: 'حجم الرسالة أكبر من الحد المسموح به.',
  INVALID_JSON: 'تعذّر قراءة بيانات الطلب المرسل إلى خدمة المحادثة.',
  INVALID_REQUEST: 'بيانات طلب المحادثة غير مكتملة أو غير صالحة.',
  UPSTREAM_AUTH_NOT_CONFIGURED: 'إعدادات اتصال خدمة المحادثة غير مكتملة على الخادم.',
  UPSTREAM_TIMEOUT: 'استغرق الخادم وقتاً أطول من المعتاد للرد. يرجى المحاولة مجدداً.',
  UPSTREAM_UNAVAILABLE: 'خدمة المحادثة غير متاحة مؤقتاً. يرجى المحاولة بعد قليل.',
  UPSTREAM_HTTP_ERROR: 'أعاد الخادم الخلفي خطأً مؤقتاً أثناء معالجة المحادثة.',
  UPSTREAM_INVALID_JSON: 'تلقينا استجابة غير صالحة من الخادم الخلفي للمحادثة.',
  UPSTREAM_INVALID_RESPONSE: 'تلقينا استجابة غير مكتملة من الخادم الخلفي للمحادثة.',
  INTERNAL_ERROR: 'حدث خطأ داخلي مؤقت أثناء حفظ المحادثة. يرجى المحاولة مجدداً.',
};

function mapChatUpstreamResponse(upstream: AppsScriptResponseBody): Response {
  if (upstream.ok) {
    return jsonResponse(upstream, 200, 'no-store');
  }
  const errCode = upstream.error?.code || 'UPSTREAM_ERROR';
  const status = mapAppsScriptErrorStatus(errCode);
  console.error('[worker-chat]', errCode);

  if (errCode === 'VALIDATION_ERROR' && upstream.error?.message) {
    const rawMsg = upstream.error.message;
    // Preserve Arabic messages directly; localize common English Apps Script validation errors
    const hasArabic = /[\u0600-\u06FF]/.test(rawMsg);
    const localized = hasArabic
      ? rawMsg
      : rawMsg.toLowerCase().includes('phone')
      ? 'رقم الهاتف المدخل غير صالح.'
      : rawMsg.toLowerCase().includes('username')
      ? 'اسم المستخدم غير صالح أو يتجاوز الطول المسموح.'
      : rawMsg.toLowerCase().includes('attachment')
      ? 'بيانات المنتج أو العرض المرفق غير صالحة.'
      : rawMsg.toLowerCase().includes('whatsapp')
      ? 'إعدادات زر واتساب غير صالحة.'
      : rawMsg.toLowerCase().includes('message')
      ? 'نص الرسالة غير صالح أو يتجاوز الحد المسموح.'
      : rawMsg.toLowerCase().includes('name')
      ? 'الاسم المدخل غير صالح أو يتجاوز الطول المسموح.'
      : 'يرجى التحقق من صحة البيانات المدخلة والمحاولة مجدداً.';
    return errorResponse(status, errCode, localized);
  }
  if (errCode === 'NOT_FOUND' && upstream.error?.message) {
    const lower = upstream.error.message.toLowerCase();
    if (lower.includes('product')) {
      return errorResponse(status, errCode, 'المنتج المرفق غير موجود أو غير متاح حالياً.');
    }
    if (lower.includes('offer')) {
      return errorResponse(status, errCode, 'العرض المرفق غير موجود أو لم يعد متاحاً.');
    }
  }

  const message =
    CHAT_ARABIC_ERROR_MESSAGES[errCode] ||
    'تعذّر إتمام عملية المحادثة في الوقت الحالي. يرجى المحاولة مجدداً.';
  return errorResponse(status, errCode, message);
}

async function parseOptionalJsonBody(request: Request, maxBytes = MAX_ADMIN_REQUEST_BYTES): Promise<unknown> {
  const declaredLen = request.headers.get('Content-Length');
  if (declaredLen !== null) {
    const parsedLen = Number(declaredLen);
    if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
      throw new WorkerProxyError(413, 'PAYLOAD_TOO_LARGE', 'حجم الطلب أكبر من الحد المسموح به.');
    }
  }
  const raw = await request.text();
  if (!raw.trim()) {
    return {};
  }
  if (new TextEncoder().encode(raw).byteLength > maxBytes) {
    throw new WorkerProxyError(413, 'PAYLOAD_TOO_LARGE', 'حجم الطلب أكبر من الحد المسموح به.');
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw new ValidationError('body', 'تنسيق بيانات الطلب غير صالح.');
  }
}

async function handleAdminApiRequest(
  request: Request,
  env: Env,
  pathname: string,
  url: URL,
): Promise<Response> {
  const method = request.method;
  const isStateChanging = method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE';

  // 1. Session status check (never exposes secret values)
  if (pathname === '/api/admin/session') {
    if (method !== 'GET') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    }
    const config = getAuthConfigStatus(env);
    if (!config.configured) {
      return jsonResponse({
        ok: true,
        authenticated: false,
        configured: false,
      });
    }
    const session = await requireAdminSession(request, env);
    if (!session) {
      return jsonResponse({
        ok: true,
        authenticated: false,
        configured: true,
      });
    }
    return jsonResponse({
      ok: true,
      authenticated: true,
      configured: true,
      expiresAt: session.exp,
    });
  }

  // 2. Login endpoint
  if (pathname === '/api/admin/login') {
    if (method !== 'POST') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    }
    if (!verifyCsrfRequest(request, url)) {
      return errorResponse(403, 'CSRF_REJECTED', 'Cross-origin request rejected.');
    }
    const config = getAuthConfigStatus(env);
    if (!config.configured || !env.ADMIN_SECRET || !env.SESSION_SECRET) {
      console.error('[admin] Missing secrets:', config.missingSecrets.join(', '));
      return errorResponse(
        503,
        'ADMIN_NOT_CONFIGURED',
        'Admin authentication secrets (ADMIN_SECRET, SESSION_SECRET) are not configured on the Worker.',
      );
    }
    if (isLoginRateLimited(request)) {
      return errorResponse(429, 'RATE_LIMITED', 'Too many login attempts. Please wait a few minutes and try again.');
    }

    const body = asRecord(await parseRequestJsonBody(request));
    const passcode = typeof body.passcode === 'string' ? body.passcode : '';
    if (!passcode || passcode.length > 512) {
      recordFailedLogin(request);
      return errorResponse(401, 'INVALID_CREDENTIALS', 'Invalid admin passcode.');
    }

    const valid = await constantTimeSecretEquals(passcode, env.ADMIN_SECRET);
    if (!valid) {
      recordFailedLogin(request);
      return errorResponse(401, 'INVALID_CREDENTIALS', 'Invalid admin passcode.');
    }

    clearFailedLogins(request);
    const { token, exp } = await createSessionToken(env.SESSION_SECRET);
    return jsonResponse(
      { ok: true, authenticated: true, expiresAt: exp },
      200,
      'no-store',
      { 'Set-Cookie': buildSessionCookieHeader(token, url) },
    );
  }

  // 3. Logout endpoint
  if (pathname === '/api/admin/logout') {
    if (method !== 'POST') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    }
    if (!verifyCsrfRequest(request, url)) {
      return errorResponse(403, 'CSRF_REJECTED', 'Cross-origin request rejected.');
    }
    return jsonResponse(
      { ok: true, authenticated: false },
      200,
      'no-store',
      { 'Set-Cookie': buildClearSessionCookieHeader(url) },
    );
  }

  // 4. All remaining /api/admin/* routes require valid admin session + CSRF on writes
  const config = getAuthConfigStatus(env);
  if (!config.configured) {
    return errorResponse(
      503,
      'ADMIN_NOT_CONFIGURED',
      'Admin authentication secrets are not configured on the Worker.',
    );
  }
  const session = await requireAdminSession(request, env);
  if (!session) {
    return errorResponse(401, 'UNAUTHORIZED', 'Admin authentication is required.');
  }
  if (isStateChanging && !verifyCsrfRequest(request, url)) {
    return errorResponse(403, 'CSRF_REJECTED', 'Cross-origin request rejected.');
  }

  // 5. Authenticated backend connectivity check
  if (pathname === '/api/admin/health') {
    if (method !== 'GET') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    }
    const upstream = await callAppsScriptPost(env, { section: 'system', op: 'ping' });
    return mapAdminUpstreamResponse(upstream);
  }

  // 6. Products CRUD (12-column schema, soft-delete via active = false)
  if (pathname === '/api/admin/products') {
    if (method === 'GET') {
      return mapAdminUpstreamResponse(await callAppsScriptPost(env, { section: 'products', op: 'list' }));
    }
    if (method === 'POST') {
      const payload = validateProductPayload(await parseRequestJsonBody(request));
      return mapAdminUpstreamResponse(await callAppsScriptPost(env, { section: 'products', op: 'upsert', payload }));
    }
    return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
  }

  const productActiveMatch = pathname.match(/^\/api\/admin\/products\/([^/]+)\/active$/);
  if (productActiveMatch) {
    if (method !== 'PATCH' && method !== 'POST') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    }
    const id = requireSafeId(safeDecodeSegment(productActiveMatch[1]), 'id');
    const body = asRecord(await parseRequestJsonBody(request));
    const active = requireStrictBoolean(body.active, 'active');
    return mapAdminUpstreamResponse(
      await callAppsScriptPost(env, { section: 'products', op: 'setActive', payload: { id, active } }),
    );
  }

  const productArchiveMatch = pathname.match(/^\/api\/admin\/products\/([^/]+)\/archive$/);
  if (productArchiveMatch) {
    if (method !== 'POST' && method !== 'PATCH') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    }
    const id = requireSafeId(safeDecodeSegment(productArchiveMatch[1]), 'id');
    return mapAdminUpstreamResponse(
      await callAppsScriptPost(env, { section: 'products', op: 'archive', payload: { id } }),
    );
  }

  const productItemMatch = pathname.match(/^\/api\/admin\/products\/([^/]+)$/);
  if (productItemMatch) {
    const id = requireSafeId(safeDecodeSegment(productItemMatch[1]), 'id');
    if (method === 'PUT' || method === 'PATCH') {
      const payload = validateProductPayload(await parseRequestJsonBody(request), id);
      return mapAdminUpstreamResponse(await callAppsScriptPost(env, { section: 'products', op: 'upsert', payload }));
    }
    if (method === 'DELETE') {
      // Soft-delete only (active = false); never permanently delete rows.
      return mapAdminUpstreamResponse(
        await callAppsScriptPost(env, { section: 'products', op: 'archive', payload: { id } }),
      );
    }
    return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
  }

  // 7. Categories CRUD (5-column schema, soft-delete guarded by active product check)
  if (pathname === '/api/admin/categories') {
    if (method === 'GET') {
      return mapAdminUpstreamResponse(await callAppsScriptPost(env, { section: 'categories', op: 'list' }));
    }
    if (method === 'POST') {
      const payload = validateCategoryPayload(await parseRequestJsonBody(request));
      return mapAdminUpstreamResponse(await callAppsScriptPost(env, { section: 'categories', op: 'upsert', payload }));
    }
    return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
  }

  const categoryActiveMatch = pathname.match(/^\/api\/admin\/categories\/([^/]+)\/active$/);
  if (categoryActiveMatch) {
    if (method !== 'PATCH' && method !== 'POST') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    }
    const id = requireSafeId(safeDecodeSegment(categoryActiveMatch[1]), 'id');
    const body = asRecord(await parseRequestJsonBody(request));
    const active = requireStrictBoolean(body.active, 'active');
    return mapAdminUpstreamResponse(
      await callAppsScriptPost(env, { section: 'categories', op: 'setActive', payload: { id, active } }),
    );
  }

  const categoryArchiveMatch = pathname.match(/^\/api\/admin\/categories\/([^/]+)\/archive$/);
  if (categoryArchiveMatch) {
    if (method !== 'POST' && method !== 'PATCH') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    }
    const id = requireSafeId(safeDecodeSegment(categoryArchiveMatch[1]), 'id');
    return mapAdminUpstreamResponse(
      await callAppsScriptPost(env, { section: 'categories', op: 'archive', payload: { id } }),
    );
  }

  const categoryItemMatch = pathname.match(/^\/api\/admin\/categories\/([^/]+)$/);
  if (categoryItemMatch) {
    const id = requireSafeId(safeDecodeSegment(categoryItemMatch[1]), 'id');
    if (method === 'PUT' || method === 'PATCH') {
      const payload = validateCategoryPayload(await parseRequestJsonBody(request), id);
      return mapAdminUpstreamResponse(await callAppsScriptPost(env, { section: 'categories', op: 'upsert', payload }));
    }
    if (method === 'DELETE') {
      // Soft-delete only; Apps Script rejects with CONFLICT if active products reference this category.
      return mapAdminUpstreamResponse(
        await callAppsScriptPost(env, { section: 'categories', op: 'archive', payload: { id } }),
      );
    }
    return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
  }

  // 8. Offers CRUD (creates Offers sheet on first authenticated write, soft-delete only)
  if (pathname === '/api/admin/offers') {
    if (method === 'GET') {
      return mapAdminUpstreamResponse(await callAppsScriptPost(env, { section: 'offers', op: 'list' }));
    }
    if (method === 'POST') {
      const payload = validateOfferPayload(await parseRequestJsonBody(request));
      return mapAdminUpstreamResponse(await callAppsScriptPost(env, { section: 'offers', op: 'upsert', payload }));
    }
    return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
  }

  const offerActiveMatch = pathname.match(/^\/api\/admin\/offers\/([^/]+)\/active$/);
  if (offerActiveMatch) {
    if (method !== 'PATCH' && method !== 'POST') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    }
    const id = requireSafeId(safeDecodeSegment(offerActiveMatch[1]), 'id');
    const body = asRecord(await parseRequestJsonBody(request));
    const active = requireStrictBoolean(body.active, 'active');
    return mapAdminUpstreamResponse(
      await callAppsScriptPost(env, { section: 'offers', op: 'setActive', payload: { id, active } }),
    );
  }

  const offerArchiveMatch = pathname.match(/^\/api\/admin\/offers\/([^/]+)\/archive$/);
  if (offerArchiveMatch) {
    if (method !== 'POST' && method !== 'PATCH') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    }
    const id = requireSafeId(safeDecodeSegment(offerArchiveMatch[1]), 'id');
    return mapAdminUpstreamResponse(
      await callAppsScriptPost(env, { section: 'offers', op: 'archive', payload: { id } }),
    );
  }

  const offerItemMatch = pathname.match(/^\/api\/admin\/offers\/([^/]+)$/);
  if (offerItemMatch) {
    const id = requireSafeId(safeDecodeSegment(offerItemMatch[1]), 'id');
    if (method === 'PUT' || method === 'PATCH') {
      const payload = validateOfferPayload(await parseRequestJsonBody(request), id);
      return mapAdminUpstreamResponse(await callAppsScriptPost(env, { section: 'offers', op: 'upsert', payload }));
    }
    if (method === 'DELETE') {
      return mapAdminUpstreamResponse(
        await callAppsScriptPost(env, { section: 'offers', op: 'archive', payload: { id } }),
      );
    }
    return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
  }

  // 9. Settings (admin-only full read including phone/whatsapp/address; public GET remains restricted)
  if (pathname === '/api/admin/settings') {
    if (method === 'GET') {
      return mapAdminUpstreamResponse(await callAppsScriptPost(env, { section: 'settings', op: 'list' }));
    }
    if (method === 'PUT' || method === 'PATCH') {
      const body = asRecord(await parseRequestJsonBody(request));
      const source =
        body.settings && typeof body.settings === 'object' && !Array.isArray(body.settings)
          ? (body.settings as Record<string, unknown>)
          : body;
      const entries = Object.entries(source).filter(([, v]) => v !== undefined);
      if (entries.length === 0) {
        throw new ValidationError('settings', 'No setting entries provided.');
      }
      if (entries.length > 40) {
        throw new ValidationError('settings', 'Too many setting entries in one request.');
      }
      const validatedEntries = entries.map(([k, v]) => validateSettingEntry(k, v));
      const results: Array<{ key: string; updated: boolean }> = [];
      for (const entry of validatedEntries) {
        const res = await callAppsScriptPost(env, {
          section: 'settings',
          op: 'set',
          payload: entry,
        });
        if (!res.ok) {
          return mapAdminUpstreamResponse(res);
        }
        results.push({ key: entry.key, updated: true });
      }
      return jsonResponse({ ok: true, section: 'settings', count: results.length, data: results }, 200, 'no-store');
    }
    return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
  }

  const settingKeyMatch = pathname.match(/^\/api\/admin\/settings\/([^/]+)$/);
  if (settingKeyMatch) {
    if (method !== 'PUT' && method !== 'PATCH') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    }
    const key = safeDecodeSegment(settingKeyMatch[1]);
    const body = asRecord(await parseRequestJsonBody(request));
    const entry = validateSettingEntry(key, body.value);
    return mapAdminUpstreamResponse(
      await callAppsScriptPost(env, { section: 'settings', op: 'set', payload: entry }),
    );
  }

  // 10. Atomic inventory adjustment
  if (pathname === '/api/admin/inventory/adjust') {
    if (method !== 'POST') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    }
    const payload = validateStockAdjustment(await parseRequestJsonBody(request));
    return mapAdminUpstreamResponse(
      await callAppsScriptPost(env, { section: 'inventory', op: 'adjustStock', payload }),
    );
  }

  // 11. Google Drive media management (session + CSRF required; per-file public view only)
  if (pathname === '/api/admin/media') {
    if (method !== 'GET') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    }
    const entityTypeParam = url.searchParams.get('entityType');
    const entityIdParam = url.searchParams.get('entityId');
    const filterPayload: { entityType?: string; entityId?: string } = {};
    if (entityTypeParam) filterPayload.entityType = validateMediaEntityType(entityTypeParam, 'entityType');
    if (entityIdParam) filterPayload.entityId = requireSafeId(entityIdParam, 'entityId', 120);
    return mapAdminUpstreamResponse(
      await callAppsScriptPost(env, { section: 'media', op: 'list', payload: filterPayload }),
    );
  }

  if (pathname === '/api/admin/media/upload') {
    if (method !== 'POST') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    }
    if (isUploadRateLimited(request)) {
      return errorResponse(429, 'RATE_LIMITED', 'Too many uploads. Please wait a few minutes and try again.');
    }
    const payload = validateMediaUploadPayload(
      await parseRequestJsonBody(request, MAX_MEDIA_UPLOAD_REQUEST_BYTES),
    );
    recordUploadAttempt(request);
    return mapAdminUpstreamResponse(
      await callAppsScriptPost(
        env,
        { section: 'media', op: 'upload', payload },
        { timeoutMs: APPS_SCRIPT_MEDIA_TIMEOUT_MS },
      ),
    );
  }

  const mediaArchiveMatch = pathname.match(/^\/api\/admin\/media\/([^/]+)\/archive$/);
  if (mediaArchiveMatch) {
    if (method !== 'POST' && method !== 'PATCH') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    }
    const id = requireSafeId(safeDecodeSegment(mediaArchiveMatch[1]), 'id');
    return mapAdminUpstreamResponse(
      await callAppsScriptPost(env, { section: 'media', op: 'archive', payload: { id } }),
    );
  }

  const mediaItemMatch = pathname.match(/^\/api\/admin\/media\/([^/]+)$/);
  if (mediaItemMatch) {
    const id = requireSafeId(safeDecodeSegment(mediaItemMatch[1]), 'id');
    if (method === 'DELETE') {
      // Soft-archive only; never permanently delete Drive files automatically.
      return mapAdminUpstreamResponse(
        await callAppsScriptPost(env, { section: 'media', op: 'archive', payload: { id } }),
      );
    }
    return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
  }

  // 12. Persistent Customer–Pharmacist Chat Admin Inbox (session + CSRF required)
  if (pathname === '/api/admin/chat/customers') {
    if (method !== 'GET') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    }
    const search = (url.searchParams.get('search') || '').trim().slice(0, 120);
    const rawLimit = Number(url.searchParams.get('limit') || '100');
    const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(200, Math.floor(rawLimit))) : 100;
    const rawOffset = Number(url.searchParams.get('offset') || '0');
    const offset = Number.isFinite(rawOffset) ? Math.max(0, Math.floor(rawOffset)) : 0;
    return mapAdminUpstreamResponse(
      await callAppsScriptPost(env, {
        section: 'chat',
        op: 'adminListCustomers',
        payload: { search, limit, offset },
      }),
    );
  }

  if (pathname === '/api/admin/chat/conversations') {
    if (method !== 'GET') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    }
    const statusParam = (url.searchParams.get('status') || '').trim().toLowerCase();
    const status = statusParam === 'open' || statusParam === 'pending' || statusParam === 'closed' ? statusParam : '';
    const customerId = (url.searchParams.get('customerId') || '').trim().slice(0, 120);
    const search = (url.searchParams.get('search') || '').trim().slice(0, 120);
    const rawLimit = Number(url.searchParams.get('limit') || '100');
    const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(200, Math.floor(rawLimit))) : 100;
    const rawOffset = Number(url.searchParams.get('offset') || '0');
    const offset = Number.isFinite(rawOffset) ? Math.max(0, Math.floor(rawOffset)) : 0;
    return mapAdminUpstreamResponse(
      await callAppsScriptPost(env, {
        section: 'chat',
        op: 'adminListConversations',
        payload: { status, customerId, search, limit, offset },
      }),
    );
  }

  const adminChatMessagesMatch = pathname.match(/^\/api\/admin\/chat\/conversations\/([^/]+)\/messages$/);
  if (adminChatMessagesMatch) {
    const conversationId = requireSafeId(safeDecodeSegment(adminChatMessagesMatch[1]), 'conversationId', 120);
    if (method === 'GET') {
      const { limit, before } = validateChatPagination(url);
      return mapAdminUpstreamResponse(
        await callAppsScriptPost(env, {
          section: 'chat',
          op: 'adminGetMessages',
          payload: { conversationId, limit, before },
        }),
      );
    }
    if (method === 'POST') {
      const payload = validateChatMessagePayload(await parseRequestJsonBody(request, 16384), {
        allowWhatsAppAction: true,
      });
      const upstream = await callAppsScriptPost<{ deduplicated?: boolean }>(env, {
        section: 'chat',
        op: 'adminSendReply',
        payload: {
          conversationId,
          messageText: payload.messageText,
          clientMessageId: payload.clientMessageId,
          attachment: payload.attachment,
          whatsappAction: payload.whatsappAction,
        },
      });
      if (!upstream.ok) return mapAdminUpstreamResponse(upstream);
      const status = upstream.data?.deduplicated ? 200 : 201;
      return jsonResponse(upstream, status, 'no-store');
    }
    return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
  }

  const adminChatReadMatch = pathname.match(/^\/api\/admin\/chat\/conversations\/([^/]+)\/read$/);
  if (adminChatReadMatch) {
    if (method !== 'POST' && method !== 'PATCH') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    }
    const conversationId = requireSafeId(safeDecodeSegment(adminChatReadMatch[1]), 'conversationId', 120);
    return mapAdminUpstreamResponse(
      await callAppsScriptPost(env, {
        section: 'chat',
        op: 'adminMarkRead',
        payload: { conversationId },
      }),
    );
  }

  const adminChatStatusMatch = pathname.match(/^\/api\/admin\/chat\/conversations\/([^/]+)\/status$/);
  if (adminChatStatusMatch) {
    if (method !== 'PATCH' && method !== 'POST') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    }
    const conversationId = requireSafeId(safeDecodeSegment(adminChatStatusMatch[1]), 'conversationId', 120);
    const body = asRecord(await parseRequestJsonBody(request));
    const status = validateChatStatus(body.status);
    return mapAdminUpstreamResponse(
      await callAppsScriptPost(env, {
        section: 'chat',
        op: 'adminSetStatus',
        payload: { conversationId, status },
      }),
    );
  }

  // 13. Enriched Admin Orders, Status Transitions, Customer Profile & Gift Points
  if (pathname === '/api/admin/orders') {
    if (method !== 'GET') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    }
    return mapAdminUpstreamResponse(
      await callAppsScriptPost(env, {
        section: 'orders',
        op: 'listAdminOrdersEnriched',
        payload: {},
      }),
    );
  }

  const adminOrderStatusMatch = pathname.match(/^\/api\/admin\/orders\/([^/]+)\/status$/);
  if (adminOrderStatusMatch) {
    if (method !== 'PATCH' && method !== 'POST') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    }
    const orderId = requireSafeId(safeDecodeSegment(adminOrderStatusMatch[1]), 'orderId', 120);
    const { status } = validateOrderStatusUpdate(await parseRequestJsonBody(request));
    return mapAdminUpstreamResponse(
      await callAppsScriptPost(env, {
        section: 'orders',
        op: 'updateStatus',
        payload: { orderId, status },
      }),
    );
  }

  const adminCustomerProfileMatch = pathname.match(/^\/api\/admin\/customers\/([^/]+)\/profile$/);
  if (adminCustomerProfileMatch) {
    if (method !== 'GET') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    }
    const customerId = requireSafeId(safeDecodeSegment(adminCustomerProfileMatch[1]), 'customerId', 120);
    return mapAdminUpstreamResponse(
      await callAppsScriptPost(env, {
        section: 'chat',
        op: 'adminGetCustomerProfile',
        payload: { customerId },
      }),
    );
  }

  if (pathname === '/api/admin/gift-points') {
    if (method !== 'GET') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    }
    const customerId = (url.searchParams.get('customerId') || '').trim().slice(0, 120);
    const orderId = (url.searchParams.get('orderId') || '').trim().slice(0, 120);
    return mapAdminUpstreamResponse(
      await callAppsScriptPost(env, {
        section: 'giftpoints',
        op: 'adminList',
        payload: {
          ...(customerId ? { customerId: requireSafeId(customerId, 'customerId', 120) } : {}),
          ...(orderId ? { orderId: requireSafeId(orderId, 'orderId', 120) } : {}),
        },
      }),
    );
  }

  if (pathname === '/api/admin/gift-points/decide') {
    if (method !== 'POST') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    }
    const payload = validateGiftPointDecision(await parseRequestJsonBody(request));
    return mapAdminUpstreamResponse(
      await callAppsScriptPost(env, {
        section: 'giftpoints',
        op: 'adminDecide',
        payload: {
          ...payload,
          decision: payload.approvalStatus,
        },
      }),
    );
  }

  // 14. Hierarchical Subcategories Management (admin-only writes)
  if (pathname === '/api/admin/subcategories') {
    if (method === 'GET') {
      return mapAdminUpstreamResponse(await callAppsScriptPost(env, { section: 'subcategories', op: 'list' }));
    }
    if (method === 'POST') {
      const payload = validateSubcategoryPayload(await parseRequestJsonBody(request));
      return mapAdminUpstreamResponse(await callAppsScriptPost(env, { section: 'subcategories', op: 'create', payload }));
    }
    return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
  }
  if (pathname === '/api/admin/subcategories/reorder') {
    if (method !== 'POST') return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    const payload = validateReorderItemsPayload(await parseRequestJsonBody(request));
    return mapAdminUpstreamResponse(await callAppsScriptPost(env, { section: 'subcategories', op: 'reorder', payload }));
  }
  const subcatArchiveMatch = pathname.match(/^\/api\/admin\/subcategories\/([^/]+)\/archive$/);
  if (subcatArchiveMatch) {
    if (method !== 'POST') return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    const id = requireSafeId(safeDecodeSegment(subcatArchiveMatch[1]), 'id', 120);
    return mapAdminUpstreamResponse(await callAppsScriptPost(env, { section: 'subcategories', op: 'archive', payload: { id } }));
  }
  const subcatIdMatch = pathname.match(/^\/api\/admin\/subcategories\/([^/]+)$/);
  if (subcatIdMatch) {
    if (method !== 'PUT' && method !== 'PATCH') return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    const id = requireSafeId(safeDecodeSegment(subcatIdMatch[1]), 'id', 120);
    const payload = validateSubcategoryPayload(await parseRequestJsonBody(request), id);
    return mapAdminUpstreamResponse(await callAppsScriptPost(env, { section: 'subcategories', op: 'update', payload }));
  }

  // 15. Brands Management (admin-only writes)
  if (pathname === '/api/admin/brands') {
    if (method === 'GET') {
      return mapAdminUpstreamResponse(await callAppsScriptPost(env, { section: 'brands', op: 'list' }));
    }
    if (method === 'POST') {
      const payload = validateBrandPayload(await parseRequestJsonBody(request));
      return mapAdminUpstreamResponse(await callAppsScriptPost(env, { section: 'brands', op: 'create', payload }));
    }
    return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
  }
  if (pathname === '/api/admin/brands/reorder') {
    if (method !== 'POST') return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    const payload = validateReorderItemsPayload(await parseRequestJsonBody(request));
    return mapAdminUpstreamResponse(await callAppsScriptPost(env, { section: 'brands', op: 'reorder', payload }));
  }
  const brandArchiveMatch = pathname.match(/^\/api\/admin\/brands\/([^/]+)\/archive$/);
  if (brandArchiveMatch) {
    if (method !== 'POST') return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    const id = requireSafeId(safeDecodeSegment(brandArchiveMatch[1]), 'id', 120);
    return mapAdminUpstreamResponse(await callAppsScriptPost(env, { section: 'brands', op: 'archive', payload: { id } }));
  }
  const brandIdMatch = pathname.match(/^\/api\/admin\/brands\/([^/]+)$/);
  if (brandIdMatch) {
    if (method !== 'PUT' && method !== 'PATCH') return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    const id = requireSafeId(safeDecodeSegment(brandIdMatch[1]), 'id', 120);
    const payload = validateBrandPayload(await parseRequestJsonBody(request), id);
    return mapAdminUpstreamResponse(await callAppsScriptPost(env, { section: 'brands', op: 'update', payload }));
  }

  // 16. Product Relations (similar / alternative / complementary)
  if (pathname === '/api/admin/product-relations') {
    if (method === 'GET') {
      const productId = (url.searchParams.get('productId') || '').trim().slice(0, 120);
      return mapAdminUpstreamResponse(
        await callAppsScriptPost(env, {
          section: 'productrelations',
          op: 'list',
          payload: productId ? { productId } : {},
        }),
      );
    }
    if (method === 'POST') {
      const payload = validateProductRelationPayload(await parseRequestJsonBody(request));
      return mapAdminUpstreamResponse(await callAppsScriptPost(env, { section: 'productrelations', op: 'create', payload }));
    }
    return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
  }
  if (pathname === '/api/admin/product-relations/reorder') {
    if (method !== 'POST') return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    const payload = validateReorderItemsPayload(await parseRequestJsonBody(request));
    return mapAdminUpstreamResponse(await callAppsScriptPost(env, { section: 'productrelations', op: 'reorder', payload }));
  }
  const relIdMatch = pathname.match(/^\/api\/admin\/product-relations\/([^/]+)$/);
  if (relIdMatch) {
    const id = requireSafeId(safeDecodeSegment(relIdMatch[1]), 'id', 120);
    if (method === 'PUT' || method === 'PATCH') {
      const payload = validateProductRelationPayload(await parseRequestJsonBody(request), id);
      return mapAdminUpstreamResponse(await callAppsScriptPost(env, { section: 'productrelations', op: 'update', payload }));
    }
    if (method === 'DELETE') {
      return mapAdminUpstreamResponse(await callAppsScriptPost(env, { section: 'productrelations', op: 'delete', payload: { id } }));
    }
    return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
  }

  // 17. Product Batches & Expiry (STRICTLY Admin-only)
  if (pathname === '/api/admin/product-batches') {
    if (method === 'GET') {
      const productId = (url.searchParams.get('productId') || '').trim().slice(0, 120);
      return mapAdminUpstreamResponse(
        await callAppsScriptPost(env, {
          section: 'productbatches',
          op: 'list',
          payload: productId ? { productId } : {},
        }),
      );
    }
    if (method === 'POST') {
      const payload = validateProductBatchPayload(await parseRequestJsonBody(request));
      return mapAdminUpstreamResponse(await callAppsScriptPost(env, { section: 'productbatches', op: 'create', payload }));
    }
    return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
  }
  if (pathname === '/api/admin/product-batches/sync-stock') {
    if (method !== 'POST') return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    const body = asRecord(await parseRequestJsonBody(request));
    const productId = requireSafeId(body.productId, 'productId', 120);
    return mapAdminUpstreamResponse(await callAppsScriptPost(env, { section: 'productbatches', op: 'syncProductStock', payload: { productId } }));
  }
  const batchIdMatch = pathname.match(/^\/api\/admin\/product-batches\/([^/]+)$/);
  if (batchIdMatch) {
    if (method !== 'PUT' && method !== 'PATCH') return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    const id = requireSafeId(safeDecodeSegment(batchIdMatch[1]), 'id', 120);
    const payload = validateProductBatchPayload(await parseRequestJsonBody(request), id);
    return mapAdminUpstreamResponse(await callAppsScriptPost(env, { section: 'productbatches', op: 'update', payload }));
  }

  return errorResponse(404, 'NOT_FOUND', 'Admin API endpoint not found.');
}

async function handleCustomerChatRequest(
  request: Request,
  env: Env,
  pathname: string,
  url: URL,
): Promise<Response> {
  const method = request.method;
  const isWrite = method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE';
  if (isWrite) {
    const origin = request.headers.get('Origin');
    if (origin && origin !== url.origin) {
      return errorResponse(403, 'CSRF_REJECTED', 'تم رفض الطلب لأسباب أمنية (مصدر غير مطابق).');
    }
  }

  // POST /api/chat/accounts — auto-create permanent customer account (no name/phone required)
  if (pathname === '/api/chat/accounts') {
    if (method !== 'POST') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'الطريقة غير مسموح بها لهذا المسار.');
    }
    if (isChatCreateRateLimited(request)) {
      return errorResponse(429, 'RATE_LIMITED', 'تم إنشاء عدد كبير من الحسابات مؤخراً. يرجى الانتظار بضع دقائق ثم المحاولة مجدداً.');
    }
    const rawBody = asRecord(await parseOptionalJsonBody(request, 4096));
    const username = validateChatUsername(rawBody.username);
    const customerId = generateCustomerId();
    const accessToken = generateChatAccessToken();
    const credentialHash = await sha256Hex(accessToken);

    const upstream = await callAppsScriptPost<{
      customer: Record<string, unknown>;
      conversations: Array<Record<string, unknown>>;
    }>(env, {
      section: 'chat',
      op: 'createCustomerAccount',
      payload: { customerId, credentialHash, username },
    });
    if (!upstream.ok) {
      return mapChatUpstreamResponse(upstream);
    }
    recordChatCreateAttempt(request);
    return jsonResponse(
      {
        ok: true,
        section: 'chat',
        data: {
          customer: upstream.data?.customer,
          conversations: upstream.data?.conversations ?? [],
          accessToken,
          recoveryCode: `${customerId}.${accessToken}`,
        },
      },
      201,
      'no-store',
    );
  }

  // GET / PATCH /api/chat/account — retrieve profile + conversations or update optional username
  if (pathname === '/api/chat/account') {
    const rawToken = extractChatToken(request);
    if (!rawToken) {
      return errorResponse(401, 'UNAUTHORIZED', 'رمز الوصول الخاص بالحساب مطلوب.');
    }
    const accessToken = validateChatAccessToken(rawToken, 'X-Chat-Token');
    const credentialHash = await sha256Hex(accessToken);

    if (method === 'GET') {
      if (isChatReadRateLimited(request)) {
        return errorResponse(429, 'RATE_LIMITED', 'عدد الطلبات مرتفع مؤقتاً. يرجى الانتظار قليلاً.');
      }
      recordChatReadAttempt(request);
      return mapChatUpstreamResponse(
        await callAppsScriptPost(env, {
          section: 'chat',
          op: 'getCustomerAccount',
          payload: { credentialHash },
        }),
      );
    }
    if (method === 'PATCH' || method === 'POST') {
      if (isChatMessageRateLimited(request)) {
        return errorResponse(429, 'RATE_LIMITED', 'تم إرسال عدد كبير من الطلبات. يرجى الانتظار لحظة.');
      }
      const rawBody = asRecord(await parseRequestJsonBody(request, 4096));
      const username = validateChatUsername(rawBody.username);
      recordChatMessageAttempt(request);
      return mapChatUpstreamResponse(
        await callAppsScriptPost(env, {
          section: 'chat',
          op: 'updateCustomerUsername',
          payload: { credentialHash, username },
        }),
      );
    }
    return errorResponse(405, 'METHOD_NOT_ALLOWED', 'الطريقة غير مسموح بها لهذا المسار.');
  }

  // POST /api/chat/accounts/recover — cross-device account recovery via ${customerId}.${accessToken}
  if (pathname === '/api/chat/accounts/recover') {
    if (method !== 'POST') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'الطريقة غير مسموح بها لهذا المسار.');
    }
    if (isChatRecoverRateLimited(request)) {
      return errorResponse(429, 'RATE_LIMITED', 'محاولات استعادة كثيرة. يرجى الانتظار بضع دقائق ثم المحاولة مجدداً.');
    }
    recordChatRecoverAttempt(request);
    const { customerId, accessToken } = parseCustomerRecoveryCode(await parseRequestJsonBody(request, 4096));
    const credentialHash = await sha256Hex(accessToken);
    const upstream = await callAppsScriptPost<{
      customer: Record<string, unknown>;
      conversations: Array<Record<string, unknown>>;
    }>(env, {
      section: 'chat',
      op: 'verifyCustomerAccount',
      payload: { customerId, credentialHash },
    });
    if (!upstream.ok) {
      const code = upstream.error?.code;
      if (code === 'NOT_FOUND' || code === 'FORBIDDEN' || code === 'UNAUTHORIZED') {
        return errorResponse(403, 'INVALID_RECOVERY_CODE', 'رمز استعادة الحساب غير صحيح أو غير مطابق لأي حساب.');
      }
      return mapChatUpstreamResponse(upstream);
    }
    return jsonResponse(
      {
        ok: true,
        section: 'chat',
        data: {
          customer: upstream.data?.customer,
          conversations: upstream.data?.conversations ?? [],
          accessToken,
          recoveryCode: `${customerId}.${accessToken}`,
        },
      },
      200,
      'no-store',
    );
  }

  // POST /api/chat/account/link-conversation — adopt a legacy anonymous conversation into this account
  if (pathname === '/api/chat/account/link-conversation') {
    if (method !== 'POST') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'الطريقة غير مسموح بها لهذا المسار.');
    }
    if (isChatRecoverRateLimited(request)) {
      return errorResponse(429, 'RATE_LIMITED', 'محاولات كثيرة. يرجى الانتظار بضع دقائق ثم المحاولة مجدداً.');
    }
    const rawAccountToken = extractChatToken(request);
    if (!rawAccountToken) {
      return errorResponse(401, 'UNAUTHORIZED', 'رمز الوصول الخاص بالحساب مطلوب.');
    }
    const accountToken = validateChatAccessToken(rawAccountToken, 'X-Chat-Token');
    const credentialHash = await sha256Hex(accountToken);
    const { conversationId, legacyAccessToken } = validateLinkLegacyConversationPayload(
      await parseRequestJsonBody(request, 4096),
    );
    const legacyAccessTokenHash = await sha256Hex(legacyAccessToken);
    recordChatRecoverAttempt(request);
    return mapChatUpstreamResponse(
      await callAppsScriptPost(env, {
        section: 'chat',
        op: 'linkLegacyConversation',
        payload: { credentialHash, conversationId, legacyAccessTokenHash },
      }),
    );
  }

  // POST /api/chat/conversations — create a new conversation (linked to account if X-Chat-Token supplied, else anonymous legacy)
  if (pathname === '/api/chat/conversations') {
    if (method !== 'POST') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'الطريقة غير مسموح بها لهذا المسار.');
    }
    if (isChatCreateRateLimited(request)) {
      return errorResponse(429, 'RATE_LIMITED', 'تم فتح عدد كبير من المحادثات مؤخراً. يرجى الانتظار بضع دقائق ثم المحاولة مجدداً.');
    }
    const body = validateCreateChatConversationPayload(await parseOptionalJsonBody(request, 16384));
    const conversationId = generateConversationId();
    const rawAccountToken = extractChatToken(request);

    let accessToken = '';
    let accessTokenHash = '';
    let customerIdForLink: string | undefined;
    let recoveryCode = '';

    if (rawAccountToken) {
      accessToken = validateChatAccessToken(rawAccountToken, 'X-Chat-Token');
      accessTokenHash = await sha256Hex(accessToken);
      const accountCheck = await callAppsScriptPost<{
        customer?: { customerId?: string; username?: string };
      }>(env, {
        section: 'chat',
        op: 'getCustomerAccount',
        payload: { credentialHash: accessTokenHash },
      });
      if (!accountCheck.ok) {
        return mapChatUpstreamResponse(accountCheck);
      }
      customerIdForLink = accountCheck.data?.customer?.customerId;
      if (!customerIdForLink) {
        return errorResponse(403, 'FORBIDDEN', 'حساب العميل غير صالح.');
      }
      recoveryCode = `${customerIdForLink}.${accessToken}`;
    } else {
      accessToken = generateChatAccessToken();
      accessTokenHash = await sha256Hex(accessToken);
      recoveryCode = `${conversationId}.${accessToken}`;
    }

    const upstream = await callAppsScriptPost<{
      conversation: Record<string, unknown>;
      initialMessage: Record<string, unknown> | null;
    }>(env, {
      section: 'chat',
      op: 'createConversation',
      payload: {
        conversationId,
        customerId: customerIdForLink,
        customerName:
          customerIdForLink && body.customerName === 'زائر الصيدلية' ? '' : body.customerName,
        customerPhone: body.customerPhone,
        accessTokenHash,
        initialMessage: body.initialMessage,
        initialAttachment: body.initialAttachment,
        clientMessageId: body.clientMessageId,
      },
    });
    if (!upstream.ok) {
      return mapChatUpstreamResponse(upstream);
    }
    recordChatCreateAttempt(request);
    return jsonResponse(
      {
        ok: true,
        section: 'chat',
        data: {
          conversation: upstream.data?.conversation,
          initialMessage: upstream.data?.initialMessage ?? null,
          accessToken,
          recoveryCode,
        },
      },
      201,
      'no-store',
    );
  }

  // POST /api/chat/conversations/lookup — retrieve customer conversations matching supplied token(s)
  if (pathname === '/api/chat/conversations/lookup') {
    if (method !== 'POST') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'الطريقة غير مسموح بها لهذا المسار.');
    }
    if (isChatReadRateLimited(request)) {
      return errorResponse(429, 'RATE_LIMITED', 'عدد الطلبات مرتفع مؤقتاً. يرجى الانتظار قليلاً.');
    }
    recordChatReadAttempt(request);
    const items = validateChatLookupPayload(await parseRequestJsonBody(request, 32768));
    if (items.length === 0) {
      return jsonResponse({ ok: true, section: 'chat', count: 0, data: [] }, 200, 'no-store');
    }
    const hashedItems = await Promise.all(
      items.map(async (entry) => ({
        conversationId: entry.conversationId,
        accessTokenHash: await sha256Hex(entry.accessToken),
      })),
    );
    return mapChatUpstreamResponse(
      await callAppsScriptPost(env, {
        section: 'chat',
        op: 'listCustomerConversations',
        payload: { items: hashedItems },
      }),
    );
  }

  // POST /api/chat/conversations/recover — cross-device conversation recovery via secret recovery code
  if (pathname === '/api/chat/conversations/recover') {
    if (method !== 'POST') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'الطريقة غير مسموح بها لهذا المسار.');
    }
    if (isChatRecoverRateLimited(request)) {
      return errorResponse(429, 'RATE_LIMITED', 'محاولات استعادة كثيرة. يرجى الانتظار بضع دقائق ثم المحاولة مجدداً.');
    }
    recordChatRecoverAttempt(request);
    const { conversationId, accessToken } = parseChatRecoveryCode(await parseRequestJsonBody(request, 4096));
    const accessTokenHash = await sha256Hex(accessToken);
    const upstream = await callAppsScriptPost<{ conversation: Record<string, unknown> }>(env, {
      section: 'chat',
      op: 'verifyCustomerConversation',
      payload: { conversationId, accessTokenHash },
    });
    if (!upstream.ok) {
      const code = upstream.error?.code;
      if (code === 'NOT_FOUND' || code === 'FORBIDDEN' || code === 'UNAUTHORIZED') {
        // Uniform error prevents probing which conversation IDs exist.
        return errorResponse(403, 'INVALID_RECOVERY_CODE', 'رمز الاستعادة غير صحيح أو غير مطابق لأي محادثة.');
      }
      return mapChatUpstreamResponse(upstream);
    }
    return jsonResponse(
      {
        ok: true,
        section: 'chat',
        data: {
          conversation: upstream.data?.conversation,
          accessToken,
          recoveryCode: `${conversationId}.${accessToken}`,
        },
      },
      200,
      'no-store',
    );
  }

  // GET / POST /api/chat/conversations/:id/messages
  const messagesMatch = pathname.match(/^\/api\/chat\/conversations\/([^/]+)\/messages$/);
  if (messagesMatch) {
    const conversationId = requireSafeId(safeDecodeSegment(messagesMatch[1]), 'conversationId', 120);
    const rawToken = extractChatToken(request);
    if (!rawToken) {
      return errorResponse(401, 'UNAUTHORIZED', 'رمز الوصول الخاص بالمحادثة مطلوب.');
    }
    const accessToken = validateChatAccessToken(rawToken, 'X-Chat-Token');
    const accessTokenHash = await sha256Hex(accessToken);

    if (method === 'GET') {
      if (isChatReadRateLimited(request)) {
        return errorResponse(429, 'RATE_LIMITED', 'عدد الطلبات مرتفع مؤقتاً. يرجى الانتظار قليلاً.');
      }
      recordChatReadAttempt(request);
      const { limit, before } = validateChatPagination(url);
      return mapChatUpstreamResponse(
        await callAppsScriptPost(env, {
          section: 'chat',
          op: 'getCustomerMessages',
          payload: { conversationId, accessTokenHash, limit, before },
        }),
      );
    }
    if (method === 'POST') {
      if (isChatMessageRateLimited(request)) {
        return errorResponse(429, 'RATE_LIMITED', 'تم إرسال عدد كبير من الرسائل خلال وقت قصير. يرجى الانتظار لحظة.');
      }
      const rawMsgBody = asRecord(await parseRequestJsonBody(request, 16384));
      if (rawMsgBody.whatsappAction !== undefined && rawMsgBody.whatsappAction !== null) {
        return errorResponse(403, 'FORBIDDEN', 'لا يمكن للعميل إرسال أزرار واتساب؛ هذه الميزة مخصصة للصيدلي فقط.');
      }
      const payload = validateChatMessagePayload(rawMsgBody, { allowWhatsAppAction: false });
      const upstream = await callAppsScriptPost<{ deduplicated?: boolean }>(env, {
        section: 'chat',
        op: 'sendCustomerMessage',
        payload: {
          conversationId,
          accessTokenHash,
          messageText: payload.messageText,
          clientMessageId: payload.clientMessageId,
          attachment: payload.attachment,
        },
      });
      if (!upstream.ok) {
        return mapChatUpstreamResponse(upstream);
      }
      if (!upstream.data?.deduplicated) {
        recordChatMessageAttempt(request);
      }
      const status = upstream.data?.deduplicated ? 200 : 201;
      return jsonResponse(upstream, status, 'no-store');
    }
    return errorResponse(405, 'METHOD_NOT_ALLOWED', 'الطريقة غير مسموح بها لهذا المسار.');
  }

  // POST /api/chat/conversations/:id/read
  const readMatch = pathname.match(/^\/api\/chat\/conversations\/([^/]+)\/read$/);
  if (readMatch) {
    if (method !== 'POST' && method !== 'PATCH') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'الطريقة غير مسموح بها لهذا المسار.');
    }
    if (isChatReadRateLimited(request)) {
      return errorResponse(429, 'RATE_LIMITED', 'عدد الطلبات مرتفع مؤقتاً. يرجى الانتظار قليلاً.');
    }
    const conversationId = requireSafeId(safeDecodeSegment(readMatch[1]), 'conversationId', 120);
    const rawToken = extractChatToken(request);
    if (!rawToken) {
      return errorResponse(401, 'UNAUTHORIZED', 'رمز الوصول الخاص بالمحادثة مطلوب.');
    }
    const accessToken = validateChatAccessToken(rawToken, 'X-Chat-Token');
    const accessTokenHash = await sha256Hex(accessToken);
    recordChatReadAttempt(request);
    return mapChatUpstreamResponse(
      await callAppsScriptPost(env, {
        section: 'chat',
        op: 'markCustomerRead',
        payload: { conversationId, accessTokenHash },
      }),
    );
  }

  return errorResponse(404, 'NOT_FOUND', 'مسار المحادثة المطلوب غير موجود.');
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

  // 2. Protected admin API routes
  if (pathname === '/api/admin' || pathname.startsWith('/api/admin/')) {
    try {
      return await handleAdminApiRequest(request, env, pathname, url);
    } catch (err) {
      if (err instanceof ValidationError) {
        return errorResponse(400, 'VALIDATION_ERROR', err.message);
      }
      if (err instanceof WorkerProxyError) {
        console.error('[worker-admin]', err.code);
        return errorResponse(err.status, err.code, err.safeMessage);
      }
      console.error('[worker-admin]', 'INTERNAL_ERROR');
      return errorResponse(500, 'INTERNAL_ERROR', 'Unexpected error occurred.');
    }
  }

  // 2b. Persistent Customer–Pharmacist Chat API routes (token-authenticated)
  if (pathname === '/api/chat' || pathname.startsWith('/api/chat/')) {
    try {
      return await handleCustomerChatRequest(request, env, pathname, url);
    } catch (err) {
      if (err instanceof ValidationError) {
        return errorResponse(400, 'VALIDATION_ERROR', err.message);
      }
      if (err instanceof WorkerProxyError) {
        console.error('[worker-chat]', err.code);
        const arMessage =
          CHAT_ARABIC_ERROR_MESSAGES[err.code] ||
          'تعذّر الاتصال بخدمة المحادثة حالياً. يرجى المحاولة مجدداً.';
        return errorResponse(err.status, err.code, arMessage);
      }
      console.error('[worker-chat]', 'INTERNAL_ERROR');
      return errorResponse(500, 'INTERNAL_ERROR', 'حدث خطأ مؤقت أثناء معالجة المحادثة. يرجى المحاولة مجدداً.');
    }
  }

  // 3. Public order creation endpoint (validated, rate-limited, server-side pricing in Apps Script)
  if (pathname === '/api/orders') {
    if (request.method !== 'POST') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    }
    const origin = request.headers.get('Origin');
    if (origin && origin !== url.origin) {
      return errorResponse(403, 'CSRF_REJECTED', 'Cross-origin request rejected.');
    }
    if (isOrderBurstLimited(request) || isOrderRateLimited(request)) {
      return errorResponse(429, 'RATE_LIMITED', 'Too many order submissions. Please wait a few minutes and try again.');
    }
    recordOrderBurstAttempt(request);
    try {
      const payload = validatePublicOrderPayload(await parseRequestJsonBody(request, 32768));
      const upstream = await callAppsScriptPost<{
        id?: string;
        status?: string;
        subtotal?: number;
        discountTotal?: number;
        deliveryFee?: number;
        total?: number;
        appliedPromotions?: Array<{
          id: string;
          nameAr: string;
          savings: number;
          type: string;
        }>;
        itemCount?: number;
        items?: Array<{
          id: string;
          orderId: string;
          productId: string;
          productName: string;
          quantity: number;
          price: number;
          subtotal: number;
        }>;
        createdAt?: string;
        deduplicated?: boolean;
      }>(env, {
        section: 'orders',
        op: 'create',
        payload: payload as unknown as Record<string, unknown>,
      }, { timeoutMs: APPS_SCRIPT_ORDER_TIMEOUT_MS });

      if (!upstream.ok) {
        const mapped = mapAdminUpstreamResponse(upstream);
        // Do not burn the per-IP order quota on temporary upstream failures.
        if (mapped.status < 500) {
          recordOrderAttempt(request);
        }
        return mapped;
      }

      // Only count accepted non-deduplicated submissions against the main order quota.
      if (!upstream.data?.deduplicated) {
        recordOrderAttempt(request);
      }
      const status = upstream.data?.deduplicated ? 200 : 201;
      return jsonResponse(upstream, status, 'no-store');
    } catch (err) {
      if (err instanceof ValidationError) {
        return errorResponse(400, 'VALIDATION_ERROR', err.message);
      }
      if (err instanceof WorkerProxyError) {
        console.error('[worker-orders]', err.code);
        return errorResponse(err.status, err.code, err.safeMessage);
      }
      console.error('[worker-orders]', 'INTERNAL_ERROR');
      return errorResponse(500, 'INTERNAL_ERROR', 'Unable to submit order right now.');
    }
  }

  // 3b. WhatsApp pending order creation (idempotent, linked to persistent customer account when token provided)
  if (pathname === '/api/orders/whatsapp') {
    if (request.method !== 'POST') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    }
    const origin = request.headers.get('Origin');
    if (origin && origin !== url.origin) {
      return errorResponse(403, 'CSRF_REJECTED', 'Cross-origin request rejected.');
    }
    if (isOrderBurstLimited(request) || isOrderRateLimited(request)) {
      return errorResponse(429, 'RATE_LIMITED', 'تم إرسال عدد كبير من الطلبات. يرجى الانتظار قليلاً والمحاولة مجدداً.');
    }
    recordOrderBurstAttempt(request);
    try {
      const payload = validateWhatsAppOrderPayload(await parseRequestJsonBody(request, 32768));
      const rawToken = extractChatToken(request);
      let credentialHash = '';
      if (rawToken) {
        const accessToken = validateChatAccessToken(rawToken, 'X-Chat-Token');
        credentialHash = await sha256Hex(accessToken);
      }
      const upstream = await callAppsScriptPost<{ deduplicated?: boolean }>(
        env,
        {
          section: 'orders',
          op: 'createWhatsAppOrder',
          payload: {
            ...payload,
            ...(credentialHash ? { credentialHash } : {}),
          },
        },
        { timeoutMs: APPS_SCRIPT_ORDER_TIMEOUT_MS },
      );
      if (!upstream.ok) {
        const mapped = mapAdminUpstreamResponse(upstream);
        if (mapped.status < 500) recordOrderAttempt(request);
        return mapped;
      }
      if (!upstream.data?.deduplicated) recordOrderAttempt(request);
      return jsonResponse(upstream, upstream.data?.deduplicated ? 200 : 201, 'no-store');
    } catch (err) {
      if (err instanceof ValidationError) {
        return errorResponse(400, 'VALIDATION_ERROR', err.message);
      }
      if (err instanceof WorkerProxyError) {
        console.error('[worker-wa-order]', err.code);
        return errorResponse(err.status, err.code, err.safeMessage);
      }
      console.error('[worker-wa-order]', 'INTERNAL_ERROR');
      return errorResponse(500, 'INTERNAL_ERROR', 'Unable to record WhatsApp order right now.');
    }
  }

  // 3c. Customer-isolated order history & Gift Points summary
  if (pathname === '/api/orders/my') {
    if (request.method !== 'GET') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    }
    try {
      const rawToken = extractChatToken(request);
      if (!rawToken) {
        return errorResponse(401, 'UNAUTHORIZED', 'رمز الوصول الخاص بالحساب مطلوب.');
      }
      const accessToken = validateChatAccessToken(rawToken, 'X-Chat-Token');
      const credentialHash = await sha256Hex(accessToken);
      return mapChatUpstreamResponse(
        await callAppsScriptPost(env, {
          section: 'orders',
          op: 'listCustomerOrders',
          payload: { credentialHash },
        }),
      );
    } catch (err) {
      if (err instanceof ValidationError) {
        return errorResponse(400, 'VALIDATION_ERROR', err.message);
      }
      if (err instanceof WorkerProxyError) {
        return errorResponse(err.status, err.code, err.safeMessage);
      }
      return errorResponse(500, 'INTERNAL_ERROR', 'Unable to load customer orders.');
    }
  }

  if (pathname === '/api/gift-points/my') {
    if (request.method !== 'GET') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    }
    try {
      const rawToken = extractChatToken(request);
      if (!rawToken) {
        return errorResponse(401, 'UNAUTHORIZED', 'رمز الوصول الخاص بالحساب مطلوب.');
      }
      const accessToken = validateChatAccessToken(rawToken, 'X-Chat-Token');
      const credentialHash = await sha256Hex(accessToken);
      return mapChatUpstreamResponse(
        await callAppsScriptPost(env, {
          section: 'giftpoints',
          op: 'listCustomer',
          payload: { credentialHash },
        }),
      );
    } catch (err) {
      if (err instanceof ValidationError) {
        return errorResponse(400, 'VALIDATION_ERROR', err.message);
      }
      if (err instanceof WorkerProxyError) {
        return errorResponse(err.status, err.code, err.safeMessage);
      }
      return errorResponse(500, 'INTERNAL_ERROR', 'Unable to load gift points.');
    }
  }

  // 4. Public read-only storefront proxy routes backed by apps-script/Code.gs doGet(e)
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

      // Defense-in-depth: never expose draft visual editor state or version history publicly.
      if (upstream.data && typeof upstream.data === 'object' && !Array.isArray(upstream.data)) {
        const dataRec = upstream.data as Record<string, unknown>;
        if (section === 'settings') {
          delete dataRec.storefrontDraft;
          delete dataRec.storefrontVersions;
        } else if (section === 'all' && dataRec.settings && typeof dataRec.settings === 'object' && !Array.isArray(dataRec.settings)) {
          const settingsRec = dataRec.settings as Record<string, unknown>;
          delete settingsRec.storefrontDraft;
          delete settingsRec.storefrontVersions;
        }
      }

      // Only public, non-authenticated storefront responses may be cached briefly.
      return jsonResponse(upstream, 200, 'public, max-age=30, s-maxage=60');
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
// Trigger a fresh deployment
