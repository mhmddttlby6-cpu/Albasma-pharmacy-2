/**
 * Cloudflare Worker environment bindings and typed contracts matching
 * the verified operations implemented in apps-script/Code.gs (Phase 1).
 *
 * Secret bindings (APPS_SCRIPT_URL, APPS_SCRIPT_SHARED_KEY) must ONLY be set
 * as encrypted Cloudflare Worker secrets (or in git-ignored .dev.vars locally).
 * Never expose them in frontend code or VITE_* variables.
 */

export interface Env {
  /** Static SPA asset bundle binding generated from ./dist */
  ASSETS: Fetcher;

  /** Google Apps Script Web App /exec URL (encrypted secret) */
  APPS_SCRIPT_URL?: string;

  /** Shared secret matching APPS_SCRIPT_SHARED_KEY in Apps Script Properties (encrypted secret) */
  APPS_SCRIPT_SHARED_KEY?: string;
}

/** Public read-only sections supported by doGet(e) in apps-script/Code.gs */
export type PublicAppsScriptSection = 'health' | 'products' | 'categories' | 'offers' | 'settings';

/** Exact doPost(e) section/op pairs implemented in apps-script/Code.gs */
export type AppsScriptPostOperation =
  | { section: 'system'; op: 'ping'; payload?: Record<string, never> }
  | { section: 'products'; op: 'list'; payload?: Record<string, never> }
  | { section: 'products'; op: 'upsert'; payload: Record<string, unknown> }
  | { section: 'products'; op: 'setActive'; payload: { id: string; active: boolean } }
  | { section: 'categories'; op: 'list'; payload?: Record<string, never> }
  | { section: 'categories'; op: 'upsert'; payload: Record<string, unknown> }
  | { section: 'categories'; op: 'setActive'; payload: { id: string; active: boolean } }
  | { section: 'offers'; op: 'list'; payload?: Record<string, never> }
  | { section: 'settings'; op: 'list'; payload?: Record<string, never> }
  | { section: 'settings'; op: 'set'; payload: { key: string; value: unknown } }
  | { section: 'orders'; op: 'list'; payload?: Record<string, never> }
  | { section: 'orderitems'; op: 'list'; payload?: { orderId?: string } }
  | { section: 'inventory'; op: 'adjustStock'; payload: { productId: string; delta: number } };

export interface AppsScriptErrorBody {
  ok: false;
  error: {
    code: string;
    message: string;
  };
}

export interface AppsScriptSuccessBody<T = unknown> {
  ok: true;
  section?: string;
  op?: string;
  count?: number;
  exists?: boolean;
  status?: string;
  timestamp?: string;
  data?: T;
  sheets?: Record<string, boolean>;
  headerCheck?: Record<string, unknown>;
}

export type AppsScriptResponseBody<T = unknown> = AppsScriptSuccessBody<T> | AppsScriptErrorBody;
