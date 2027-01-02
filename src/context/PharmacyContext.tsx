import React, {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react';
import {DEFAULT_MEN_THEME, DEFAULT_STOREFRONT_CONFIG, DEFAULT_WOMEN_THEME} from '../data/seedData';
import {
  adjustAdminStock,
  archiveAdminCategory,
  archiveAdminOffer,
  archiveAdminProduct,
  buildSettingsPatchForRemote,
  fetchAdminSession,
  fetchPublicCatalog,
  isRemoteSafeImageUrl,
  listAdminCategories,
  listAdminOffers,
  listAdminProducts,
  listAdminSettings,
  loginAdminRequest,
  logoutAdminRequest,
  mapFrontendCategoryToSheetPayload,
  mapFrontendOfferToSheetPayload,
  mapFrontendProductToSheetPayload,
  mapSheetCategoryToFrontend,
  mapSheetOfferToFrontend,
  mapSheetProductToFrontend,
  mergeBrandMediaBackfill,
  mergeSheetSettings,
  DEFAULT_PROMO_STRIP_SETTINGS,
  parseBrandsSetting,
  parseCategoryMetaSetting,
  parseGalleryItemsSetting,
  parseGiftPointsConfigSetting,
  parseOfferMetaSetting,
  parseProductMetaSetting,
  parsePromoCarouselItemsSetting,
  parsePromoStripItemsSetting,
  parsePromoStripSettingsSetting,
  parseStorefrontConfigSetting,
  parseStorefrontVersionsSetting,
  parseTopNavItemsSetting,
  parseVisualStorefrontSetting,
  resolveProductPrimaryImage,
  resolveSyncedSettingUpdate,
  serializeBrandsForRemote,
  serializeCategoryMetaForRemote,
  serializeGalleryItemsForRemote,
  serializeGiftPointsConfigForRemote,
  serializeOfferMetaForRemote,
  serializeProductMetaForRemote,
  serializePromoCarouselItemsForRemote,
  serializePromoStripItemsForRemote,
  serializeStorefrontConfigForRemote,
  serializeTopNavItemsForRemote,
  setAdminCategoryActive,
  setAdminOfferActive,
  setAdminProductActive,
  saveAdminSettings,
  submitPublicOrder,
  upsertAdminCategory,
  upsertAdminOffer,
  upsertAdminProduct,
} from '../services/adminApi';
import {ApiClientError} from '../services/apiClient';
import {
  AdminMediaAsset,
  archiveAdminMedia,
  listAdminMedia,
  MediaEntityType,
  PublicMediaAsset,
  uploadAdminMedia,
} from '../services/mediaApi';
import {compressImageForUpload, ImageValidationError} from '../utils/imageCompression';
import {pharmacyRepository} from '../services/dataRepository';
import {
  AdminSection,
  Brand,
  CartItem,
  Category,
  CategoryMetaMap,
  ChatAttachmentRef,
  CustomerNotification,
  CustomerProfile,
  CustomerRoute,
  DeliveryMethod,
  GalleryItem,
  HomeSectionConfig,
  Locale,
  LoyaltyConfig,
  LoyaltyTransaction,
  MedicineRequest,
  Offer,
  OfferMetaMap,
  Order,
  OrderStatus,
  PaymentMethod,
  PharmacySettings,
  Product,
  ProductAudienceFilter,
  ProductInquiry,
  ProductMetaMap,
  ProductRelation,
  PromoBanner,
  PromoCarouselItem,
  SubcategoryRecord,
  PromoStripItem,
  PromoStripSettings,
  Promotion,
  ShoppingMode,
  StockMovement,
  StorefrontConfig,
  TopNavItemConfig,
  VisualStorefrontPayload,
  VisualStorefrontVersion,
} from '../types/pharmacy';
import {calculatePointsForAmount, computeLoyaltySnapshot, LoyaltySnapshot} from '../utils/loyaltyEngine';
import {applyProductMetaToProduct} from '../utils/productMeta';
import {createVersionSnapshot, emptyVisualStorefrontPayload} from '../utils/visualEditor';
import {calculateSmartCart, CartCalculationResult} from '../utils/promotionsEngine';
import {
  buildServerVerifiablePromotions,
  createOrderIdempotencyKey,
  isValidIdempotencyKey,
  parsePromotionsConfigSetting,
} from '../utils/checkoutPricing';
import {validateWhatsAppNumber} from '../utils/whatsapp';

export interface ToastItem {
  id: string;
  message: string;
  tone: 'success' | 'info' | 'warning' | 'celebrate';
}

export interface FlyingItemState {
  id: number;
  image: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

interface CatalogFilterIntent {
  categoryId?: string;
  subcategoryId?: string;
  brandId?: string;
  search?: string;
  onlyOffers?: boolean;
  audienceFilter?: ProductAudienceFilter;
  sort?: 'featured' | 'newest' | 'price-asc' | 'price-desc' | 'name' | 'popular';
}

export interface AdminAuthState {
  status: 'checking' | 'unauthenticated' | 'authenticated' | 'unconfigured' | 'unavailable';
  expiresAt?: number;
}

export interface RemoteSyncState {
  mode: 'remote' | 'local';
  loading: boolean;
  catalogStatus: 'idle' | 'loading' | 'loaded' | 'unavailable' | 'error';
  error: string | null;
  lastSyncedAt: string | null;
  offersSheetExists: boolean;
  mediaSheetExists: boolean;
  gallerySyncedFromRemote: boolean;
  topNavSyncedFromRemote: boolean;
  brandsSyncedFromRemote: boolean;
  promoCarouselSyncedFromRemote?: boolean;
  storefrontSyncedFromRemote?: boolean;
  giftPointsSyncedFromRemote?: boolean;
  categoryMetaSyncedFromRemote?: boolean;
}

interface PharmacyContextValue {
  locale: Locale;
  setLocale: (loc: Locale) => void;
  shoppingMode: ShoppingMode;
  setShoppingMode: (mode: ShoppingMode) => void;

  // Navigation
  isAdmin: boolean;
  customerRoute: CustomerRoute;
  adminSection: AdminSection;
  activeProductId: string | null;
  activeBrandId: string | null;
  activeCategoryId: string | null;
  catalogIntent: CatalogFilterIntent;
  navigateCustomer: (
    route: CustomerRoute,
    opts?: {productId?: string; brandId?: string; categoryId?: string; filter?: CatalogFilterIntent},
  ) => void;
  navigateAdmin: (section?: AdminSection) => void;
  clearCatalogIntent: () => void;

  // Core Data
  products: Product[];
  categories: Category[];
  brands: Brand[];
  promotions: Promotion[];
  syncedPromotionsConfig: Promotion[];
  offers: Offer[];
  banners: PromoBanner[];
  galleryItems: GalleryItem[];
  homeSections: HomeSectionConfig[];
  topNavItems: TopNavItemConfig[];
  promoCarouselItems: PromoCarouselItem[];
  storefrontConfig: StorefrontConfig;
  categoryMeta: CategoryMetaMap;
  productMeta: ProductMetaMap;
  offerMeta: OfferMetaMap;
  subcategoriesSheet: SubcategoryRecord[];
  brandsSheet: Brand[];
  productRelations: ProductRelation[];
  promoStripItems: PromoStripItem[];
  promoStripSettings: PromoStripSettings;
  visualPublished: VisualStorefrontPayload;
  visualDraft: VisualStorefrontPayload;
  visualVersions: VisualStorefrontVersion[];
  pendingChatAttachment: ChatAttachmentRef | null;
  pendingChatDraftText: string;
  openChatWithProduct: (product: Product, customIntro?: string) => void;
  openChatWithDraft: (introMessage?: string) => void;
  clearPendingChatIntent: () => void;
  orders: Order[];
  movements: StockMovement[];
  requests: MedicineRequest[];
  inquiries: ProductInquiry[];
  notifications: CustomerNotification[];
  loyaltyConfig: LoyaltyConfig;
  loyaltyTransactions: LoyaltyTransaction[];
  loyaltySnapshot: LoyaltySnapshot;
  customerProfile: CustomerProfile;
  recentlyViewed: string[];
  settings: PharmacySettings;
  cart: CartItem[];
  favorites: string[];

  // Cart & Smart Incentives
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  cartCount: number;
  cartSubtotal: number;
  cartBounceKey: number;
  smartCart: CartCalculationResult;
  addToCart: (productId: string, quantity?: number, originEl?: HTMLElement | null) => void;
  addBundleToCart: (productIds: string[], bundleName?: string, originEl?: HTMLElement | null) => void;
  updateCartQty: (productId: string, quantity: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;

  // Flying animation
  flyingItem: FlyingItemState | null;
  registerCartTarget: (el: HTMLElement | null) => void;

  // Favorites & Recently viewed
  toggleFavorite: (productId: string) => void;
  isFavorite: (productId: string) => boolean;
  markProductViewed: (productId: string) => void;

  // Orders & Checkout
  placeOrder: (input: {
    idempotencyKey?: string;
    customerName: string;
    phone: string;
    address: string;
    notes?: string;
    deliveryMethod: DeliveryMethod;
    paymentMethod: PaymentMethod;
    redeemPoints?: number;
  }) => Promise<
    | { ok: true; order: Order; deduplicated?: boolean }
    | { ok: false; message: string; code?: string }
  >;
  updateOrderStatus: (orderId: string, status: OrderStatus) => void;

  // Customer Profile (Demo Local Auth — NO plaintext passwords stored!)
  registerDemoCustomer: (input: {name: string; phone: string; city: string; address?: string; birthday?: string}) => void;
  loginDemoCustomer: (phone: string) => boolean;
  logoutDemoCustomer: () => void;
  updateCustomerProfile: (patch: Partial<CustomerProfile>) => void;

  // Inquiries & Requests
  submitInquiry: (input: Omit<ProductInquiry, 'id' | 'createdAt' | 'status'>) => void;
  updateInquiryStatus: (id: string, status: ProductInquiry['status'], pharmacistNote?: string) => void;
  submitMedicineRequest: (input: Omit<MedicineRequest, 'id' | 'createdAt' | 'status'>) => void;
  updateRequestStatus: (requestId: string, status: MedicineRequest['status']) => void;

  // Notifications
  unreadNotificationsCount: number;
  markNotificationsRead: () => void;
  pushCustomerNotification: (n: Omit<CustomerNotification, 'id' | 'createdAt' | 'read'>) => void;
  requestBrowserNotificationPermission: () => Promise<NotificationPermission | 'unsupported'>;

  // Admin Auth & Central Google Sheets Sync
  adminAuth: AdminAuthState;
  remoteSync: RemoteSyncState;
  mediaAssets: PublicMediaAsset[];
  loginAdmin: (passcode: string) => Promise<{ok: boolean; message?: string}>;
  logoutAdmin: () => Promise<void>;
  refreshPublicCatalog: () => Promise<void>;
  refreshAdminData: () => Promise<void>;
  uploadMediaAsset: (input: {
    file: File;
    entityType: MediaEntityType;
    entityId: string;
    sortOrder?: number;
    preserveTransparency?: boolean;
    maxDimension?: number;
  }) => Promise<AdminMediaAsset | null>;
  archiveMediaAsset: (mediaId: string) => Promise<boolean>;

  // Admin CRUD (persisted to Google Sheets via Worker when authenticated)
  saveProduct: (product: Omit<Product, 'id' | 'createdAt' | 'soldCount'> & {id?: string}) => Promise<boolean>;
  deleteProduct: (productId: string) => Promise<boolean>;
  toggleProductActive: (productId: string) => Promise<boolean>;
  adjustStock: (input: {
    productId: string;
    type: 'in' | 'out';
    quantity: number;
    batchNumber: string;
    reason: string;
    expirationDate?: string;
  }) => Promise<boolean>;
  saveCategory: (category: Category) => Promise<boolean>;
  deleteCategory: (categoryId: string) => Promise<boolean>;
  reorderCategories: (next: Category[]) => void;
  saveBrand: (brand: Brand) => Promise<boolean>;
  deleteBrand: (brandId: string) => Promise<boolean>;
  savePromotion: (promo: Omit<Promotion, 'id'> & {id?: string}) => void;
  deletePromotion: (promoId: string) => void;
  saveBanner: (banner: Omit<PromoBanner, 'id'> & {id?: string}) => void;
  deleteBanner: (bannerId: string) => void;
  reorderBanners: (next: PromoBanner[]) => void;
  saveGalleryItem: (item: Omit<GalleryItem, 'id' | 'createdAt'> & {id?: string}) => Promise<boolean>;
  reorderGalleryItems: (next: GalleryItem[]) => Promise<boolean>;
  toggleGalleryItemVisible: (id: string) => Promise<boolean>;
  archiveGalleryItem: (id: string) => Promise<boolean>;
  restoreGalleryItem: (id: string) => Promise<boolean>;
  saveHomeSections: (next: HomeSectionConfig[]) => void;
  saveTopNavItems: (next: TopNavItemConfig[]) => Promise<boolean>;
  savePromoCarouselItems: (next: PromoCarouselItem[]) => Promise<boolean>;
  saveStorefrontConfig: (next: StorefrontConfig) => Promise<boolean>;
  saveCategoryMeta: (next: CategoryMetaMap) => Promise<boolean>;
  saveProductMeta: (next: ProductMetaMap) => Promise<boolean>;
  saveOfferMeta: (next: OfferMetaMap) => Promise<boolean>;
  savePromoStrip: (items: PromoStripItem[], settings: PromoStripSettings) => Promise<boolean>;
  saveVisualDraft: (draft: VisualStorefrontPayload) => Promise<boolean>;
  publishVisualStorefront: (payload: VisualStorefrontPayload, label?: string) => Promise<boolean>;
  restoreVisualVersion: (versionId: string) => Promise<boolean>;
  updateLoyaltyConfig: (next: LoyaltyConfig) => Promise<boolean>;
  adjustGiftPointsBalance: (delta: number, reasonAr: string) => void;
  saveOffer: (offer: Omit<Offer, 'id'> & {id?: string}) => Promise<boolean>;
  deleteOffer: (offerId: string) => Promise<boolean>;
  toggleOfferActive: (offerId: string) => Promise<boolean>;
  updateSettings: (next: PharmacySettings) => Promise<boolean>;
  resetLocalDefaults: () => void;

  // Toasts & Transition
  toasts: ToastItem[];
  notify: (message: string, tone?: ToastItem['tone']) => void;
  dismissToast: (id: string) => void;
  isRouteLoading: boolean;
}

const PharmacyContext = createContext<PharmacyContextValue | null>(null);

function safeDecodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment).trim();
  } catch {
    return segment.trim();
  }
}

