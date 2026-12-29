import {
  DEFAULT_CUSTOMER_PROFILE,
  DEFAULT_LOYALTY_CONFIG,
  DEFAULT_MEN_THEME,
  DEFAULT_SETTINGS,
  DEFAULT_WOMEN_THEME,
  SEED_BANNERS,
  SEED_BRANDS,
  SEED_CATEGORIES,
  SEED_GALLERY_ITEMS,
  SEED_HOME_SECTIONS,
  SEED_INQUIRIES,
  SEED_LOYALTY_TRANSACTIONS,
  SEED_MOVEMENTS,
  SEED_NOTIFICATIONS,
  SEED_OFFERS,
  SEED_ORDERS,
  SEED_PRODUCTS,
  SEED_PROMOTIONS,
  SEED_REQUESTS,
} from '../data/seedData';
import {
  Brand,
  CartItem,
  Category,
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
  Promotion,
  ShoppingMode,
  StockMovement,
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
    return {
      products: readJson<Product[]>(STORAGE_KEYS.products, SEED_PRODUCTS),
      categories: readJson<Category[]>(STORAGE_KEYS.categories, SEED_CATEGORIES),
      brands: readJson<Brand[]>(STORAGE_KEYS.brands, SEED_BRANDS),
      promotions: readJson<Promotion[]>(STORAGE_KEYS.promotions, SEED_PROMOTIONS),
      offers: readJson<Offer[]>(STORAGE_KEYS.offers, SEED_OFFERS),
      banners: readJson<PromoBanner[]>(STORAGE_KEYS.banners, SEED_BANNERS),
      gallery: readJson<GalleryItem[]>(STORAGE_KEYS.gallery, SEED_GALLERY_ITEMS),
      homeSections: readJson<HomeSectionConfig[]>(STORAGE_KEYS.homeSections, SEED_HOME_SECTIONS),
      orders: readJson<Order[]>(STORAGE_KEYS.orders, SEED_ORDERS),
      movements: readJson<StockMovement[]>(STORAGE_KEYS.movements, SEED_MOVEMENTS),
      requests: readJson<MedicineRequest[]>(STORAGE_KEYS.requests, SEED_REQUESTS),
      inquiries: readJson<ProductInquiry[]>(STORAGE_KEYS.inquiries, SEED_INQUIRIES),
      notifications: readJson<CustomerNotification[]>(STORAGE_KEYS.notifications, SEED_NOTIFICATIONS),
      loyaltyConfig: mergedLoyalty,
      loyaltyTransactions: readJson<LoyaltyTransaction[]>(STORAGE_KEYS.loyaltyTransactions, SEED_LOYALTY_TRANSACTIONS),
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
      products: SEED_PRODUCTS,
      categories: SEED_CATEGORIES,
      brands: SEED_BRANDS,
      promotions: SEED_PROMOTIONS,
      offers: SEED_OFFERS,
      banners: SEED_BANNERS,
      gallery: SEED_GALLERY_ITEMS,
      homeSections: SEED_HOME_SECTIONS,
      orders: SEED_ORDERS,
      movements: SEED_MOVEMENTS,
      requests: SEED_REQUESTS,
      inquiries: SEED_INQUIRIES,
      notifications: SEED_NOTIFICATIONS,
      loyaltyConfig: DEFAULT_LOYALTY_CONFIG,
      loyaltyTransactions: SEED_LOYALTY_TRANSACTIONS,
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
