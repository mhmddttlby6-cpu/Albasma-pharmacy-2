import type { Env } from './types';

export const SESSION_COOKIE_NAME = 'albasma_admin_session';
export const SESSION_TTL_SECONDS = 8 * 60 * 60; // 8 hours
export const MIN_ADMIN_SECRET_LENGTH = 12;
export const MIN_SESSION_SECRET_LENGTH = 32;

const LOGIN_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_FAILED_ATTEMPTS = 5;

const failedLoginAttempts = new Map<string, { count: number; resetAt: number }>();

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export interface AdminSessionPayload {
  sub: 'admin';
  iat: number;
  exp: number;
  v: 1;
}

export interface AuthConfigStatus {
  configured: boolean;
  missingSecrets: string[];
}

export function getAuthConfigStatus(env: Env): AuthConfigStatus {
  const missingSecrets: string[] = [];
  if (typeof env.ADMIN_SECRET !== 'string' || env.ADMIN_SECRET.trim().length < MIN_ADMIN_SECRET_LENGTH) {
    missingSecrets.push('ADMIN_SECRET');
  }
  if (typeof env.SESSION_SECRET !== 'string' || env.SESSION_SECRET.trim().length < MIN_SESSION_SECRET_LENGTH) {
    missingSecrets.push('SESSION_SECRET');
  }
  return {
    configured: missingSecrets.length === 0,
    missingSecrets,
  };
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(input: string): Uint8Array | null {
  if (!input || !/^[A-Za-z0-9_-]+$/.test(input)) return null;
  try {
    const padded = input.replace(/-/g, '+').replace(/_/g, '/');
    const padding = padded.length % 4 === 0 ? '' : '='.repeat(4 - (padded.length % 4));
    const binary = atob(padded + padding);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    textEncoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

/**
 * Constant-time equality comparison using SHA-256 digests so input length
 * and byte positions do not leak timing information.
 */
export async function constantTimeSecretEquals(provided: string, expected: string): Promise<boolean> {
  const [digestA, digestB] = await Promise.all([
    crypto.subtle.digest('SHA-256', textEncoder.encode(provided)),
    crypto.subtle.digest('SHA-256', textEncoder.encode(expected)),
  ]);
  const a = new Uint8Array(digestA);
  const b = new Uint8Array(digestB);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export async function createSessionToken(sessionSecret: string): Promise<{ token: string; exp: number }> {
  const nowSec = Math.floor(Date.now() / 1000);
  const exp = nowSec + SESSION_TTL_SECONDS;
  const payload: AdminSessionPayload = {
    sub: 'admin',
    iat: nowSec,
    exp,
    v: 1,
  };
  const encodedPayload = bytesToBase64Url(textEncoder.encode(JSON.stringify(payload)));
  const key = await importHmacKey(sessionSecret);
  const signatureBuffer = await crypto.subtle.sign('HMAC', key, textEncoder.encode(encodedPayload));
  const encodedSig = bytesToBase64Url(new Uint8Array(signatureBuffer));
  return {
    token: `${encodedPayload}.${encodedSig}`,
    exp,
  };
}

export async function verifySessionToken(
  token: string | null,
  sessionSecret: string,
): Promise<AdminSessionPayload | null> {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, encodedSig] = parts;
  if (!encodedPayload || !encodedSig) return null;

  const sigBytes = base64UrlToBytes(encodedSig);
  const payloadBytes = base64UrlToBytes(encodedPayload);
  if (!sigBytes || !payloadBytes) return null;

  const key = await importHmacKey(sessionSecret);
  const valid = await crypto.subtle.verify(
    'HMAC',
    key,
    sigBytes,
    textEncoder.encode(encodedPayload),
  );
  if (!valid) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(textDecoder.decode(payloadBytes));
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const session = parsed as Partial<AdminSessionPayload>;
  const nowSec = Math.floor(Date.now() / 1000);
  if (
    session.sub !== 'admin' ||
    session.v !== 1 ||
    typeof session.iat !== 'number' ||
    typeof session.exp !== 'number' ||
    session.exp <= nowSec ||
    session.iat > nowSec + 60
  ) {
    return null;
  }
  return session as AdminSessionPayload;
}

export function extractSessionCookie(request: Request): string | null {
  const cookieHeader = request.headers.get('Cookie');
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const eqIndex = pair.indexOf('=');
    if (eqIndex <= 0) continue;
    const name = pair.slice(0, eqIndex).trim();
    if (name === SESSION_COOKIE_NAME) {
      return pair.slice(eqIndex + 1).trim() || null;
    }
  }
  return null;
}

export function buildSessionCookieHeader(token: string, requestUrl: URL): string {
  const secureFlag = requestUrl.protocol === 'https:' ? '; Secure' : '';
  return `${SESSION_COOKIE_NAME}=${token}; HttpOnly; SameSite=Strict; Path=/api; Max-Age=${SESSION_TTL_SECONDS}${secureFlag}`;
}

export function buildClearSessionCookieHeader(requestUrl: URL): string {
  const secureFlag = requestUrl.protocol === 'https:' ? '; Secure' : '';
  return `${SESSION_COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/api; Max-Age=0${secureFlag}`;
}

/**
 * Verifies same-origin intent on cookie-authenticated state-changing requests.
 * Rejects mismatched Origin headers; if Origin is absent, requires the custom
 * X-Requested-With header so cross-site form submissions cannot bypass CSRF checks.
 */
export function verifyCsrfRequest(request: Request, requestUrl: URL): boolean {
  const origin = request.headers.get('Origin');
  if (origin) {
    return origin === requestUrl.origin;
  }
  const requestedWith = request.headers.get('X-Requested-With');
  return requestedWith === 'albasma-admin';
}

function getClientKey(request: Request): string {
  return request.headers.get('CF-Connecting-IP') || 'unknown';
}

function pruneExpiredAttempts(nowMs: number): void {
  if (failedLoginAttempts.size < 256) return;
  for (const [k, v] of failedLoginAttempts.entries()) {
    if (v.resetAt <= nowMs) failedLoginAttempts.delete(k);
  }
}

export function isLoginRateLimited(request: Request): boolean {
  const nowMs = Date.now();
  pruneExpiredAttempts(nowMs);
  const entry = failedLoginAttempts.get(getClientKey(request));
  if (!entry) return false;
  if (entry.resetAt <= nowMs) {
    failedLoginAttempts.delete(getClientKey(request));
    return false;
  }
  return entry.count >= MAX_FAILED_ATTEMPTS;
}

export function recordFailedLogin(request: Request): void {
  const nowMs = Date.now();
  pruneExpiredAttempts(nowMs);
  const key = getClientKey(request);
  const existing = failedLoginAttempts.get(key);
  if (!existing || existing.resetAt <= nowMs) {
    failedLoginAttempts.set(key, { count: 1, resetAt: nowMs + LOGIN_WINDOW_MS });
  } else {
    existing.count += 1;
  }
}

export function clearFailedLogins(request: Request): void {
  failedLoginAttempts.delete(getClientKey(request));
}

const UPLOAD_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_UPLOADS_PER_WINDOW = 30;
const uploadAttempts = new Map<string, { count: number; resetAt: number }>();

export function isUploadRateLimited(request: Request): boolean {
  const nowMs = Date.now();
  if (uploadAttempts.size >= 256) {
    for (const [k, v] of uploadAttempts.entries()) {
      if (v.resetAt <= nowMs) uploadAttempts.delete(k);
    }
  }
  const key = getClientKey(request);
  const entry = uploadAttempts.get(key);
  if (!entry) return false;
  if (entry.resetAt <= nowMs) {
    uploadAttempts.delete(key);
    return false;
  }
  return entry.count >= MAX_UPLOADS_PER_WINDOW;
}

export function recordUploadAttempt(request: Request): void {
  const nowMs = Date.now();
  const key = getClientKey(request);
  const existing = uploadAttempts.get(key);
  if (!existing || existing.resetAt <= nowMs) {
    uploadAttempts.set(key, { count: 1, resetAt: nowMs + UPLOAD_WINDOW_MS });
  } else {
    existing.count += 1;
  }
}

const ORDER_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_ORDERS_PER_WINDOW = 10;
const MAX_ORDER_BURST_PER_WINDOW = 30;
const orderAttempts = new Map<string, { count: number; resetAt: number }>();
const orderBurstAttempts = new Map<string, { count: number; resetAt: number }>();

function pruneExpiredRateEntries(store: Map<string, { count: number; resetAt: number }>, nowMs: number): void {
  if (store.size >= 256) {
    for (const [k, v] of store.entries()) {
      if (v.resetAt <= nowMs) store.delete(k);
    }
  }
}

function isRateLimitedInStore(
  store: Map<string, { count: number; resetAt: number }>,
  request: Request,
  limit: number,
): boolean {
  const nowMs = Date.now();
  pruneExpiredRateEntries(store, nowMs);
  const key = getClientKey(request);
  const entry = store.get(key);
  if (!entry) return false;
  if (entry.resetAt <= nowMs) {
    store.delete(key);
    return false;
  }
  return entry.count >= limit;
}

function recordAttemptInStore(
  store: Map<string, { count: number; resetAt: number }>,
  request: Request,
  windowMs: number,
): void {
  const nowMs = Date.now();
  const key = getClientKey(request);
  const existing = store.get(key);
  if (!existing || existing.resetAt <= nowMs) {
    store.set(key, { count: 1, resetAt: nowMs + windowMs });
  } else {
    existing.count += 1;
  }
}

export function isOrderRateLimited(request: Request): boolean {
  return isRateLimitedInStore(orderAttempts, request, MAX_ORDERS_PER_WINDOW);
}

export function recordOrderAttempt(request: Request): void {
  recordAttemptInStore(orderAttempts, request, ORDER_WINDOW_MS);
}

export function isOrderBurstLimited(request: Request): boolean {
  return isRateLimitedInStore(orderBurstAttempts, request, MAX_ORDER_BURST_PER_WINDOW);
}

export function recordOrderBurstAttempt(request: Request): void {
  recordAttemptInStore(orderBurstAttempts, request, ORDER_WINDOW_MS);
}

export async function requireAdminSession(request: Request, env: Env): Promise<AdminSessionPayload | null> {
  const config = getAuthConfigStatus(env);
  if (!config.configured || !env.SESSION_SECRET) return null;
  const token = extractSessionCookie(request);
  return verifySessionToken(token, env.SESSION_SECRET);
}

/* ============================================================================
 * Customer–Pharmacist Chat Security Helpers
 * - 256-bit cryptographically secure random access tokens (URL-safe Base64)
 * - SHA-256 hex hashing (only hash is ever sent to / stored in Google Sheets)
 * - Dedicated per-IP rate limit buckets for create, message, read, and recover
 * ========================================================================== */

const CHAT_CREATE_WINDOW_MS = 10 * 60 * 1000;
const MAX_CHAT_CREATES_PER_WINDOW = 10;
const CHAT_MSG_WINDOW_MS = 5 * 60 * 1000;
const MAX_CHAT_MSGS_PER_WINDOW = 40;
const CHAT_READ_WINDOW_MS = 5 * 60 * 1000;
const MAX_CHAT_READS_PER_WINDOW = 120;
const CHAT_RECOVER_WINDOW_MS = 10 * 60 * 1000;
const MAX_CHAT_RECOVERS_PER_WINDOW = 15;

const chatCreateAttempts = new Map<string, { count: number; resetAt: number }>();
const chatMessageAttempts = new Map<string, { count: number; resetAt: number }>();
const chatReadAttempts = new Map<string, { count: number; resetAt: number }>();
const chatRecoverAttempts = new Map<string, { count: number; resetAt: number }>();

export function generateChatAccessToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

export function generateConversationId(): string {
  const bytes = new Uint8Array(10);
  crypto.getRandomValues(bytes);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return `conv-${hex}`;
}

export function generateCustomerId(): string {
  const bytes = new Uint8Array(10);
  crypto.getRandomValues(bytes);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return `cust-${hex}`;
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(value));
  const bytes = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export function extractChatToken(request: Request): string | null {
  const auth = request.headers.get('Authorization');
  if (auth && auth.startsWith('Bearer ')) {
    const token = auth.slice(7).trim();
    if (token) return token;
  }
  const custom = request.headers.get('X-Chat-Token');
  if (custom && custom.trim()) {
    return custom.trim();
  }
  return null;
}

export function isChatCreateRateLimited(request: Request): boolean {
  return isRateLimitedInStore(chatCreateAttempts, request, MAX_CHAT_CREATES_PER_WINDOW);
}
export function recordChatCreateAttempt(request: Request): void {
  recordAttemptInStore(chatCreateAttempts, request, CHAT_CREATE_WINDOW_MS);
}

export function isChatMessageRateLimited(request: Request): boolean {
  return isRateLimitedInStore(chatMessageAttempts, request, MAX_CHAT_MSGS_PER_WINDOW);
}
export function recordChatMessageAttempt(request: Request): void {
  recordAttemptInStore(chatMessageAttempts, request, CHAT_MSG_WINDOW_MS);
}

export function isChatReadRateLimited(request: Request): boolean {
  return isRateLimitedInStore(chatReadAttempts, request, MAX_CHAT_READS_PER_WINDOW);
}
export function recordChatReadAttempt(request: Request): void {
  recordAttemptInStore(chatReadAttempts, request, CHAT_READ_WINDOW_MS);
}

export function isChatRecoverRateLimited(request: Request): boolean {
  return isRateLimitedInStore(chatRecoverAttempts, request, MAX_CHAT_RECOVERS_PER_WINDOW);
}
export function recordChatRecoverAttempt(request: Request): void {
  recordAttemptInStore(chatRecoverAttempts, request, CHAT_RECOVER_WINDOW_MS);
}

