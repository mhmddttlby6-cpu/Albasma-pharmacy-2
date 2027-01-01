import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bike,
  Check,
  Gift,
  Heart,
  HelpCircle,
  MessageCircle,
  Minus,
  Plus,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Truck,
  X,
} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {buildWhatsAppLink, formatCurrency, getStockState} from '../../utils/format';
import {isPricePubliclyVisible, PRICE_ON_INQUIRY_AR, PRICE_ON_INQUIRY_EN} from '../../utils/productMeta';
import {getEffectiveWhatsAppNumber} from '../../utils/whatsapp';
import {getActivePromotions, resolveProductPrice} from '../../utils/promotionsEngine';
import {ProductCard} from '../../components/ProductCard';
import {ProductImage} from '../../components/Shared';

export function ProductDetailPage() {
  const {
    locale,
    products,
    categories,
    brands,
    promotions,
    settings,
    activeProductId,
    navigateCustomer,
    addToCart,
    addBundleToCart,
    setCartOpen,
    toggleFavorite,
    isFavorite,
    markProductViewed,
    submitInquiry,
    openChatWithProduct,
    notify,
  } = usePharmacy();

  const [qty, setQty] = useState(1);
  const [selectedImg, setSelectedImg] = useState(0);
  const [heartPulse, setHeartPulse] = useState(false);
  const [inquiryOpen, setInquiryOpen] = useState(false);
  const [inqType, setInqType] = useState<'question' | 'availability' | 'request'>('question');
  const [inqText, setInqText] = useState('');
  const [inqName, setInqName] = useState('');
  const [inqPhone, setInqPhone] = useState('');
  const [inqError, setInqError] = useState('');
  const imgRef = useRef<HTMLDivElement | null>(null);
  const isRtl = locale === 'ar';
  const BackArrow = isRtl ? ArrowRight : ArrowLeft;
  const cur = (n: number) => formatCurrency(n, locale, settings.currencyAr, settings.currencyEn);

  const product = products.find((p) => p.id === activeProductId);

  useEffect(() => {
    if (product) {
      markProductViewed(product.id);
      setSelectedImg(0);
      setQty(1);
    }
  }, [product?.id, markProductViewed]);

  const gallery = useMemo(() => {
    if (!product) return [];
    const list = product.images?.length ? product.images : [product.image];
    return Array.from(new Set(list));
  }, [product]);

  if (!product) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <h1 className="text-xl font-bold text-[#1E3140]">
          {isRtl ? 'المنتج غير موجود' : 'Product not found'}
        </h1>
        <button
          type="button"
          onClick={() => navigateCustomer('shop')}
          className="mt-5 px-5 py-2.5 rounded-xl bg-[#1D6F8A] text-white text-sm font-semibold"
        >
          {isRtl ? 'العودة للمنتجات' : 'Back to Catalog'}
        </button>
      </div>
    );
  }

  const category = categories.find((c) => c.id === product.categoryId);
  const subcategory = category?.subcategories.find((s) => s.id === product.subcategoryId);
  const brandObj = brands.find(
    (b) => b.id === product.brandId || b.name.toLowerCase() === product.brand.toLowerCase(),
  );
  const stockState = getStockState(product);
  const pricing = resolveProductPrice(product, promotions);
  const favored = isFavorite(product.id);
  const priceVisible = isPricePubliclyVisible(product);
  const showGiftPoints = Boolean(product.giftPointsEnabled && (product.giftPointsValue ?? 0) > 0);

  // Relevant product groupings (no unsupported interchangeability claims!)
  const otherActive = products.filter((p) => p.active && p.id !== product.id);
  const similarProducts = otherActive
    .filter((p) => {
      const sameCat = p.categoryId === product.categoryId;
      const sharedTag = (p.tags || []).some((t) => (product.tags || []).includes(t));
      return sameCat || sharedTag;
    })
    .slice(0, 4);

  const sameBrand = otherActive
    .filter((p) => p.brandId === product.brandId || p.brand.toLowerCase() === product.brand.toLowerCase())
    .slice(0, 4);

  const relatedOffers = getActivePromotions(promotions).filter(
    (pr) =>
      pr.productIds?.includes(product.id) ||
      pr.categoryIds?.includes(product.categoryId) ||
      (brandObj && pr.brandIds?.includes(brandObj.id)),
  );

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/product/${product.id}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      notify(isRtl ? 'تم نسخ رابط المنتج للمشاركة.' : 'Product link copied.', 'success');
    } catch {
      notify(shareUrl, 'info');
    }
  };

  const handleInquirySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (inqText.trim().length < 5) {
      setInqError('يرجى كتابة سؤالك أو استفسارك بوضوح.');
      return;
    }
    if (inqName.trim().length < 2) {
      setInqError('يرجى إدخال اسمك للتواصل.');
      return;
    }
    submitInquiry({
      productId: product.id,
      productName: product.nameAr,
      type: inqType,
      question: inqText.trim(),
      customerName: inqName.trim(),
      phone: inqPhone.trim() || 'غير محدد',
    });
    setInqText('');
    setInqError('');
    setInquiryOpen(false);
  };

  const whatsappUrl = buildWhatsAppLink(
    getEffectiveWhatsAppNumber(settings.whatsapp),
    isRtl
      ? `مرحباً، أود الاستفسار عن المنتج: ${product.nameAr} (SKU: ${product.sku})`
      : `Hello, I want to ask about: ${product.nameEn} (SKU: ${product.sku})`,
  );

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-5 sm:py-7 pb-24 md:pb-10 space-y-8 sm:space-y-10">
      <div>
        <button
          type="button"
          onClick={() => navigateCustomer('shop', category ? {filter: {categoryId: category.id}} : undefined)}
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#536878] hover:text-[var(--theme-primary)] mb-4"
        >
          <BackArrow className="w-4 h-4" />
          <span>{category ? (isRtl ? category.nameAr : category.nameEn) : isRtl ? 'الكتالوج' : 'Catalog'}</span>
        </button>

        <div className="bg-white rounded-2xl border border-[#E2EBF0] p-4 sm:p-6 lg:p-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-9 items-start">
            {/* Image Gallery — neutral padded contain frame so packaging is never cropped or oversized */}
            <div className="lg:col-span-5 space-y-2.5">
              <div
                ref={imgRef}
                className="relative aspect-[4/3] sm:aspect-square max-h-[300px] sm:max-h-[360px] mx-auto w-full rounded-2xl overflow-hidden bg-[#F5F8FA] border border-[#EBF1F5] p-4 sm:p-6 flex items-center justify-center"
              >
                <ProductImage
                  src={gallery[selectedImg] || product.image}
                  alt={isRtl ? product.nameAr : product.nameEn}
                  focal={product.imageFocal}
                  fit="contain"
                  className="w-full h-full"
                />
                {pricing.discountPercent > 0 && (
                  <span className="absolute top-3 start-3 px-2 py-0.5 rounded-md bg-[var(--theme-accent)] text-white text-xs font-bold tabular-nums">
                    -{pricing.discountPercent}%
                  </span>
                )}
              </div>
              {gallery.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar justify-center sm:justify-start">
                  {gallery.map((img, i) => (
                    <button
                      key={`${img}-${i}`}
                      type="button"
                      onClick={() => setSelectedImg(i)}
                      aria-label={isRtl ? `عرض الصورة ${i + 1}` : `View image ${i + 1}`}
                      className={`w-16 h-16 rounded-xl overflow-hidden border-2 shrink-0 bg-[#F5F8FA] p-1.5 transition-colors ${
                        i === selectedImg
                          ? 'border-[var(--theme-primary)]'
                          : 'border-[#E2EBF0] opacity-75 hover:opacity-100'
                      }`}
                    >
                      <ProductImage src={img} alt="" fit="contain" className="w-full h-full" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Purchase Details */}
            <div className="lg:col-span-7 flex flex-col">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs text-[#6C808F]">
                <button
                  type="button"
                  onClick={() => brandObj && navigateCustomer('brand', {brandId: brandObj.id})}
                  className="font-bold text-[var(--theme-primary)] hover:underline"
                >
                  {product.brand}
                </button>
                {category && (
                  <>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => navigateCustomer('shop', {filter: {categoryId: category.id}})}
                      className="hover:underline"
                    >
                      {isRtl ? category.nameAr : category.nameEn}
                    </button>
                  </>
                )}
                {subcategory && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{isRtl ? subcategory.nameAr : subcategory.nameEn}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-[11px]">{product.sku}</span>
              </div>

              <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-[#1E3140] mt-2 leading-snug">
                {isRtl ? product.nameAr : product.nameEn}
              </h1>
              <p className="text-xs sm:text-sm text-[#6C808F] mt-0.5">{isRtl ? product.nameEn : product.nameAr}</p>

              {/* Price & Discount */}
              <div className="mt-4 flex flex-wrap items-baseline gap-2.5 sm:gap-3">
                {priceVisible ? (
                  <>
                    <span className="text-2xl sm:text-3xl font-extrabold text-[#1E3140] tabular-nums">
                      {cur(pricing.finalPrice)}
                    </span>
                    {pricing.discountAmount > 0 && (
                      <>
                        <span className="text-sm sm:text-base text-[#788D9B] line-through tabular-nums">
                          {cur(pricing.originalPrice)}
                        </span>
                        <span className="text-xs font-bold text-[#267E66] bg-[#EAF6F2] px-2 py-0.5 rounded-md tabular-nums">
                          -{pricing.discountPercent}%
                        </span>
                      </>
                    )}
                  </>
                ) : (
                  <span className="text-xl sm:text-2xl font-extrabold text-[#475569]">
                    {isRtl ? PRICE_ON_INQUIRY_AR : PRICE_ON_INQUIRY_EN}
                  </span>
                )}
              </div>

              {priceVisible && pricing.appliedLabel && pricing.discountAmount > 0 && (
                <div className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#267E66]">
                  <Tag className="w-3.5 h-3.5" />
                  <span>{isRtl ? `عرض مطبق: ${pricing.appliedLabel}` : pricing.appliedLabel}</span>
                </div>
              )}

              {/* Delivery Eligibility & Gift Points indicators */}
              {(product.deliveryEligible || showGiftPoints) && (
                <div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-bold">
                  {product.deliveryEligible && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#EAF6F2] text-[#1E6652]">
                      <Bike className="w-4 h-4 shrink-0" />
                      <span>{isRtl ? 'مؤهل لخدمة التوصيل (يُؤكّد التوفر عند الطلب)' : 'Eligible for delivery'}</span>
                    </span>
                  )}
                  {showGiftPoints && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FDF4E6] text-[#9C6B1D]">
                      <Gift className="w-4 h-4 shrink-0" />
                      <span>
                        {isRtl
                          ? `نقاط الهدايا: ${product.giftPointsValue} نقطة (تُضاف بعد التسليم والموافقة)`
                          : `Gift Points: ${product.giftPointsValue} pts (after delivery & approval)`}
                      </span>
                    </span>
                  )}
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
                <span
                  className={
                    stockState === 'out'
                      ? 'text-[#9E424F] font-bold'
                      : stockState === 'low'
                      ? 'text-[#A66316] font-bold'
                      : 'text-[#267E66] font-bold'
                  }
                >
                  {stockState === 'out'
                    ? isRtl
                      ? 'غير متوفر حالياً'
                      : 'Out of stock'
                    : stockState === 'low'
                    ? isRtl
                      ? `كمية محدودة (${product.stock})`
                      : `Low stock (${product.stock})`
                    : isRtl
                    ? `متوفر (${product.stock})`
                    : `In stock (${product.stock})`}
                </span>
                <span className="text-[#C3D5E0]">|</span>
                <span className="text-[#536878]">
                  {isRtl ? `العبوة: ${product.unitAr}` : `Unit: ${product.unitEn}`}
                </span>
              </div>

              <p className="mt-4 text-[15px] text-[#405868] leading-relaxed">
                {isRtl ? product.descriptionAr : product.descriptionEn}
              </p>

              {/* Features (when supplied) */}
              {product.featuresAr && product.featuresAr.length > 0 && (
                <ul className="mt-4 space-y-1.5 text-sm text-[#354B5C]">
                  {product.featuresAr.map((f, idx) => (
                    <li key={idx} className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-[#267E66] shrink-0" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              )}

              {/* Purchase controls */}
              <div className="mt-5 pt-5 border-t border-[#EFF4F7] space-y-3">
                {stockState === 'out' ? (
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setInquiryOpen(true)}
                      className="btn-press flex-1 h-12 px-5 rounded-xl bg-[var(--theme-primary)] hover:bg-[var(--theme-primary-hover)] text-white text-sm font-bold"
                    >
                      {isRtl ? 'اطلب توفير هذا المنتج / استفسر' : 'Request Availability'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setHeartPulse(true);
                        toggleFavorite(product.id);
                        window.setTimeout(() => setHeartPulse(false), 450);
                      }}
                      className={`btn-press h-12 w-12 rounded-xl border flex items-center justify-center shrink-0 ${
                        favored
                          ? 'bg-[#FBEFF1] border-[#E7C2C8] text-[#9E424F]'
                          : 'bg-white border-[#E2EBF0] text-[#536878] hover:bg-[#EFF5F9]'
                      }`}
                      aria-label="المفضلة"
                    >
                      <Heart className={`w-5 h-5 ${heartPulse ? 'animate-heart-beat' : ''}`} fill={favored ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      type="button"
                      onClick={handleShare}
                      className="btn-press h-12 w-12 rounded-xl border border-[#E2EBF0] bg-white hover:bg-[#EFF5F9] text-[#536878] flex items-center justify-center shrink-0"
                      aria-label="مشاركة رابط المنتج"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap sm:flex-nowrap gap-2.5">
                    <div className="inline-flex items-center justify-between sm:justify-center border border-[#DCE6EC] rounded-xl bg-[#F6F9FB] h-12 px-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setQty((prev) => Math.max(1, prev - 1))}
                        className="w-10 h-10 flex items-center justify-center text-[#536878] hover:text-[#1E3140]"
                        aria-label="إنقاص الكمية"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="w-8 text-center text-sm font-bold tabular-nums">{qty}</span>
                      <button
                        type="button"
                        onClick={() => setQty((prev) => Math.min(product.stock, prev + 1))}
                        className="w-10 h-10 flex items-center justify-center text-[#536878] hover:text-[#1E3140]"
                        aria-label="زيادة الكمية"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        addToCart(product.id, qty, imgRef.current);
                        setCartOpen(true);
                      }}
                      className="btn-press flex-1 inline-flex items-center justify-center gap-2 h-12 px-5 rounded-xl bg-[var(--theme-primary)] hover:bg-[var(--theme-primary-hover)] text-white text-sm font-bold min-w-[140px]"
                    >
                      <ShoppingBag className="w-4 h-4" />
                      <span>{isRtl ? 'إضافة إلى السلة' : 'Add to Cart'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setHeartPulse(true);
                        toggleFavorite(product.id);
                        window.setTimeout(() => setHeartPulse(false), 450);
                      }}
                      className={`btn-press h-12 w-12 rounded-xl border flex items-center justify-center shrink-0 ${
                        favored
                          ? 'bg-[#FBEFF1] border-[#E7C2C8] text-[#9E424F]'
                          : 'bg-white border-[#E2EBF0] text-[#536878] hover:bg-[#EFF5F9]'
                      }`}
                      aria-label="المفضلة"
                    >
                      <Heart className={`w-5 h-5 ${heartPulse ? 'animate-heart-beat' : ''}`} fill={favored ? 'currentColor' : 'none'} />
                    </button>

                    <button
                      type="button"
                      onClick={handleShare}
                      className="btn-press h-12 w-12 rounded-xl border border-[#E2EBF0] bg-white hover:bg-[#EFF5F9] text-[#536878] flex items-center justify-center shrink-0"
                      aria-label="مشاركة رابط المنتج"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => openChatWithProduct(product)}
                    className="btn-press inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-[#EAF6F2] hover:bg-[#D9EFE7] text-[#1E6652] text-sm font-bold border border-[#C6E4D9]"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>{isRtl ? 'اسأل الصيدلي عن هذا المنتج' : 'Ask Pharmacist'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setInquiryOpen(true)}
                    className="btn-press inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-[#EFF5F9] hover:bg-[#E2EEF4] text-[var(--theme-primary)] text-sm font-semibold"
                  >
                    <HelpCircle className="w-4 h-4" />
                    <span>{isRtl ? 'نموذج استفسار سريع' : 'Quick Inquiry Form'}</span>
                  </button>
                </div>
                {whatsappUrl && (
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-press w-full inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-white border border-[#C6E4D9] hover:bg-[#F3FAF7] text-[#1E6652] text-xs font-bold"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>{isRtl ? 'تواصل عبر واتساب' : 'Ask via WhatsApp'}</span>
                  </a>
                )}
              </div>

              {/* Admin-supplied verified notes only */}
              {(product.usageInfoAr || product.warningsAr || product.storageAr) && (
                <div className="mt-6 bg-[#F7FAFC] rounded-xl border border-[#EDF3F7] p-4 space-y-2 text-xs text-[#405868]">
                  {product.usageInfoAr && (
                    <p>
                      <strong className="text-[#1E3140]">إرشادات عامة معتمدة: </strong>
                      {product.usageInfoAr}
                    </p>
                  )}
                  {product.warningsAr && (
                    <p>
                      <strong className="text-[#1E3140]">تنبيهات: </strong>
                      {product.warningsAr}
                    </p>
                  )}
                  {product.storageAr && (
                    <p>
                      <strong className="text-[#1E3140]">التخزين: </strong>
                      {product.storageAr}
                    </p>
                  )}
                </div>
              )}

              <div className="mt-4 space-y-2 text-xs text-[#536878]">
                <div className="flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#267E66] shrink-0 mt-0.5" />
                  <span>
                    {isRtl
                      ? 'الأسئلة المتعلقة بالأدوية يجيب عليها الصيدلي المختص فقط. لا توجد بدائل طبية تلقائية.'
                      : 'Medicine-related questions must be answered by a qualified pharmacist.'}
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <Truck className="w-4 h-4 text-[#1D6F8A] shrink-0 mt-0.5" />
                  <span>
                    {isRtl
                      ? `توصيل مجاني للطلبات فوق ${cur(settings.freeDeliveryThreshold)}.`
                      : `Free delivery over ${cur(settings.freeDeliveryThreshold)}.`}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Related Offers */}
      {relatedOffers.length > 0 && (
        <section>
          <h2 className="text-xl font-extrabold text-[#1E3140] mb-4">
            {isRtl ? 'عروض مرتبطة بهذا المنتج' : 'Related Offers'}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {relatedOffers.map((pr) => (
              <div key={pr.id} className="bg-[#EAF6F2] rounded-2xl border border-[#CBE5DB] p-5 flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-bold text-[#1E3140]">{pr.nameAr}</h3>
                  <p className="text-xs text-[#1E6652] mt-1">{pr.descriptionAr}</p>
                </div>
                {pr.type === 'bundle' && pr.productIds && (
                  <button
                    type="button"
                    onClick={() => addBundleToCart(pr.productIds || [], pr.nameAr)}
                    className="btn-press px-3.5 py-2 rounded-xl bg-[#267E66] text-white text-xs font-bold whitespace-nowrap shrink-0"
                  >
                    إضافة الباقة
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Similar Products */}
      {similarProducts.length > 0 && (
        <section>
          <h2 className="text-base sm:text-xl font-extrabold text-[#1E3140] mb-3.5">
            {isRtl ? 'منتجات مشابهة في نفس القسم والوسوم' : 'Similar Products'}
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5 sm:gap-3.5 lg:gap-4">
            {similarProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* Same Brand */}
      {sameBrand.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="text-base sm:text-xl font-extrabold text-[#1E3140]">
              {isRtl ? `منتجات أخرى من ${product.brand}` : `More from ${product.brand}`}
            </h2>
            {brandObj && (
              <button
                type="button"
                onClick={() => navigateCustomer('brand', {brandId: brandObj.id})}
                className="text-xs sm:text-sm font-bold text-[var(--theme-primary)] hover:underline whitespace-nowrap"
              >
                {isRtl ? 'صفحة العلامة' : 'View Brand'}
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5 sm:gap-3.5 lg:gap-4">
            {sameBrand.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* Mobile Sticky Bottom Buy Bar (sits cleanly above the h-14 bottom navigation) */}
      <div className="md:hidden fixed bottom-14 inset-x-0 z-20 bg-white/95 backdrop-blur-md border-t border-[#E2EBF0] px-3 py-2 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-[#6C808F] truncate">{isRtl ? product.nameAr : product.nameEn}</p>
            <p className="text-base font-extrabold text-[#1E3140] tabular-nums leading-tight">
              {priceVisible ? cur(pricing.finalPrice * (stockState === 'out' ? 1 : qty)) : isRtl ? PRICE_ON_INQUIRY_AR : PRICE_ON_INQUIRY_EN}
            </p>
          </div>
          {stockState === 'out' ? (
            <button
              type="button"
              onClick={() => setInquiryOpen(true)}
              className="btn-press h-11 px-5 rounded-xl bg-[var(--theme-primary)] text-white text-sm font-bold whitespace-nowrap shrink-0"
            >
              {isRtl ? 'اطلب توفيره' : 'Request'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                addToCart(product.id, qty, imgRef.current);
                setCartOpen(true);
              }}
              className="btn-press inline-flex items-center justify-center gap-1.5 h-11 px-5 rounded-xl bg-[var(--theme-primary)] text-white text-sm font-bold whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>{isRtl ? 'أضف للسلة' : 'Add'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Product Inquiry Modal */}
      {inquiryOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E3140]/40 p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleInquirySubmit} className="animate-modal-pop bg-white rounded-2xl border border-[#DCE7EE] max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#1E3140]">اسأل الصيدلية عن المنتج</h3>
              <button type="button" onClick={() => setInquiryOpen(false)} className="p-1 rounded-lg hover:bg-[#EDF5F9]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-3 rounded-xl bg-[#EDF5F9] text-xs text-[#1E4B61] font-semibold">
              {product.nameAr}
            </div>
            <p className="text-[11px] text-[#7D4B10] bg-[#FDF4E6] p-2.5 rounded-lg">
              لا يتم توليد ردود طبية آلية. جميع الاستفسارات الدوائية تُحوّل للصيدلي المختص للمراجعة والرد.
            </p>
            {inqError && <p className="text-xs text-[#9E424F]">{inqError}</p>}
            <select
              value={inqType}
              onChange={(e) => setInqType(e.target.value as typeof inqType)}
              className="w-full px-3 py-2 rounded-xl border border-[#DCE7EE] text-sm"
            >
              <option value="question">استفسار عام عن المنتج</option>
              <option value="availability">سؤال عن التوفر بالمخزون</option>
              <option value="request">طلب توفير كمية أو بديل بموافقة الصيدلي</option>
            </select>
            <textarea
              rows={3}
              value={inqText}
              onChange={(e) => setInqText(e.target.value)}
              placeholder="اكتب استفسارك هنا..."
              className="w-full px-3 py-2 rounded-xl border border-[#DCE7EE] text-sm focus:border-[#1D6F8A] focus:outline-none"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={inqName}
                onChange={(e) => setInqName(e.target.value)}
                placeholder="الاسم *"
                className="px-3 py-2 rounded-xl border border-[#DCE7EE] text-sm"
              />
              <input
                type="tel"
                dir="ltr"
                value={inqPhone}
                onChange={(e) => setInqPhone(e.target.value)}
                placeholder="رقم الهاتف"
                className="px-3 py-2 rounded-xl border border-[#DCE7EE] text-sm text-end"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setInquiryOpen(false)}
                className="px-4 py-2 rounded-xl bg-[#EDF5F9] text-sm font-medium text-[#536878]"
              >
                إلغاء
              </button>
              <button type="submit" className="btn-press px-5 py-2 rounded-xl bg-[#1D6F8A] text-white text-sm font-bold">
                إرسال الاستفسار
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
