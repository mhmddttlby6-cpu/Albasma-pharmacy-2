export type Locale = 'ar' | 'en';

export type ShoppingMode = 'men' | 'women';
export type TargetAudience = 'men' | 'women' | 'shared';

export interface ThemePalette {
  primary: string;
  primaryHover: string;
  soft: string;
  accent: string;
  accentSoft: string;
  canvasTint: string;
  borderTint: string;
  labelAr: string;
  subtitleAr: string;
}

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'preparing'
  | 'ready'
  | 'delivered'
  | 'cancelled';

export type DeliveryMethod = 'delivery' | 'pickup';
export type PaymentMethod = 'cod' | 'pickup_payment';

export interface Subcategory {
  id: string;
  nameAr: string;
  nameEn: string;
  iconName?: string;
  active?: boolean;
}

export interface Category {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn: string;
  subcategories: Subcategory[];
  iconName: string;
  image?: string;
  accentTone: 'blue' | 'mint';
  targetAudience?: TargetAudience;
  order: number;
  active: boolean;
}

export interface Brand {
  id: string;
  name: string;
  nameAr: string;
  logo?: string;
  descriptionAr: string;
  descriptionEn: string;
  featured: boolean;
  active: boolean;
}

export interface Product {
  id: string;
  sku: string;
  nameAr: string;
  nameEn: string;
  brand: string;
  brandId?: string;
  categoryId: string;
  subcategoryId: string;
  extraCategoryIds?: string[];
  image: string;
  images?: string[];
  imageFocal?: string;
  descriptionAr: string;
  descriptionEn: string;
  featuresAr?: string[];
  attributesAr?: string[];
  usageInfoAr?: string;
  warningsAr?: string;
  storageAr?: string;
  tags?: string[];
  searchKeywords?: string[];
  targetAudience?: TargetAudience;
  price: number;
  offerPrice?: number | null;
  stock: number;
  minStock: number;
  unitAr: string;
  unitEn: string;
  active: boolean;
  featured: boolean;
  bestSeller: boolean;
  recentlyAdded: boolean;
  createdAt: string;
  batchNumber: string;
  expirationDate: string;
  soldCount: number;
  requestCount?: number;
  requiresPharmacistNote?: boolean;
}

export interface StockMovement {
  id: string;
  productId: string;
  productNameAr: string;
  type: 'in' | 'out';
  quantity: number;
  batchNumber: string;
  reason: string;
  date: string;
}

export type PromotionType =
  | 'product_discount'
  | 'category_discount'
  | 'brand_discount'
  | 'group_discount'
  | 'buy_x_get_discount'
  | 'buy_x_get_y_free'
  | 'bundle'
  | 'multi_unit'
  | 'min_order_discount'
  | 'repeat_purchase'
  | 'loyalty_offer'
  | 'free_delivery';

export interface Promotion {
  id: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn?: string;
  image?: string;
  type: PromotionType;
  productIds?: string[];
  categoryIds?: string[];
  brandIds?: string[];
  discountType: 'percent' | 'fixed';
  discountValue: number;
  bundlePrice?: number;
  minQty?: number;
  freeQty?: number;
  minOrderValue?: number;
  maxDiscount?: number;
  minOrdersCount?: number;
  minLoyaltyTier?: LoyaltyTierId;
  startDate: string;
  endDate: string;
  active: boolean;
  priority: number;
  targetAudience?: TargetAudience;
}

/** Legacy Offer interface kept for backwards compatibility with existing CSV exports */
export interface Offer {
  id: string;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  discountPercent: number;
  startDate: string;
  endDate: string;
  active: boolean;
  categoryId?: string;
  productIds?: string[];
  targetAudience?: TargetAudience;
  image?: string;
}

export interface PromoBanner {
  id: string;
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  ctaLabelAr: string;
  ctaLabelEn: string;
  image: string;
  targetType: 'shop' | 'category' | 'brand' | 'product' | 'offers' | 'bundles' | 'request';
  targetValue?: string;
  accentTone: 'blue' | 'mint' | 'dark';
  targetAudience?: TargetAudience;
  startDate: string;
  endDate: string;
  order: number;
  active: boolean;
}

export type GalleryCategory =
  | 'interior'
  | 'exterior'
  | 'services'
  | 'products'
  | 'promotions'
  | 'team'
  | 'other';

export interface GalleryItem {
  id: string;
  titleAr: string;
  titleEn?: string;
  descriptionAr?: string;
  descriptionEn?: string;
  imageUrl: string;
  category: GalleryCategory;
  order: number;
  visible: boolean;
  archived: boolean;
  /** Linked Google Drive Media sheet record ID when uploaded via backend. */
  mediaId?: string;
  createdAt: string;
}

export type HomeSectionId =
  | 'main_banner'
  | 'carousel'
  | 'categories'
  | 'subcategory_shortcuts'
  | 'best_sellers'
  | 'most_requested'
  | 'new_arrivals'
  | 'special_offers'
  | 'popular_brands'
  | 'recommended'
  | 'similar_picks'
  | 'bundles'
  | 'frequently_together'
  | 'recently_viewed'
  | 'seasonal_campaigns';

export interface HomeSectionConfig {
  id: HomeSectionId;
  titleAr: string;
  titleEn: string;
  subtitleAr?: string;
  visible: boolean;
  order: number;
  displayStyle: 'grid' | 'scroll' | 'banner';
  selectedProductIds?: string[];
}

