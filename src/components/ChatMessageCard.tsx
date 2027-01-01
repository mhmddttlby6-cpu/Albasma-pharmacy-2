import React, {useMemo, useState} from 'react';
import {
  Bike,
  ExternalLink,
  Gift,
  MapPin,
  MessageCircle,
  Package,
  Search,
  ShoppingBag,
  Tag,
  X,
} from 'lucide-react';
import {ProductImage} from './Shared';
import {isPricePubliclyVisible, PRICE_ON_INQUIRY_AR, PRICE_ON_INQUIRY_EN} from '../utils/productMeta';
import {buildOfficialWhatsAppUrl, getEffectiveWhatsAppNumber} from '../utils/whatsapp';
import type {
  ChatAttachment,
  ChatAttachmentRef,
  ChatWhatsAppAction,
  ChatWhatsAppActionPurpose,
  CustomerRoute,
  Locale,
  Offer,
  Product,
  PromoCarouselItem,
  Promotion,
} from '../types/pharmacy';

export function resolveSafeInternalRoute(
  linkPath: string,
): {route: CustomerRoute; opts?: {productId?: string; categoryId?: string; brandId?: string}} {
  const raw = String(linkPath || '').trim();
  if (!raw.startsWith('/') || raw.startsWith('//')) {
    return {route: 'offers'};
  }
  const prodMatch = raw.match(/^\/product\/([^/?#]+)$/);
  if (prodMatch) {
    return {route: 'product', opts: {productId: decodeURIComponent(prodMatch[1])}};
  }
  const catMatch = raw.match(/^\/category\/([^/?#]+)$/);
  if (catMatch) {
    return {route: 'category', opts: {categoryId: decodeURIComponent(catMatch[1])}};
  }
  const brandMatch = raw.match(/^\/brand\/([^/?#]+)$/);
  if (brandMatch) {
    return {route: 'brand', opts: {brandId: decodeURIComponent(brandMatch[1])}};
  }
  const allowedSimple: Record<string, CustomerRoute> = {
    '/offers': 'offers',
    '/discounts': 'discounts',
    '/bundles': 'bundles',
    '/events': 'events',
    '/brands': 'brands',
    '/shop': 'shop',
    '/request': 'request',
    '/info': 'info',
  };
  return {route: allowedSimple[raw] || 'offers'};
}

export function ChatAttachmentCard({
  attachment,
  locale,
  currency,
  isDarkBubble = false,
  onNavigate,
}: {
  attachment: ChatAttachment;
  locale: Locale;
  currency: string;
  isDarkBubble?: boolean;
  onNavigate: (
    route: CustomerRoute,
    opts?: {productId?: string; categoryId?: string; brandId?: string},
  ) => void;
}) {
  const isRtl = locale === 'ar';
  const isProduct = attachment.type === 'product';

  const handleOpen = () => {
    const target = resolveSafeInternalRoute(attachment.linkPath);
    onNavigate(target.route, target.opts);
  };

  return (
    <div
      className={`mt-1.5 rounded-xl border overflow-hidden text-start ${
        isDarkBubble
          ? 'bg-white text-[#1E3140] border-white/30'
          : 'bg-[#F8FBFD] text-[#1E3140] border-[#D7E4EC]'
      }`}
    >
      <div className="flex gap-2.5 p-2.5 items-center">
        <div className="w-16 h-16 rounded-lg overflow-hidden shrink-0 border border-[#E5EEF3] bg-white">
          {attachment.imageUrl ? (
            <ProductImage
              src={attachment.imageUrl}
              alt={attachment.name}
              className="w-full h-full object-cover"
              fallbackTitle={attachment.name}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-[#EDF5F9] text-[#1D6F8A]">
              {isProduct ? (
                <Package className="w-6 h-6" />
              ) : (
                <Tag className="w-6 h-6" />
              )}
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                isProduct
                  ? 'bg-[#E8F2F6] text-[#1D6F8A]'
                  : 'bg-[#FDF4E6] text-[#8C5B12]'
              }`}
            >
              {isProduct ? (
                <>
                  <Package className="w-3 h-3" />
                  <span>{isRtl ? 'منتج' : 'Product'}</span>
                </>
              ) : (
                <>
                  <Tag className="w-3 h-3" />
                  <span>{isRtl ? 'عرض' : 'Offer'}</span>
                </>
              )}
            </span>
            {attachment.discountLabel && (
              <span className="px-1.5 py-0.5 rounded bg-[#E6F4EF] text-[#1E6652] text-[10px] font-bold">
                {attachment.discountLabel}
              </span>
            )}
          </div>

          <p className="text-xs font-extrabold text-[#1E3140] line-clamp-2 leading-snug">
            {attachment.name}
          </p>

          {!isProduct && attachment.description && (
            <p className="text-[11px] text-[#5E7382] line-clamp-2 leading-snug">
              {attachment.description}
            </p>
          )}

          {isProduct && attachment.priceVisible === false ? (
            <p className="text-xs font-bold text-[#8C5B12]">
              {isRtl ? PRICE_ON_INQUIRY_AR : PRICE_ON_INQUIRY_EN}
            </p>
          ) : attachment.price !== null && attachment.price >= 0 ? (
            <div className="flex items-center gap-1.5 flex-wrap">
              <p className="text-xs font-extrabold text-[#1D6F8A] tabular-nums">
                {attachment.price} {currency}
              </p>
              {isProduct && attachment.deliveryEligible && (
                <span
                  className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#267E66] bg-[#E6F4EF] px-1.5 py-0.5 rounded"
                  title={isRtl ? 'متاح للتوصيل' : 'Delivery eligible'}
                  aria-label={isRtl ? 'متاح للتوصيل' : 'Delivery eligible'}
                >
                  <Bike className="w-3 h-3" />
                </span>
              )}
            </div>
          ) : (
            isProduct && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <p className="text-xs font-bold text-[#8C5B12]">
                  {isRtl ? PRICE_ON_INQUIRY_AR : PRICE_ON_INQUIRY_EN}
                </p>
                {attachment.deliveryEligible && (
                  <span
                    className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#267E66] bg-[#E6F4EF] px-1.5 py-0.5 rounded"
                    title={isRtl ? 'متاح للتوصيل' : 'Delivery eligible'}
                    aria-label={isRtl ? 'متاح للتوصيل' : 'Delivery eligible'}
                  >
                    <Bike className="w-3 h-3" />
                  </span>
                )}
              </div>
            )
          )}

          {attachment.giftPointsEnabled && (attachment.giftPointsValue ?? 0) > 0 && (
            <p className="inline-flex items-center gap-1 text-[10px] font-bold text-[#1E6652] bg-[#E6F4EF] px-1.5 py-0.5 rounded">
              <Gift className="w-3 h-3" />
              <span>
                {isRtl
                  ? `نقاط الهدايا: +${attachment.giftPointsValue}`
                  : `Gift Points: +${attachment.giftPointsValue}`}
              </span>
            </p>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={handleOpen}
        className="w-full min-h-[38px] px-3 bg-[#EFF6FA] hover:bg-[#E1EEF5] border-t border-[#E1EBF1] text-[#1D6F8A] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
      >
        <span>
          {isProduct
            ? isRtl
              ? 'عرض تفاصيل المنتج'
              : 'View Product'
            : isRtl
            ? 'عرض تفاصيل العرض'
            : 'View Offer'}
        </span>
        <ExternalLink className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

const WA_PURPOSE_META: Record<
  ChatWhatsAppActionPurpose,
  {ar: string; en: string; Icon: React.ComponentType<{className?: string}>}
> = {
  complete_purchase: {
    ar: 'إتمام الطلب عبر واتساب',
    en: 'Complete Purchase on WhatsApp',
    Icon: ShoppingBag,
  },
  contact_pharmacy: {
    ar: 'التواصل مع الصيدلية عبر واتساب',
    en: 'Contact Pharmacy on WhatsApp',
    Icon: MessageCircle,
  },
  send_location: {
    ar: 'إرسال الموقع عبر واتساب',
    en: 'Send Location on WhatsApp',
    Icon: MapPin,
  },
};

export function ChatWhatsAppActionButton({
  action,
  whatsappNumber,
  locale,
}: {
  action: ChatWhatsAppAction;
  whatsappNumber?: string | null;
  locale: Locale;
}) {
  const isRtl = locale === 'ar';
  const meta = WA_PURPOSE_META[action.purpose] || WA_PURPOSE_META.contact_pharmacy;
  const Icon = meta.Icon;
  const effectiveNumber = getEffectiveWhatsAppNumber(whatsappNumber);
  const waUrl = effectiveNumber
    ? buildOfficialWhatsAppUrl(effectiveNumber, action.message)
    : '';
  const buttonLabel = action.label || (isRtl ? meta.ar : meta.en);

  if (!waUrl) {
    return (
      <div className="mt-2 p-2.5 rounded-xl bg-[#FDF4E6] border border-[#EEDAB6] text-[#7D4B10] text-[11px] font-semibold">
        {isRtl
          ? `${buttonLabel} — رقم واتساب الصيدلية غير مهيأ حالياً في الإعدادات.`
          : `${buttonLabel} — Pharmacy WhatsApp number is not configured yet.`}
      </div>
    );
  }

  return (
    <div className="mt-2 space-y-1.5">
      <a
        href={waUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#25D366] hover:bg-[#1EBE5B] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-xs transition-colors"
      >
        <Icon className="w-4 h-4 shrink-0" />
        <span className="truncate">{buttonLabel}</span>
        <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-90" />
      </a>
      <p className="text-[10px] leading-snug opacity-80">
        {isRtl
          ? 'سيتم فتح محادثة واتساب مع الصيدلية برسالة جاهزة دون إنشاء طلب تلقائي.'
          : 'Opens WhatsApp with a prepared message. No order is created automatically.'}
      </p>
    </div>
  );
}

export function ChatAttachmentPickerModal({
  mode,
  products,
  offers,
  promotions,
  promoCarouselItems,
  locale,
  currency,
  onClose,
  onSelect,
}: {
  mode: 'product' | 'offer';
  products: Product[];
  offers: Offer[];
  promotions: Promotion[];
  promoCarouselItems: PromoCarouselItem[];
  locale: Locale;
  currency: string;
  onClose: () => void;
  onSelect: (ref: ChatAttachmentRef, previewName: string, previewImage: string) => void;
}) {
  const isRtl = locale === 'ar';
  const [query, setQuery] = useState('');

  const productItems = useMemo(() => {
    if (mode !== 'product') return [];
    const q = query.trim().toLowerCase();
    return products
      .filter((p) => p.active)
      .filter((p) => {
        if (!q) return true;
        return (
          p.nameAr.toLowerCase().includes(q) ||
          p.nameEn.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          p.id.toLowerCase().includes(q)
        );
      })
      .slice(0, 60);
  }, [mode, products, query]);

  const offerItems = useMemo(() => {
    if (mode !== 'offer') return [];
    const q = query.trim().toLowerCase();
    const list: Array<{
      id: string;
      name: string;
      subtitle: string;
      imageUrl: string;
      badge: string;
    }> = [];
    const seen = new Set<string>();

    for (const o of offers) {
      if (!o.active || seen.has(o.id)) continue;
      seen.add(o.id);
      list.push({
        id: o.id,
        name: (isRtl ? o.titleAr : o.titleEn) || o.titleAr || o.titleEn,
        subtitle: (isRtl ? o.descriptionAr : o.descriptionEn) || '',
        imageUrl: o.image || '',
        badge: o.discountPercent > 0 ? `خصم ${o.discountPercent}%` : isRtl ? 'عرض' : 'Offer',
      });
    }

    for (const p of promotions) {
      if (!p.active || seen.has(p.id)) continue;
      seen.add(p.id);
      const badge =
        p.discountValue > 0
          ? p.discountType === 'fixed'
            ? `خصم ${p.discountValue} ${currency}`
            : `خصم ${p.discountValue}%`
          : p.type === 'bundle'
          ? isRtl
            ? 'باقة'
            : 'Bundle'
          : isRtl
          ? 'عرض'
          : 'Promo';
      list.push({
        id: p.id,
        name: (isRtl ? p.nameAr : p.nameEn) || p.nameAr || p.nameEn,
        subtitle: (isRtl ? p.descriptionAr : p.descriptionEn) || '',
        imageUrl: p.image || '',
        badge,
      });
    }

    for (const c of promoCarouselItems) {
      if (!c.visible || seen.has(c.id)) continue;
      seen.add(c.id);
      list.push({
        id: c.id,
        name: (isRtl ? c.titleAr : c.titleEn) || c.titleAr || c.titleEn || c.id,
        subtitle: (isRtl ? c.subtitleAr : c.subtitleEn) || '',
        imageUrl: c.imageUrl || '',
        badge: isRtl ? 'عرض ترويجي' : 'Promo',
      });
    }

    return list.filter((item) => {
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
      );
    });
  }, [mode, offers, promotions, promoCarouselItems, query, isRtl, currency]);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F2433]/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg bg-white rounded-t-2xl sm:rounded-2xl border border-[#DCE7EE] max-h-[82vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 border-b border-[#DCE7EE] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {mode === 'product' ? (
              <Package className="w-5 h-5 text-[#1D6F8A]" />
            ) : (
              <Tag className="w-5 h-5 text-[#8C5B12]" />
            )}
            <h3 className="text-sm font-extrabold text-[#1E3140]">
              {mode === 'product'
                ? isRtl
                  ? 'إرفاق منتج من الصيدلية'
                  : 'Attach a Product'
                : isRtl
                ? 'إرفاق عرض من الصيدلية'
                : 'Attach an Offer'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] min-w-[38px] rounded-lg bg-[#F0F5F9] text-[#354B5C] inline-flex items-center justify-center"
            aria-label={isRtl ? 'إغلاق' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 border-b border-[#EDF3F7]">
          <div className="relative">
            <Search className="w-4 h-4 text-[#879AA8] absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                mode === 'product'
                  ? isRtl
                    ? 'ابحث عن اسم المنتج أو الماركة...'
                    : 'Search product or brand...'
                  : isRtl
                  ? 'ابحث عن العرض أو الباقة...'
                  : 'Search offers...'
              }
              className="w-full min-h-[42px] ps-9 pe-3 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {mode === 'product' &&
            (productItems.length === 0 ? (
              <p className="py-10 text-center text-xs text-[#6C808F]">
                {isRtl ? 'لا توجد منتجات مطابقة متاحة حالياً.' : 'No matching products found.'}
              </p>
            ) : (
              productItems.map((prod) => (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() =>
                    onSelect(
                      {type: 'product', id: prod.id},
                      isRtl ? prod.nameAr : prod.nameEn || prod.nameAr,
                      prod.image,
                    )
                  }
                  className="w-full text-start p-2.5 rounded-xl border border-[#E2ECF2] hover:border-[#1D6F8A] hover:bg-[#F4FAFD] flex items-center gap-3 transition-colors"
                >
                  <div className="w-12 h-12 rounded-lg overflow-hidden shrink-0 border border-[#E6EEF3]">
                    <ProductImage
                      src={prod.image}
                      alt={prod.nameAr}
                      className="w-full h-full object-cover"
                      fallbackTitle={prod.nameAr}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-[#1E3140] truncate">
                      {isRtl ? prod.nameAr : prod.nameEn || prod.nameAr}
                    </p>
                    <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                      {isPricePubliclyVisible(prod) ? (
                        <p className="text-[11px] font-extrabold text-[#1D6F8A] tabular-nums">
                          {prod.price} {currency}
                        </p>
                      ) : (
                        <p className="text-[11px] font-bold text-[#8C5B12]">
                          {isRtl ? PRICE_ON_INQUIRY_AR : PRICE_ON_INQUIRY_EN}
                        </p>
                      )}
                      {prod.deliveryEligible && (
                        <Bike
                          className="w-3.5 h-3.5 text-[#267E66]"
                          aria-label={isRtl ? 'متاح للتوصيل' : 'Delivery eligible'}
                        />
                      )}
                    </div>
                  </div>
                </button>
              ))
            ))}

          {mode === 'offer' &&
            (offerItems.length === 0 ? (
              <p className="py-10 text-center text-xs text-[#6C808F]">
                {isRtl ? 'لا توجد عروض نشطة متاحة حالياً.' : 'No active offers found.'}
              </p>
            ) : (
              offerItems.map((offer) => (
                <button
                  key={offer.id}
                  type="button"
                  onClick={() =>
                    onSelect({type: 'offer', id: offer.id}, offer.name, offer.imageUrl)
                  }
                  className="w-full text-start p-2.5 rounded-xl border border-[#E2ECF2] hover:border-[#1D6F8A] hover:bg-[#F4FAFD] flex items-center gap-3 transition-colors"
                >
                  <div className="w-12 h-12 rounded-lg overflow-hidden shrink-0 border border-[#E6EEF3] bg-[#EDF5F9] flex items-center justify-center">
                    {offer.imageUrl ? (
                      <ProductImage
                        src={offer.imageUrl}
                        alt={offer.name}
                        className="w-full h-full object-cover"
                        fallbackTitle={offer.name}
                      />
                    ) : (
                      <Tag className="w-5 h-5 text-[#8C5B12]" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="inline-block px-1.5 py-0.5 rounded bg-[#FDF4E6] text-[#8C5B12] text-[10px] font-bold mb-0.5">
                      {offer.badge}
                    </span>
                    <p className="text-xs font-bold text-[#1E3140] truncate">{offer.name}</p>
                    {offer.subtitle && (
                      <p className="text-[11px] text-[#6C808F] truncate">{offer.subtitle}</p>
                    )}
                  </div>
                </button>
              ))
            ))}
        </div>
      </div>
    </div>
  );
}
