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
  | 'new'
  | 'awaiting_confirmation'
  | 'pending'
  | 'confirmed'
  | 'preparing'
  | 'ready'
  | 'delivered'
  | 'cancelled';

export type ProductAudienceFilter =
  | 'men'
  | 'women'
  | 'children'
  | 'seniors'
  | 'babies_diapers';

export interface ProductMetaEntry {
  audiences?: ProductAudienceFilter[];
  priceVisible?: boolean;
  deliveryEligible?: boolean;
  deliveryAvailable?: boolean;
  giftPointsEnabled?: boolean;
  giftPointsValue?: number;
  // Extended basic information
  shortDescriptionAr?: string;
  shortDescriptionEn?: string;
  detailedDescriptionAr?: string;
  detailedDescriptionEn?: string;
  subcategoryId?: string;
  brandId?: string;
  barcode?: string;
  sku?: string;
  manufacturer?: string;
  countryOfOrigin?: string;
  // Pharmaceutical information (admin-entered only, never fabricated)
  activeIngredient?: string;
  strength?: string;
  dosageForm?: string;
  packageSize?: string;
  prescriptionRequired?: boolean;
  storageInstructions?: string;
  usageInstructions?: string;
  warnings?: string;
  // Search, media, pricing & visibility metadata
  searchSynonyms?: string[];
  tags?: string[];
  extraImages?: string[];
  videoUrl?: string;
  previousPrice?: number;
  discountPrice?: number;
  discountStartDate?: string;
  discountEndDate?: string;
  featured?: boolean;
  isNewArrival?: boolean;
}

export type ProductMetaMap = Record<string, ProductMetaEntry>;

export interface OfferMetaEntry {
  giftPointsEnabled?: boolean;
  giftPointsValue?: number;
  image?: string;
}

export type OfferMetaMap = Record<string, OfferMetaEntry>;

export type DeliveryMethod = 'delivery' | 'pickup';
export type PaymentMethod = 'cod' | 'pickup_payment';

