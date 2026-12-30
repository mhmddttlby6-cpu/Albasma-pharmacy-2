import {
  Brand,
  Category,
  CustomerNotification,
  CustomerProfile,
  GalleryCategory,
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
  StockMovement,
  StorefrontConfig,
  ThemePalette,
} from '../types/pharmacy';

export const PHARMACY_IMAGES = {
  hero: '/src/assets/images/hero_pharmacy_interior_1798333767133.jpg',
  skincare: '/src/assets/images/product_skincare_collection_1798333767551.jpg',
  vitamins: '/src/assets/images/product_vitamins_bottles_1798333768164.jpg',
  monitor: '/src/assets/images/product_medical_monitor_1798333768335.jpg',
  motherBaby: '/src/assets/images/product_mother_baby_1798333768784.jpg',
  medicines: '/src/assets/images/product_medicines_supplies_1798333768900.jpg',
} as const;

export const IMAGE_PRESETS = [
  {id: 'medicines', labelAr: 'أدوية ومستلزمات طبية', url: PHARMACY_IMAGES.medicines},
  {id: 'skincare', labelAr: 'العناية بالبشرة والتجميل', url: PHARMACY_IMAGES.skincare},
  {id: 'vitamins', labelAr: 'الفيتامينات والمكملات', url: PHARMACY_IMAGES.vitamins},
  {id: 'monitor', labelAr: 'أجهزة الضغط والسكري', url: PHARMACY_IMAGES.monitor},
  {id: 'motherBaby', labelAr: 'الأم والطفل', url: PHARMACY_IMAGES.motherBaby},
  {id: 'hero', labelAr: 'واجهة الصيدلية', url: PHARMACY_IMAGES.hero},
];

function daysFromNowIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

export const DEFAULT_MEN_THEME: ThemePalette = {
  primary: '#1A5E7A',
  primaryHover: '#144B62',
  soft: '#E6F1F6',
  accent: '#1F7A73',
  accentSoft: '#E5F4F2',
  canvasTint: '#F4F8FA',
  borderTint: '#D2E2EA',
  labelAr: 'الرجال',
  subtitleAr: 'مختارات العناية اليومية للرجال والمستلزمات الصحية المشتركة',
};

export const DEFAULT_WOMEN_THEME: ThemePalette = {
  primary: '#9D4F6B',
  primaryHover: '#843F58',
  soft: '#F9EEF2',
  accent: '#6C5B8B',
  accentSoft: '#F1EEF7',
  canvasTint: '#FCF7F9',
  borderTint: '#EAD9E0',
  labelAr: 'النساء',
  subtitleAr: 'مختارات العناية بالبشرة والشعر للنساء والمستلزمات المشتركة',
};

export const DEFAULT_SETTINGS: PharmacySettings = {
  nameAr: 'صيدلية البسمة المركزية',
  nameEn: 'Central Al-Basma Pharmacy',
  logoUrl: '',
  logoSizePx: 88,
  menTheme: DEFAULT_MEN_THEME,
  womenTheme: DEFAULT_WOMEN_THEME,
  carouselAutoplay: true,
  carouselIntervalMs: 5000,
  menPromoTitleAr: 'ركن العناية للرجال',
  menPromoSubtitleAr: 'منتجات يومية مختارة للرجال بالإضافة إلى الأجهزة والمستلزمات المشتركة للجميع.',
  womenPromoTitleAr: 'ركن العناية للنساء',
  womenPromoSubtitleAr: 'روتين يومي متكامل للبشرة والشعر والعناية الشخصية بالإضافة إلى الأقسام المشتركة.',
  phone: '',
  whatsapp: '',
  address: 'شارع الجمهورية، بالقرب من ميدان الشهداء',
  city: 'طرابلس، ليبيا',
  deliveryFee: 10,
  freeDeliveryThreshold: 120,
  minOrderDiscountThreshold: 180,
  minOrderDiscountPercent: 10,
  openingHours: 'يومياً من 08:30 صباحاً حتى 11:00 مساءً',
  currencyAr: 'د.ل',
  currencyEn: 'LYD',
  deliveryNoteAr: 'توصيل داخل المدينة أو استلام مجاني من الصيدلية.',
  freeDeliveryBeforeMsgAr: 'أضف منتجات بقيمة {amount} للحصول على توصيل مجاني!',
  freeDeliveryUnlockedMsgAr: 'ممتاز! حصلت على التوصيل المجاني 🎉',
  minOrderBeforeMsgAr: 'أضف {amount} لتحصل على خصم {percent}% على طلبك.',
  minOrderUnlockedMsgAr: 'تهانينا! تم تفعيل خصم {percent}% على الطلب.',
};

