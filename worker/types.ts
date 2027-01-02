/**
 * Cloudflare Worker environment bindings and typed contracts matching
 * the verified operations implemented in apps-script/Code.gs (Phase 1).
 *
 * Secret bindings (APPS_SCRIPT_URL, APPS_SCRIPT_SHARED_KEY, ADMIN_SECRET,
 * SESSION_SECRET) must ONLY be set as encrypted Cloudflare Worker secrets
 * (or in git-ignored .dev.vars locally). Never expose them in frontend code
 * or VITE_* variables.
 */

export interface Env {
  /** Static SPA asset bundle binding generated from ./dist */
  ASSETS: Fetcher;

  /** Google Apps Script Web App /exec URL (encrypted secret) */
  APPS_SCRIPT_URL?: string;

  /** Shared secret matching APPS_SCRIPT_SHARED_KEY in Apps Script Properties (encrypted secret) */
  APPS_SCRIPT_SHARED_KEY?: string;

  /** Administrator passcode verified strictly server-side (encrypted secret, >= 12 chars) */
  ADMIN_SECRET?: string;

  /** HMAC-SHA256 signing key for admin session cookies (encrypted secret, >= 32 chars) */
  SESSION_SECRET?: string;
}

/** Public read-only sections supported by doGet(e) in apps-script/Code.gs */
export type PublicAppsScriptSection = 'health' | 'products' | 'categories' | 'offers' | 'settings' | 'media';

