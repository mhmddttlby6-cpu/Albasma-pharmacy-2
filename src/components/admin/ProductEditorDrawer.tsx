import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  ExternalLink,
  Layers,
  Link2,
  Package,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {
  createAdminProductBatch,
  createAdminProductRelation,
  deleteAdminProductRelation,
  listAdminProductBatches,
  listAdminProductRelations,
  listAdminSubcategories,
  reorderAdminProductRelations,
  syncProductStockFromBatches,
  updateAdminProductBatch,
} from '../../services/adminApi';
import type {
  Product,
  ProductAudienceFilter,
  ProductBatch,
  ProductMetaEntry,
  ProductRelation,
  ProductRelationType,
  SubcategoryRecord,
} from '../../types/pharmacy';
import {PRODUCT_AUDIENCE_FILTERS, PRICE_ON_INQUIRY_AR} from '../../utils/productMeta';
import {
  getBatchExpiryStatus,
  parseKeywordList,
  summarizeProductBatches,
} from '../../utils/productSearch';
import {ProductImage} from '../Shared';

type SectionId =
  | 'basic'
  | 'categories'
  | 'brand'
  | 'pharma'
  | 'keywords'
  | 'media'
  | 'pricing'
  | 'batches'
  | 'delivery_points'
  | 'relations'
  | 'visibility';

const SECTIONS: Array<{id: SectionId; labelAr: string}> = [
  {id: 'basic', labelAr: '1. البيانات الأساسية'},
  {id: 'categories', labelAr: '2. الأقسام والفرعية'},
  {id: 'brand', labelAr: '3. العلامة التجارية'},
  {id: 'pharma', labelAr: '4. البيانات الدوائية'},
  {id: 'keywords', labelAr: '5. الكلمات المفتاحية'},
  {id: 'media', labelAr: '6. الصور والوسائط'},
  {id: 'pricing', labelAr: '7. التسعير والخصومات'},
  {id: 'batches', labelAr: '8. المخزون والتشغيلات'},
  {id: 'delivery_points', labelAr: '9. التوصيل ونقاط الهدايا'},
  {id: 'relations', labelAr: '10. المنتجات المرتبطة'},
  {id: 'visibility', labelAr: '11. الظهور والنشر'},
];

const RELATION_LABELS: Record<ProductRelationType, string> = {
  similar: 'مشابهة',
  alternative: 'بديلة',
  complementary: 'مكمّلة',
};

interface ProductEditorDrawerProps {
  product: Product;
  onClose: () => void;
  onSaved?: () => void;
}