export const DEFAULT_STOREFRONT_CONFIG: StorefrontConfig = {
  sectionOrder: [
    'quick_contact',
    'promo_carousel',
    'categories',
    'featured_products',
    'discounted_products',
    'new_arrivals',
    'brands',
    'trust_strip',
  ],
  sectionVisibility: {
    quick_contact: true,
    promo_carousel: true,
    categories: true,
    featured_products: true,
    discounted_products: true,
    new_arrivals: true,
    brands: true,
    trust_strip: true,
  },
  featuredLayout: 'carousel',
  featuredMobileCols: 3,
  featuredDesktopCols: 5,
  carouselAutoplay: true,
  carouselIntervalMs: 3600,
  sectionPaddingYPx: 20,
  sectionGapPx: 12,
  logoSizePx: 88,
  headerHeightPx: 60,
  categoryIconSizePx: 58,
  categoryCardWidthPx: 78,
  productCardWidthPx: 168,
  productImageHeightPx: 140,
  promoHeightPx: 190,
  buttonHeightPx: 36,
  primaryColor: '#1D6F8A',
  primaryHoverColor: '#175A70',
  secondaryColor: '#536878',
  accentColor: '#267E66',
  backgroundColor: '#F6F9FB',
  surfaceColor: '#FFFFFF',
  textColor: '#1E3140',
  mutedTextColor: '#6C808F',
  buttonBgColor: '#1D6F8A',
  buttonTextColor: '#FFFFFF',
  borderColor: '#E2EBF0',
  borderRadiusPx: 14,
  shadowLevel: 'sm',
  fontFamily: 'Tajawal',
  headingSizePx: 22,
  bodySizePx: 14,
  pharmacyNameAr: 'صيدلية البسمة المركزية',
  pharmacyNameEn: 'Central Al-Basma Pharmacy',
  searchPlaceholderAr: 'ابحث عن دواء أو منتج...',
  searchPlaceholderEn: 'Search for a medicine or product...',
  featuredHeadingAr: 'المنتجات المميزة',
  featuredHeadingEn: 'Featured Products',
  viewAllProductsLabelAr: 'عرض جميع المنتجات',
  viewAllProductsLabelEn: 'View All Products',
  categoriesHeadingAr: 'الأقسام الرئيسية',
  categoriesHeadingEn: 'Categories',
  discountedHeadingAr: 'المنتجات المخفضة',
  discountedHeadingEn: 'Discounted Products',
  newArrivalsHeadingAr: 'وصل حديثاً',
  newArrivalsHeadingEn: 'New Arrivals',
  brandsHeadingAr: 'العلامات التجارية',
  brandsHeadingEn: 'Brands',
  contactPharmacyLabelAr: 'تواصل مع الصيدلية',
  contactPharmacyLabelEn: 'Contact Pharmacy',
  chatPharmacistLabelAr: 'محادثة الصيدلي',
  chatPharmacistLabelEn: 'Chat with Pharmacist',
  navHomeLabelAr: 'الرئيسية',
  navHomeLabelEn: 'Home',
  navShopLabelAr: 'المنتجات',
  navShopLabelEn: 'Catalog',
  navOffersLabelAr: 'العروض',
  navOffersLabelEn: 'Offers',
  navCartLabelAr: 'السلة',
  navCartLabelEn: 'Cart',
  navAccountLabelAr: 'حسابي',
  navAccountLabelEn: 'Account',
  showTopStrip: true,
  featuredProductIds: [],
};