function parseLocationPath(): {
  isAdmin: boolean;
  adminSection: AdminSection;
  route: CustomerRoute;
  productId: string | null;
  brandId: string | null;
  categoryId: string | null;
} {
  // Normalize trailing slashes so e.g. /product/prod-1/ and /admin/products/ parse identically
  const normalized = window.location.pathname.replace(/\/+$/, '') || '/';
  const lower = normalized.toLowerCase();

  if (lower === '/admin' || lower.startsWith('/admin/')) {
    const seg = lower.replace(/^\/admin\/?/, '').split('/')[0] || 'overview';
    const valid: AdminSection[] = [
      'overview',
      'storefront',
      'products',
      'categories',
      'brands',
      'promotions',
      'home-builder',
      'gallery',
      'inventory',
      'orders',
      'inquiries',
      'chat',
      'loyalty',
      'reports',
      'settings',
    ];
    return {
      isAdmin: true,
      adminSection: (valid.includes(seg as AdminSection) ? seg : 'overview') as AdminSection,
      route: 'home',
      productId: null,
      brandId: null,
      categoryId: null,
    };
  }
  if (lower.startsWith('/product/')) {
    const rawId = normalized.slice('/product/'.length).split('/')[0] || '';
    const productId = rawId ? safeDecodeSegment(rawId) : null;
    return {
      isAdmin: false,
      adminSection: 'overview',
      route: productId ? 'product' : 'shop',
      productId,
      brandId: null,
      categoryId: null,
    };
  }
  if (lower.startsWith('/brand/')) {
    const rawId = normalized.slice('/brand/'.length).split('/')[0] || '';
    const brandId = rawId ? safeDecodeSegment(rawId) : null;
    return {
      isAdmin: false,
      adminSection: 'overview',
      route: brandId ? 'brand' : 'brands',
      productId: null,
      brandId,
      categoryId: null,
    };
  }
  if (lower.startsWith('/category/')) {
    const rawId = normalized.slice('/category/'.length).split('/')[0] || '';
    const categoryId = rawId ? safeDecodeSegment(rawId) : null;
    return {
      isAdmin: false,
      adminSection: 'overview',
      route: categoryId ? 'category' : 'shop',
      productId: null,
      brandId: null,
      categoryId,
    };
  }
  const map: Record<string, CustomerRoute> = {
    '/': 'home',
    '/shop': 'shop',
    '/offers': 'offers',
    '/discounts': 'discounts',
    '/bundles': 'bundles',
    '/events': 'events',
    '/brands': 'brands',
    '/favorites': 'favorites',
    '/orders': 'orders',
    '/checkout': 'checkout',
    '/account': 'account',
    '/request': 'request',
    '/chat': 'chat',
    '/info': 'info',
  };
  return {
    isAdmin: false,
    adminSection: 'overview',
    route: map[lower] || 'home',
    productId: null,
    brandId: null,
    categoryId: null,
  };
}

