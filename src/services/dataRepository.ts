import {
  DEFAULT_CUSTOMER_PROFILE,
  DEFAULT_LOYALTY_CONFIG,
  DEFAULT_MEN_THEME,
  DEFAULT_SETTINGS,
  DEFAULT_STOREFRONT_CONFIG,
  DEFAULT_WOMEN_THEME,
  SEED_HOME_SECTIONS,
} from '../data/seedData';
import {
  Brand,
  CartItem,
  Category,
  CategoryMetaMap,
  CustomerNotification,
  CustomerProfile,
  DataSourceConfig,
  GalleryItem,
  HomeSectionConfig,
  LoyaltyConfig,
  LoyaltyTransaction,
  MedicineRequest,
  Offer,
  Order,
  PharmacySettings,
  Product,
  ProductInquiry,
  PromoBanner,
  PromoCarouselItem,
  Promotion,
  ShoppingMode,
  StockMovement,
  StorefrontConfig,
  TopNavItemConfig,
} from '../types/pharmacy';

export interface PersistedPharmacyState {
  products: Product[];
  categories: Category[];
  brands: Brand[];
  promotions: Promotion[];
  offers: Offer[];
  banners: PromoBanner[];
  gallery: GalleryItem[];
  homeSections: HomeSectionConfig[];
  topNavItems: TopNavItemConfig[];
  promoCarouselItems: PromoCarouselItem[];
  storefrontConfig: StorefrontConfig;
  categoryMeta: CategoryMetaMap;
  orders: Order[];
  movements: StockMovement[];
  requests: MedicineRequest[];
  inquiries: ProductInquiry[];
  notifications: CustomerNotification[];
  loyaltyConfig: LoyaltyConfig;
  loyaltyTransactions: LoyaltyTransaction[];
  customerProfile: CustomerProfile;
  recentlyViewed: string[];
  settings: PharmacySettings;
  cart: CartItem[];
  favorites: string[];
  shoppingMode: ShoppingMode;
}

export const FUTURE_GOOGLE_SHEETS_CONFIG: DataSourceConfig = {
  mode: 'localStorage',
  connected: false,
  workbookName: 'Albasma Pharmacy Catalog',
  sheets: ['Products', 'Categories', 'Offers'],
  appsScriptEndpoint: '',
};

const STORAGE_KEYS = {
  products: 'albasma_v2_products',
  categories: 'albasma_v2_categories',
  brands: 'albasma_v2_brands',
  promotions: 'albasma_v2_promotions',
  offers: 'albasma_v1_offers',
  banners: 'albasma_v2_banners',
  gallery: 'albasma_v2_gallery',
  homeSections: 'albasma_v2_home_sections',
  topNavItems: 'albasma_v2_top_nav',
  promoCarouselItems: 'albasma_v2_promo_carousel',
  storefrontConfig: 'albasma_v2_storefront_config',
  categoryMeta: 'albasma_v2_category_meta',
  orders: 'albasma_v1_orders',
  movements: 'albasma_v1_movements',
  requests: 'albasma_v1_requests',
  inquiries: 'albasma_v2_inquiries',
  notifications: 'albasma_v2_notifications',
  loyaltyConfig: 'albasma_v2_loyalty_config',
  loyaltyTransactions: 'albasma_v2_loyalty_tx',
  customerProfile: 'albasma_v2_customer',
  recentlyViewed: 'albasma_v2_recent',
  settings: 'albasma_v2_settings',
  cart: 'albasma_v1_cart',
  favorites: 'albasma_v1_favorites',
  shoppingMode: 'albasma_v2_shopping_mode',
} as const;

export type StorageErrorHandler = (key: string, isQuotaExceeded: boolean) => void;

let storageErrorHandler: StorageErrorHandler | null = null;

function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as {name?: string; code?: number};
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014
  );
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (err) {
    storageErrorHandler?.(key, isQuotaError(err));
    return false;
  }
}

/**
 * Clean Data-Access Layer interface ready for future Google Sheets / Apps Script integration.
 */
export interface PharmacyRepository {
  loadAll(): PersistedPharmacyState;
  save<K extends keyof PersistedPharmacyState>(key: K, value: PersistedPharmacyState[K]): boolean;
  restoreDefaults(): PersistedPharmacyState;
  getDataSourceInfo(): DataSourceConfig;
  setStorageErrorHandler(handler: StorageErrorHandler | null): void;
}