export const DEFAULT_LOYALTY_CONFIG: LoyaltyConfig = {
  enabled: true,
  pointsPerAmount: 1,
  amountUnitLyd: 10,
  redeemPointsUnit: 100,
  redeemValueLyd: 15,
  minRedeemPoints: 50,
  silverThresholdPts: 60,
  goldThresholdPts: 150,
  repeatOrderDiscountPercent: 5,
  repeatOrderMinCount: 2,
  birthdayBonusPoints: 25,
  seasonalMessageAr: '',
  expiryEnabled: false,
  pointsExpiryDays: 0,
  rewards: [],
};

export const DEFAULT_CUSTOMER_PROFILE: CustomerProfile = {
  id: 'guest',
  name: '',
  phone: '',
  city: 'طرابلس',
  address: '',
  birthday: '',
  preferredCategories: [],
  loggedIn: false,
  bonusPoints: 0,
  redeemedPoints: 0,
  createdAt: daysFromNowIso(0),
};

export const SEED_LOYALTY_TRANSACTIONS: LoyaltyTransaction[] = [];

export const SEED_BRANDS: Brand[] = [];

export const SEED_CATEGORIES: Category[] = [];

export const SEED_PRODUCTS: Product[] = [];

export const SEED_PROMOTIONS: Promotion[] = [];

export const SEED_BANNERS: PromoBanner[] = [];

export const SEED_HOME_SECTIONS: HomeSectionConfig[] = [
  {id: 'main_banner', titleAr: 'البانر الرئيسي', titleEn: 'Main Promotional Banner', visible: true, order: 1, displayStyle: 'banner'},
  {id: 'carousel', titleAr: 'عروض الصيدلية المميزة', titleEn: 'Promotional Carousel', visible: true, order: 2, displayStyle: 'banner'},
  {id: 'categories', titleAr: 'الأقسام الرئيسية', titleEn: 'Main Categories', subtitleAr: 'تصفح الأقسام الرئيسية بتصنيفات فرعية متكاملة', visible: true, order: 3, displayStyle: 'grid'},
  {id: 'subcategory_shortcuts', titleAr: 'اختصارات سريعة للأقسام الفرعية', titleEn: 'Subcategory Shortcuts', visible: true, order: 4, displayStyle: 'scroll'},
  {id: 'special_offers', titleAr: 'أقوى العروض والتخفيضات', titleEn: 'Special Offers', subtitleAr: 'أسعار محسوبة تلقائياً وفق محرك العروض النشطة', visible: true, order: 5, displayStyle: 'grid'},
  {id: 'bundles', titleAr: 'باقات التوفير المجمعة', titleEn: 'Discounted Product Bundles', subtitleAr: 'أضف الباقة كاملة للسلة لتفعيل السعر المجمع تلقائياً', visible: true, order: 6, displayStyle: 'grid'},
  {id: 'best_sellers', titleAr: 'الأكثر مبيعاً', titleEn: 'Best-Selling Products', visible: true, order: 7, displayStyle: 'scroll'},
  {id: 'popular_brands', titleAr: 'أشهر العلامات التجارية', titleEn: 'Popular Brands', visible: true, order: 8, displayStyle: 'grid'},
  {id: 'most_requested', titleAr: 'الأكثر طلباً واستفساراً', titleEn: 'Most Requested Products', visible: true, order: 9, displayStyle: 'scroll'},
  {id: 'new_arrivals', titleAr: 'وصل حديثاً', titleEn: 'New Arrivals', visible: true, order: 10, displayStyle: 'grid'},
  {id: 'recommended', titleAr: 'مختارات نوصي بها', titleEn: 'Recommended Products', visible: true, order: 11, displayStyle: 'scroll'},
  {id: 'recently_viewed', titleAr: 'شاهدته مؤخراً', titleEn: 'Recently Viewed', visible: true, order: 12, displayStyle: 'scroll'},
  {id: 'seasonal_campaigns', titleAr: 'الحملات الموسمية', titleEn: 'Seasonal Campaigns', visible: true, order: 13, displayStyle: 'banner'},
];