export type TopNavTargetRoute =
  | 'offers'
  | 'discounts'
  | 'bundles'
  | 'events'
  | 'seasonal'
  | 'brands'
  | 'shop'
  | 'request'
  | 'info';

export type TopNavIconName =
  | 'tag'
  | 'percent'
  | 'package'
  | 'calendar'
  | 'sparkles'
  | 'award'
  | 'grid'
  | 'pill'
  | 'info'
  | 'heart'
  | 'user'
  | 'megaphone'
  | 'star'
  | 'gift';

export type TopNavTone = 'blue' | 'mint' | 'teal' | 'slate' | 'amber';

export interface TopNavItemConfig {
  id: string;
  labelAr: string;
  labelEn: string;
  target: TopNavTargetRoute;
  iconName: TopNavIconName;
  tone: TopNavTone;
  visible: boolean;
  order: number;
}

export type LoyaltyTierId = 'bronze' | 'silver' | 'gold';

export interface LoyaltyConfig {
  enabled: boolean;
  pointsPerAmount: number;
  amountUnitLyd: number;
  redeemPointsUnit: number;
  redeemValueLyd: number;
  minRedeemPoints: number;
  silverThresholdPts: number;
  goldThresholdPts: number;
  repeatOrderDiscountPercent: number;
  repeatOrderMinCount: number;
  birthdayBonusPoints: number;
  seasonalMessageAr: string;
}

export interface LoyaltyTransaction {
  id: string;
  date: string;
  type: 'earn' | 'redeem' | 'bonus';
  points: number;
  descriptionAr: string;
  orderNumber?: string;
}

export interface CustomerProfile {
  id: string;
  name: string;
  phone: string;
  city: string;
  address: string;
  birthday?: string;
  preferredCategories: string[];
  loggedIn: boolean;
  bonusPoints: number;
  redeemedPoints: number;
  createdAt: string;
}

export interface ProductInquiry {
  id: string;
  createdAt: string;
  productId?: string;
  productName: string;
  type: 'question' | 'availability' | 'request';
  question: string;
  customerName: string;
  phone: string;
  status: 'new' | 'answered' | 'closed';
  pharmacistNote?: string;
}

export interface CustomerNotification {
  id: string;
  createdAt: string;
  titleAr: string;
  messageAr: string;
  tone: 'info' | 'offer' | 'loyalty' | 'order';
  read: boolean;
}

export interface CartItem {
  productId: string;
  quantity: number;
}

export interface OrderItem {
  productId: string;
  nameAr: string;
  nameEn: string;
  brand: string;
  price: number;
  originalPrice?: number;
  quantity: number;
  image: string;
  appliedPromoName?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  createdAt: string;
  customerName: string;
  phone: string;
  address: string;
  notes?: string;
  deliveryMethod: DeliveryMethod;
  paymentMethod: PaymentMethod;
  items: OrderItem[];
  subtotal: number;
  discountTotal?: number;
  loyaltyDiscount?: number;
  loyaltyPointsUsed?: number;
  loyaltyPointsEarned?: number;
  appliedPromotions?: string[];
  deliveryFee: number;
  total: number;
  status: OrderStatus;
  isDemo: boolean;
}

export interface MedicineRequest {
  id: string;
  createdAt: string;
  productName: string;
  brand?: string;
  strengthOrSize?: string;
  customerName: string;
  phone: string;
  notes?: string;
  status: 'new' | 'reviewed' | 'fulfilled';
}

export interface PharmacySettings {
  nameAr: string;
  nameEn: string;
  logoUrl?: string;
  logoSizePx?: number;
  menTheme?: ThemePalette;
  womenTheme?: ThemePalette;
  carouselAutoplay?: boolean;
  carouselIntervalMs?: number;
  menPromoTitleAr?: string;
  menPromoSubtitleAr?: string;
  womenPromoTitleAr?: string;
  womenPromoSubtitleAr?: string;
  phone: string;
  whatsapp: string;
  address: string;
  city: string;
  deliveryFee: number;
  freeDeliveryThreshold: number;
  minOrderDiscountThreshold: number;
  minOrderDiscountPercent: number;
  openingHours: string;
  currencyAr: string;
  currencyEn: string;
  deliveryNoteAr: string;
  freeDeliveryBeforeMsgAr: string;
  freeDeliveryUnlockedMsgAr: string;
  minOrderBeforeMsgAr: string;
  minOrderUnlockedMsgAr: string;
}

export interface DataSourceConfig {
  mode: 'localStorage' | 'googleSheets';
  connected: boolean;
  workbookName: string;
  sheets: string[];
  appsScriptEndpoint: string;
}

export type CustomerRoute =
  | 'home'
  | 'shop'
  | 'offers'
  | 'discounts'
  | 'bundles'
  | 'events'
  | 'brands'
  | 'brand'
  | 'product'
  | 'favorites'
  | 'orders'
  | 'checkout'
  | 'account'
  | 'request'
  | 'info';

export type AdminSection =
  | 'overview'
  | 'storefront'
  | 'products'
  | 'categories'
  | 'brands'
  | 'promotions'
  | 'home-builder'
  | 'gallery'
  | 'inventory'
  | 'orders'
  | 'inquiries'
  | 'loyalty'
  | 'reports'
  | 'settings';