export interface Subcategory {
  id: string;
  nameAr: string;
  nameEn: string;
  iconName?: string;
  image?: string;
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
  coverImageUrl?: string;
  descriptionAr: string;
  descriptionEn: string;
  sortOrder?: number;
  featured: boolean;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface SubcategoryRecord {
  id: string;
  name: string;
  description: string;
  categoryId: string;
  imageUrl: string;
  sortOrder: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ProductRelationType = 'similar' | 'alternative' | 'complementary';

export interface ProductRelation {
  id: string;
  productId: string;
  relatedProductId: string;
  relationType: ProductRelationType;
  sortOrder: number;
  active: boolean;
  createdAt: string;
}

export interface ProductBatch {
  id: string;
  productId: string;
  batchNumber: string;
  quantity: number;
  expiryDate: string;
  purchaseDate: string;
  supplier: string;
  costPrice: number;
  createdAt: string;
  updatedAt: string;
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
  /** Additive metadata (synced via Settings.productMeta without changing Products sheet headers). */
  audiences?: ProductAudienceFilter[];
  priceVisible?: boolean;
  deliveryEligible?: boolean;
  giftPointsEnabled?: boolean;
  giftPointsValue?: number;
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
  /** Additive metadata (synced via Settings.offerMeta). */
  giftPointsEnabled?: boolean;
  giftPointsValue?: number;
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

export type PromoCarouselItemType =
  | 'offer'
  | 'discount'
  | 'bundle'
  | 'event'
  | 'seasonal'
  | 'custom';

export type PromoCarouselTargetType =
  | 'offers'
  | 'discounts'
  | 'bundles'
  | 'events'
  | 'brands'
  | 'brand'
  | 'category'
  | 'product'
  | 'shop'
  | 'request'
  | 'info'
  | 'url';

export type PromoTextPosition = 'bottom' | 'center' | 'top';
export type PromoAspectRatio = '16/9' | '16/7' | '21/9' | '4/3' | '3/2' | '1/1';

export interface PromoCarouselItem {
  id: string;
  type: PromoCarouselItemType;
  titleAr: string;
  titleEn: string;
  subtitleAr?: string;
  subtitleEn?: string;
  ctaLabelAr?: string;
  ctaLabelEn?: string;
  imageUrl: string;
  targetType: PromoCarouselTargetType;
  targetValue?: string;
  textPosition: PromoTextPosition;
  overlayColor: string;
  overlayOpacity: number; // 0..100
  textColor: string;
  titleSizePx: number;
  subtitleSizePx: number;
  cardWidthPx: number;
  cardHeightPx: number;
  aspectRatio: PromoAspectRatio;
  borderRadiusPx: number;
  visible: boolean;
  order: number;
}

export type StorefrontSectionKey =
  | 'promo_carousel'
  | 'quick_contact'
  | 'categories'
  | 'featured_products'
  | 'discounted_products'
  | 'new_arrivals'
  | 'brands'
  | 'trust_strip';

export type StorefrontFontFamily = 'Tajawal' | 'Cairo' | 'IBM Plex Sans Arabic' | 'system';
export type StorefrontShadowLevel = 'none' | 'sm' | 'md';

export interface StorefrontConfig {
  // Layout & Sections
  sectionOrder: StorefrontSectionKey[];
  sectionVisibility: Record<StorefrontSectionKey, boolean>;
  featuredLayout: 'carousel' | 'grid';
  featuredMobileCols: 2 | 3;
  featuredDesktopCols: 4 | 5 | 6;
  carouselAutoplay: boolean;
  carouselIntervalMs: number;
  sectionPaddingYPx: number;
  sectionGapPx: number;
  // Sizes
  logoSizePx: number;
  headerHeightPx: number;
  categoryIconSizePx: number;
  categoryCardWidthPx: number;
  productCardWidthPx: number;
  productImageHeightPx: number;
  promoHeightPx: number;
  buttonHeightPx: number;
  // Colors & Design
  primaryColor: string;
  primaryHoverColor: string;
  secondaryColor: string;
  accentColor: string;
  backgroundColor: string;
  surfaceColor: string;
  textColor: string;
  mutedTextColor: string;
  buttonBgColor: string;
  buttonTextColor: string;
  borderColor: string;
  borderRadiusPx: number;
  shadowLevel: StorefrontShadowLevel;
  fontFamily: StorefrontFontFamily;
  headingSizePx: number;
  bodySizePx: number;
  // Independent AR & EN Text & Content
  pharmacyNameAr: string;
  pharmacyNameEn: string;
  searchPlaceholderAr: string;
  searchPlaceholderEn: string;
  featuredHeadingAr: string;
  featuredHeadingEn: string;
  viewAllProductsLabelAr: string;
  viewAllProductsLabelEn: string;
  categoriesHeadingAr: string;
  categoriesHeadingEn: string;
  discountedHeadingAr: string;
  discountedHeadingEn: string;
  newArrivalsHeadingAr: string;
  newArrivalsHeadingEn: string;
  brandsHeadingAr: string;
  brandsHeadingEn: string;
  contactPharmacyLabelAr: string;
  contactPharmacyLabelEn: string;
  chatPharmacistLabelAr: string;
  chatPharmacistLabelEn: string;
  navHomeLabelAr: string;
  navHomeLabelEn: string;
  navShopLabelAr: string;
  navShopLabelEn: string;
  navOffersLabelAr: string;
  navOffersLabelEn: string;
  navCartLabelAr: string;
  navCartLabelEn: string;
  navAccountLabelAr: string;
  navAccountLabelEn: string;
  // Visibility & Navigation
  showTopStrip: boolean;
  featuredProductIds: string[];
}

export interface SubcategoryMetaEntry {
  nameAr?: string;
  nameEn?: string;
  image?: string;
  active?: boolean;
}

export interface CategoryMetaEntry {
  image?: string;
  descriptionAr?: string;
  descriptionEn?: string;
  subcategories?: Record<string, SubcategoryMetaEntry>;
}

export type CategoryMetaMap = Record<string, CategoryMetaEntry>;

export interface GiftRewardItem {
  id: string;
  titleAr: string;
  titleEn: string;
  descriptionAr?: string;
  descriptionEn?: string;
  pointsCost: number;
  active: boolean;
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
  expiryEnabled?: boolean;
  pointsExpiryDays?: number;
  rewards?: GiftRewardItem[];
}

export interface LoyaltyTransaction {
  id: string;
  date: string;
  type: 'earn' | 'redeem' | 'bonus' | 'adjust' | 'expire';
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
  /** Additive WhatsApp/account linkage metadata (synced via OrderMetaStore without altering Orders headers). */
  customerId?: string;
  source?: 'checkout' | 'whatsapp';
  whatsappMessage?: string;
  hasHiddenPriceItems?: boolean;
  idempotencyKey?: string;
  giftPointsRecords?: GiftPointRecord[];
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
  | 'category'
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
  | 'chat'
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
  | 'chat'
  | 'loyalty'
  | 'reports'
  | 'settings';

export type ChatConversationStatus = 'open' | 'pending' | 'closed';
export type ChatSenderType = 'customer' | 'pharmacist';
export type ChatAttachmentType = 'product' | 'offer';
export type ChatWhatsAppActionPurpose = 'complete_purchase' | 'contact_pharmacy' | 'send_location';

export interface ChatAttachmentRef {
  type: ChatAttachmentType;
  id: string;
}

export interface ChatAttachment {
  type: ChatAttachmentType;
  id: string;
  name: string;
  description: string;
  price: number | null;
  originalPrice: number | null;
  imageUrl: string;
  linkPath: string;
  discountLabel: string;
  priceVisible?: boolean;
  deliveryEligible?: boolean;
  giftPointsEnabled?: boolean;
  giftPointsValue?: number;
}

export interface ChatWhatsAppAction {
  purpose: ChatWhatsAppActionPurpose;
  label: string;
  message: string;
}

export interface ChatWhatsAppActionInput {
  purpose: ChatWhatsAppActionPurpose;
  label?: string;
  message?: string;
}

export interface ChatConversation {
  conversationId: string;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  status: ChatConversationStatus;
  createdAt: string;
  updatedAt: string;
  lastMessageAt: string;
  lastMessagePreview: string;
  unreadForAdmin: number;
  unreadForCustomer: number;
}

export interface ChatMessage {
  messageId: string;
  conversationId: string;
  senderType: ChatSenderType;
  messageText: string;
  attachment?: ChatAttachment | null;
  whatsappAction?: ChatWhatsAppAction | null;
  createdAt: string;
  readAt: string;
  messageStatus: string;
}

export interface ChatSessionPointer {
  conversationId: string;
  accessToken: string;
  customerName?: string;
  savedAt: string;
}

export interface ChatCustomerAccount {
  customerId: string;
  username: string;
  status: 'active' | 'suspended';
  conversationIds: string[];
  createdAt: string;
  updatedAt: string;
  lastSeenAt: string;
}

export interface ChatAccountSessionPointer {
  customerId: string;
  accessToken: string;
  username?: string;
  savedAt: string;
}

export interface AdminChatCustomer {
  customerId: string;
  username: string;
  status: 'active' | 'suspended';
  conversationIds: string[];
  conversationCount: number;
  unreadForAdmin: number;
  lastMessageAt: string;
  createdAt: string;
  updatedAt: string;
  lastSeenAt: string;
}

export interface AdminChatCustomersList {
  customers: AdminChatCustomer[];
  totalCount: number;
}

export interface ChatMessagesPage {
  conversation: ChatConversation;
  messages: ChatMessage[];
  hasMore: boolean;
  nextBefore: string | null;
}

export interface AdminChatInbox {
  conversations: ChatConversation[];
  totalCount: number;
  totalUnreadAdmin: number;
  statusCounts: Record<ChatConversationStatus, number>;
}

/* ---------------- Promotional Strip Under Logo ---------------- */

export type PromoStripItemKind =
  | 'image'
  | 'image_text'
  | 'product'
  | 'offer'
  | 'discount'
  | 'bundle'
  | 'event';

export type PromoStripDestinationType =
  | 'category'
  | 'subcategory'
  | 'product'
  | 'offer'
  | 'bundle'
  | 'search'
  | 'chat'
  | 'route';

export interface PromoStripItem {
  id: string;
  kind: PromoStripItemKind;
  titleAr: string;
  subtitleAr?: string;
  badgeAr?: string;
  imageUrl?: string;
  bgColor: string;
  textColor: string;
  accentColor: string;
  destinationType: PromoStripDestinationType;
  destinationValue: string;
  /** Optional prefilled intro message when destinationType === 'chat'. */
  chatPrefillMessage?: string;
  enabled: boolean;
  order: number;
}

export interface PromoStripSettings {
  enabled: boolean;
  autoplay: boolean;
  intervalMs: number;
  heightPx: number;
  cardWidthPx: number;
  borderRadiusPx: number;
  showArrows: boolean;
}

/* ---------------- Visual Storefront Editor ---------------- */

export type VisualElementKind =
  | 'text'
  | 'icon'
  | 'image'
  | 'button'
  | 'banner'
  | 'section';

export interface VisualElementOverride {
  text?: string;
  hidden?: boolean;
  deleted?: boolean;
  fontSizePx?: number;
  fontWeight?: number;
  textColor?: string;
  iconColor?: string;
  bgColor?: string;
  borderColor?: string;
  borderRadiusPx?: number;
  iconSizePx?: number;
  iconShape?: 'none' | 'circle' | 'rounded' | 'square';
  imageUrl?: string;
  widthPx?: number;
  heightPx?: number;
  offsetX?: number;
  offsetY?: number;
}

export interface VisualDuplicatedElement {
  id: string;
  sourceElementId: string;
  sectionKey: string;
  kind: VisualElementKind;
  label: string;
  style: VisualElementOverride;
  order: number;
}

export interface VisualStorefrontPayload {
  schemaVersion: 1;
  elements: Record<string, VisualElementOverride>;
  sectionOrder: string[];
  duplicates: VisualDuplicatedElement[];
  updatedAt: string;
}

export interface VisualStorefrontVersion {
  versionId: string;
  label: string;
  savedAt: string;
  payload: VisualStorefrontPayload;
}

/* ---------------- Gift Points Auditable Ledger ---------------- */

export type GiftPointApprovalStatus = 'approved' | 'refused';

export interface GiftPointRecord {
  entryId: string;
  customerId: string;
  orderId: string;
  sourceType: 'product' | 'offer';
  sourceId: string;
  sourceName: string;
  points: number;
  approvalStatus: GiftPointApprovalStatus;
  notes: string;
  decidedBy: string;
  decidedAt: string;
  createdAt: string;
}

export interface CustomerGiftPointsSummary {
  customerId: string;
  balance: number;
  totalAwarded: number;
  totalRefused: number;
  records: GiftPointRecord[];
}

export interface AdminCustomerFullProfile {
  customer: ChatCustomerAccount;
  conversations: ChatConversation[];
  orders: Order[];
  giftPoints: CustomerGiftPointsSummary;
}