export const SEED_OFFERS: Offer[] = [];

export const SEED_MOVEMENTS: StockMovement[] = [];

export const SEED_ORDERS: Order[] = [];

export const SEED_REQUESTS: MedicineRequest[] = [];

export const SEED_INQUIRIES: ProductInquiry[] = [];

export const SEED_NOTIFICATIONS: CustomerNotification[] = [];

export const POPULAR_BRANDS = SEED_BRANDS.map((b) => b.name);

export const FAQ_ITEMS = [
  {
    id: 'faq-1',
    questionAr: 'ما هي طرق الدفع المتاحة؟',
    questionEn: 'What payment methods are available?',
    answerAr:
      'يتم عرض المنتجات والأسعار والعروض الحقيقية المتزامنة مع بيانات الصيدلية. لا توجد بوابات دفع إلكتروني حالياً، والدفع يتم نقداً عند الاستلام أو عند الحضور للصيدلية.',
    answerEn:
      'Live products, prices, and offers are synced from pharmacy data. There are no online payment gateways; payment is cash on delivery or at pickup.',
  },
  {
    id: 'faq-2',
    questionAr: 'كيف تعمل العروض والباقات ونقاط الهدايا في السلة؟',
    questionEn: 'How do promotions, bundles, and gift points work?',
    answerAr:
      'يقوم محرك العروض تلقائياً بتطبيق أعلى عرض أولوية ومنع الخصم المزدوج، كما يحسب الباقات وعروض اشترِ X واحصل على Y مجاناً وخصم تجاوز الحد الأدنى والتوصيل المجاني ونقاط الهدايا من لوحة الإدارة.',
    answerEn:
      'The promotions engine applies the highest-priority valid promotion, prevents double-discounting, calculates bundles, BOGO, free delivery, and gift points rewards configured from /admin.',
  },
  {
    id: 'faq-3',
    questionAr: 'هل يقدم الموقع تشخيصاً أو جرعات دوائية؟',
    questionEn: 'Does this website provide medical diagnosis or dosing advice?',
    answerAr:
      'إطلاقاً. جميع الاستفسارات المتعلقة بالأدوية يجيب عليها الصيدلي المختص فقط، والمعلومات المعروضة عامة وتعريفية.',
    answerEn:
      'No. All medicine-related questions must be answered by a qualified pharmacist.',
  },
  {
    id: 'faq-4',
    questionAr: 'كيف يمكنني ربط النظام لاحقاً بجدول Google Sheets؟',
    questionEn: 'How can this platform connect later to Google Sheets?',
    answerAr:
      'تم فصل طبقة البيانات في dataRepository.ts بحيث يمكن ربطها لاحقاً بـ Google Apps Script ومصنف Albasma Pharmacy Catalog (Products, Categories, Offers) مجاناً.',
    answerEn:
      'The data-access layer is prepared for future Google Apps Script integration with "Albasma Pharmacy Catalog" workbook.',
  },
];

export const GALLERY_CATEGORY_LABELS: Record<GalleryCategory, {ar: string; en: string}> = {
  interior: {ar: 'داخل الصيدلية', en: 'Interior'},
  exterior: {ar: 'الواجهة الخارجية', en: 'Exterior'},
  services: {ar: 'خدمات الصيدلية', en: 'Services'},
  products: {ar: 'عرض المنتجات', en: 'Product Displays'},
  promotions: {ar: 'العروض والحملات', en: 'Promotions'},
  team: {ar: 'فريق الصيدلية', en: 'Pharmacy Team'},
  other: {ar: 'محتوى متنوع', en: 'General'},
};

export const SEED_GALLERY_ITEMS: GalleryItem[] = [];