export function ProductEditorDrawer({product, onClose, onSaved}: ProductEditorDrawerProps) {
  const {
    categories,
    brands,
    products,
    productMeta,
    adminAuth,
    uploadMediaAsset,
    saveProductMeta,
    notify,
  } = usePharmacy();

  const existingMeta = productMeta[product.id] || {};
  const [activeSection, setActiveSection] = useState<SectionId>('basic');
  const [meta, setMeta] = useState<ProductMetaEntry>(() => ({
    audiences: existingMeta.audiences || product.audiences || [],
    priceVisible: existingMeta.priceVisible ?? product.priceVisible ?? true,
    deliveryEligible: existingMeta.deliveryEligible ?? product.deliveryEligible ?? false,
    giftPointsEnabled: existingMeta.giftPointsEnabled ?? product.giftPointsEnabled ?? false,
    giftPointsValue: existingMeta.giftPointsValue ?? product.giftPointsValue ?? 0,
    shortDescriptionAr: existingMeta.shortDescriptionAr || '',
    shortDescriptionEn: existingMeta.shortDescriptionEn || '',
    detailedDescriptionAr: existingMeta.detailedDescriptionAr || product.descriptionAr || '',
    detailedDescriptionEn: existingMeta.detailedDescriptionEn || product.descriptionEn || '',
    subcategoryId: existingMeta.subcategoryId || product.subcategoryId || '',
    brandId: existingMeta.brandId || product.brandId || '',
    barcode: existingMeta.barcode || '',
    sku: existingMeta.sku || product.sku || '',
    manufacturer: existingMeta.manufacturer || '',
    countryOfOrigin: existingMeta.countryOfOrigin || '',
    activeIngredient: existingMeta.activeIngredient || '',
    strength: existingMeta.strength || '',
    dosageForm: existingMeta.dosageForm || '',
    packageSize: existingMeta.packageSize || '',
    prescriptionRequired: Boolean(existingMeta.prescriptionRequired),
    storageInstructions: existingMeta.storageInstructions || product.storageAr || '',
    usageInstructions: existingMeta.usageInstructions || product.usageInfoAr || '',
    warnings: existingMeta.warnings || product.warningsAr || '',
    searchSynonyms: existingMeta.searchSynonyms || [],
    tags: existingMeta.tags || product.tags || [],
    extraImages: existingMeta.extraImages || [],
    videoUrl: existingMeta.videoUrl || '',
    previousPrice: existingMeta.previousPrice,
    discountPrice: existingMeta.discountPrice,
    discountStartDate: existingMeta.discountStartDate || '',
    discountEndDate: existingMeta.discountEndDate || '',
    featured: existingMeta.featured ?? product.featured,
    isNewArrival: existingMeta.isNewArrival ?? product.recentlyAdded,
  }));

  const [synonymsInput, setSynonymsInput] = useState((existingMeta.searchSynonyms || []).join(', '));
  const [tagsInput, setTagsInput] = useState((existingMeta.tags || product.tags || []).join(', '));
  const [extraImgUrl, setExtraImgUrl] = useState('');
  const [dirty, setDirty] = useState(false);
  const [savingMeta, setSavingMeta] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [validationError, setValidationError] = useState('');

  // Searchable dropdown states
  const [brandSearch, setBrandSearch] = useState('');
  const [relSearch, setRelSearch] = useState('');
  const [relType, setRelType] = useState<ProductRelationType>('similar');
  const [relBusy, setRelBusy] = useState(false);

  // Remote additive sheets state
  const [sheetSubcats, setSheetSubcats] = useState<SubcategoryRecord[]>([]);
  const [relations, setRelations] = useState<ProductRelation[]>([]);
  const [batches, setBatches] = useState<ProductBatch[]>([]);
  const [loadingRemote, setLoadingRemote] = useState(false);

  // New batch form
  const [batchForm, setBatchForm] = useState({
    batchNumber: '',
    quantity: '0',
    expiryDate: '',
    purchaseDate: new Date().toISOString().slice(0, 10),
    supplier: '',
    costPrice: '',
  });
  const [batchBusy, setBatchBusy] = useState(false);

  const patchMeta = (patch: Partial<ProductMetaEntry>) => {
    setMeta((prev) => ({...prev, ...patch}));
    setDirty(true);
    setValidationError('');
  };

  const loadRemoteData = useCallback(async () => {
    if (adminAuth.status !== 'authenticated') return;
    setLoadingRemote(true);
    try {
      const [subRes, relRes, batRes] = await Promise.allSettled([
        listAdminSubcategories(),
        listAdminProductRelations(product.id),
        listAdminProductBatches(product.id),
      ]);
      if (subRes.status === 'fulfilled' && subRes.value.ok && Array.isArray(subRes.value.data)) {
        setSheetSubcats(subRes.value.data);
      }
      if (relRes.status === 'fulfilled' && relRes.value.ok && Array.isArray(relRes.value.data)) {
        setRelations(relRes.value.data.filter((r) => r.active !== false));
      }
      if (batRes.status === 'fulfilled' && batRes.value.ok && Array.isArray(batRes.value.data)) {
        setBatches(batRes.value.data);
      }
    } finally {
      setLoadingRemote(false);
    }
  }, [adminAuth.status, product.id]);

  useEffect(() => {
    void loadRemoteData();
  }, [loadRemoteData]);

  const handleClose = () => {
    if (dirty && !window.confirm('لديك تعديلات غير محفوظة. هل تريد الإغلاق بدون حفظ؟')) {
      return;
    }
    onClose();
  };

  const handleSaveMeta = async () => {
    setValidationError('');
    if (meta.videoUrl && meta.videoUrl.trim() && !/^https:\/\//i.test(meta.videoUrl.trim()) && !meta.videoUrl.trim().startsWith('/')) {
      setValidationError('رابط الفيديو يجب أن يبدأ بـ https:// أو /.');
      setActiveSection('media');
      return;
    }
    if (meta.previousPrice !== undefined && (!Number.isFinite(meta.previousPrice) || meta.previousPrice < 0)) {
      setValidationError('السعر السابق يجب أن يكون صفراً أو أكبر.');
      setActiveSection('pricing');
      return;
    }
    if (meta.discountPrice !== undefined && (!Number.isFinite(meta.discountPrice) || meta.discountPrice < 0)) {
      setValidationError('سعر الخصم يجب أن يكون صفراً أو أكبر.');
      setActiveSection('pricing');
      return;
    }
    if (meta.giftPointsEnabled && (!Number.isFinite(Number(meta.giftPointsValue)) || Number(meta.giftPointsValue) < 0)) {
      setValidationError('عدد نقاط الهدايا يجب أن يكون عدداً صحيحاً موجباً أو صفراً.');
      setActiveSection('delivery_points');
      return;
    }

    setSavingMeta(true);
    try {
      const cleaned: ProductMetaEntry = {
        ...meta,
        deliveryAvailable: Boolean(meta.deliveryEligible),
        searchSynonyms: parseKeywordList(synonymsInput),
        tags: parseKeywordList(tagsInput),
        giftPointsValue: Math.max(0, Math.round(Number(meta.giftPointsValue) || 0)),
      };
      const ok = await saveProductMeta({
        ...productMeta,
        [product.id]: cleaned,
      });
      if (ok) {
        setDirty(false);
        notify('تم حفظ البيانات الموسّعة للمنتج بنجاح.', 'success');
        onSaved?.();
      }
    } finally {
      setSavingMeta(false);
    }
  };

  const handleUploadExtraImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (adminAuth.status !== 'authenticated') {
      notify('سجّل الدخول كمدير لرفع الصور إلى Google Drive.', 'warning');
      return;
    }
    setUploadingImg(true);
    try {
      const uploaded = await uploadMediaAsset({
        file,
        entityType: 'product',
        entityId: product.id,
        sortOrder: (meta.extraImages?.length || 0) + 1,
      });
      if (uploaded?.imageUrl) {
        patchMeta({extraImages: [...(meta.extraImages || []), uploaded.imageUrl]});
      }
    } finally {
      setUploadingImg(false);
    }
  };

  const handleAddRelation = async (relatedProductId: string) => {
    if (relatedProductId === product.id) {
      notify('لا يمكن ربط المنتج بنفسه.', 'warning');
      return;
    }
    setRelBusy(true);
    try {
      const res = await createAdminProductRelation({
        productId: product.id,
        relatedProductId,
        relationType: relType,
        sortOrder: relations.length + 1,
      });
      if (res.ok && res.data) {
        setRelations((prev) => [...prev, res.data!]);
        notify('تمت إضافة العلاقة بنجاح.', 'success');
      } else {
        notify(res.error?.message || 'تعذّر إضافة العلاقة.', 'warning');
      }
    } finally {
      setRelBusy(false);
    }
  };

  const handleDeleteRelation = async (relId: string) => {
    setRelBusy(true);
    try {
      const res = await deleteAdminProductRelation(relId);
      if (res.ok) {
        setRelations((prev) => prev.filter((r) => r.id !== relId));
        notify('تمت إزالة العلاقة.', 'info');
      }
    } finally {
      setRelBusy(false);
    }
  };

  const handleMoveRelation = async (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= relations.length) return;
    const copy = [...relations];
    const [moved] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, moved);
    const ordered = copy.map((r, i) => ({...r, sortOrder: i + 1}));
    setRelations(ordered);
    await reorderAdminProductRelations(ordered.map((r) => ({id: r.id, sortOrder: r.sortOrder})));
  };

  const handleAddBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Math.floor(Number(batchForm.quantity));
    if (!batchForm.batchNumber.trim()) {
      notify('يرجى إدخال رقم التشغيلة.', 'warning');
      return;
    }
    if (!Number.isFinite(qty) || qty < 0) {
      notify('الكمية يجب أن تكون عدداً صحيحاً غير سالب.', 'warning');
      return;
    }
    setBatchBusy(true);
    try {
      const res = await createAdminProductBatch({
        productId: product.id,
        batchNumber: batchForm.batchNumber.trim(),
        quantity: qty,
        expiryDate: batchForm.expiryDate || undefined,
        purchaseDate: batchForm.purchaseDate || undefined,
        supplier: batchForm.supplier.trim() || undefined,
        costPrice: batchForm.costPrice ? Number(batchForm.costPrice) : undefined,
      });
      if (res.ok && res.data) {
        setBatches((prev) => [res.data!, ...prev]);
        setBatchForm({
          batchNumber: '',
          quantity: '0',
          expiryDate: '',
          purchaseDate: new Date().toISOString().slice(0, 10),
          supplier: '',
          costPrice: '',
        });
        notify('تم تسجيل التشغيلة الجديدة (لم يتم تعديل مخزون المنتج تلقائياً).', 'success');
      } else {
        notify(res.error?.message || 'تعذّر تسجيل التشغيلة.', 'warning');
      }
    } finally {
      setBatchBusy(false);
    }
  };

  const handleUpdateBatchQty = async (batch: ProductBatch, nextQty: number) => {
    if (nextQty < 0) return;
    setBatchBusy(true);
    try {
      const res = await updateAdminProductBatch(batch.id, {quantity: nextQty});
      if (res.ok && res.data) {
        setBatches((prev) => prev.map((b) => (b.id === batch.id ? res.data! : b)));
      }
    } finally {
      setBatchBusy(false);
    }
  };

  const handleSyncStock = async () => {
    if (
      !window.confirm(
        'سيتم تحديث مخزون المنتج الأساسي ليعادل مجموع التشغيلات غير المنتهية الصلاحية. هل تريد المتابعة؟',
      )
    ) {
      return;
    }
    setBatchBusy(true);
    try {
      const res = await syncProductStockFromBatches(product.id);
      if (res.ok && res.data) {
        notify(`تمت مزامنة المخزون بنجاح: ${res.data.stock} وحدة غير منتهية الصلاحية.`, 'success');
        onSaved?.();
      } else {
        notify(res.error?.message || 'تعذّرت مزامنة المخزون.', 'warning');
      }
    } finally {
      setBatchBusy(false);
    }
  };

  const availableSubcats = useMemo(() => {
    const fromSheet = sheetSubcats.filter((s) => s.categoryId === product.categoryId);
    if (fromSheet.length > 0) return fromSheet;
    const cat = categories.find((c) => c.id === product.categoryId);
    return (cat?.subcategories || []).map((s, idx) => ({
      id: s.id,
      name: s.nameAr || s.nameEn,
      description: '',
      categoryId: product.categoryId,
      imageUrl: s.image || '',
      sortOrder: idx,
      active: s.active !== false,
      createdAt: '',
      updatedAt: '',
    }));
  }, [sheetSubcats, categories, product.categoryId]);

  const filteredBrands = useMemo(() => {
    const q = brandSearch.trim().toLowerCase();
    if (!q) return brands;
    return brands.filter(
      (b) => b.name.toLowerCase().includes(q) || (b.nameAr || '').toLowerCase().includes(q),
    );
  }, [brands, brandSearch]);

  const relationCandidates = useMemo(() => {
    const q = relSearch.trim().toLowerCase();
    return products
      .filter((p) => p.id !== product.id)
      .filter((p) => !q || `${p.nameAr} ${p.nameEn} ${p.brand} ${p.sku}`.toLowerCase().includes(q))
      .slice(0, 12);
  }, [products, product.id, relSearch]);

  const batchSummary = useMemo(
    () => summarizeProductBatches(batches, product.minStock || 5, 90),
    [batches, product.minStock],
  );

  const toggleAudience = (aud: ProductAudienceFilter) => {
    const current = meta.audiences || [];
    patchMeta({
      audiences: current.includes(aud) ? current.filter((a) => a !== aud) : [...current, aud],
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0F2433]/50 backdrop-blur-[1px] flex justify-end" dir="rtl">
      <div className="w-full max-w-5xl bg-white h-full flex flex-col shadow-2xl overflow-hidden">
        {/* Sticky Header */}
        <header className="px-4 sm:px-6 py-3.5 border-b border-[#DCE7EE] flex items-center justify-between gap-3 bg-white shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-[#EDF5F9] overflow-hidden shrink-0 border border-[#DCE7EE]">
              <ProductImage src={product.image} alt={product.nameAr} className="w-full h-full object-cover" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-[#1E3140] truncate">
                محرر المنتج المتقدم · {product.nameAr}
              </h2>
              <p className="text-xs text-[#6C808F] truncate">
                {dirty ? 'توجد تعديلات غير محفوظة' : 'مزامنة آمنة مع ProductMeta و Sheets الإضافية'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={savingMeta}
              onClick={() => void handleSaveMeta()}
              className="btn-press inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-xs sm:text-sm font-bold disabled:opacity-60 whitespace-nowrap"
            >
              <Save className="w-4 h-4" />
              <span>{savingMeta ? 'جاري الحفظ...' : 'حفظ البيانات'}</span>
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="w-9 h-9 rounded-xl border border-[#DCE7EE] flex items-center justify-center text-[#536878] hover:bg-[#EDF5F9]"
              aria-label="إغلاق"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Validation banner */}
        {validationError && (
          <div className="px-4 sm:px-6 py-2.5 bg-[#FBEFF1] border-b border-[#F0CED3] text-xs font-semibold text-[#9E424F] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{validationError}</span>
          </div>
        )}

        {/* Mobile Section Pills */}
        <div className="md:hidden px-3 py-2 border-b border-[#DCE7EE] bg-[#F7FAFC] overflow-x-auto no-scrollbar flex items-center gap-1.5 shrink-0">
          {SECTIONS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setActiveSection(s.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                activeSection === s.id
                  ? 'bg-[#1D6F8A] text-white'
                  : 'bg-white border border-[#DCE7EE] text-[#536878]'
              }`}
            >
              {s.labelAr}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Desktop Sidebar Navigation */}
          <nav className="hidden md:block w-56 border-e border-[#DCE7EE] bg-[#F7FAFC] p-3 space-y-1 overflow-y-auto shrink-0">
            {SECTIONS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setActiveSection(s.id)}
                className={`w-full text-start px-3 py-2.5 rounded-xl text-xs font-bold transition-colors ${
                  activeSection === s.id
                    ? 'bg-[#1D6F8A] text-white shadow-xs'
                    : 'text-[#354B5C] hover:bg-white'
                }`}
              >
                {s.labelAr}
              </button>
            ))}
          </nav>

          {/* Active Section Content */}
          <main className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
            {activeSection === 'basic' && (
              <div className="space-y-4">
                <h3 className="text-base font-extrabold text-[#1E3140]">1. البيانات الأساسية والرموز</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <Field label="الباركود (Barcode)">
                    <input
                      type="text"
                      dir="ltr"
                      value={meta.barcode || ''}
                      onChange={(e) => patchMeta({barcode: e.target.value})}
                      className={INPUT_CLS}
                      placeholder="6281234567890"
                    />
                  </Field>
                  <Field label="الرمز الداخلي (SKU)">
                    <input
                      type="text"
                      dir="ltr"
                      value={meta.sku || ''}
                      onChange={(e) => patchMeta({sku: e.target.value})}
                      className={INPUT_CLS}
                    />
                  </Field>
                  <Field label="الشركة المصنعة">
                    <input
                      type="text"
                      value={meta.manufacturer || ''}
                      onChange={(e) => patchMeta({manufacturer: e.target.value})}
                      className={INPUT_CLS}
                    />
                  </Field>
                  <Field label="بلد المنشأ">
                    <input
                      type="text"
                      value={meta.countryOfOrigin || ''}
                      onChange={(e) => patchMeta({countryOfOrigin: e.target.value})}
                      className={INPUT_CLS}
                    />
                  </Field>
                </div>
                <Field label="وصف مختصر (عربي)">
                  <input
                    type="text"
                    value={meta.shortDescriptionAr || ''}
                    onChange={(e) => patchMeta({shortDescriptionAr: e.target.value})}
                    className={INPUT_CLS}
                    maxLength={300}
                  />
                </Field>
                <Field label="وصف تفصيلي (عربي)">
                  <textarea
                    rows={4}
                    value={meta.detailedDescriptionAr || ''}
                    onChange={(e) => patchMeta({detailedDescriptionAr: e.target.value})}
                    className={INPUT_CLS}
                  />
                </Field>
                <Field label="وصف تفصيلي (إنجليزي - اختياري)">
                  <textarea
                    rows={3}
                    dir="ltr"
                    value={meta.detailedDescriptionEn || ''}
                    onChange={(e) => patchMeta({detailedDescriptionEn: e.target.value})}
                    className={INPUT_CLS}
                  />
                </Field>
              </div>
            )}

            {activeSection === 'categories' && (
              <div className="space-y-4">
                <h3 className="text-base font-extrabold text-[#1E3140]">2. الأقسام الرئيسية والفرعية</h3>
                <div className="p-3.5 rounded-xl bg-[#EDF5F9] border border-[#CFE1EC] text-xs text-[#1E4B61]">
                  القسم الرئيسي الحالي:{' '}
                  <strong>
                    {categories.find((c) => c.id === product.categoryId)?.nameAr || product.categoryId}
                  </strong>
                  . لتغيير القسم الرئيسي دون فقدان الربط استخدم نموذج التعديل الأساسي.
                </div>
                <Field label="القسم الفرعي">
                  <select
                    value={meta.subcategoryId || ''}
                    onChange={(e) => patchMeta({subcategoryId: e.target.value})}
                    className={INPUT_CLS}
                  >
                    <option value="">بدون قسم فرعي</option>
                    {availableSubcats.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.name} {sub.active ? '' : '(غير نشط)'}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
            )}

            {activeSection === 'brand' && (
              <div className="space-y-4">
                <h3 className="text-base font-extrabold text-[#1E3140]">3. العلامة التجارية</h3>
                <div className="flex items-center gap-2 border border-[#DCE7EE] rounded-xl px-3 bg-[#F7FAFC]">
                  <Search className="w-4 h-4 text-[#6C808F]" />
                  <input
                    type="search"
                    value={brandSearch}
                    onChange={(e) => setBrandSearch(e.target.value)}
                    placeholder="ابحث عن علامة تجارية..."
                    className="w-full py-2.5 text-sm bg-transparent focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {filteredBrands.map((b) => {
                    const selected = meta.brandId === b.id;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => patchMeta({brandId: b.id})}
                        className={`p-3 rounded-xl border flex items-center justify-between gap-2 text-start ${
                          selected
                            ? 'bg-[#E5F1F6] border-[#1D6F8A] text-[#1D6F8A]'
                            : 'bg-white border-[#DCE7EE] text-[#1E3140]'
                        }`}
                      >
                        <span className="text-sm font-bold truncate">{b.nameAr || b.name}</span>
                        {selected && <Check className="w-4 h-4 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {activeSection === 'pharma' && (
              <div className="space-y-4">
                <h3 className="text-base font-extrabold text-[#1E3140]">4. المعلومات الدوائية المعتمدة</h3>
                <div className="p-3 rounded-xl bg-[#FDF4E6] border border-[#EEDAB6] text-xs text-[#7D4B10]">
                  أدخل فقط المعلومات الطبية الموثقة من النشرة الرسمية للمنتج. لا يُولّد النظام أي تعليمات طبية أو جرعات تلقائياً.
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <Field label="المادة الفعّالة (Active Ingredient)">
                    <input
                      type="text"
                      value={meta.activeIngredient || ''}
                      onChange={(e) => patchMeta({activeIngredient: e.target.value})}
                      className={INPUT_CLS}
                    />
                  </Field>
                  <Field label="التركيز / القوة">
                    <input
                      type="text"
                      value={meta.strength || ''}
                      onChange={(e) => patchMeta({strength: e.target.value})}
                      className={INPUT_CLS}
                      placeholder="مثال: 500mg"
                    />
                  </Field>
                  <Field label="الشكل الصيدلاني">
                    <input
                      type="text"
                      value={meta.dosageForm || ''}
                      onChange={(e) => patchMeta({dosageForm: e.target.value})}
                      className={INPUT_CLS}
                      placeholder="أقراص / شراب / كريم..."
                    />
                  </Field>
                  <Field label="حجم العبوة">
                    <input
                      type="text"
                      value={meta.packageSize || ''}
                      onChange={(e) => patchMeta({packageSize: e.target.value})}
                      className={INPUT_CLS}
                      placeholder="30 قرص / 200 مل"
                    />
                  </Field>
                </div>
                <label className="flex items-center gap-2.5 text-sm font-semibold text-[#1E3140]">
                  <input
                    type="checkbox"
                    checked={Boolean(meta.prescriptionRequired)}
                    onChange={(e) => patchMeta({prescriptionRequired: e.target.checked})}
                    className="w-4 h-4 rounded accent-[#1D6F8A]"
                  />
                  <span>يتطلب وصفة طبية / استشارة صيدلي</span>
                </label>
                <Field label="تعليمات الاستخدام الموثقة">
                  <textarea
                    rows={3}
                    value={meta.usageInstructions || ''}
                    onChange={(e) => patchMeta({usageInstructions: e.target.value})}
                    className={INPUT_CLS}
                  />
                </Field>
                <Field label="شروط التخزين">
                  <textarea
                    rows={2}
                    value={meta.storageInstructions || ''}
                    onChange={(e) => patchMeta({storageInstructions: e.target.value})}
                    className={INPUT_CLS}
                  />
                </Field>
                <Field label="التحذيرات والاحتياطات">
                  <textarea
                    rows={3}
                    value={meta.warnings || ''}
                    onChange={(e) => patchMeta({warnings: e.target.value})}
                    className={INPUT_CLS}
                  />
                </Field>
              </div>
            )}

            {activeSection === 'keywords' && (
              <div className="space-y-4">
                <h3 className="text-base font-extrabold text-[#1E3140]">5. الكلمات المفتاحية ومرادفات البحث</h3>
                <p className="text-xs text-[#6C808F]">
                  افصل الكلمات بفاصلة عربية (،) أو إنجليزية (,). يطبّع البحث النص العربي تلقائياً دون تغيير الاسم المعروض.
                </p>
                <Field label="مرادفات وأسماء بديلة بالعربية والإنجليزية">
                  <textarea
                    rows={3}
                    value={synonymsInput}
                    onChange={(e) => {
                      setSynonymsInput(e.target.value);
                      setDirty(true);
                    }}
                    className={INPUT_CLS}
                    placeholder="فيتامين سي، ascorbic acid، vitamin c"
                  />
                </Field>
                <Field label="وسوم المنتج (Tags)">
                  <textarea
                    rows={2}
                    value={tagsInput}
                    onChange={(e) => {
                      setTagsInput(e.target.value);
                      setDirty(true);
                    }}
                    className={INPUT_CLS}
                    placeholder="عناية يومية، بشرة حساسة"
                  />
                </Field>
                <div className="text-xs text-[#536878]">
                  معاينة الكلمات المحفوظة: {parseKeywordList(synonymsInput).join(' · ') || '—'}
                </div>
              </div>
            )}

            {activeSection === 'media' && (
              <div className="space-y-4">
                <h3 className="text-base font-extrabold text-[#1E3140]">6. الصور الإضافية والفيديو</h3>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EDF5F9] text-[#1D6F8A] text-xs font-bold cursor-pointer">
                    <Upload className="w-4 h-4" />
                    <span>{uploadingImg ? 'جاري الرفع...' : 'رفع صورة إلى Drive'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => void handleUploadExtraImage(e)}
                    />
                  </label>
                  <input
                    type="url"
                    dir="ltr"
                    value={extraImgUrl}
                    onChange={(e) => setExtraImgUrl(e.target.value)}
                    placeholder="https://... رابط صورة إضافية"
                    className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-[#DCE7EE] text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const u = extraImgUrl.trim();
                      if (!u || (!u.startsWith('https://') && !u.startsWith('/'))) {
                        notify('يجب أن يبدأ الرابط بـ https:// أو /.', 'warning');
                        return;
                      }
                      patchMeta({extraImages: [...(meta.extraImages || []), u]});
                      setExtraImgUrl('');
                    }}
                    className="px-3 py-2 rounded-xl bg-[#1D6F8A] text-white text-xs font-bold"
                  >
                    إضافة
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {(meta.extraImages || []).map((url, idx) => (
                    <div key={`${url}-${idx}`} className="border border-[#DCE7EE] rounded-xl overflow-hidden bg-white">
                      <img src={url} alt="" referrerPolicy="no-referrer" className="w-full h-24 object-cover" />
                      <div className="p-1.5 flex items-center justify-between gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (idx === 0) return;
                            const next = [...(meta.extraImages || [])];
                            [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                            patchMeta({extraImages: next});
                          }}
                          className="p-1 rounded hover:bg-[#EDF5F9]"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...(meta.extraImages || [])];
                            if (idx >= next.length - 1) return;
                            [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                            patchMeta({extraImages: next});
                          }}
                          className="p-1 rounded hover:bg-[#EDF5F9]"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            patchMeta({
                              extraImages: (meta.extraImages || []).filter((_, i) => i !== idx),
                            })
                          }
                          className="p-1 rounded text-[#9E424F] hover:bg-[#FBEFF1]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <Field label="رابط فيديو المنتج (اختياري - HTTPS)">
                  <input
                    type="url"
                    dir="ltr"
                    value={meta.videoUrl || ''}
                    onChange={(e) => patchMeta({videoUrl: e.target.value})}
                    className={INPUT_CLS}
                    placeholder="https://..."
                  />
                </Field>
                {meta.videoUrl && (
                  <a
                    href={meta.videoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1D6F8A] hover:underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>معاينة رابط الفيديو</span>
                  </a>
                )}
              </div>
            )}

            {activeSection === 'pricing' && (
              <div className="space-y-4">
                <h3 className="text-base font-extrabold text-[#1E3140]">7. التسعير والخصومات وإخفاء السعر</h3>
                <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#F7FAFC] border border-[#DCE7EE]">
                  <div>
                    <p className="text-sm font-bold text-[#1E3140]">إظهار السعر للعملاء</p>
                    <p className="text-xs text-[#6C808F]">
                      عند التعطيل يُعرض &quot;{PRICE_ON_INQUIRY_AR}&quot; ولا يُظهر الصفر أبداً.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={meta.priceVisible !== false}
                    onChange={(e) => patchMeta({priceVisible: e.target.checked})}
                    className="w-5 h-5 accent-[#1D6F8A]"
                  />
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <Field label="السعر السابق (اختياري)">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={meta.previousPrice ?? ''}
                      onChange={(e) =>
                        patchMeta({previousPrice: e.target.value === '' ? undefined : Number(e.target.value)})
                      }
                      className={INPUT_CLS}
                    />
                  </Field>
                  <Field label="سعر الخصم (0 قيمة صالحة)">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={meta.discountPrice ?? ''}
                      onChange={(e) =>
                        patchMeta({discountPrice: e.target.value === '' ? undefined : Number(e.target.value)})
                      }
                      className={INPUT_CLS}
                    />
                  </Field>
                  <Field label="تاريخ بداية الخصم">
                    <input
                      type="date"
                      value={meta.discountStartDate || ''}
                      onChange={(e) => patchMeta({discountStartDate: e.target.value})}
                      className={INPUT_CLS}
                    />
                  </Field>
                  <Field label="تاريخ نهاية الخصم">
                    <input
                      type="date"
                      value={meta.discountEndDate || ''}
                      onChange={(e) => patchMeta({discountEndDate: e.target.value})}
                      className={INPUT_CLS}
                    />
                  </Field>
                </div>
              </div>
            )}

            {activeSection === 'batches' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-extrabold text-[#1E3140] flex items-center gap-2">
                    <Layers className="w-4 h-4 text-[#1D6F8A]" />
                    <span>8. التشغيلات وتواريخ الصلاحية</span>
                  </h3>
                  <button
                    type="button"
                    disabled={batchBusy}
                    onClick={() => void handleSyncStock()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#1D6F8A] text-[#1D6F8A] text-xs font-bold hover:bg-[#EDF5F9]"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>مزامنة المخزون من التشغيلات الصالحة</span>
                  </button>
                </div>

                {/* Alerts summary */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center text-xs">
                  <div className="p-2.5 rounded-xl bg-[#EDF5F9] border border-[#DCE7EE]">
                    <span className="block text-[#536878]">الصالح</span>
                    <span className="text-base font-extrabold tabular-nums text-[#1D6F8A]">
                      {batchSummary.activeNonExpiredQuantity}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#FDF4E6] border border-[#EEDAB6]">
                    <span className="block text-[#7D4B10]">قرب الانتهاء</span>
                    <span className="text-base font-extrabold tabular-nums text-[#8C5B12]">
                      {batchSummary.expiringSoonCount}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#FBEFF1] border border-[#F0CED3]">
                    <span className="block text-[#9E424F]">منتهي</span>
                    <span className="text-base font-extrabold tabular-nums text-[#9E424F]">
                      {batchSummary.expiredCount}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#F7FAFC] border border-[#DCE7EE]">
                    <span className="block text-[#536878]">مخزون منخفض؟</span>
                    <span className="text-sm font-extrabold text-[#1E3140]">
                      {batchSummary.isLowStock ? 'نعم' : 'لا'}
                    </span>
                  </div>
                </div>

                {/* Add Batch form */}
                <form onSubmit={(e) => void handleAddBatch(e)} className="p-4 rounded-xl bg-[#F7FAFC] border border-[#DCE7EE] space-y-3">
                  <p className="text-xs font-bold text-[#1E3140]">إضافة تشغيلة جديدة (لا تُحذف التشغيلات السابقة أبداً)</p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      required
                      value={batchForm.batchNumber}
                      onChange={(e) => setBatchForm({...batchForm, batchNumber: e.target.value})}
                      placeholder="رقم التشغيلة *"
                      className={INPUT_CLS}
                    />
                    <input
                      type="number"
                      min="0"
                      required
                      value={batchForm.quantity}
                      onChange={(e) => setBatchForm({...batchForm, quantity: e.target.value})}
                      placeholder="الكمية *"
                      className={INPUT_CLS}
                    />
                    <input
                      type="date"
                      value={batchForm.expiryDate}
                      onChange={(e) => setBatchForm({...batchForm, expiryDate: e.target.value})}
                      className={INPUT_CLS}
                    />
                    <input
                      type="text"
                      value={batchForm.supplier}
                      onChange={(e) => setBatchForm({...batchForm, supplier: e.target.value})}
                      placeholder="المورد"
                      className={INPUT_CLS}
                    />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={batchForm.costPrice}
                      onChange={(e) => setBatchForm({...batchForm, costPrice: e.target.value})}
                      placeholder="التكلفة (سري للإدارة)"
                      className={INPUT_CLS}
                    />
                    <button
                      type="submit"
                      disabled={batchBusy}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#267E66] text-white text-xs font-bold disabled:opacity-60"
                    >
                      <Plus className="w-4 h-4" />
                      <span>تسجيل التشغيلة</span>
                    </button>
                  </div>
                </form>

                {loadingRemote ? (
                  <p className="text-xs text-[#6C808F]">جاري تحميل التشغيلات...</p>
                ) : batches.length === 0 ? (
                  <p className="text-xs text-[#6C808F]">لا توجد تشغيلات مسجلة لهذا المنتج بعد.</p>
                ) : (
                  <div className="divide-y divide-[#EDF3F7] border border-[#DCE7EE] rounded-xl overflow-hidden">
                    {batches.map((b) => {
                      const exp = getBatchExpiryStatus(b.expiryDate, 90);
                      return (
                        <div key={b.id} className="p-3 bg-white flex flex-wrap items-center justify-between gap-3 text-xs">
                          <div className="space-y-0.5">
                            <p className="font-bold text-[#1E3140]">
                              {b.batchNumber} · {b.supplier || 'بدون مورد'}
                            </p>
                            <p className="text-[#6C808F] tabular-nums">
                              الانتهاء: {b.expiryDate || 'غير محدد'} ·{' '}
                              {exp.status === 'expired'
                                ? 'منتهي الصلاحية'
                                : exp.status === 'expiring_soon'
                                ? `قرب الانتهاء (${exp.daysRemaining} يوم)`
                                : 'صالح'}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              min="0"
                              defaultValue={b.quantity}
                              onBlur={(e) => {
                                const next = Math.floor(Number(e.target.value));
                                if (Number.isFinite(next) && next !== b.quantity) {
                                  void handleUpdateBatchQty(b, next);
                                }
                              }}
                              className="w-20 px-2 py-1 rounded-lg border border-[#DCE7EE] text-center font-bold tabular-nums"
                            />
                            <span className="text-[#6C808F]">وحدة</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {activeSection === 'delivery_points' && (
              <div className="space-y-4">
                <h3 className="text-base font-extrabold text-[#1E3140]">9. التوصيل ونقاط الهدايا</h3>
                <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#F7FAFC] border border-[#DCE7EE]">
                  <div>
                    <p className="text-sm font-bold text-[#1E3140]">المنتج مؤهل للتوصيل (deliveryAvailable)</p>
                    <p className="text-xs text-[#6C808F]">يظهر رمز التوصيل بجانب زر السلة فقط عند التفعيل، ولا يعني ضمان التوصيل التلقائي.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(meta.deliveryEligible)}
                    onChange={(e) => patchMeta({deliveryEligible: e.target.checked, deliveryAvailable: e.target.checked})}
                    className="w-5 h-5 accent-[#1D6F8A]"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#F7FAFC] border border-[#DCE7EE]">
                  <div>
                    <p className="text-sm font-bold text-[#1E3140]">تفعيل نقاط الهدايا لهذا المنتج</p>
                    <p className="text-xs text-[#6C808F]">تُمنح النقاط فقط بعد تسليم الطلب وموافقة العميل.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(meta.giftPointsEnabled)}
                    onChange={(e) => patchMeta({giftPointsEnabled: e.target.checked})}
                    className="w-5 h-5 accent-[#267E66]"
                  />
                </label>

                {meta.giftPointsEnabled && (
                  <Field label="عدد نقاط الهدايا لكل وحدة">
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={meta.giftPointsValue ?? 0}
                      onChange={(e) => patchMeta({giftPointsValue: Math.max(0, Math.floor(Number(e.target.value) || 0))})}
                      className={INPUT_CLS}
                    />
                  </Field>
                )}
              </div>
            )}

            {activeSection === 'relations' && (
              <div className="space-y-4">
                <h3 className="text-base font-extrabold text-[#1E3140] flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-[#1D6F8A]" />
                  <span>10. العلاقات اليدوية (مشابهة · بديلة · مكمّلة)</span>
                </h3>

                {/* Add Relation picker */}
                <div className="p-4 rounded-xl bg-[#F7FAFC] border border-[#DCE7EE] space-y-3">
                  <div className="flex flex-wrap gap-2">
                    {(['similar', 'alternative', 'complementary'] as ProductRelationType[]).map((rt) => (
                      <button
                        key={rt}
                        type="button"
                        onClick={() => setRelType(rt)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
                          relType === rt
                            ? 'bg-[#1D6F8A] text-white border-[#1D6F8A]'
                            : 'bg-white text-[#536878] border-[#DCE7EE]'
                        }`}
                      >
                        {RELATION_LABELS[rt]}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2 bg-white border border-[#DCE7EE] rounded-xl px-3">
                    <Search className="w-4 h-4 text-[#6C808F]" />
                    <input
                      type="search"
                      value={relSearch}
                      onChange={(e) => setRelSearch(e.target.value)}
                      placeholder="ابحث لإضافة منتج مرتبط..."
                      className="w-full py-2 text-xs focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto">
                    {relationCandidates.map((cand) => (
                      <button
                        key={cand.id}
                        type="button"
                        disabled={relBusy}
                        onClick={() => void handleAddRelation(cand.id)}
                        className="p-2 rounded-lg border border-[#DCE7EE] bg-white hover:border-[#1D6F8A] flex items-center justify-between gap-2 text-start text-xs"
                      >
                        <span className="font-semibold truncate">{cand.nameAr}</span>
                        <Plus className="w-3.5 h-3.5 text-[#1D6F8A] shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>

                {/* Current relations */}
                {relations.length === 0 ? (
                  <p className="text-xs text-[#6C808F]">لا توجد علاقات يدوية مضافة لهذا المنتج بعد.</p>
                ) : (
                  <div className="divide-y divide-[#EDF3F7] border border-[#DCE7EE] rounded-xl overflow-hidden">
                    {relations.map((rel, idx) => {
                      const target = products.find((p) => p.id === rel.relatedProductId);
                      return (
                        <div key={rel.id} className="p-3 bg-white flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <p className="font-bold text-[#1E3140] truncate">
                              {target?.nameAr || rel.relatedProductId}
                            </p>
                            <p className="text-[#6C808F]">{RELATION_LABELS[rel.relationType]}</p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button type="button" onClick={() => void handleMoveRelation(idx, -1)} className="p-1.5 rounded hover:bg-[#EDF5F9]">
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button type="button" onClick={() => void handleMoveRelation(idx, 1)} className="p-1.5 rounded hover:bg-[#EDF5F9]">
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button type="button" onClick={() => void handleDeleteRelation(rel.id)} className="p-1.5 rounded text-[#9E424F] hover:bg-[#FBEFF1]">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {activeSection === 'visibility' && (
              <div className="space-y-4">
                <h3 className="text-base font-extrabold text-[#1E3140]">11. الفئات المستهدفة والظهور</h3>
                <div className="flex flex-wrap gap-2">
                  {PRODUCT_AUDIENCE_FILTERS.map((f) => {
                    const selected = (meta.audiences || []).includes(f.id);
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => toggleAudience(f.id)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold border ${
                          selected
                            ? 'bg-[#1D6F8A] text-white border-[#1D6F8A]'
                            : 'bg-white text-[#536878] border-[#DCE7EE]'
                        }`}
                      >
                        {f.labelAr}
                      </button>
                    );
                  })}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex items-center gap-2.5 p-3 rounded-xl bg-[#F7FAFC] border border-[#DCE7EE] text-sm font-semibold">
                    <input
                      type="checkbox"
                      checked={Boolean(meta.featured)}
                      onChange={(e) => patchMeta({featured: e.target.checked})}
                      className="w-4 h-4 accent-[#1D6F8A]"
                    />
                    <span>منتج مميز</span>
                  </label>
                  <label className="flex items-center gap-2.5 p-3 rounded-xl bg-[#F7FAFC] border border-[#DCE7EE] text-sm font-semibold">
                    <input
                      type="checkbox"
                      checked={Boolean(meta.isNewArrival)}
                      onChange={(e) => patchMeta({isNewArrival: e.target.checked})}
                      className="w-4 h-4 accent-[#1D6F8A]"
                    />
                    <span>وصل حديثاً</span>
                  </label>
                </div>
                <div className="p-3 rounded-xl bg-[#EDF5F9] text-xs text-[#1E4B61] flex items-center gap-2">
                  <Package className="w-4 h-4 shrink-0" />
                  <span>حالة النشر الحالية للمنتج: <strong>{product.active ? 'منشور للعملاء' : 'مسودة / مؤرشف'}</strong></span>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}

const INPUT_CLS =
  'w-full px-3 py-2 rounded-xl border border-[#DCE7EE] bg-white text-sm text-[#1E3140] focus:border-[#1D6F8A] focus:outline-none';

function Field({label, children}: {label: string; children: React.ReactNode}) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-bold text-[#354B5C]">{label}</span>
      {children}
    </label>
  );
}