/** Exact doPost(e) section/op pairs implemented in apps-script/Code.gs */
export type AppsScriptPostOperation =
  | { section: 'system'; op: 'ping'; payload?: Record<string, never> }
  | { section: 'products'; op: 'list'; payload?: Record<string, never> }
  | { section: 'products'; op: 'upsert'; payload: Record<string, unknown> }
  | { section: 'products'; op: 'setActive'; payload: { id: string; active: boolean } }
  | { section: 'products'; op: 'archive'; payload: { id: string } }
  | { section: 'categories'; op: 'list'; payload?: Record<string, never> }
  | { section: 'categories'; op: 'upsert'; payload: Record<string, unknown> }
  | { section: 'categories'; op: 'setActive'; payload: { id: string; active: boolean } }
  | { section: 'categories'; op: 'archive'; payload: { id: string } }
  | { section: 'offers'; op: 'list'; payload?: Record<string, never> }
  | { section: 'offers'; op: 'upsert'; payload: Record<string, unknown> }
  | { section: 'offers'; op: 'setActive'; payload: { id: string; active: boolean } }
  | { section: 'offers'; op: 'archive'; payload: { id: string } }
  | { section: 'settings'; op: 'list'; payload?: Record<string, never> }
  | { section: 'settings'; op: 'set'; payload: { key: string; value: unknown } }
  | { section: 'orders'; op: 'list'; payload?: Record<string, never> }
  | { section: 'orders'; op: 'create'; payload: Record<string, unknown> }
  | { section: 'orders'; op: 'createWhatsAppOrder'; payload: Record<string, unknown> }
  | { section: 'orders'; op: 'listCustomerOrders'; payload: { credentialHash: string } }
  | { section: 'orders'; op: 'listAdminOrdersEnriched'; payload?: Record<string, unknown> }
  | { section: 'orders'; op: 'updateStatus'; payload: { orderId: string; status: string } }
  | { section: 'giftpoints'; op: 'listCustomer'; payload: { credentialHash: string } }
  | { section: 'giftpoints'; op: 'adminList'; payload?: { customerId?: string; orderId?: string } }
  | {
      section: 'giftpoints';
      op: 'adminDecide';
      payload: {
        orderId: string;
        sourceType: 'product' | 'offer';
        sourceId: string;
        approvalStatus: 'approved' | 'refused';
        decision?: 'approved' | 'refused';
        notes?: string;
      };
    }
  | { section: 'orderitems'; op: 'list'; payload?: { orderId?: string } }
  | { section: 'inventory'; op: 'adjustStock'; payload: { productId: string; delta: number } }
  | { section: 'media'; op: 'list'; payload?: { entityType?: string; entityId?: string } }
  | {
      section: 'media';
      op: 'upload';
      payload: {
        entityType: 'product' | 'category' | 'promotion' | 'banner' | 'logo';
        entityId: string;
        mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
        dataBase64: string;
        sortOrder?: number;
      };
    }
  | { section: 'media'; op: 'archive'; payload: { id: string } }
  | { section: 'chat'; op: 'createConversation'; payload: Record<string, unknown> }
  | { section: 'chat'; op: 'listCustomerConversations'; payload: { items: Array<{ conversationId: string; accessTokenHash: string }> } }
  | { section: 'chat'; op: 'verifyCustomerConversation'; payload: { conversationId: string; accessTokenHash: string } }
  | { section: 'chat'; op: 'sendCustomerMessage'; payload: Record<string, unknown> }
  | { section: 'chat'; op: 'getCustomerMessages'; payload: Record<string, unknown> }
  | { section: 'chat'; op: 'markCustomerRead'; payload: { conversationId: string; accessTokenHash: string } }
  | { section: 'chat'; op: 'adminListConversations'; payload: Record<string, unknown> }
  | { section: 'chat'; op: 'adminGetMessages'; payload: Record<string, unknown> }
  | { section: 'chat'; op: 'adminSendReply'; payload: Record<string, unknown> }
  | { section: 'chat'; op: 'adminMarkRead'; payload: { conversationId: string } }
  | { section: 'chat'; op: 'adminSetStatus'; payload: { conversationId: string; status: 'open' | 'pending' | 'closed' } }
  | { section: 'chat'; op: 'createCustomerAccount'; payload: { customerId: string; credentialHash: string; username?: string } }
  | { section: 'chat'; op: 'getCustomerAccount'; payload: { credentialHash: string } }
  | { section: 'chat'; op: 'updateCustomerUsername'; payload: { credentialHash: string; username: string } }
  | { section: 'chat'; op: 'verifyCustomerAccount'; payload: { customerId: string; credentialHash: string } }
  | { section: 'chat'; op: 'linkLegacyConversation'; payload: { credentialHash: string; conversationId: string; legacyAccessTokenHash: string } }
  | { section: 'chat'; op: 'adminListCustomers'; payload: Record<string, unknown> }
  | { section: 'chat'; op: 'adminGetCustomerProfile'; payload: { customerId: string } }
  | { section: 'subcategories'; op: 'list'; payload?: Record<string, never> }
  | { section: 'subcategories'; op: 'create'; payload: Record<string, unknown> }
  | { section: 'subcategories'; op: 'update'; payload: Record<string, unknown> }
  | { section: 'subcategories'; op: 'setActive'; payload: { id: string; active: boolean } }
  | { section: 'subcategories'; op: 'archive'; payload: { id: string } }
  | { section: 'subcategories'; op: 'reorder'; payload: { items: Array<{ id: string; sortOrder: number }> } }
  | { section: 'brands'; op: 'list'; payload?: Record<string, never> }
  | { section: 'brands'; op: 'create'; payload: Record<string, unknown> }
  | { section: 'brands'; op: 'update'; payload: Record<string, unknown> }
  | { section: 'brands'; op: 'setActive'; payload: { id: string; active: boolean } }
  | { section: 'brands'; op: 'archive'; payload: { id: string } }
  | { section: 'brands'; op: 'reorder'; payload: { items: Array<{ id: string; sortOrder: number }> } }
  | { section: 'productrelations'; op: 'list'; payload?: { productId?: string } }
  | { section: 'productrelations'; op: 'create'; payload: Record<string, unknown> }
  | { section: 'productrelations'; op: 'update'; payload: Record<string, unknown> }
  | { section: 'productrelations'; op: 'delete'; payload: { id: string } }
  | { section: 'productrelations'; op: 'reorder'; payload: { items: Array<{ id: string; sortOrder: number }> } }
  | { section: 'productbatches'; op: 'list'; payload?: { productId?: string } }
  | { section: 'productbatches'; op: 'create'; payload: Record<string, unknown> }
  | { section: 'productbatches'; op: 'update'; payload: Record<string, unknown> }
  | { section: 'productbatches'; op: 'syncProductStock'; payload: { productId: string } };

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