export function PharmacyProvider({children}: {children: React.ReactNode}) {
  const initial = useMemo(() => pharmacyRepository.loadAll(), []);
  const initialRoute = useMemo(() => parseLocationPath(), []);

  const [locale, setLocaleState] = useState<Locale>('ar');
  const [isAdmin, setIsAdmin] = useState<boolean>(initialRoute.isAdmin);
  const [customerRoute, setCustomerRoute] = useState<CustomerRoute>(initialRoute.route);
  const [adminSection, setAdminSection] = useState<AdminSection>(initialRoute.adminSection);
  const [activeProductId, setActiveProductId] = useState<string | null>(initialRoute.productId);
  const [activeBrandId, setActiveBrandId] = useState<string | null>(initialRoute.brandId);
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(initialRoute.categoryId);
  const [catalogIntent, setCatalogIntent] = useState<CatalogFilterIntent>({});
  const [isRouteLoading, setIsRouteLoading] = useState(false);

  const [products, setProducts] = useState<Product[]>(initial.products);
  const [categories, setCategories] = useState<Category[]>(initial.categories);
  const [brands, setBrands] = useState<Brand[]>(initial.brands);
  const [promotions, setPromotions] = useState<Promotion[]>(initial.promotions);
  const [syncedPromotionsConfig, setSyncedPromotionsConfig] = useState<Promotion[]>([]);
  const [offers, setOffers] = useState<Offer[]>(initial.offers);
  const [banners, setBanners] = useState<PromoBanner[]>(initial.banners);
  const [galleryItems, setGalleryItems] = useState<GalleryItem[]>(initial.gallery);
  const [homeSections, setHomeSections] = useState<HomeSectionConfig[]>(initial.homeSections);
  const [topNavItems, setTopNavItems] = useState<TopNavItemConfig[]>(initial.topNavItems);
  const [promoCarouselItems, setPromoCarouselItems] = useState<PromoCarouselItem[]>(initial.promoCarouselItems);
  const [storefrontConfig, setStorefrontConfig] = useState<StorefrontConfig>(initial.storefrontConfig);
  const [categoryMeta, setCategoryMeta] = useState<CategoryMetaMap>(initial.categoryMeta);
  const [productMeta, setProductMeta] = useState<ProductMetaMap>(() => {
    try {
      const raw = window.localStorage.getItem('albasma_product_meta_v1');
      return raw ? (JSON.parse(raw) as ProductMetaMap) : {};
    } catch {
      return {};
    }
  });
  const [subcategoriesSheet, setSubcategoriesSheet] = useState<SubcategoryRecord[]>([]);
  const [brandsSheet, setBrandsSheet] = useState<Brand[]>([]);
  const [productRelations, setProductRelations] = useState<ProductRelation[]>([]);
  const [offerMeta, setOfferMeta] = useState<OfferMetaMap>(() => {
    try {
      const raw = window.localStorage.getItem('albasma_offer_meta_v1');
      return raw ? (JSON.parse(raw) as OfferMetaMap) : {};
    } catch {
      return {};
    }
  });
  const [promoStripItems, setPromoStripItems] = useState<PromoStripItem[]>(() => {
    try {
      const raw = window.localStorage.getItem('albasma_promo_strip_items_v1');
      return raw ? (JSON.parse(raw) as PromoStripItem[]) : [];
    } catch {
      return [];
    }
  });
  const [promoStripSettings, setPromoStripSettings] = useState<PromoStripSettings>(() => {
    try {
      const raw = window.localStorage.getItem('albasma_promo_strip_settings_v1');
      return raw ? {...DEFAULT_PROMO_STRIP_SETTINGS, ...(JSON.parse(raw) as Partial<PromoStripSettings>)} : DEFAULT_PROMO_STRIP_SETTINGS;
    } catch {
      return DEFAULT_PROMO_STRIP_SETTINGS;
    }
  });
  const [visualPublished, setVisualPublished] = useState<VisualStorefrontPayload>(() => {
    try {
      const raw = window.localStorage.getItem('albasma_visual_published_v1');
      return raw ? (JSON.parse(raw) as VisualStorefrontPayload) : emptyVisualStorefrontPayload();
    } catch {
      return emptyVisualStorefrontPayload();
    }
  });
  const [visualDraft, setVisualDraft] = useState<VisualStorefrontPayload>(() => {
    try {
      const raw = window.localStorage.getItem('albasma_visual_draft_v1');
      return raw ? (JSON.parse(raw) as VisualStorefrontPayload) : emptyVisualStorefrontPayload();
    } catch {
      return emptyVisualStorefrontPayload();
    }
  });
  const [visualVersions, setVisualVersions] = useState<VisualStorefrontVersion[]>(() => {
    try {
      const raw = window.localStorage.getItem('albasma_visual_versions_v1');
      return raw ? (JSON.parse(raw) as VisualStorefrontVersion[]) : [];
    } catch {
      return [];
    }
  });
  const [pendingChatAttachment, setPendingChatAttachment] = useState<ChatAttachmentRef | null>(null);
  const [pendingChatDraftText, setPendingChatDraftText] = useState<string>('');
  const [orders, setOrders] = useState<Order[]>(initial.orders);
  const [movements, setMovements] = useState<StockMovement[]>(initial.movements);
  const [requests, setRequests] = useState<MedicineRequest[]>(initial.requests);
  const [inquiries, setInquiries] = useState<ProductInquiry[]>(initial.inquiries);
  const [notifications, setNotifications] = useState<CustomerNotification[]>(initial.notifications);
  const [loyaltyConfig, setLoyaltyConfig] = useState<LoyaltyConfig>(initial.loyaltyConfig);
  const [loyaltyTransactions, setLoyaltyTransactions] = useState<LoyaltyTransaction[]>(initial.loyaltyTransactions);
  const [customerProfile, setCustomerProfile] = useState<CustomerProfile>(initial.customerProfile);
  const [recentlyViewed, setRecentlyViewed] = useState<string[]>(initial.recentlyViewed);
  const [settings, setSettings] = useState<PharmacySettings>(initial.settings);
  const [cart, setCart] = useState<CartItem[]>(initial.cart);
  const [favorites, setFavorites] = useState<string[]>(initial.favorites);
  const [shoppingMode, setShoppingModeState] = useState<ShoppingMode>(initial.shoppingMode);

  const [cartOpen, setCartOpen] = useState(false);
  const [cartBounceKey, setCartBounceKey] = useState(0);
  const [flyingItem, setFlyingItem] = useState<FlyingItemState | null>(null);
  const cartTargetRef = useRef<HTMLElement | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const prevUnlockedRef = useRef<{freeDelivery: boolean; minOrder: boolean}>({
    freeDelivery: false,
    minOrder: false,
  });

  const lastStorageWarnRef = useRef<number>(0);

  const [adminAuth, setAdminAuth] = useState<AdminAuthState>({status: 'checking'});
  const [mediaAssets, setMediaAssets] = useState<PublicMediaAsset[]>([]);
  const [remoteSync, setRemoteSync] = useState<RemoteSyncState>({
    mode: 'local',
    loading: false,
    catalogStatus: 'idle',
    error: null,
    lastSyncedAt: null,
    offersSheetExists: false,
    mediaSheetExists: false,
    gallerySyncedFromRemote: false,
    topNavSyncedFromRemote: false,
    brandsSyncedFromRemote: false,
  });

  // Persistence effects (void callbacks)
  useEffect(() => {
    pharmacyRepository.save('products', products);
  }, [products]);
  useEffect(() => {
    pharmacyRepository.save('categories', categories);
  }, [categories]);
  useEffect(() => {
    pharmacyRepository.save('brands', brands);
  }, [brands]);
  useEffect(() => {
    pharmacyRepository.save('promotions', promotions);
  }, [promotions]);
  useEffect(() => {
    pharmacyRepository.save('offers', offers);
  }, [offers]);
  useEffect(() => {
    pharmacyRepository.save('banners', banners);
  }, [banners]);
  useEffect(() => {
    pharmacyRepository.save('gallery', galleryItems);
  }, [galleryItems]);
  useEffect(() => {
    pharmacyRepository.save('homeSections', homeSections);
  }, [homeSections]);
  useEffect(() => {
    pharmacyRepository.save('topNavItems', topNavItems);
  }, [topNavItems]);
  useEffect(() => {
    pharmacyRepository.save('promoCarouselItems', promoCarouselItems);
  }, [promoCarouselItems]);
  useEffect(() => {
    pharmacyRepository.save('storefrontConfig', storefrontConfig);
  }, [storefrontConfig]);
  useEffect(() => {
    pharmacyRepository.save('categoryMeta', categoryMeta);
  }, [categoryMeta]);
  useEffect(() => {
    try { window.localStorage.setItem('albasma_product_meta_v1', JSON.stringify(productMeta)); } catch { /* ignore */ }
  }, [productMeta]);
  useEffect(() => {
    try { window.localStorage.setItem('albasma_offer_meta_v1', JSON.stringify(offerMeta)); } catch { /* ignore */ }
  }, [offerMeta]);
  useEffect(() => {
    try { window.localStorage.setItem('albasma_promo_strip_items_v1', JSON.stringify(promoStripItems)); } catch { /* ignore */ }
  }, [promoStripItems]);
  useEffect(() => {
    try { window.localStorage.setItem('albasma_promo_strip_settings_v1', JSON.stringify(promoStripSettings)); } catch { /* ignore */ }
  }, [promoStripSettings]);
  useEffect(() => {
    try { window.localStorage.setItem('albasma_visual_published_v1', JSON.stringify(visualPublished)); } catch { /* ignore */ }
  }, [visualPublished]);
  useEffect(() => {
    try { window.localStorage.setItem('albasma_visual_draft_v1', JSON.stringify(visualDraft)); } catch { /* ignore */ }
  }, [visualDraft]);
  useEffect(() => {
    try { window.localStorage.setItem('albasma_visual_versions_v1', JSON.stringify(visualVersions)); } catch { /* ignore */ }
  }, [visualVersions]);
  useEffect(() => {
    pharmacyRepository.save('orders', orders);
  }, [orders]);
  useEffect(() => {
    pharmacyRepository.save('movements', movements);
  }, [movements]);
  useEffect(() => {
    pharmacyRepository.save('requests', requests);
  }, [requests]);
  useEffect(() => {
    pharmacyRepository.save('inquiries', inquiries);
  }, [inquiries]);
  useEffect(() => {
    pharmacyRepository.save('notifications', notifications);
  }, [notifications]);
  useEffect(() => {
    pharmacyRepository.save('loyaltyConfig', loyaltyConfig);
  }, [loyaltyConfig]);
  useEffect(() => {
    pharmacyRepository.save('loyaltyTransactions', loyaltyTransactions);
  }, [loyaltyTransactions]);
  useEffect(() => {
    pharmacyRepository.save('customerProfile', customerProfile);
  }, [customerProfile]);
  useEffect(() => {
    pharmacyRepository.save('recentlyViewed', recentlyViewed);
  }, [recentlyViewed]);
  useEffect(() => {
    pharmacyRepository.save('settings', settings);
  }, [settings]);
  useEffect(() => {
    pharmacyRepository.save('cart', cart);
  }, [cart]);
  useEffect(() => {
    pharmacyRepository.save('favorites', favorites);
  }, [favorites]);
  useEffect(() => {
    pharmacyRepository.save('shoppingMode', shoppingMode);
  }, [shoppingMode]);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
  }, [locale]);

  // Apply dynamic Men / Women coordinated CSS theme variables smoothly
  useEffect(() => {
    const palette =
      shoppingMode === 'women'
        ? settings.womenTheme || DEFAULT_WOMEN_THEME
        : settings.menTheme || DEFAULT_MEN_THEME;
    const root = document.documentElement;
    root.dataset.shoppingMode = shoppingMode;
    root.style.setProperty('--theme-primary', palette.primary);
    root.style.setProperty('--theme-primary-hover', palette.primaryHover);
    root.style.setProperty('--theme-soft', palette.soft);
    root.style.setProperty('--theme-accent', palette.accent);
    root.style.setProperty('--theme-accent-soft', palette.accentSoft);
    root.style.setProperty('--theme-canvas-tint', palette.canvasTint);
    root.style.setProperty('--theme-border-tint', palette.borderTint);
  }, [shoppingMode, settings.menTheme, settings.womenTheme]);

  // Apply unified StorefrontConfig CSS tokens globally (only overrides defaults cleanly)
  useEffect(() => {
    const root = document.documentElement;
    const cfg = storefrontConfig;
    const fontMap: Record<StorefrontConfig['fontFamily'], string> = {
      Tajawal: '"Tajawal", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      Cairo: '"Cairo", "Tajawal", system-ui, sans-serif',
      'IBM Plex Sans Arabic': '"IBM Plex Sans Arabic", "Tajawal", system-ui, sans-serif',
      system: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    };
    const shadowMap: Record<StorefrontConfig['shadowLevel'], string> = {
      none: 'none',
      sm: '0 1px 2px rgba(15, 36, 51, 0.06)',
      md: '0 6px 18px rgba(15, 36, 51, 0.10)',
    };
    root.style.setProperty('--sf-primary', cfg.primaryColor);
    root.style.setProperty('--sf-primary-hover', cfg.primaryHoverColor);
    root.style.setProperty('--sf-secondary', cfg.secondaryColor);
    root.style.setProperty('--sf-accent', cfg.accentColor);
    root.style.setProperty('--sf-bg', cfg.backgroundColor);
    root.style.setProperty('--sf-surface', cfg.surfaceColor);
    root.style.setProperty('--sf-text', cfg.textColor);
    root.style.setProperty('--sf-muted', cfg.mutedTextColor);
    root.style.setProperty('--sf-btn-bg', cfg.buttonBgColor);
    root.style.setProperty('--sf-btn-text', cfg.buttonTextColor);
    root.style.setProperty('--sf-border', cfg.borderColor);
    root.style.setProperty('--sf-radius', `${cfg.borderRadiusPx}px`);
    root.style.setProperty('--sf-shadow', shadowMap[cfg.shadowLevel] || shadowMap.sm);
    root.style.setProperty('--sf-font', fontMap[cfg.fontFamily] || fontMap.Tajawal);
    root.style.setProperty('--sf-heading-size', `${cfg.headingSizePx}px`);
    root.style.setProperty('--sf-body-size', `${cfg.bodySizePx}px`);
    root.style.setProperty('--sf-header-h', `${cfg.headerHeightPx}px`);
    root.style.setProperty('--sf-logo-h', `${cfg.logoSizePx}px`);
    root.style.setProperty('--sf-cat-icon', `${cfg.categoryIconSizePx}px`);
    root.style.setProperty('--sf-cat-width', `${cfg.categoryCardWidthPx}px`);
    root.style.setProperty('--sf-card-width', `${cfg.productCardWidthPx}px`);
    root.style.setProperty('--sf-card-img-h', `${cfg.productImageHeightPx}px`);
    root.style.setProperty('--sf-promo-h', `${cfg.promoHeightPx}px`);
    root.style.setProperty('--sf-btn-h', `${cfg.buttonHeightPx}px`);
    root.style.setProperty('--sf-section-py', `${cfg.sectionPaddingYPx}px`);
    root.style.setProperty('--sf-section-gap', `${cfg.sectionGapPx}px`);
    if (cfg.primaryColor && cfg.primaryColor !== DEFAULT_STOREFRONT_CONFIG.primaryColor) {
      root.style.setProperty('--theme-primary', cfg.primaryColor);
      root.style.setProperty('--theme-primary-hover', cfg.primaryHoverColor);
    }
    if (cfg.accentColor && cfg.accentColor !== DEFAULT_STOREFRONT_CONFIG.accentColor) {
      root.style.setProperty('--theme-accent', cfg.accentColor);
    }
    if (cfg.backgroundColor && cfg.backgroundColor !== DEFAULT_STOREFRONT_CONFIG.backgroundColor) {
      root.style.setProperty('--theme-canvas-tint', cfg.backgroundColor);
    }
  }, [storefrontConfig]);

  useEffect(() => {
    const onPop = () => {
      const parsed = parseLocationPath();
      setIsAdmin(parsed.isAdmin);
      setAdminSection(parsed.adminSection);
      setCustomerRoute(parsed.route);
      setActiveProductId(parsed.productId);
      setActiveBrandId(parsed.brandId);
      setActiveCategoryId(parsed.categoryId);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const notify = useCallback((message: string, tone: ToastItem['tone'] = 'success') => {
    const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), {id, message, tone}]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // Show clear Arabic warning if browser localStorage quota is exceeded or unavailable
  useEffect(() => {
    pharmacyRepository.setStorageErrorHandler((_key, isQuota) => {
      const now = Date.now();
      if (now - lastStorageWarnRef.current < 4000) return;
      lastStorageWarnRef.current = now;
      notify(
        isQuota
          ? 'مساحة التخزين المحلي في المتصفح ممتلئة! تعذّر حفظ بعض التعديلات أو الصور. حاول تقليل حجم الصور المرفوعة أو إزالة الصور الكبيرة.'
          : 'تعذّر حفظ البيانات محلياً في المتصفح (قد يكون وضع التصفح الخاص مفعّلاً أو التخزين المحلي معطلاً).',
        'warning',
      );
    });
    return () => pharmacyRepository.setStorageErrorHandler(null);
  }, [notify]);

  const handleAdminApiError = useCallback(
    (err: unknown, fallbackMessage: string) => {
      if (err instanceof ApiClientError) {
        if (err.status === 401) {
          setAdminAuth({status: 'unauthenticated'});
          notify('انتهت جلسة المشرف. يرجى تسجيل الدخول مجدداً.', 'warning');
          return;
        }
        if (err.code === 'ADMIN_NOT_CONFIGURED') {
          setAdminAuth({status: 'unconfigured'});
          notify('يلزم إعداد أسرار الإدارة (ADMIN_SECRET و SESSION_SECRET) على الخادم.', 'warning');
          return;
        }
        notify(err.message || fallbackMessage, 'warning');
        return;
      }
      notify(fallbackMessage, 'warning');
    },
    [notify],
  );

  const applyMediaHydration = useCallback(
    (activeMedia: PublicMediaAsset[]) => {
      if (activeMedia.length === 0) return;
      const byEntity = new Map<string, PublicMediaAsset[]>();
      for (const item of activeMedia) {
        const key = `${item.entityType}:${item.entityId}`;
        const list = byEntity.get(key) || [];
        list.push(item);
        byEntity.set(key, list);
      }
      for (const list of byEntity.values()) {
        list.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
      }

      setProducts((prev) =>
        prev.map((p) => {
          const urls = (byEntity.get(`product:${p.id}`) || []).map((m) => m.imageUrl).filter(Boolean);
          if (urls.length === 0) return p;
          const primary = resolveProductPrimaryImage(p.image, urls);
          const mergedGallery = Array.from(new Set([primary, ...urls, ...(p.images || [])].filter(Boolean)));
          return {...p, image: primary, images: mergedGallery};
        }),
      );

      setCategories((prev) =>
        prev.map((c) => {
          if (c.image) return c;
          const urls = (byEntity.get(`category:${c.id}`) || []).map((m) => m.imageUrl).filter(Boolean);
          return urls.length > 0 ? {...c, image: urls[0]} : c;
        }),
      );

      setOffers((prev) =>
        prev.map((o) => {
          const urls = (byEntity.get(`promotion:${o.id}`) || []).map((m) => m.imageUrl).filter(Boolean);
          return urls.length > 0 ? {...o, image: urls[0]} : o;
        }),
      );

      setPromotions((prev) =>
        prev.map((p) => {
          const urls = (byEntity.get(`promotion:${p.id}`) || []).map((m) => m.imageUrl).filter(Boolean);
          return urls.length > 0 ? {...p, image: urls[0]} : p;
        }),
      );

      setBanners((prev) =>
        prev.map((b) => {
          const urls = (byEntity.get(`banner:${b.id}`) || []).map((m) => m.imageUrl).filter(Boolean);
          return urls.length > 0 ? {...b, image: urls[0]} : b;
        }),
      );

      // Hydrate gallery images stored in Google Drive as banner assets with entityId prefix "gal-".
      // Never override authoritative gallery metadata (visible/archived/order/title/description).
      const remoteGalleryMedia = activeMedia
        .filter((m) => m.entityType === 'banner' && String(m.entityId || '').startsWith('gal-') && m.imageUrl)
        .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
      if (remoteGalleryMedia.length > 0) {
        setGalleryItems((prev) => {
          const next = [...prev];
          const indexById = new Map(next.map((item, idx) => [item.id, idx]));
          const latestByEntity = new Map<string, PublicMediaAsset>();
          for (const asset of remoteGalleryMedia) {
            latestByEntity.set(asset.entityId, asset);
          }
          for (const [entityId, asset] of latestByEntity.entries()) {
            const existingIdx = indexById.get(entityId);
            if (existingIdx !== undefined) {
              const cur = next[existingIdx];
              // Preserve archived/hidden flags and custom metadata; only backfill missing imageUrl or mediaId
              if (!cur.imageUrl || !cur.mediaId) {
                next[existingIdx] = {
                  ...cur,
                  imageUrl: cur.imageUrl || asset.imageUrl,
                  mediaId: cur.mediaId || asset.id,
                };
              }
            } else {
              next.push({
                id: entityId,
                titleAr: 'صورة من الصيدلية',
                titleEn: 'Pharmacy photo',
                descriptionAr: '',
                descriptionEn: '',
                imageUrl: asset.imageUrl,
                category: 'other',
                order: asset.sortOrder || next.length + 1,
                visible: true,
                archived: false,
                mediaId: asset.id,
                createdAt: new Date().toISOString(),
              });
            }
          }
          return next.sort((a, b) => (a.order || 0) - (b.order || 0));
        });
      }

      // Backfill brand images stored in Google Drive as banner assets with entityId prefix "brand-img-".
      // Never overwrite an existing brand.logo URL.
      setBrands((prev) => mergeBrandMediaBackfill(prev, activeMedia));

      const logoAssets = activeMedia
        .filter((m) => m.entityType === 'logo' && m.imageUrl)
        .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
      if (logoAssets.length > 0) {
        const latestLogo = logoAssets[logoAssets.length - 1].imageUrl;
        setSettings((prev) => (prev.logoUrl ? prev : {...prev, logoUrl: latestLogo}));
      }
    },
    [],
  );

  const refreshPublicCatalog = useCallback(async () => {
    setRemoteSync((prev) => ({
      ...prev,
      catalogStatus: 'loading',
    }));
    try {
      const res = await fetchPublicCatalog();
      if (!res.ok || !res.data) {
        setRemoteSync((prev) => ({
          ...prev,
          catalogStatus: 'error',
          error: 'استجابة كتالوج المتجر غير مكتملة. يرجى المحاولة مجدداً.',
        }));
        return;
      }
      const remoteProducts = Array.isArray(res.data.products) ? res.data.products : [];
      const remoteCategories = Array.isArray(res.data.categories) ? res.data.categories : [];
      const remoteOffers = Array.isArray(res.data.offers) ? res.data.offers : [];
      const remoteSettings = Array.isArray(res.data.settings) ? res.data.settings : [];
      const remoteMedia = Array.isArray(res.data.media) ? res.data.media : [];
      const remoteSubcategoriesSheet = Array.isArray(res.data.subcategories)
        ? res.data.subcategories
        : [];
      const remoteBrandsSheetRows = Array.isArray(res.data.brands) ? res.data.brands : [];
      const remoteProductRelations = Array.isArray(res.data.productRelations)
        ? res.data.productRelations
        : [];
      setSubcategoriesSheet(remoteSubcategoriesSheet);
      setProductRelations(remoteProductRelations);
      const mappedBrandsSheet: Brand[] = remoteBrandsSheetRows.map((b) => ({
        id: String(b.id || '').trim(),
        name: String(b.name || '').trim(),
        nameAr: String(b.name || '').trim(),
        logo: b.logoUrl || '',
        coverImageUrl: b.coverImageUrl || '',
        descriptionAr: String(b.description || '').trim(),
        descriptionEn: String(b.description || '').trim(),
        sortOrder: Number.isFinite(Number(b.sortOrder)) ? Number(b.sortOrder) : 0,
        featured: false,
        active: b.active !== false,
        createdAt: b.createdAt || '',
        updatedAt: b.updatedAt || '',
      })).filter((b) => Boolean(b.id && b.name));
      setBrandsSheet(mappedBrandsSheet);
      const remoteGallery = parseGalleryItemsSetting(remoteSettings);
      const remoteTopNav = parseTopNavItemsSetting(remoteSettings);
      const remoteBrands = parseBrandsSetting(remoteSettings);
      const remotePromoCarousel = parsePromoCarouselItemsSetting(remoteSettings);
      const remoteStorefront = parseStorefrontConfigSetting(remoteSettings);
      const remoteGiftPoints = parseGiftPointsConfigSetting(remoteSettings);
      const remoteCategoryMeta = parseCategoryMetaSetting(remoteSettings);
      const remoteProductMeta = parseProductMetaSetting(remoteSettings);
      const remoteOfferMeta = parseOfferMetaSetting(remoteSettings);
      const remotePromoStripItems = parsePromoStripItemsSetting(remoteSettings);
      const remotePromoStripSettings = parsePromoStripSettingsSetting(remoteSettings);
      const remoteVisualPublished = parseVisualStorefrontSetting(remoteSettings, 'storefrontPublished');
      const remotePromoConfig = parsePromotionsConfigSetting(remoteSettings);

      const effectiveProdMeta = remoteProductMeta ?? productMeta;
      setProducts((prev) => {
        const byId = new Map(prev.map((p) => [p.id, p]));
        return remoteProducts.map((row) =>
          applyProductMetaToProduct(
            mapSheetProductToFrontend(row, byId.get(String(row.id || ''))),
            effectiveProdMeta,
          ),
        );
      });
      setCategories((prev) => {
        const byId = new Map(prev.map((c) => [c.id, c]));
        return remoteCategories.map((row, idx) => {
          const base = mapSheetCategoryToFrontend(row, byId.get(String(row.id || '')), idx);
          const meta = remoteCategoryMeta?.[base.id];
          if (!meta) return base;
          return {
            ...base,
            image: base.image || meta.image || '',
            descriptionAr: base.descriptionAr || meta.descriptionAr || '',
            descriptionEn: base.descriptionEn || meta.descriptionEn || '',
            subcategories: base.subcategories.map((sub) => {
              const sm = meta.subcategories?.[sub.id];
              return sm
                ? {
                    ...sub,
                    nameAr: sm.nameAr || sub.nameAr,
                    nameEn: sm.nameEn || sub.nameEn,
                    image: sm.image || sub.image || '',
                    active: sm.active !== undefined ? sm.active : sub.active,
                  }
                : sub;
            }),
          };
        });
      });
      const effectiveOfferMeta = remoteOfferMeta ?? offerMeta;
      setOffers((prev) => {
        const byId = new Map(prev.map((o) => [o.id, o]));
        return remoteOffers.map((row) => {
          const base = mapSheetOfferToFrontend(row, byId.get(String(row.id || '')));
          const om = effectiveOfferMeta[base.id];
          return om
            ? {
                ...base,
                giftPointsEnabled: om.giftPointsEnabled ?? base.giftPointsEnabled,
                giftPointsValue: om.giftPointsValue ?? base.giftPointsValue,
                image: om.image || base.image,
              }
            : base;
        });
      });
      setSyncedPromotionsConfig(remotePromoConfig);
      if (remoteSettings.length > 0) {
        setSettings((prev) => mergeSheetSettings(remoteSettings, prev));
      }
      setGalleryItems((prev) => resolveSyncedSettingUpdate(remoteGallery, prev));
      setTopNavItems((prev) => resolveSyncedSettingUpdate(remoteTopNav, prev));
      setBrands((prev) => {
        const base = resolveSyncedSettingUpdate(remoteBrands, prev);
        if (mappedBrandsSheet.length === 0) return base;
        const sheetById = new Map(mappedBrandsSheet.map((b) => [b.id, b]));
        const merged = base.map((b) => {
          const sb = sheetById.get(b.id);
          if (!sb) return b;
          sheetById.delete(b.id);
          return {
            ...b,
            coverImageUrl: sb.coverImageUrl || b.coverImageUrl || '',
            logo: b.logo || sb.logo || '',
            sortOrder: sb.sortOrder ?? b.sortOrder,
          };
        });
        return [...merged, ...Array.from(sheetById.values())].sort(
          (a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999),
        );
      });
      setPromoCarouselItems((prev) => resolveSyncedSettingUpdate(remotePromoCarousel, prev));
      if (remoteStorefront !== null) {
        setStorefrontConfig((prev) => ({
          ...prev,
          ...remoteStorefront,
          sectionVisibility: {
            ...prev.sectionVisibility,
            ...(remoteStorefront.sectionVisibility || {}),
          },
        }));
      }
      if (remoteGiftPoints !== null) {
        setLoyaltyConfig((prev) => ({
          ...prev,
          ...remoteGiftPoints,
        }));
      }
      setCategoryMeta((prev) => resolveSyncedSettingUpdate(remoteCategoryMeta, prev));
      setProductMeta((prev) => resolveSyncedSettingUpdate(remoteProductMeta, prev));
      setOfferMeta((prev) => resolveSyncedSettingUpdate(remoteOfferMeta, prev));
      setPromoStripItems((prev) => resolveSyncedSettingUpdate(remotePromoStripItems, prev));
      if (remotePromoStripSettings !== null) {
        setPromoStripSettings(remotePromoStripSettings);
      }
      if (remoteVisualPublished !== null) {
        setVisualPublished(remoteVisualPublished);
      }
      setMediaAssets(remoteMedia);
      applyMediaHydration(remoteMedia);
      setRemoteSync((prev) => ({
        ...prev,
        mode: 'remote',
        catalogStatus: 'loaded',
        error: null,
        lastSyncedAt: new Date().toISOString(),
        gallerySyncedFromRemote: remoteGallery !== null,
        topNavSyncedFromRemote: remoteTopNav !== null,
        brandsSyncedFromRemote: remoteBrands !== null,
        promoCarouselSyncedFromRemote: remotePromoCarousel !== null,
        storefrontSyncedFromRemote: remoteStorefront !== null,
        giftPointsSyncedFromRemote: remoteGiftPoints !== null,
        categoryMetaSyncedFromRemote: remoteCategoryMeta !== null,
      }));
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'BACKEND_UNAVAILABLE') {
        // Expected on static hosting (e.g. GitHub Pages) or Vite dev without Worker
        setRemoteSync((prev) => ({...prev, mode: 'local', catalogStatus: 'unavailable', error: null}));
      } else {
        // Surface temporary upstream failures cleanly without fabricating a fallback WhatsApp number
        const message =
          err instanceof ApiClientError
            ? err.message
            : 'تعذّر تحميل إعدادات المتجر المركزية مؤقتاً. حاول تحديث الصفحة.';
        setRemoteSync((prev) => ({...prev, catalogStatus: 'error', error: message}));
      }
    }
  }, [applyMediaHydration]);

  const refreshAdminData = useCallback(async () => {
    setRemoteSync((prev) => ({...prev, loading: true, error: null}));
    try {
      const [prodRes, catRes, offRes, setRes, mediaRes] = await Promise.all([
        listAdminProducts(),
        listAdminCategories(),
        listAdminOffers(),
        listAdminSettings(),
        listAdminMedia().catch(() => ({ ok: true, data: [] as AdminMediaAsset[], exists: false })),
      ]);

      const remoteProducts = Array.isArray(prodRes.data) ? prodRes.data : [];
      const remoteCategories = Array.isArray(catRes.data) ? catRes.data : [];
      const remoteOffers = Array.isArray(offRes.data) ? offRes.data : [];
      const remoteSettings = Array.isArray(setRes.data) ? setRes.data : [];
      const remoteMediaAll = Array.isArray(mediaRes.data) ? mediaRes.data : [];
      const activeRemoteMedia: PublicMediaAsset[] = remoteMediaAll
        .filter((m) => m.active !== false && Boolean(m.imageUrl))
        .map((m) => ({
          id: m.id,
          imageUrl: m.imageUrl,
          entityType: m.entityType,
          entityId: m.entityId,
          sortOrder: Number(m.sortOrder) || 0,
        }));

      setProducts((prev) => {
        const byId = new Map(prev.map((p) => [p.id, p]));
        return remoteProducts.map((row) => mapSheetProductToFrontend(row, byId.get(String(row.id || ''))));
      });
      setCategories((prev) => {
        const byId = new Map(prev.map((c) => [c.id, c]));
        return remoteCategories.map((row, idx) =>
          mapSheetCategoryToFrontend(row, byId.get(String(row.id || '')), idx),
        );
      });
      setOffers((prev) => {
        const byId = new Map(prev.map((o) => [o.id, o]));
        return remoteOffers.map((row) => mapSheetOfferToFrontend(row, byId.get(String(row.id || ''))));
      });
      if (remoteSettings.length > 0) {
        setSettings((prev) => mergeSheetSettings(remoteSettings, prev));
      }
      const remoteGallery = parseGalleryItemsSetting(remoteSettings);
      const remoteTopNav = parseTopNavItemsSetting(remoteSettings);
      const remoteBrands = parseBrandsSetting(remoteSettings);
      const remotePromoCarousel = parsePromoCarouselItemsSetting(remoteSettings);
      const remoteStorefront = parseStorefrontConfigSetting(remoteSettings);
      const remoteGiftPoints = parseGiftPointsConfigSetting(remoteSettings);
      const remoteCategoryMeta = parseCategoryMetaSetting(remoteSettings);
      const remoteProductMeta = parseProductMetaSetting(remoteSettings);
      const remoteOfferMeta = parseOfferMetaSetting(remoteSettings);
      const remotePromoStripItems = parsePromoStripItemsSetting(remoteSettings);
      const remotePromoStripSettings = parsePromoStripSettingsSetting(remoteSettings);
      const remoteVisualPublished = parseVisualStorefrontSetting(remoteSettings, 'storefrontPublished');
      const remoteVisualDraft = parseVisualStorefrontSetting(remoteSettings, 'storefrontDraft');
      const remoteVisualVersions = parseStorefrontVersionsSetting(remoteSettings);
      setGalleryItems((prev) => resolveSyncedSettingUpdate(remoteGallery, prev));
      setTopNavItems((prev) => resolveSyncedSettingUpdate(remoteTopNav, prev));
      setBrands((prev) => resolveSyncedSettingUpdate(remoteBrands, prev));
      setPromoCarouselItems((prev) => resolveSyncedSettingUpdate(remotePromoCarousel, prev));
      if (remoteStorefront !== null) {
        setStorefrontConfig((prev) => ({
          ...prev,
          ...remoteStorefront,
          sectionVisibility: {
            ...prev.sectionVisibility,
            ...(remoteStorefront.sectionVisibility || {}),
          },
        }));
      }
      if (remoteGiftPoints !== null) {
        setLoyaltyConfig((prev) => ({
          ...prev,
          ...remoteGiftPoints,
        }));
      }
      setCategoryMeta((prev) => resolveSyncedSettingUpdate(remoteCategoryMeta, prev));
      setProductMeta((prev) => resolveSyncedSettingUpdate(remoteProductMeta, prev));
      setOfferMeta((prev) => resolveSyncedSettingUpdate(remoteOfferMeta, prev));
      setPromoStripItems((prev) => resolveSyncedSettingUpdate(remotePromoStripItems, prev));
      if (remotePromoStripSettings !== null) setPromoStripSettings(remotePromoStripSettings);
      if (remoteVisualPublished !== null) setVisualPublished(remoteVisualPublished);
      if (remoteVisualDraft !== null) setVisualDraft(remoteVisualDraft);
      else if (remoteVisualPublished !== null) setVisualDraft(remoteVisualPublished);
      if (remoteVisualVersions !== null) setVisualVersions(remoteVisualVersions);
      if (remoteProductMeta) {
        setProducts((prev) => prev.map((p) => applyProductMetaToProduct(p, remoteProductMeta)));
      }
      if (remoteOfferMeta) {
        setOffers((prev) =>
          prev.map((o) => {
            const om = remoteOfferMeta[o.id];
            return om
              ? {
                  ...o,
                  giftPointsEnabled: om.giftPointsEnabled ?? o.giftPointsEnabled,
                  giftPointsValue: om.giftPointsValue ?? o.giftPointsValue,
                  image: om.image || o.image,
                }
              : o;
          }),
        );
      }
      if (remoteCategoryMeta) {
        setCategories((prev) =>
          prev.map((cat) => {
            const meta = remoteCategoryMeta[cat.id];
            if (!meta) return cat;
            return {
              ...cat,
              image: cat.image || meta.image || '',
              descriptionAr: cat.descriptionAr || meta.descriptionAr || '',
              descriptionEn: cat.descriptionEn || meta.descriptionEn || '',
              subcategories: cat.subcategories.map((sub) => {
                const sm = meta.subcategories?.[sub.id];
                return sm
                  ? {
                      ...sub,
                      nameAr: sm.nameAr || sub.nameAr,
                      nameEn: sm.nameEn || sub.nameEn,
                      image: sm.image || sub.image || '',
                      active: sm.active !== undefined ? sm.active : sub.active,
                    }
                  : sub;
              }),
            };
          }),
        );
      }
      setMediaAssets(activeRemoteMedia);
      applyMediaHydration(activeRemoteMedia);

      setRemoteSync({
        mode: 'remote',
        loading: false,
        catalogStatus: 'loaded',
        error: null,
        lastSyncedAt: new Date().toISOString(),
        offersSheetExists: Boolean(offRes.exists),
        mediaSheetExists: Boolean(mediaRes.exists),
        gallerySyncedFromRemote: remoteGallery !== null,
        topNavSyncedFromRemote: remoteTopNav !== null,
        brandsSyncedFromRemote: remoteBrands !== null,
        promoCarouselSyncedFromRemote: remotePromoCarousel !== null,
        storefrontSyncedFromRemote: remoteStorefront !== null,
        giftPointsSyncedFromRemote: remoteGiftPoints !== null,
        categoryMetaSyncedFromRemote: remoteCategoryMeta !== null,
      });
    } catch (err) {
      const message =
        err instanceof ApiClientError ? err.message : 'تعذّرت مزامنة البيانات من Google Sheets.';
      setRemoteSync((prev) => ({...prev, loading: false, error: message}));
      handleAdminApiError(err, message);
    }
  }, [applyMediaHydration, handleAdminApiError]);

  const uploadMediaAsset = useCallback(
    async (input: {
      file: File;
      entityType: MediaEntityType;
      entityId: string;
      sortOrder?: number;
      preserveTransparency?: boolean;
      maxDimension?: number;
    }): Promise<AdminMediaAsset | null> => {
      try {
        const compressed = await compressImageForUpload(input.file, {
          maxDimension: input.maxDimension ?? (input.entityType === 'logo' ? 640 : 1200),
          preserveTransparency: input.preserveTransparency ?? input.entityType === 'logo',
        });
        const res = await uploadAdminMedia({
          entityType: input.entityType,
          entityId: input.entityId,
          mimeType: compressed.mimeType,
          dataBase64: compressed.base64,
          sortOrder: input.sortOrder ?? 0,
        });
        const uploaded = res.data;
        if (!uploaded || !uploaded.imageUrl) {
          notify('تعذّر استلام رابط الصورة من Google Drive.', 'warning');
          return null;
        }
        setMediaAssets((prev) => {
          const withoutDup = prev.filter((m) => m.id !== uploaded.id);
          return [
            ...withoutDup,
            {
              id: uploaded.id,
              imageUrl: uploaded.imageUrl,
              entityType: uploaded.entityType,
              entityId: uploaded.entityId,
              sortOrder: uploaded.sortOrder || 0,
            },
          ];
        });
        setRemoteSync((prev) => ({
          ...prev,
          mediaSheetExists: true,
          lastSyncedAt: new Date().toISOString(),
        }));
        notify(
          uploaded.deduplicated
            ? 'الصورة مرفوعة مسبقاً وتم استخدام النسخة المحفوظة في Google Drive.'
            : 'تم رفع الصورة إلى Google Drive بنجاح.',
          uploaded.deduplicated ? 'info' : 'success',
        );
        return uploaded;
      } catch (err) {
        if (err instanceof ImageValidationError) {
          notify(err.message, 'warning');
          return null;
        }
        handleAdminApiError(err, 'تعذّر رفع الصورة إلى Google Drive.');
        return null;
      }
    },
    [handleAdminApiError, notify],
  );

  const archiveMediaAsset = useCallback(
    async (mediaId: string): Promise<boolean> => {
      if (adminAuth.status !== 'authenticated') return false;
      try {
        await archiveAdminMedia(mediaId);
        setMediaAssets((prev) => prev.filter((m) => m.id !== mediaId));
        setRemoteSync((prev) => ({...prev, lastSyncedAt: new Date().toISOString()}));
        notify('تمت أرشفة سجل الصورة (active = false) مع الاحتفاظ بالملف في Drive.', 'info');
        return true;
      } catch (err) {
        handleAdminApiError(err, 'تعذّرت أرشفة سجل الصورة.');
        return false;
      }
    },
    [adminAuth.status, handleAdminApiError, notify],
  );

  const checkAdminSession = useCallback(async () => {
    setAdminAuth({status: 'checking'});
    try {
      const res = await fetchAdminSession();
      if (!res.configured) {
        setAdminAuth({status: 'unconfigured'});
        return;
      }
      if (res.authenticated) {
        setAdminAuth({status: 'authenticated', expiresAt: res.expiresAt});
      } else {
        setAdminAuth({status: 'unauthenticated'});
      }
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'BACKEND_UNAVAILABLE') {
        setAdminAuth({status: 'unavailable'});
      } else {
        setAdminAuth({status: 'unauthenticated'});
      }
    }
  }, []);

  const loginAdmin = useCallback(async (passcode: string): Promise<{ok: boolean; message?: string}> => {
    try {
      const res = await loginAdminRequest(passcode);
      if (res.authenticated) {
        setAdminAuth({status: 'authenticated', expiresAt: res.expiresAt});
        return {ok: true};
      }
      return {ok: false, message: 'تعذّر تسجيل الدخول.'};
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.code === 'ADMIN_NOT_CONFIGURED') {
          setAdminAuth({status: 'unconfigured'});
        }
        return {ok: false, message: err.message};
      }
      return {ok: false, message: 'تعذّر الاتصال بالخادم.'};
    }
  }, []);

  const logoutAdmin = useCallback(async () => {
    try {
      await logoutAdminRequest();
    } catch {
      // Clear local session state even if network fails
    }
    if (remoteSync.mode === 'remote') {
      // Keep public pharmacy WhatsApp number intact; only clear admin-only phone and address.
      setSettings((prev) => ({...prev, phone: '', address: ''}));
    }
    setAdminAuth({status: 'unauthenticated'});
    notify('تم تسجيل الخروج من لوحة الإدارة.', 'info');
  }, [notify, remoteSync.mode]);

  // Initial public catalog sync on mount (gracefully keeps local mode on GitHub Pages)
  useEffect(() => {
    void refreshPublicCatalog();
  }, [refreshPublicCatalog]);

  // Verify admin session whenever entering /admin
  useEffect(() => {
    if (isAdmin && adminAuth.status === 'checking') {
      void checkAdminSession();
    }
  }, [isAdmin, adminAuth.status, checkAdminSession]);

  // Load central Google Sheets data once authenticated
  useEffect(() => {
    if (isAdmin && adminAuth.status === 'authenticated') {
      void refreshAdminData();
    }
  }, [isAdmin, adminAuth.status, refreshAdminData]);

  const pushCustomerNotification = useCallback(
    (n: Omit<CustomerNotification, 'id' | 'createdAt' | 'read'>) => {
      const next: CustomerNotification = {
        ...n,
        id: `ntf-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        createdAt: new Date().toISOString(),
        read: false,
      };
      setNotifications((prev) => [next, ...prev.slice(0, 19)]);
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification(n.titleAr, {body: n.messageAr});
        } catch {
          // Ignore browser notification restrictions
        }
      }
    },
    [],
  );

  const requestBrowserNotificationPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      notify('تم تفعيل إشعارات المتصفح لهذه الجلسة.', 'success');
    } else {
      notify('لم يتم تفعيل إشعارات المتصفح.', 'info');
    }
    return perm;
  }, [notify]);

  const markNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({...n, read: true})));
  }, []);

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications],
  );

  const loyaltySnapshot = useMemo(
    () =>
      computeLoyaltySnapshot(
        orders,
        loyaltyConfig,
        customerProfile.bonusPoints,
        customerProfile.redeemedPoints,
      ),
    [orders, loyaltyConfig, customerProfile.bonusPoints, customerProfile.redeemedPoints],
  );

  const smartCart = useMemo(
    () =>
      calculateSmartCart({
        cart,
        products,
        promotions,
        settings,
        deliveryMethod: 'delivery',
        validOrdersCount: loyaltySnapshot.validOrderCount,
        customerTier: loyaltySnapshot.tier,
      }),
    [cart, products, promotions, settings, loyaltySnapshot.validOrderCount, loyaltySnapshot.tier],
  );

  // Celebrate unlocking Free Delivery or Min-Order Discount dynamically!
  useEffect(() => {
    if (smartCart.lines.length === 0) {
      prevUnlockedRef.current = {freeDelivery: false, minOrder: false};
      return;
    }
    if (smartCart.freeDeliveryUnlocked && !prevUnlockedRef.current.freeDelivery) {
      notify(settings.freeDeliveryUnlockedMsgAr || 'ممتاز! حصلت على التوصيل المجاني 🎉', 'celebrate');
    }
    if (smartCart.minOrderUnlocked && !prevUnlockedRef.current.minOrder) {
      notify(
        (settings.minOrderUnlockedMsgAr || 'تهانينا! تم تفعيل خصم {percent}% على الطلب.').replace(
          '{percent}',
          String(smartCart.minOrderDiscountPercent),
        ),
        'celebrate',
      );
    }
    prevUnlockedRef.current = {
      freeDelivery: smartCart.freeDeliveryUnlocked,
      minOrder: smartCart.minOrderUnlocked,
    };
  }, [
    smartCart.lines.length,
    smartCart.freeDeliveryUnlocked,
    smartCart.minOrderUnlocked,
    smartCart.minOrderDiscountPercent,
    settings.freeDeliveryUnlockedMsgAr,
    settings.minOrderUnlockedMsgAr,
    notify,
  ]);

  const registerCartTarget = useCallback((el: HTMLElement | null) => {
    cartTargetRef.current = el;
  }, []);

  const triggerFlyingAnimation = useCallback((image: string, originEl?: HTMLElement | null) => {
    if (!originEl || !cartTargetRef.current) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const from = originEl.getBoundingClientRect();
    const to = cartTargetRef.current.getBoundingClientRect();
    if (to.width === 0 && to.height === 0) return;
    const id = Date.now();
    setFlyingItem({
      id,
      image,
      startX: from.left + from.width / 2,
      startY: from.top + from.height / 2,
      endX: to.left + to.width / 2,
      endY: to.top + to.height / 2,
    });
    window.setTimeout(() => {
      setFlyingItem((cur) => (cur?.id === id ? null : cur));
    }, 620);
  }, []);

  const triggerBriefTransition = useCallback(() => {
    setIsRouteLoading(true);
    window.setTimeout(() => setIsRouteLoading(false), 150);
  }, []);

  const navigateCustomer = useCallback(
    (
      route: CustomerRoute,
      opts?: {productId?: string; brandId?: string; categoryId?: string; filter?: CatalogFilterIntent},
    ) => {
      setIsAdmin(false);
      setCustomerRoute(route);
      if (opts?.productId !== undefined) setActiveProductId(opts.productId);
      if (opts?.brandId !== undefined) setActiveBrandId(opts.brandId);
      if (opts?.categoryId !== undefined) setActiveCategoryId(opts.categoryId);
      if (opts?.filter) setCatalogIntent(opts.filter);
      else if (route !== 'shop') setCatalogIntent({});

      const path =
        route === 'home'
          ? '/'
          : route === 'product' && opts?.productId
          ? `/product/${opts.productId}`
          : route === 'brand' && opts?.brandId
          ? `/brand/${opts.brandId}`
          : route === 'category' && opts?.categoryId
          ? `/category/${opts.categoryId}`
          : `/${route}`;
      try {
        if (window.location.pathname !== path) {
          window.history.pushState({}, '', path);
        }
      } catch {
        // Ignore restricted history API
      }
      window.scrollTo({top: 0, behavior: 'smooth'});
      triggerBriefTransition();
    },
    [triggerBriefTransition],
  );

  const openChatWithProduct = useCallback(
    (product: Product, customIntro?: string) => {
      setPendingChatAttachment({type: 'product', id: product.id});
      setPendingChatDraftText(
        customIntro !== undefined ? customIntro : `مرحباً، أود الاستفسار عن: ${product.nameAr}`,
      );
      navigateCustomer('chat');
    },
    [navigateCustomer],
  );

  const openChatWithDraft = useCallback(
    (introMessage = '') => {
      setPendingChatAttachment(null);
      setPendingChatDraftText(introMessage);
      navigateCustomer('chat');
    },
    [navigateCustomer],
  );

  const clearPendingChatIntent = useCallback(() => {
    setPendingChatAttachment(null);
    setPendingChatDraftText('');
  }, []);

  const navigateAdmin = useCallback(
    (section: AdminSection = 'overview') => {
      setIsAdmin(true);
      setAdminSection(section);
      const path = section === 'overview' ? '/admin' : `/admin/${section}`;
      try {
        if (window.location.pathname !== path) {
          window.history.pushState({}, '', path);
        }
      } catch {
        // Ignore
      }
      window.scrollTo({top: 0, behavior: 'smooth'});
      triggerBriefTransition();
    },
    [triggerBriefTransition],
  );

  const clearCatalogIntent = useCallback(() => setCatalogIntent({}), []);
  const setLocale = useCallback((loc: Locale) => setLocaleState(loc), []);
  const setShoppingMode = useCallback((mode: ShoppingMode) => setShoppingModeState(mode), []);

  const markProductViewed = useCallback((productId: string) => {
    setRecentlyViewed((prev) => [productId, ...prev.filter((id) => id !== productId)].slice(0, 10));
  }, []);

  // Cart Actions
  const addToCart = useCallback(
    (productId: string, quantity = 1, originEl?: HTMLElement | null) => {
      const product = products.find((p) => p.id === productId);
      if (!product) return;
      if (!product.active || product.stock <= 0) {
        notify('هذا المنتج غير متوفر حالياً بالمخزون.', 'warning');
        return;
      }
      setCart((prev) => {
        const existing = prev.find((i) => i.productId === productId);
        if (existing) {
          const nextQty = Math.min(product.stock, existing.quantity + quantity);
          return prev.map((i) => (i.productId === productId ? {...i, quantity: nextQty} : i));
        }
        return [...prev, {productId, quantity: Math.min(product.stock, quantity)}];
      });
      setCartBounceKey((k) => k + 1);
      triggerFlyingAnimation(product.image, originEl);
      notify(`تمت إضافة «${product.nameAr}» إلى السلة.`, 'success');
    },
    [products, notify, triggerFlyingAnimation],
  );

  const addBundleToCart = useCallback(
    (productIds: string[], bundleName?: string, originEl?: HTMLElement | null) => {
      const available = productIds
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is Product => Boolean(p && p.active && p.stock > 0));
      if (available.length === 0) {
        notify('منتجات هذه الباقة غير متوفرة حالياً.', 'warning');
        return;
      }
      setCart((prev) => {
        let next = [...prev];
        for (const p of available) {
          const existing = next.find((i) => i.productId === p.id);
          if (existing) {
            next = next.map((i) =>
              i.productId === p.id ? {...i, quantity: Math.min(p.stock, i.quantity + 1)} : i,
            );
          } else {
            next.push({productId: p.id, quantity: 1});
          }
        }
        return next;
      });
      setCartBounceKey((k) => k + 1);
      triggerFlyingAnimation(available[0].image, originEl);
      notify(
        bundleName
          ? `تمت إضافة باقة «${bundleName}» إلى السلة وتفعيل الخصم.`
          : 'تمت إضافة منتجات الباقة إلى السلة.',
        'celebrate',
      );
    },
    [products, notify, triggerFlyingAnimation],
  );

  const updateCartQty = useCallback(
    (productId: string, quantity: number) => {
      if (quantity <= 0) {
        setCart((prev) => prev.filter((i) => i.productId !== productId));
        setCartBounceKey((k) => k + 1);
        return;
      }
      const product = products.find((p) => p.id === productId);
      const maxAllowed = product && product.stock > 0 ? product.stock : quantity;
      setCart((prev) =>
        prev.map((i) =>
          i.productId === productId ? {...i, quantity: Math.min(maxAllowed, quantity)} : i,
        ),
      );
      setCartBounceKey((k) => k + 1);
    },
    [products],
  );

  const removeFromCart = useCallback((productId: string) => {
    setCart((prev) => prev.filter((i) => i.productId !== productId));
    setCartBounceKey((k) => k + 1);
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const cartCount = useMemo(() => cart.reduce((sum, item) => sum + item.quantity, 0), [cart]);
  const cartSubtotal = smartCart.subtotalAfterDiscounts;

  // Favorites
  const toggleFavorite = useCallback(
    (productId: string) => {
      const exists = favorites.includes(productId);
      setFavorites((prev) => (exists ? prev.filter((id) => id !== productId) : [productId, ...prev]));
      notify(exists ? 'تمت إزالة المنتج من المفضلة.' : 'تمت إضافة المنتج إلى المفضلة.', 'info');
    },
    [favorites, notify],
  );

  const isFavorite = useCallback((productId: string) => favorites.includes(productId), [favorites]);

  // Checkout / Place Order (with smart promotions + loyalty redemption & earning!)
  const placeOrder = useCallback(
    async (input: {
      idempotencyKey?: string;
      customerName: string;
      phone: string;
      address: string;
      notes?: string;
      deliveryMethod: DeliveryMethod;
      paymentMethod: PaymentMethod;
      redeemPoints?: number;
    }): Promise<
      | { ok: true; order: Order; deduplicated?: boolean }
      | { ok: false; message: string; code?: string }
    > => {
      const serverPromos = buildServerVerifiablePromotions(syncedPromotionsConfig, offers);
      const serverProducts = products.map((p) => ({ ...p, offerPrice: null }));
      const calc = calculateSmartCart({
        cart,
        products: serverProducts,
        promotions: serverPromos,
        settings,
        deliveryMethod: input.deliveryMethod,
        validOrdersCount: 0,
        customerTier: 'bronze',
      });

      if (calc.lines.length === 0) {
        const message = 'لا توجد منتجات متوفرة في السلة لإتمام الطلب.';
        notify(message, 'warning');
        return { ok: false, message, code: 'EMPTY_CART' };
      }

      const idempotencyKey = isValidIdempotencyKey(input.idempotencyKey?.trim())
        ? input.idempotencyKey!.trim()
        : createOrderIdempotencyKey();

      try {
        const res = await submitPublicOrder({
          idempotencyKey,
          customerName: input.customerName.trim(),
          phone: input.phone.trim(),
          deliveryMethod: input.deliveryMethod,
          address: input.deliveryMethod === 'pickup' ? '' : input.address.trim(),
          notes: input.notes?.trim() || '',
          // Send only product IDs and quantities; server recalculates all prices and totals.
          items: calc.lines.map((l) => ({
            productId: l.product.id,
            quantity: l.quantity,
          })),
        });

        const serverOrder = res.data;
        if (!res.ok || !serverOrder || !serverOrder.id) {
          const message = 'تعذّر تأكيد حفظ الطلب على الخادم. يرجى المحاولة مرة أخرى.';
          notify(message, 'warning');
          return { ok: false, message, code: 'INVALID_RESPONSE' };
        }

        const deduplicated = Boolean(serverOrder.deduplicated);
        const serverItemsMap = new Map((serverOrder.items || []).map((i) => [i.productId, i]));
        const confirmedOrder: Order = {
          id: serverOrder.id,
          orderNumber: serverOrder.id,
          createdAt: serverOrder.createdAt || new Date().toISOString(),
          customerName: input.customerName.trim(),
          phone: input.phone.trim(),
          address: input.deliveryMethod === 'pickup' ? 'استلام من الصيدلية' : input.address.trim(),
          notes: input.notes?.trim() || '',
          deliveryMethod: input.deliveryMethod,
          paymentMethod: input.paymentMethod,
          items: calc.lines.map((l) => {
            const srv = serverItemsMap.get(l.product.id);
            return {
              productId: l.product.id,
              nameAr: srv?.productName || l.product.nameAr,
              nameEn: l.product.nameEn,
              brand: l.product.brand,
              price: srv ? srv.price : l.unitPrice,
              originalPrice: l.originalUnitPrice,
              quantity: srv ? srv.quantity : l.quantity,
              image: l.product.image,
              appliedPromoName: l.appliedPromoName,
            };
          }),
          subtotal: serverOrder.subtotal ?? calc.originalSubtotal,
          discountTotal: serverOrder.discountTotal ?? 0,
          loyaltyDiscount: 0,
          loyaltyPointsUsed: 0,
          loyaltyPointsEarned: 0,
          appliedPromotions: Array.isArray(serverOrder.appliedPromotions)
            ? serverOrder.appliedPromotions.map((p) => String(p.nameAr || p.id || '').trim()).filter(Boolean)
            : [],
          deliveryFee: serverOrder.deliveryFee ?? calc.deliveryFee,
          total: serverOrder.total,
          status:
            serverOrder.status === 'confirmed' ||
            serverOrder.status === 'preparing' ||
            serverOrder.status === 'ready' ||
            serverOrder.status === 'delivered' ||
            serverOrder.status === 'cancelled'
              ? serverOrder.status
              : 'pending',
          isDemo: false,
        };

        if (!deduplicated) {
          setOrders((prev) => (prev.some((o) => o.id === confirmedOrder.id) ? prev : [confirmedOrder, ...prev]));
          setProducts((prev) =>
            prev.map((prod) => {
              const ordered = calc.lines.find((l) => l.product.id === prod.id);
              if (!ordered) return prod;
              return {
                ...prod,
                stock: Math.max(0, prod.stock - ordered.quantity),
                soldCount: prod.soldCount + ordered.quantity,
              };
            }),
          );
        }

        setCart([]);
        pushCustomerNotification({
          titleAr: `تم تسجيل طلبك ${confirmedOrder.orderNumber}`,
          messageAr: 'تم استلام طلبك بنجاح وحفظه لدى الصيدلية بانتظار التأكيد.',
          tone: 'order',
        });
        notify(
          deduplicated
            ? `تم تأكيد استلام هذا الطلب مسبقاً (${confirmedOrder.orderNumber}).`
            : `تم إرسال وحفظ طلبك بنجاح (${confirmedOrder.orderNumber}).`,
          'celebrate',
        );
        return { ok: true, order: confirmedOrder, deduplicated };
      } catch (err) {
        let message = 'تعذّر إرسال الطلب إلى الصيدلية. لم يتم اعتماد الطلب، يرجى المحاولة مرة أخرى.';
        let code = 'REQUEST_FAILED';
        if (err instanceof ApiClientError) {
          code = err.code;
          if (err.code === 'INSUFFICIENT_STOCK') {
            message = `الكمية المطلوبة غير متوفرة حالياً في المخزون. (${err.message})`;
          } else if (err.code === 'CONFLICT') {
            message = `أحد المنتجات غير متاح حالياً أو حدث تعارض في الطلب. (${err.message})`;
          } else if (err.code === 'NOT_FOUND') {
            message = 'أحد المنتجات المطلوبة لم يعد متوفراً. يرجى تحديث السلة والمحاولة مجدداً.';
          } else if (err.code === 'RATE_LIMITED') {
            message = 'تم إرسال عدة محاولات متتالية. يرجى الانتظار قليلاً ثم المحاولة مرة أخرى.';
          } else if (err.code === 'VALIDATION_ERROR') {
            message = `يرجى مراجعة بيانات الطلب المدخلة. (${err.message})`;
          } else if (err.code === 'BACKEND_UNAVAILABLE') {
            message = 'خدمة استقبال الطلبات غير متاحة حالياً. يمكنك إرسال الطلب عبر واتساب أو المحاولة لاحقاً.';
          } else if (err.message) {
            message = err.message;
          }
        }
        notify(message, 'warning');
        return { ok: false, message, code };
      }
    },
    [
      cart,
      products,
      offers,
      syncedPromotionsConfig,
      settings,
      notify,
      pushCustomerNotification,
    ],
  );

  const updateOrderStatus = useCallback(
    (orderId: string, status: OrderStatus) => {
      setOrders((prev) => prev.map((o) => (o.id === orderId ? {...o, status} : o)));
      notify('تم تحديث حالة الطلب.', 'success');
    },
    [notify],
  );

  // Demo Customer Profile Auth (NO plaintext password stored)
  const registerDemoCustomer = useCallback(
    (input: {name: string; phone: string; city: string; address?: string; birthday?: string}) => {
      setCustomerProfile((prev) => ({
        ...prev,
        id: `cust-${Date.now()}`,
        name: input.name.trim(),
        phone: input.phone.trim(),
        city: input.city.trim() || 'طرابلس',
        address: input.address?.trim() || '',
        birthday: input.birthday || '',
        loggedIn: true,
        bonusPoints: prev.bonusPoints > 0 ? prev.bonusPoints : 25,
        createdAt: new Date().toISOString().split('T')[0],
      }));
      notify('تم إنشاء وتفعيل ملف العميل محلياً.', 'success');
    },
    [notify],
  );

  const loginDemoCustomer = useCallback(
    (phone: string) => {
      const clean = phone.trim();
      if (clean.length < 6) {
        notify('يرجى إدخال رقم هاتف صحيح.', 'warning');
        return false;
      }
      setCustomerProfile((prev) => ({
        ...prev,
        phone: clean,
        name: !prev.name || prev.name === 'عميل تجريبي' ? `عميل البسمة (${clean.slice(-4)})` : prev.name,
        loggedIn: true,
      }));
      notify('تم تسجيل الدخول بنجاح.', 'success');
      return true;
    },
    [notify],
  );

  const logoutDemoCustomer = useCallback(() => {
    setCustomerProfile((prev) => ({...prev, loggedIn: false}));
    notify('تم تسجيل الخروج من ملف العميل.', 'info');
  }, [notify]);

  const updateCustomerProfile = useCallback(
    (patch: Partial<CustomerProfile>) => {
      setCustomerProfile((prev) => ({...prev, ...patch}));
      notify('تم حفظ تفضيلات وبيانات ملف العميل.', 'success');
    },
    [notify],
  );

  // Inquiries & Medicine Requests
  const submitInquiry = useCallback(
    (input: Omit<ProductInquiry, 'id' | 'createdAt' | 'status'>) => {
      const next: ProductInquiry = {
        ...input,
        id: `inq-${Date.now()}`,
        createdAt: new Date().toISOString(),
        status: 'new',
      };
      setInquiries((prev) => [next, ...prev]);
      if (input.productId) {
        setProducts((prev) =>
          prev.map((p) =>
            p.id === input.productId ? {...p, requestCount: (p.requestCount || 0) + 1} : p,
          ),
        );
      }
      notify('تم إرسال استفسارك إلى سجل الإدارة بنجاح.', 'success');
    },
    [notify],
  );

  const updateInquiryStatus = useCallback(
    (id: string, status: ProductInquiry['status'], pharmacistNote?: string) => {
      setInquiries((prev) =>
        prev.map((q) => (q.id === id ? {...q, status, pharmacistNote: pharmacistNote ?? q.pharmacistNote} : q)),
      );
      notify('تم تحديث حالة الاستفسار.', 'success');
    },
    [notify],
  );

  const submitMedicineRequest = useCallback(
    (input: Omit<MedicineRequest, 'id' | 'createdAt' | 'status'>) => {
      const next: MedicineRequest = {
        ...input,
        id: `req-${Date.now()}`,
        createdAt: new Date().toISOString(),
        status: 'new',
      };
      setRequests((prev) => [next, ...prev]);
      notify('تم حفظ طلب توفير المنتج محلياً.', 'success');
    },
    [notify],
  );

  const updateRequestStatus = useCallback(
    (requestId: string, status: MedicineRequest['status']) => {
      setRequests((prev) => prev.map((r) => (r.id === requestId ? {...r, status} : r)));
      notify('تم تحديث حالة طلب التوفير.', 'info');
    },
    [notify],
  );

  // Admin CRUD (authenticated writes go straight to Google Sheets via Worker; no silent fake saves)
  const saveProduct = useCallback(
    async (payload: Omit<Product, 'id' | 'createdAt' | 'soldCount'> & {id?: string}): Promise<boolean> => {
      const targetId = payload.id || `prod-${Date.now()}`;
      if (adminAuth.status === 'authenticated') {
        if (!isRemoteSafeImageUrl(payload.image)) {
          notify('رابط الصورة غير مدعوم للمزامنة مع Google Sheets. استخدم رابط HTTPS أو مسار يبدأ بـ / أو صورة جاهزة.', 'warning');
          return false;
        }
        try {
          const sheetPayload = mapFrontendProductToSheetPayload({
            id: targetId,
            nameAr: payload.nameAr,
            descriptionAr: payload.descriptionAr,
            categoryId: payload.categoryId,
            price: payload.price,
            stock: payload.stock,
            image: payload.image,
            searchKeywords: payload.searchKeywords,
            targetAudience: payload.targetAudience,
            active: payload.active,
          });
          const res = await upsertAdminProduct(sheetPayload);
          setProducts((prev) => {
            const existing = prev.find((p) => p.id === targetId);
            const merged = mapSheetProductToFrontend(res.data || sheetPayload, existing ? {...existing, ...payload, id: targetId} : undefined);
            if (existing) {
              return prev.map((p) => (p.id === targetId ? {...payload, ...merged, id: targetId, soldCount: existing.soldCount} : p));
            }
            const created: Product = {
              ...payload,
              ...merged,
              id: targetId,
              createdAt: merged.createdAt || new Date().toISOString().split('T')[0],
              soldCount: 0,
              requestCount: 0,
            };
            return [created, ...prev];
          });
          setRemoteSync((prev) => ({...prev, lastSyncedAt: new Date().toISOString()}));
          notify(payload.id ? 'تم حفظ تعديلات المنتج في Google Sheets.' : 'تمت إضافة المنتج إلى Google Sheets.', 'success');
          return true;
        } catch (err) {
          handleAdminApiError(err, 'تعذّر حفظ المنتج في Google Sheets.');
          return false;
        }
      }

      if (payload.id) {
        setProducts((prev) => prev.map((p) => (p.id === payload.id ? {...p, ...payload} : p)));
        notify('تم تحديث بيانات المنتج محلياً.', 'success');
      } else {
        const created: Product = {
          ...payload,
          id: targetId,
          createdAt: new Date().toISOString().split('T')[0],
          soldCount: 0,
          requestCount: 0,
        };
        setProducts((prev) => [created, ...prev]);
        notify('تمت إضافة المنتج الجديد إلى الكتالوج المحلي.', 'success');
      }
      return true;
    },
    [adminAuth.status, handleAdminApiError, notify],
  );

  const deleteProduct = useCallback(
    async (productId: string): Promise<boolean> => {
      // Soft-delete only (active = false); keeps historical row intact.
      if (adminAuth.status === 'authenticated') {
        try {
          await archiveAdminProduct(productId);
          setProducts((prev) => prev.map((p) => (p.id === productId ? {...p, active: false} : p)));
          setCart((prev) => prev.filter((c) => c.productId !== productId));
          setRemoteSync((prev) => ({...prev, lastSyncedAt: new Date().toISOString()}));
          notify('تمت أرشفة المنتج (active = false) مع الاحتفاظ بالصف في Google Sheets.', 'info');
          return true;
        } catch (err) {
          handleAdminApiError(err, 'تعذّرت أرشفة المنتج.');
          return false;
        }
      }
      setProducts((prev) => prev.map((p) => (p.id === productId ? {...p, active: false} : p)));
      setCart((prev) => prev.filter((c) => c.productId !== productId));
      notify('تمت أرشفة المنتج (إخفاؤه من المتجر).', 'info');
      return true;
    },
    [adminAuth.status, handleAdminApiError, notify],
  );

  const toggleProductActive = useCallback(
    async (productId: string): Promise<boolean> => {
      const target = products.find((p) => p.id === productId);
      if (!target) return false;
      const nextActive = !target.active;

      if (adminAuth.status === 'authenticated') {
        try {
          await setAdminProductActive(productId, nextActive);
          setProducts((prev) => prev.map((p) => (p.id === productId ? {...p, active: nextActive} : p)));
          setRemoteSync((prev) => ({...prev, lastSyncedAt: new Date().toISOString()}));
          notify(nextActive ? 'تم تفعيل المنتج في Google Sheets.' : 'تم إخفاء المنتج في Google Sheets.', 'info');
          return true;
        } catch (err) {
          handleAdminApiError(err, 'تعذّر تحديث حالة المنتج.');
          return false;
        }
      }

      setProducts((prev) => prev.map((p) => (p.id === productId ? {...p, active: nextActive} : p)));
      notify('تم تغيير حالة تفعيل المنتج.', 'info');
      return true;
    },
    [adminAuth.status, handleAdminApiError, notify, products],
  );

  const adjustStock = useCallback(
    async (input: {
      productId: string;
      type: 'in' | 'out';
      quantity: number;
      batchNumber: string;
      reason: string;
      expirationDate?: string;
    }): Promise<boolean> => {
      const target = products.find((p) => p.id === input.productId);
      if (!target || input.quantity <= 0) return false;
      const delta = input.type === 'in' ? Math.floor(input.quantity) : -Math.floor(input.quantity);

      if (adminAuth.status === 'authenticated') {
        try {
          const res = await adjustAdminStock(input.productId, delta);
          const nextStock = Number(res.data?.stock ?? target.stock + delta);
          setProducts((prev) =>
            prev.map((p) =>
              p.id === input.productId
                ? {
                    ...p,
                    stock: nextStock,
                    batchNumber: input.batchNumber.trim() || p.batchNumber,
                    expirationDate: input.expirationDate || p.expirationDate,
                  }
                : p,
            ),
          );
          const movement: StockMovement = {
            id: `mov-${Date.now()}`,
            productId: target.id,
            productNameAr: target.nameAr,
            type: input.type,
            quantity: Math.abs(delta),
            batchNumber: input.batchNumber.trim() || target.batchNumber,
            reason: input.reason.trim() || (input.type === 'in' ? 'إضافة مخزون' : 'صرف مخزون'),
            date: new Date().toISOString().split('T')[0],
          };
          setMovements((prev) => [movement, ...prev]);
          setRemoteSync((prev) => ({...prev, lastSyncedAt: new Date().toISOString()}));
          notify('تم تحديث المخزون في Google Sheets بنجاح.', 'success');
          return true;
        } catch (err) {
          handleAdminApiError(err, 'تعذّر تحديث المخزون في Google Sheets.');
          return false;
        }
      }

      setProducts((prev) =>
        prev.map((p) => {
          if (p.id !== input.productId) return p;
          const nextStock =
            input.type === 'in' ? p.stock + input.quantity : Math.max(0, p.stock - input.quantity);
          return {
            ...p,
            stock: nextStock,
            batchNumber: input.batchNumber.trim() || p.batchNumber,
            expirationDate: input.expirationDate || p.expirationDate,
          };
        }),
      );
      const movement: StockMovement = {
        id: `mov-${Date.now()}`,
        productId: target.id,
        productNameAr: target.nameAr,
        type: input.type,
        quantity: input.quantity,
        batchNumber: input.batchNumber.trim() || target.batchNumber,
        reason: input.reason.trim() || (input.type === 'in' ? 'إضافة مخزون' : 'صرف مخزون'),
        date: new Date().toISOString().split('T')[0],
      };
      setMovements((prev) => [movement, ...prev]);
      notify(input.type === 'in' ? 'تم تسجيل حركة إضافة مخزون.' : 'تم تسجيل حركة سحب مخزون.', 'success');
      return true;
    },
    [adminAuth.status, handleAdminApiError, notify, products],
  );

  const saveCategory = useCallback(
    async (cat: Category): Promise<boolean> => {
      if (adminAuth.status === 'authenticated') {
        if (!isRemoteSafeImageUrl(cat.image)) {
          notify('رابط صورة القسم غير مدعوم للمزامنة. استخدم رابط HTTPS أو مسار يبدأ بـ / أو صورة جاهزة.', 'warning');
          return false;
        }
        try {
          const sheetPayload = mapFrontendCategoryToSheetPayload(cat);
          const res = await upsertAdminCategory(sheetPayload);
          const merged = mapSheetCategoryToFrontend(res.data || sheetPayload, cat);
          setCategories((prev) => {
            const exists = prev.some((c) => c.id === cat.id);
            return exists ? prev.map((c) => (c.id === cat.id ? {...cat, ...merged} : c)) : [...prev, {...cat, ...merged}];
          });
          setRemoteSync((prev) => ({...prev, lastSyncedAt: new Date().toISOString()}));
          notify('تم حفظ القسم في Google Sheets بنجاح.', 'success');
          return true;
        } catch (err) {
          handleAdminApiError(err, 'تعذّر حفظ القسم في Google Sheets.');
          return false;
        }
      }

      setCategories((prev) => {
        const exists = prev.some((c) => c.id === cat.id);
        return exists ? prev.map((c) => (c.id === cat.id ? cat : c)) : [...prev, cat];
      });
      notify('تم حفظ القسم محلياً.', 'success');
      return true;
    },
    [adminAuth.status, handleAdminApiError, notify],
  );

  const deleteCategory = useCallback(
    async (categoryId: string): Promise<boolean> => {
      const hasActiveProducts = products.some((p) => p.active && p.categoryId === categoryId);
      if (hasActiveProducts) {
        notify('لا يمكن أرشفة قسم مرتبط بمنتجات نشطة. أرشف أو انقل المنتجات أولاً.', 'warning');
        return false;
      }
      if (adminAuth.status === 'authenticated') {
        try {
          await archiveAdminCategory(categoryId);
          setCategories((prev) => prev.map((c) => (c.id === categoryId ? {...c, active: false} : c)));
          setRemoteSync((prev) => ({...prev, lastSyncedAt: new Date().toISOString()}));
          notify('تمت أرشفة القسم (active = false) مع الاحتفاظ بالصف في Google Sheets.', 'info');
          return true;
        } catch (err) {
          handleAdminApiError(err, 'تعذّرت أرشفة القسم.');
          return false;
        }
      }
      setCategories((prev) => prev.map((c) => (c.id === categoryId ? {...c, active: false} : c)));
      notify('تمت أرشفة القسم.', 'info');
      return true;
    },
    [adminAuth.status, handleAdminApiError, notify, products],
  );

  const reorderCategories = useCallback((next: Category[]) => {
    setCategories(next.map((c, idx) => ({...c, order: idx + 1})));
  }, []);

  const saveBrand = useCallback(
    async (brand: Brand): Promise<boolean> => {
      const exists = brands.some((b) => b.id === brand.id);
      const nextBrands = exists ? brands.map((b) => (b.id === brand.id ? brand : b)) : [...brands, brand];

      if (adminAuth.status === 'authenticated') {
        if (brand.logo && brand.logo.trim().toLowerCase().startsWith('data:')) {
          notify(
            'لا يمكن مزامنة صورة Base64 محلية عبر Google Sheets. ارفع الصورة إلى Google Drive أو استخدم رابط HTTPS.',
            'warning',
          );
          return false;
        }
        if (brand.logo && !isRemoteSafeImageUrl(brand.logo)) {
          notify('رابط صورة العلامة التجارية غير مدعوم للمزامنة. استخدم رابط HTTPS أو مسار يبدأ بـ /.', 'warning');
          return false;
        }
        try {
          await saveAdminSettings({brands: serializeBrandsForRemote(nextBrands)});
          setBrands(nextBrands);
          setRemoteSync((prev) => ({
            ...prev,
            error: null,
            lastSyncedAt: new Date().toISOString(),
            brandsSyncedFromRemote: true,
          }));
          notify('تم حفظ العلامة التجارية ومزامنتها عبر جميع الأجهزة بنجاح.', 'success');
          return true;
        } catch (err) {
          handleAdminApiError(err, 'تعذّرت مزامنة العلامة التجارية مع Google Sheets.');
          return false;
        }
      }

      setBrands(nextBrands);
      notify('تم حفظ العلامة التجارية محلياً في هذا المتصفح فقط (المزامنة المركزية غير متاحة).', 'warning');
      return true;
    },
    [adminAuth.status, brands, handleAdminApiError, notify],
  );

  const deleteBrand = useCallback(
    async (brandId: string): Promise<boolean> => {
      const nextBrands = brands.filter((b) => b.id !== brandId);
      if (adminAuth.status === 'authenticated') {
        try {
          await saveAdminSettings({brands: serializeBrandsForRemote(nextBrands)});
          setBrands(nextBrands);
          setRemoteSync((prev) => ({
            ...prev,
            error: null,
            lastSyncedAt: new Date().toISOString(),
            brandsSyncedFromRemote: true,
          }));
          notify('تم حذف العلامة التجارية ومزامنة التغيير بنجاح.', 'info');
          return true;
        } catch (err) {
          handleAdminApiError(err, 'تعذّر حذف العلامة التجارية من Google Sheets.');
          return false;
        }
      }

      setBrands(nextBrands);
      notify('تم حذف العلامة التجارية محلياً في هذا المتصفح فقط (المزامنة المركزية غير متاحة).', 'warning');
      return true;
    },
    [adminAuth.status, brands, handleAdminApiError, notify],
  );

  const savePromotion = useCallback(
    (promo: Omit<Promotion, 'id'> & {id?: string}) => {
      const targetId = promo.id || `promo-${Date.now()}`;
      setPromotions((prev) => {
        const exists = prev.some((p) => p.id === targetId);
        if (exists) {
          return prev.map((p) => (p.id === targetId ? {...p, ...promo, id: targetId} : p));
        }
        return [{...promo, id: targetId}, ...prev];
      });
      const alreadyExists = promotions.some((p) => p.id === targetId);
      if (alreadyExists) {
        notify('تم تحديث العرض الترويجي بنجاح.', 'success');
      } else {
        pushCustomerNotification({
          titleAr: `عرض جديد: ${promo.nameAr}`,
          messageAr: promo.descriptionAr || 'تفقد العروض النشطة الآن داخل المتجر.',
          tone: 'offer',
        });
        notify('تم إنشاء العرض الترويجي الجديد.', 'celebrate');
      }
    },
    [notify, promotions, pushCustomerNotification],
  );

  const deletePromotion = useCallback(
    (promoId: string) => {
      setPromotions((prev) => prev.filter((p) => p.id !== promoId));
      notify('تم حذف العرض.', 'info');
    },
    [notify],
  );

  const saveBanner = useCallback(
    (banner: Omit<PromoBanner, 'id'> & {id?: string}) => {
      const targetId = banner.id || `ban-${Date.now()}`;
      const alreadyExists = banners.some((b) => b.id === targetId);
      if (alreadyExists) {
        setBanners((prev) => prev.map((b) => (b.id === targetId ? {...b, ...banner, id: targetId} : b)));
        notify('تم تحديث البانر الإعلاني.', 'success');
      } else {
        setBanners((prev) => [...prev, {...banner, id: targetId}]);
        notify('تمت إضافة البانر الجديد.', 'success');
      }
    },
    [banners, notify],
  );

  const deleteBanner = useCallback(
    (bannerId: string) => {
      setBanners((prev) => prev.filter((b) => b.id !== bannerId));
      notify('تم حذف البانر.', 'info');
    },
    [notify],
  );

  const reorderBanners = useCallback((next: PromoBanner[]) => {
    setBanners(next.map((b, idx) => ({...b, order: idx + 1})));
  }, []);

  const syncGalleryToRemote = useCallback(
    async (nextItems: GalleryItem[]): Promise<boolean> => {
      if (adminAuth.status !== 'authenticated') return true;
      const unsafe = nextItems.find((item) => !isRemoteSafeImageUrl(item.imageUrl));
      if (unsafe) {
        notify(
          `رابط الصورة «${unsafe.titleAr}» غير مدعوم للمزامنة. ارفع الصورة إلى Google Drive أو استخدم رابط HTTPS.`,
          'warning',
        );
        return false;
      }
      try {
        await saveAdminSettings({
          galleryItems: serializeGalleryItemsForRemote(nextItems),
        });
        setRemoteSync((prev) => ({
          ...prev,
          lastSyncedAt: new Date().toISOString(),
          gallerySyncedFromRemote: true,
        }));
        return true;
      } catch (err) {
        handleAdminApiError(err, 'تعذّرت مزامنة بيانات المعرض مع Google Sheets.');
        return false;
      }
    },
    [adminAuth.status, handleAdminApiError, notify],
  );

  const normalizeGalleryOrder = (items: GalleryItem[]): GalleryItem[] =>
    [...items]
      .sort((a, b) => (a.order || 0) - (b.order || 0))
      .map((g, idx) => ({...g, order: idx + 1}));

  const saveGalleryItem = useCallback(
    async (item: Omit<GalleryItem, 'id' | 'createdAt'> & {id?: string}): Promise<boolean> => {
      const targetId = item.id?.trim() || `gal-${Date.now()}`;
      const existing = galleryItems.find((g) => g.id === targetId);
      const saved: GalleryItem = {
        ...item,
        id: targetId,
        createdAt: existing?.createdAt || new Date().toISOString(),
      };
      const has = galleryItems.some((g) => g.id === targetId);
      const nextList = normalizeGalleryOrder(
        has ? galleryItems.map((g) => (g.id === targetId ? saved : g)) : [...galleryItems, saved],
      );

      if (adminAuth.status === 'authenticated') {
        const ok = await syncGalleryToRemote(nextList);
        if (!ok) return false;
      }

      setGalleryItems(nextList);
      notify(
        adminAuth.status === 'authenticated'
          ? existing
            ? 'تم تحديث صورة المعرض ومزامنتها في Google Sheets.'
            : 'تمت إضافة الصورة وحفظ بياناتها في Google Sheets.'
          : existing
          ? 'تم تحديث صورة المعرض محلياً.'
          : 'تمت إضافة الصورة إلى المعرض محلياً.',
        'success',
      );
      return true;
    },
    [adminAuth.status, galleryItems, notify, syncGalleryToRemote],
  );

  const reorderGalleryItems = useCallback(
    async (next: GalleryItem[]): Promise<boolean> => {
      const normalized = next.map((item, idx) => ({...item, order: idx + 1}));
      if (adminAuth.status === 'authenticated') {
        const ok = await syncGalleryToRemote(normalized);
        if (!ok) return false;
      }
      setGalleryItems(normalized);
      notify(
        adminAuth.status === 'authenticated'
          ? 'تم حفظ ترتيب صور المعرض ومزامنته لجميع الأجهزة.'
          : 'تم حفظ ترتيب صور المعرض محلياً.',
        'success',
      );
      return true;
    },
    [adminAuth.status, notify, syncGalleryToRemote],
  );

  const toggleGalleryItemVisible = useCallback(
    async (id: string): Promise<boolean> => {
      const target = galleryItems.find((g) => g.id === id);
      if (!target) return false;
      const nextVisible = !target.visible;
      const nextList = galleryItems.map((g) => (g.id === id ? {...g, visible: nextVisible} : g));

      if (adminAuth.status === 'authenticated') {
        const ok = await syncGalleryToRemote(nextList);
        if (!ok) return false;
      }

      setGalleryItems(nextList);
      notify(
        nextVisible ? 'تم تفعيل عرض الصورة في الصفحة الرئيسية.' : 'تم إخفاء الصورة من الصفحة الرئيسية.',
        'info',
      );
      return true;
    },
    [adminAuth.status, galleryItems, notify, syncGalleryToRemote],
  );

  const archiveGalleryItem = useCallback(
    async (id: string): Promise<boolean> => {
      const target = galleryItems.find((g) => g.id === id);
      if (!target) return false;
      const nextList = galleryItems.map((g) =>
        g.id === id ? {...g, archived: true, visible: false} : g,
      );

      if (adminAuth.status === 'authenticated') {
        const ok = await syncGalleryToRemote(nextList);
        if (!ok) return false;
      }

      setGalleryItems(nextList);
      if (target.mediaId && adminAuth.status === 'authenticated') {
        await archiveMediaAsset(target.mediaId);
      } else {
        notify('تمت أرشفة الصورة مع الاحتفاظ بسجلها.', 'info');
      }
      return true;
    },
    [adminAuth.status, archiveMediaAsset, galleryItems, notify, syncGalleryToRemote],
  );

  const restoreGalleryItem = useCallback(
    async (id: string): Promise<boolean> => {
      const nextList = galleryItems.map((g) =>
        g.id === id ? {...g, archived: false, visible: true} : g,
      );

      if (adminAuth.status === 'authenticated') {
        const ok = await syncGalleryToRemote(nextList);
        if (!ok) return false;
      }

      setGalleryItems(nextList);
      notify('تمت استعادة الصورة إلى المعرض.', 'success');
      return true;
    },
    [adminAuth.status, galleryItems, notify, syncGalleryToRemote],
  );

  const saveHomeSections = useCallback(
    (next: HomeSectionConfig[]) => {
      setHomeSections(next.map((s, idx) => ({...s, order: idx + 1})));
      notify('تم حفظ ترتيب وإعدادات أقسام الرئيسية.', 'success');
    },
    [notify],
  );

  const saveTopNavItems = useCallback(
    async (next: TopNavItemConfig[]): Promise<boolean> => {
      const normalized = next.map((item, idx) => ({...item, order: idx + 1}));
      if (adminAuth.status === 'authenticated') {
        try {
          await saveAdminSettings({topNavItems: serializeTopNavItemsForRemote(normalized)});
          setTopNavItems(normalized);
          setRemoteSync((prev) => ({
            ...prev,
            error: null,
            lastSyncedAt: new Date().toISOString(),
            topNavSyncedFromRemote: true,
          }));
          notify('تم حفظ شريط التنقل العلوي ومزامنته عبر جميع الأجهزة بنجاح.', 'success');
          return true;
        } catch (err) {
          handleAdminApiError(err, 'تعذّرت مزامنة شريط التنقل العلوي مع Google Sheets.');
          return false;
        }
      }

      setTopNavItems(normalized);
      notify('تم حفظ شريط التنقل العلوي محلياً في هذا المتصفح فقط (المزامنة المركزية غير متاحة).', 'warning');
      return true;
    },
    [adminAuth.status, handleAdminApiError, notify],
  );

  const savePromoCarouselItems = useCallback(
    async (next: PromoCarouselItem[]): Promise<boolean> => {
      const normalized = next.map((item, idx) => ({...item, order: idx + 1}));
      if (adminAuth.status === 'authenticated') {
        const hasBase64 = normalized.some(
          (i) => i.imageUrl && i.imageUrl.trim().toLowerCase().startsWith('data:'),
        );
        if (hasBase64) {
          notify(
            'لا يمكن مزامنة صور Base64 محلية. يرجى رفع الصورة إلى Google Drive أو استخدام رابط HTTPS.',
            'warning',
          );
          return false;
        }
        try {
          await saveAdminSettings({
            promoCarouselItems: serializePromoCarouselItemsForRemote(normalized),
          });
          setPromoCarouselItems(normalized);
          setRemoteSync((prev) => ({
            ...prev,
            error: null,
            lastSyncedAt: new Date().toISOString(),
            promoCarouselSyncedFromRemote: true,
          }));
          notify('تم حفظ الشرائح الترويجية ومزامنتها عبر جميع الأجهزة بنجاح.', 'success');
          return true;
        } catch (err) {
          handleAdminApiError(err, 'تعذّرت مزامنة الشرائح الترويجية مع Google Sheets.');
          return false;
        }
      }

      setPromoCarouselItems(normalized);
      notify('تم حفظ الشرائح الترويجية محلياً في هذا المتصفح فقط (المزامنة المركزية غير متاحة).', 'warning');
      return true;
    },
    [adminAuth.status, handleAdminApiError, notify],
  );

  const saveStorefrontConfig = useCallback(
    async (next: StorefrontConfig): Promise<boolean> => {
      if (adminAuth.status === 'authenticated') {
        try {
          await saveAdminSettings({
            storefrontConfig: serializeStorefrontConfigForRemote(next),
          });
          setStorefrontConfig(next);
          setRemoteSync((prev) => ({
            ...prev,
            error: null,
            lastSyncedAt: new Date().toISOString(),
            storefrontSyncedFromRemote: true,
          }));
          notify('تم نشر تخصيصات واجهة المتجر ومزامنتها عبر جميع الأجهزة بنجاح.', 'success');
          return true;
        } catch (err) {
          handleAdminApiError(err, 'تعذّرت مزامنة تخصيصات الواجهة مع Google Sheets.');
          return false;
        }
      }

      setStorefrontConfig(next);
      notify('تم حفظ تخصيصات الواجهة محلياً في هذا المتصفح فقط.', 'warning');
      return true;
    },
    [adminAuth.status, handleAdminApiError, notify],
  );

  const saveCategoryMeta = useCallback(
    async (next: CategoryMetaMap): Promise<boolean> => {
      if (adminAuth.status === 'authenticated') {
        try {
          await saveAdminSettings({
            categoryMeta: serializeCategoryMetaForRemote(next),
          });
          setCategoryMeta(next);
          setRemoteSync((prev) => ({
            ...prev,
            error: null,
            lastSyncedAt: new Date().toISOString(),
            categoryMetaSyncedFromRemote: true,
          }));
          return true;
        } catch (err) {
          handleAdminApiError(err, 'تعذّرت مزامنة صور وبيانات الأقسام الفرعية.');
          return false;
        }
      }
      setCategoryMeta(next);
      return true;
    },
    [adminAuth.status, handleAdminApiError],
  );

  const saveProductMeta = useCallback(
    async (next: ProductMetaMap): Promise<boolean> => {
      if (adminAuth.status === 'authenticated') {
        try {
          await saveAdminSettings({productMeta: serializeProductMetaForRemote(next)});
        } catch (err) {
          handleAdminApiError(err, 'تعذرت مزامنة إعدادات المنتجات الإضافية.');
          return false;
        }
      }
      setProductMeta(next);
      setProducts((prev) => prev.map((p) => applyProductMetaToProduct(p, next)));
      return true;
    },
    [adminAuth.status, handleAdminApiError],
  );

  const saveOfferMeta = useCallback(
    async (next: OfferMetaMap): Promise<boolean> => {
      if (adminAuth.status === 'authenticated') {
        try {
          await saveAdminSettings({offerMeta: serializeOfferMetaForRemote(next)});
        } catch (err) {
          handleAdminApiError(err, 'تعذرت مزامنة نقاط الهدايا للعروض.');
          return false;
        }
      }
      setOfferMeta(next);
      setOffers((prev) =>
        prev.map((o) => {
          const om = next[o.id];
          return om
            ? {
                ...o,
                giftPointsEnabled: om.giftPointsEnabled ?? o.giftPointsEnabled,
                giftPointsValue: om.giftPointsValue ?? o.giftPointsValue,
                image: om.image || o.image,
              }
            : o;
        }),
      );
      return true;
    },
    [adminAuth.status, handleAdminApiError],
  );

  const savePromoStrip = useCallback(
    async (items: PromoStripItem[], stripSettings: PromoStripSettings): Promise<boolean> => {
      if (adminAuth.status === 'authenticated') {
        try {
          await saveAdminSettings({
            promoStripItems: serializePromoStripItemsForRemote(items),
            promoStripSettings: JSON.stringify(stripSettings),
          });
          notify('تم حفظ الشريط الترويجي ومزامنته عبر جميع الأجهزة.', 'success');
        } catch (err) {
          handleAdminApiError(err, 'تعذّر حفظ الشريط الترويجي على الخادم.');
          return false;
        }
      } else {
        notify('تم حفظ الشريط الترويجي محلياً.', 'info');
      }
      setPromoStripItems(items);
      setPromoStripSettings(stripSettings);
      return true;
    },
    [adminAuth.status, handleAdminApiError, notify],
  );

  const saveVisualDraft = useCallback(
    async (draft: VisualStorefrontPayload): Promise<boolean> => {
      const nextDraft: VisualStorefrontPayload = {...draft, updatedAt: new Date().toISOString()};
      if (adminAuth.status === 'authenticated') {
        try {
          await saveAdminSettings({storefrontDraft: JSON.stringify(nextDraft)});
        } catch (err) {
          handleAdminApiError(err, 'تعذّر حفظ مسودة التصميم على الخادم.');
          return false;
        }
      }
      setVisualDraft(nextDraft);
      notify('تم حفظ المسودة بأمان — لن يراها العملاء حتى النشر.', 'success');
      return true;
    },
    [adminAuth.status, handleAdminApiError, notify],
  );

  const publishVisualStorefront = useCallback(
    async (payload: VisualStorefrontPayload, label?: string): Promise<boolean> => {
      const nextPayload: VisualStorefrontPayload = {...payload, updatedAt: new Date().toISOString()};
      const versionSnap = createVersionSnapshot(label || `نسخة منشورة`, nextPayload);
      const nextVersions = [versionSnap, ...visualVersions].slice(0, 10);
      if (adminAuth.status === 'authenticated') {
        try {
          await saveAdminSettings({
            storefrontPublished: JSON.stringify(nextPayload),
            storefrontDraft: JSON.stringify(nextPayload),
            storefrontVersions: JSON.stringify(nextVersions),
          });
        } catch (err) {
          handleAdminApiError(err, 'تعذّر نشر تعديلات واجهة المتجر.');
          return false;
        }
      }
      setVisualPublished(nextPayload);
      setVisualDraft(nextPayload);
      setVisualVersions(nextVersions);
      notify('تم نشر تصميم واجهة المتجر للعملاء بنجاح.', 'success');
      return true;
    },
    [adminAuth.status, handleAdminApiError, notify, visualVersions],
  );

  const restoreVisualVersion = useCallback(
    async (versionId: string): Promise<boolean> => {
      const target = visualVersions.find((v) => v.versionId === versionId);
      if (!target) {
        notify('لم يتم العثور على النسخة المطلوبة.', 'warning');
        return false;
      }
      return saveVisualDraft(target.payload);
    },
    [notify, saveVisualDraft, visualVersions],
  );

  const updateLoyaltyConfig = useCallback(
    async (next: LoyaltyConfig): Promise<boolean> => {
      if (adminAuth.status === 'authenticated') {
        try {
          await saveAdminSettings({
            giftPointsConfig: serializeGiftPointsConfigForRemote(next),
          });
          setLoyaltyConfig(next);
          setRemoteSync((prev) => ({
            ...prev,
            error: null,
            lastSyncedAt: new Date().toISOString(),
            giftPointsSyncedFromRemote: true,
          }));
          notify('تم حفظ إعدادات نقاط الهدايا ومزامنتها عبر جميع الأجهزة بنجاح.', 'success');
          return true;
        } catch (err) {
          handleAdminApiError(err, 'تعذّرت مزامنة إعدادات نقاط الهدايا مع Google Sheets.');
          return false;
        }
      }
      setLoyaltyConfig(next);
      notify('تم حفظ إعدادات نقاط الهدايا محلياً في هذا المتصفح فقط.', 'warning');
      return true;
    },
    [adminAuth.status, handleAdminApiError, notify],
  );

  const adjustGiftPointsBalance = useCallback(
    (delta: number, reasonAr: string) => {
      const amount = Math.round(Number(delta) || 0);
      if (amount === 0) return;
      const cleanReason = reasonAr.trim() || (amount > 0 ? 'تعديل يدوي بإضافة نقاط هدايا' : 'تعديل يدوي بخصم نقاط هدايا');
      setCustomerProfile((prev) => {
        if (amount > 0) {
          return {...prev, bonusPoints: Math.max(0, (prev.bonusPoints || 0) + amount)};
        }
        return {...prev, redeemedPoints: Math.max(0, (prev.redeemedPoints || 0) + Math.abs(amount))};
      });
      const tx: LoyaltyTransaction = {
        id: `gp-adj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        date: new Date().toISOString().split('T')[0],
        type: 'adjust',
        points: amount,
        descriptionAr: cleanReason,
      };
      setLoyaltyTransactions((prev) => [tx, ...prev]);
      notify(
        amount > 0
          ? `تمت إضافة ${amount} نقطة هدايا وتسجيلها في السجل.`
          : `تم خصم ${Math.abs(amount)} نقطة هدايا وتسجيلها في السجل.`,
        'success',
      );
    },
    [notify],
  );

  const saveOffer = useCallback(
    async (offer: Omit<Offer, 'id'> & {id?: string}): Promise<boolean> => {
      const targetId = offer.id || `off-${Date.now()}`;
      const fullOffer: Offer = {...offer, id: targetId};

      if (adminAuth.status === 'authenticated') {
        try {
          const sheetPayload = mapFrontendOfferToSheetPayload(fullOffer);
          const res = await upsertAdminOffer(sheetPayload);
          const merged = res.data ? mapSheetOfferToFrontend(res.data, fullOffer) : fullOffer;
          setOffers((prev) => {
            const exists = prev.some((o) => o.id === targetId);
            return exists ? prev.map((o) => (o.id === targetId ? merged : o)) : [merged, ...prev];
          });
          setRemoteSync((prev) => ({
            ...prev,
            offersSheetExists: true,
            lastSyncedAt: new Date().toISOString(),
          }));
          notify(offer.id ? 'تم تحديث العرض في Google Sheets.' : 'تم إنشاء العرض في ورقة Offers.', 'success');
          return true;
        } catch (err) {
          handleAdminApiError(err, 'تعذّر حفظ العرض في Google Sheets.');
          return false;
        }
      }

      const alreadyExists = offers.some((o) => o.id === targetId);
      if (alreadyExists) {
        setOffers((prev) => prev.map((o) => (o.id === targetId ? fullOffer : o)));
        notify('تم تحديث العرض محلياً.', 'success');
      } else {
        setOffers((prev) => [fullOffer, ...prev]);
        notify('تم إنشاء العرض محلياً.', 'success');
      }
      return true;
    },
    [adminAuth.status, handleAdminApiError, notify, offers],
  );

  const toggleOfferActive = useCallback(
    async (offerId: string): Promise<boolean> => {
      const target = offers.find((o) => o.id === offerId);
      if (!target) return false;
      const nextActive = !target.active;

      if (adminAuth.status === 'authenticated') {
        try {
          await setAdminOfferActive(offerId, nextActive);
          setOffers((prev) => prev.map((o) => (o.id === offerId ? {...o, active: nextActive} : o)));
          setRemoteSync((prev) => ({...prev, lastSyncedAt: new Date().toISOString()}));
          notify(nextActive ? 'تم تفعيل العرض في Google Sheets.' : 'تم إخفاء العرض في Google Sheets.', 'info');
          return true;
        } catch (err) {
          handleAdminApiError(err, 'تعذّر تغيير حالة العرض.');
          return false;
        }
      }

      setOffers((prev) => prev.map((o) => (o.id === offerId ? {...o, active: nextActive} : o)));
      notify('تم تغيير حالة العرض.', 'info');
      return true;
    },
    [adminAuth.status, handleAdminApiError, notify, offers],
  );

  const deleteOffer = useCallback(
    async (offerId: string): Promise<boolean> => {
      if (adminAuth.status === 'authenticated') {
        try {
          await archiveAdminOffer(offerId);
          setOffers((prev) => prev.map((o) => (o.id === offerId ? {...o, active: false} : o)));
          setRemoteSync((prev) => ({...prev, lastSyncedAt: new Date().toISOString()}));
          notify('تمت أرشفة العرض (active = false) في Google Sheets.', 'info');
          return true;
        } catch (err) {
          handleAdminApiError(err, 'تعذّرت أرشفة العرض.');
          return false;
        }
      }
      setOffers((prev) => prev.map((o) => (o.id === offerId ? {...o, active: false} : o)));
      notify('تمت أرشفة العرض.', 'info');
      return true;
    },
    [adminAuth.status, handleAdminApiError, notify],
  );

  const updateSettings = useCallback(
    async (next: PharmacySettings): Promise<boolean> => {
      const waValidation = validateWhatsAppNumber(next.whatsapp);
      if (!waValidation.valid) {
        notify(waValidation.errorAr || 'رقم واتساب الصيدلية غير صالح.', 'warning');
        return false;
      }
      const normalizedSettings: PharmacySettings = {
        ...next,
        whatsapp: waValidation.isEmpty ? '' : waValidation.normalized,
      };
      if (adminAuth.status === 'authenticated') {
        if (!isRemoteSafeImageUrl(normalizedSettings.logoUrl)) {
          notify('رابط الشعار غير مدعوم للمزامنة. استخدم رابط HTTPS أو مسار يبدأ بـ /.', 'warning');
          return false;
        }
        try {
          await saveAdminSettings(buildSettingsPatchForRemote(normalizedSettings));
          setSettings(normalizedSettings);
          setRemoteSync((prev) => ({...prev, error: null, lastSyncedAt: new Date().toISOString()}));
          notify('تم حفظ إعدادات الصيدلية ورقم واتساب في Google Sheets بنجاح.', 'success');
          return true;
        } catch (err) {
          handleAdminApiError(err, 'تعذّر حفظ الإعدادات في Google Sheets.');
          return false;
        }
      }
      setSettings(normalizedSettings);
      notify('تم حفظ إعدادات الصيدلية محلياً.', 'success');
      return true;
    },
    [adminAuth.status, handleAdminApiError, notify],
  );

  const resetLocalDefaults = useCallback(() => {
    const fresh = pharmacyRepository.restoreDefaults();
    setProducts(fresh.products);
    setCategories(fresh.categories);
    setBrands(fresh.brands);
    setPromotions(fresh.promotions);
    setOffers(fresh.offers);
    setBanners(fresh.banners);
    setGalleryItems(fresh.gallery);
    setHomeSections(fresh.homeSections);
    setTopNavItems(fresh.topNavItems);
    setPromoCarouselItems(fresh.promoCarouselItems);
    setStorefrontConfig(fresh.storefrontConfig);
    setCategoryMeta(fresh.categoryMeta);
    setOrders(fresh.orders);
    setMovements(fresh.movements);
    setRequests(fresh.requests);
    setInquiries(fresh.inquiries);
    setNotifications(fresh.notifications);
    setLoyaltyConfig(fresh.loyaltyConfig);
    setLoyaltyTransactions(fresh.loyaltyTransactions);
    setCustomerProfile(fresh.customerProfile);
    setRecentlyViewed(fresh.recentlyViewed);
    setSettings(fresh.settings);
    setCart(fresh.cart);
    setFavorites(fresh.favorites);
    setShoppingModeState(fresh.shoppingMode);
    notify('تمت إعادة ضبط البيانات المحلية بنجاح.', 'success');
  }, [notify]);

  const value: PharmacyContextValue = {
    locale,
    setLocale,
    shoppingMode,
    setShoppingMode,
    isAdmin,
    customerRoute,
    adminSection,
    activeProductId,
    activeBrandId,
    activeCategoryId,
    catalogIntent,
    navigateCustomer,
    navigateAdmin,
    clearCatalogIntent,
    products,
    categories,
    brands,
    promotions,
    syncedPromotionsConfig,
    offers,
    banners,
    galleryItems,
    homeSections,
    topNavItems,
    promoCarouselItems,
    storefrontConfig,
    categoryMeta,
    productMeta,
    offerMeta,
    subcategoriesSheet,
    brandsSheet,
    productRelations,
    promoStripItems,
    promoStripSettings,
    visualPublished,
    visualDraft,
    visualVersions,
    pendingChatAttachment,
    pendingChatDraftText,
    openChatWithProduct,
    openChatWithDraft,
    clearPendingChatIntent,
    orders,
    movements,
    requests,
    inquiries,
    notifications,
    loyaltyConfig,
    loyaltyTransactions,
    loyaltySnapshot,
    customerProfile,
    recentlyViewed,
    settings,
    cart,
    favorites,
    cartOpen,
    setCartOpen,
    cartCount,
    cartSubtotal,
    cartBounceKey,
    smartCart,
    addToCart,
    addBundleToCart,
    updateCartQty,
    removeFromCart,
    clearCart,
    flyingItem,
    registerCartTarget,
    toggleFavorite,
    isFavorite,
    markProductViewed,
    placeOrder,
    updateOrderStatus,
    registerDemoCustomer,
    loginDemoCustomer,
    logoutDemoCustomer,
    updateCustomerProfile,
    submitInquiry,
    updateInquiryStatus,
    submitMedicineRequest,
    updateRequestStatus,
    unreadNotificationsCount,
    markNotificationsRead,
    pushCustomerNotification,
    requestBrowserNotificationPermission,
    adminAuth,
    remoteSync,
    mediaAssets,
    loginAdmin,
    logoutAdmin,
    refreshPublicCatalog,
    refreshAdminData,
    uploadMediaAsset,
    archiveMediaAsset,
    saveProduct,
    deleteProduct,
    toggleProductActive,
    adjustStock,
    saveCategory,
    deleteCategory,
    reorderCategories,
    saveBrand,
    deleteBrand,
    savePromotion,
    deletePromotion,
    saveBanner,
    deleteBanner,
    reorderBanners,
    saveGalleryItem,
    reorderGalleryItems,
    toggleGalleryItemVisible,
    archiveGalleryItem,
    restoreGalleryItem,
    saveHomeSections,
    saveTopNavItems,
    savePromoCarouselItems,
    saveStorefrontConfig,
    saveCategoryMeta,
    saveProductMeta,
    saveOfferMeta,
    savePromoStrip,
    saveVisualDraft,
    publishVisualStorefront,
    restoreVisualVersion,
    updateLoyaltyConfig,
    adjustGiftPointsBalance,
    saveOffer,
    deleteOffer,
    toggleOfferActive,
    updateSettings,
    resetLocalDefaults,
    toasts,
    notify,
    dismissToast,
    isRouteLoading,
  };

  return <PharmacyContext.Provider value={value}>{children}</PharmacyContext.Provider>;
}

export function usePharmacy() {
  const ctx = useContext(PharmacyContext);
  if (!ctx) throw new Error('usePharmacy must be used inside PharmacyProvider');
  return ctx;
}
