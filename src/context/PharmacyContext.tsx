import React, {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react';
import {DEFAULT_MEN_THEME, DEFAULT_WOMEN_THEME} from '../data/seedData';
import {pharmacyRepository} from '../services/dataRepository';
import {
  AdminSection,
  Brand,
  CartItem,
  Category,
  CustomerNotification,
  CustomerProfile,
  CustomerRoute,
  DeliveryMethod,
  HomeSectionConfig,
  Locale,
  LoyaltyConfig,
  LoyaltyTransaction,
  MedicineRequest,
  Offer,
  Order,
  OrderStatus,
  PaymentMethod,
  PharmacySettings,
  Product,
  ProductInquiry,
  PromoBanner,
  Promotion,
  ShoppingMode,
  StockMovement,
} from '../types/pharmacy';
import {calculatePointsForAmount, computeLoyaltySnapshot, LoyaltySnapshot} from '../utils/loyaltyEngine';
import {calculateSmartCart, CartCalculationResult} from '../utils/promotionsEngine';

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
  sort?: 'featured' | 'newest' | 'price-asc' | 'price-desc' | 'name' | 'popular';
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
  catalogIntent: CatalogFilterIntent;
  navigateCustomer: (
    route: CustomerRoute,
    opts?: {productId?: string; brandId?: string; filter?: CatalogFilterIntent},
  ) => void;
  navigateAdmin: (section?: AdminSection) => void;
  clearCatalogIntent: () => void;

  // Core Data
  products: Product[];
  categories: Category[];
  brands: Brand[];
  promotions: Promotion[];
  offers: Offer[];
  banners: PromoBanner[];
  homeSections: HomeSectionConfig[];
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
    customerName: string;
    phone: string;
    address: string;
    notes?: string;
    deliveryMethod: DeliveryMethod;
    paymentMethod: PaymentMethod;
    redeemPoints?: number;
  }) => Order | null;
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

  // Admin CRUD
  saveProduct: (product: Omit<Product, 'id' | 'createdAt' | 'soldCount'> & {id?: string}) => void;
  deleteProduct: (productId: string) => void;
  toggleProductActive: (productId: string) => void;
  adjustStock: (input: {
    productId: string;
    type: 'in' | 'out';
    quantity: number;
    batchNumber: string;
    reason: string;
    expirationDate?: string;
  }) => void;
  saveCategory: (category: Category) => void;
  deleteCategory: (categoryId: string) => void;
  reorderCategories: (next: Category[]) => void;
  saveBrand: (brand: Brand) => void;
  deleteBrand: (brandId: string) => void;
  savePromotion: (promo: Omit<Promotion, 'id'> & {id?: string}) => void;
  deletePromotion: (promoId: string) => void;
  saveBanner: (banner: Omit<PromoBanner, 'id'> & {id?: string}) => void;
  deleteBanner: (bannerId: string) => void;
  reorderBanners: (next: PromoBanner[]) => void;
  saveHomeSections: (next: HomeSectionConfig[]) => void;
  updateLoyaltyConfig: (next: LoyaltyConfig) => void;
  saveOffer: (offer: Omit<Offer, 'id'> & {id?: string}) => void;
  deleteOffer: (offerId: string) => void;
  updateSettings: (next: PharmacySettings) => void;
  restoreSampleData: () => void;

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
      'inventory',
      'orders',
      'inquiries',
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
    };
  }
  const map: Record<string, CustomerRoute> = {
    '/': 'home',
    '/shop': 'shop',
    '/brands': 'brands',
    '/favorites': 'favorites',
    '/orders': 'orders',
    '/checkout': 'checkout',
    '/account': 'account',
    '/request': 'request',
    '/info': 'info',
  };
  return {
    isAdmin: false,
    adminSection: 'overview',
    route: map[lower] || 'home',
    productId: null,
    brandId: null,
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
  const [catalogIntent, setCatalogIntent] = useState<CatalogFilterIntent>({});
  const [isRouteLoading, setIsRouteLoading] = useState(false);

  const [products, setProducts] = useState<Product[]>(initial.products);
  const [categories, setCategories] = useState<Category[]>(initial.categories);
  const [brands, setBrands] = useState<Brand[]>(initial.brands);
  const [promotions, setPromotions] = useState<Promotion[]>(initial.promotions);
  const [offers, setOffers] = useState<Offer[]>(initial.offers);
  const [banners, setBanners] = useState<PromoBanner[]>(initial.banners);
  const [homeSections, setHomeSections] = useState<HomeSectionConfig[]>(initial.homeSections);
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
    pharmacyRepository.save('homeSections', homeSections);
  }, [homeSections]);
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

  useEffect(() => {
    const onPop = () => {
      const parsed = parseLocationPath();
      setIsAdmin(parsed.isAdmin);
      setAdminSection(parsed.adminSection);
      setCustomerRoute(parsed.route);
      setActiveProductId(parsed.productId);
      setActiveBrandId(parsed.brandId);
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
      opts?: {productId?: string; brandId?: string; filter?: CatalogFilterIntent},
    ) => {
      setIsAdmin(false);
      setCustomerRoute(route);
      if (opts?.productId !== undefined) setActiveProductId(opts.productId);
      if (opts?.brandId !== undefined) setActiveBrandId(opts.brandId);
      if (opts?.filter) setCatalogIntent(opts.filter);
      else if (route !== 'shop') setCatalogIntent({});

      const path =
        route === 'home'
          ? '/'
          : route === 'product' && opts?.productId
          ? `/product/${opts.productId}`
          : route === 'brand' && opts?.brandId
          ? `/brand/${opts.brandId}`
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
    (input: {
      customerName: string;
      phone: string;
      address: string;
      notes?: string;
      deliveryMethod: DeliveryMethod;
      paymentMethod: PaymentMethod;
      redeemPoints?: number;
    }): Order | null => {
      const calc = calculateSmartCart({
        cart,
        products,
        promotions,
        settings,
        deliveryMethod: input.deliveryMethod,
        validOrdersCount: loyaltySnapshot.validOrderCount,
        customerTier: loyaltySnapshot.tier,
      });

      if (calc.lines.length === 0) {
        notify('لا توجد منتجات متوفرة في السلة لإتمام الطلب.', 'warning');
        return null;
      }

      const ptsRequested = Math.min(loyaltySnapshot.balance, Math.max(0, input.redeemPoints || 0));
      const loyaltyDiscount =
        ptsRequested >= loyaltyConfig.minRedeemPoints && loyaltyConfig.redeemPointsUnit > 0
          ? Math.min(
              calc.subtotalAfterDiscounts,
              Number(((ptsRequested / loyaltyConfig.redeemPointsUnit) * loyaltyConfig.redeemValueLyd).toFixed(2)),
            )
          : 0;

      const finalTotal = Math.max(0, Number((calc.subtotalAfterDiscounts - loyaltyDiscount + calc.deliveryFee).toFixed(2)));
      const earnedPts = calculatePointsForAmount(finalTotal, loyaltyConfig);
      const orderNum = `ALB-${1044 + orders.length}`;

      const newOrder: Order = {
        id: `ord-${Date.now()}`,
        orderNumber: orderNum,
        createdAt: new Date().toISOString(),
        customerName: input.customerName.trim(),
        phone: input.phone.trim(),
        address: input.deliveryMethod === 'pickup' ? 'استلام من الصيدلية' : input.address.trim(),
        notes: input.notes?.trim() || '',
        deliveryMethod: input.deliveryMethod,
        paymentMethod: input.paymentMethod,
        items: calc.lines.map((l) => ({
          productId: l.product.id,
          nameAr: l.product.nameAr,
          nameEn: l.product.nameEn,
          brand: l.product.brand,
          price: l.unitPrice,
          originalPrice: l.originalUnitPrice,
          quantity: l.quantity,
          image: l.product.image,
          appliedPromoName: l.appliedPromoName,
        })),
        subtotal: calc.originalSubtotal,
        discountTotal: calc.totalDiscount,
        loyaltyDiscount,
        loyaltyPointsUsed: loyaltyDiscount > 0 ? ptsRequested : 0,
        loyaltyPointsEarned: earnedPts,
        appliedPromotions: calc.appliedPromotions.map((p) => p.nameAr),
        deliveryFee: calc.deliveryFee,
        total: finalTotal,
        status: 'pending',
        isDemo: true,
      };

      setOrders((prev) => [newOrder, ...prev]);

      // Update loyalty balance & history
      if (loyaltyDiscount > 0 && ptsRequested > 0) {
        setCustomerProfile((prev) => ({
          ...prev,
          redeemedPoints: prev.redeemedPoints + ptsRequested,
        }));
        setLoyaltyTransactions((prev) => [
          {
            id: `ltx-r-${Date.now()}`,
            date: new Date().toISOString().split('T')[0],
            type: 'redeem',
            points: -ptsRequested,
            descriptionAr: `استبدال نقاط في الطلب ${orderNum}`,
            orderNumber: orderNum,
          },
          ...prev,
        ]);
      }
      if (earnedPts > 0) {
        setLoyaltyTransactions((prev) => [
          {
            id: `ltx-e-${Date.now() + 1}`,
            date: new Date().toISOString().split('T')[0],
            type: 'earn',
            points: earnedPts,
            descriptionAr: `نقاط مكتسبة من الطلب ${orderNum}`,
            orderNumber: orderNum,
          },
          ...prev,
        ]);
      }

      // Decrease demo stock & log movements
      const nowDate = new Date().toISOString().split('T')[0];
      const newMovements: StockMovement[] = [];
      setProducts((prev) =>
        prev.map((prod) => {
          const ordered = calc.lines.find((l) => l.product.id === prod.id);
          if (!ordered) return prod;
          newMovements.push({
            id: `mov-${Date.now()}-${prod.id}`,
            productId: prod.id,
            productNameAr: prod.nameAr,
            type: 'out',
            quantity: ordered.quantity,
            batchNumber: prod.batchNumber,
            reason: `طلب تجريبي رقم ${orderNum}`,
            date: nowDate,
          });
          return {
            ...prod,
            stock: Math.max(0, prod.stock - ordered.quantity),
            soldCount: prod.soldCount + ordered.quantity,
          };
        }),
      );
      if (newMovements.length > 0) {
        setMovements((prev) => [...newMovements, ...prev]);
      }

      setCart([]);
      pushCustomerNotification({
        titleAr: `تم تسجيل طلبك ${orderNum}`,
        messageAr:
          earnedPts > 0
            ? `اكتسبت ${earnedPts} نقطة ولاء تجريبية من هذا الطلب.`
            : 'يمكنك متابعة حالة طلبك من صفحة طلباتي.',
        tone: earnedPts > 0 ? 'loyalty' : 'order',
      });
      notify(
        earnedPts > 0
          ? `تم تسجيل الطلب ${orderNum} واكتسبت ${earnedPts} نقطة ولاء!`
          : `تم تسجيل الطلب التجريبي بنجاح (${orderNum}).`,
        'celebrate',
      );
      return newOrder;
    },
    [
      cart,
      products,
      promotions,
      settings,
      loyaltySnapshot.validOrderCount,
      loyaltySnapshot.tier,
      loyaltySnapshot.balance,
      loyaltyConfig,
      orders.length,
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
      notify('تم إنشاء وتفعيل ملف العميل التجريبي محلياً.', 'success');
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
        name: prev.name === 'عميل تجريبي' ? `عميل البسمة (${clean.slice(-4)})` : prev.name,
        loggedIn: true,
      }));
      notify('تم الدخول إلى الملف التجريبي المحلي بنجاح.', 'success');
      return true;
    },
    [notify],
  );

  const logoutDemoCustomer = useCallback(() => {
    setCustomerProfile((prev) => ({...prev, loggedIn: false}));
    notify('تم تسجيل الخروج من الملف التجريبي.', 'info');
  }, [notify]);

  const updateCustomerProfile = useCallback(
    (patch: Partial<CustomerProfile>) => {
      setCustomerProfile((prev) => ({...prev, ...patch}));
      notify('تم حفظ تفضيلات وبيانات الملف التجريبي.', 'success');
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
      notify('تم إرسال استفسارك إلى سجل الإدارة التجريبي بنجاح.', 'success');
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

  // Admin CRUD
  const saveProduct = useCallback(
    (payload: Omit<Product, 'id' | 'createdAt' | 'soldCount'> & {id?: string}) => {
      if (payload.id) {
        setProducts((prev) => prev.map((p) => (p.id === payload.id ? {...p, ...payload} : p)));
        notify('تم تحديث بيانات المنتج بنجاح.', 'success');
      } else {
        const created: Product = {
          ...payload,
          id: `prod-${Date.now()}`,
          createdAt: new Date().toISOString().split('T')[0],
          soldCount: 0,
          requestCount: 0,
        };
        setProducts((prev) => [created, ...prev]);
        notify('تمت إضافة المنتج الجديد إلى الكتالوج المحلي.', 'success');
      }
    },
    [notify],
  );

  const deleteProduct = useCallback(
    (productId: string) => {
      setProducts((prev) => prev.filter((p) => p.id !== productId));
      setCart((prev) => prev.filter((c) => c.productId !== productId));
      setFavorites((prev) => prev.filter((id) => id !== productId));
      notify('تم حذف المنتج.', 'info');
    },
    [notify],
  );

  const toggleProductActive = useCallback(
    (productId: string) => {
      setProducts((prev) => prev.map((p) => (p.id === productId ? {...p, active: !p.active} : p)));
      notify('تم تغيير حالة تفعيل المنتج.', 'info');
    },
    [notify],
  );

  const adjustStock = useCallback(
    (input: {
      productId: string;
      type: 'in' | 'out';
      quantity: number;
      batchNumber: string;
      reason: string;
      expirationDate?: string;
    }) => {
      const target = products.find((p) => p.id === input.productId);
      if (!target || input.quantity <= 0) return;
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
    },
    [products, notify],
  );

  const saveCategory = useCallback(
    (cat: Category) => {
      setCategories((prev) => {
        const exists = prev.some((c) => c.id === cat.id);
        return exists ? prev.map((c) => (c.id === cat.id ? cat : c)) : [...prev, cat];
      });
      notify('تم حفظ القسم بنجاح.', 'success');
    },
    [notify],
  );

  const deleteCategory = useCallback(
    (categoryId: string) => {
      const hasProducts = products.some((p) => p.categoryId === categoryId);
      if (hasProducts) {
        notify('لا يمكن حذف قسم يحتوي على منتجات حالية. انقل المنتجات أولاً.', 'warning');
        return;
      }
      setCategories((prev) => prev.filter((c) => c.id !== categoryId));
      notify('تم حذف القسم.', 'info');
    },
    [products, notify],
  );

  const reorderCategories = useCallback((next: Category[]) => {
    setCategories(next.map((c, idx) => ({...c, order: idx + 1})));
  }, []);

  const saveBrand = useCallback(
    (brand: Brand) => {
      setBrands((prev) => {
        const exists = prev.some((b) => b.id === brand.id);
        return exists ? prev.map((b) => (b.id === brand.id ? brand : b)) : [...prev, brand];
      });
      notify('تم حفظ العلامة التجارية بنجاح.', 'success');
    },
    [notify],
  );

  const deleteBrand = useCallback(
    (brandId: string) => {
      setBrands((prev) => prev.filter((b) => b.id !== brandId));
      notify('تم حذف العلامة التجارية.', 'info');
    },
    [notify],
  );

  const savePromotion = useCallback(
    (promo: Omit<Promotion, 'id'> & {id?: string}) => {
      if (promo.id) {
        setPromotions((prev) => prev.map((p) => (p.id === promo.id ? {...p, ...promo, id: p.id} : p)));
        notify('تم تحديث العرض الترويجي بنجاح.', 'success');
      } else {
        setPromotions((prev) => [{...promo, id: `promo-${Date.now()}`}, ...prev]);
        pushCustomerNotification({
          titleAr: `عرض جديد: ${promo.nameAr}`,
          messageAr: promo.descriptionAr || 'تفقد العروض النشطة الآن داخل المتجر.',
          tone: 'offer',
        });
        notify('تم إنشاء العرض الترويجي الجديد.', 'celebrate');
      }
    },
    [notify, pushCustomerNotification],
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
      if (banner.id) {
        setBanners((prev) => prev.map((b) => (b.id === banner.id ? {...b, ...banner, id: b.id} : b)));
        notify('تم تحديث البانر الإعلاني.', 'success');
      } else {
        setBanners((prev) => [...prev, {...banner, id: `ban-${Date.now()}`}]);
        notify('تمت إضافة البانر الجديد.', 'success');
      }
    },
    [notify],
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

  const saveHomeSections = useCallback(
    (next: HomeSectionConfig[]) => {
      setHomeSections(next.map((s, idx) => ({...s, order: idx + 1})));
      notify('تم حفظ ترتيب وإعدادات أقسام الرئيسية.', 'success');
    },
    [notify],
  );

  const updateLoyaltyConfig = useCallback(
    (next: LoyaltyConfig) => {
      setLoyaltyConfig(next);
      notify('تم حفظ قواعد برنامج الولاء والمكافآت.', 'success');
    },
    [notify],
  );

  const saveOffer = useCallback(
    (offer: Omit<Offer, 'id'> & {id?: string}) => {
      if (offer.id) {
        setOffers((prev) => prev.map((o) => (o.id === offer.id ? {...o, ...offer, id: o.id} : o)));
        notify('تم تحديث العرض بنجاح.', 'success');
      } else {
        setOffers((prev) => [{...offer, id: `off-${Date.now()}`}, ...prev]);
        notify('تم إنشاء العرض الجديد.', 'success');
      }
    },
    [notify],
  );

  const deleteOffer = useCallback(
    (offerId: string) => {
      setOffers((prev) => prev.filter((o) => o.id !== offerId));
      notify('تم حذف العرض.', 'info');
    },
    [notify],
  );

  const updateSettings = useCallback(
    (next: PharmacySettings) => {
      setSettings(next);
      notify('تم حفظ إعدادات الصيدلية محلياً.', 'success');
    },
    [notify],
  );

  const restoreSampleData = useCallback(() => {
    const fresh = pharmacyRepository.restoreDefaults();
    setProducts(fresh.products);
    setCategories(fresh.categories);
    setBrands(fresh.brands);
    setPromotions(fresh.promotions);
    setOffers(fresh.offers);
    setBanners(fresh.banners);
    setHomeSections(fresh.homeSections);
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
    notify('تمت استعادة البيانات التجريبية الافتراضية بنجاح.', 'success');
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
    catalogIntent,
    navigateCustomer,
    navigateAdmin,
    clearCatalogIntent,
    products,
    categories,
    brands,
    promotions,
    offers,
    banners,
    homeSections,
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
    saveHomeSections,
    updateLoyaltyConfig,
    saveOffer,
    deleteOffer,
    updateSettings,
    restoreSampleData,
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