class LocalStoragePharmacyRepository implements PharmacyRepository {
  loadAll(): PersistedPharmacyState {
    const savedSettings = readJson<Partial<PharmacySettings>>(STORAGE_KEYS.settings, {});
    const mergedSettings: PharmacySettings = {
      ...DEFAULT_SETTINGS,
      ...savedSettings,
      menTheme: {
        ...DEFAULT_MEN_THEME,
        ...(savedSettings.menTheme || {}),
      },
      womenTheme: {
        ...DEFAULT_WOMEN_THEME,
        ...(savedSettings.womenTheme || {}),
      },
    };
    const mergedLoyalty = {
      ...DEFAULT_LOYALTY_CONFIG,
      ...readJson<Partial<LoyaltyConfig>>(STORAGE_KEYS.loyaltyConfig, {}),
    };
    const mergedProfile = {
      ...DEFAULT_CUSTOMER_PROFILE,
      ...readJson<Partial<CustomerProfile>>(STORAGE_KEYS.customerProfile, {}),
    };
    const savedStorefront = readJson<Partial<StorefrontConfig>>(STORAGE_KEYS.storefrontConfig, {});
    const mergedStorefront: StorefrontConfig = {
      ...DEFAULT_STOREFRONT_CONFIG,
      ...savedStorefront,
      sectionVisibility: {
        ...DEFAULT_STOREFRONT_CONFIG.sectionVisibility,
        ...(savedStorefront.sectionVisibility || {}),
      },
      sectionOrder:
        Array.isArray(savedStorefront.sectionOrder) && savedStorefront.sectionOrder.length > 0
          ? savedStorefront.sectionOrder
          : DEFAULT_STOREFRONT_CONFIG.sectionOrder,
    };
    return {
      products: readJson<Product[]>(STORAGE_KEYS.products, []),
      categories: readJson<Category[]>(STORAGE_KEYS.categories, []),
      brands: readJson<Brand[]>(STORAGE_KEYS.brands, []),
      promotions: readJson<Promotion[]>(STORAGE_KEYS.promotions, []),
      offers: readJson<Offer[]>(STORAGE_KEYS.offers, []),
      banners: readJson<PromoBanner[]>(STORAGE_KEYS.banners, []),
      gallery: readJson<GalleryItem[]>(STORAGE_KEYS.gallery, []),
      homeSections: readJson<HomeSectionConfig[]>(STORAGE_KEYS.homeSections, SEED_HOME_SECTIONS),
      topNavItems: readJson<TopNavItemConfig[]>(STORAGE_KEYS.topNavItems, []),
      promoCarouselItems: readJson<PromoCarouselItem[]>(STORAGE_KEYS.promoCarouselItems, []),
      storefrontConfig: mergedStorefront,
      categoryMeta: readJson<CategoryMetaMap>(STORAGE_KEYS.categoryMeta, {}),
      orders: readJson<Order[]>(STORAGE_KEYS.orders, []),
      movements: readJson<StockMovement[]>(STORAGE_KEYS.movements, []),
      requests: readJson<MedicineRequest[]>(STORAGE_KEYS.requests, []),
      inquiries: readJson<ProductInquiry[]>(STORAGE_KEYS.inquiries, []),
      notifications: readJson<CustomerNotification[]>(STORAGE_KEYS.notifications, []),
      loyaltyConfig: mergedLoyalty,
      loyaltyTransactions: readJson<LoyaltyTransaction[]>(STORAGE_KEYS.loyaltyTransactions, []),
      customerProfile: mergedProfile,
      recentlyViewed: readJson<string[]>(STORAGE_KEYS.recentlyViewed, []),
      settings: mergedSettings,
      cart: readJson<CartItem[]>(STORAGE_KEYS.cart, []),
      favorites: readJson<string[]>(STORAGE_KEYS.favorites, []),
      shoppingMode: readJson<ShoppingMode>(STORAGE_KEYS.shoppingMode, 'men') === 'women' ? 'women' : 'men',
    };
  }

  save<K extends keyof PersistedPharmacyState>(key: K, value: PersistedPharmacyState[K]): boolean {
    return writeJson(STORAGE_KEYS[key], value);
  }

  restoreDefaults(): PersistedPharmacyState {
    const fresh: PersistedPharmacyState = {
      products: [],
      categories: [],
      brands: [],
      promotions: [],
      offers: [],
      banners: [],
      gallery: [],
      homeSections: SEED_HOME_SECTIONS,
      topNavItems: [],
      promoCarouselItems: [],
      storefrontConfig: DEFAULT_STOREFRONT_CONFIG,
      categoryMeta: {},
      orders: [],
      movements: [],
      requests: [],
      inquiries: [],
      notifications: [],
      loyaltyConfig: DEFAULT_LOYALTY_CONFIG,
      loyaltyTransactions: [],
      customerProfile: DEFAULT_CUSTOMER_PROFILE,
      recentlyViewed: [],
      settings: DEFAULT_SETTINGS,
      cart: [],
      favorites: [],
      shoppingMode: 'men',
    };
    (Object.keys(fresh) as (keyof PersistedPharmacyState)[]).forEach((k) => {
      this.save(k, fresh[k]);
    });
    return fresh;
  }

  getDataSourceInfo(): DataSourceConfig {
    return FUTURE_GOOGLE_SHEETS_CONFIG;
  }

  setStorageErrorHandler(handler: StorageErrorHandler | null): void {
    storageErrorHandler = handler;
  }
}

export const pharmacyRepository: PharmacyRepository = new LocalStoragePharmacyRepository();
