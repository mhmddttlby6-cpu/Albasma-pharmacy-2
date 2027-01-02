import React, {useMemo, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Edit2,
  Eye,
  EyeOff,
  Plus,
  Search,
  SlidersHorizontal,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {IMAGE_PRESETS} from '../../data/seedData';
import {Product, ProductAudienceFilter, TargetAudience} from '../../types/pharmacy';
import {AUDIENCE_LABELS} from '../../utils/arabicSearch';
import {getProductMeta, PRODUCT_AUDIENCE_FILTERS} from '../../utils/productMeta';
import {searchProductsCatalog} from '../../utils/productSearch';
import {LOCAL_ONLY_PRODUCT_FIELDS} from '../../services/adminApi';
import {formatCurrency, getStockState} from '../../utils/format';
import {ConfirmModal, ProductImage} from '../../components/Shared';
import {ProductEditorDrawer} from '../../components/admin/ProductEditorDrawer';

interface ProductFormState {
  id?: string;
  sku: string;
  nameAr: string;
  nameEn: string;
  brand: string;
  brandId: string;
  categoryId: string;
  subcategoryId: string;
  extraCategoryIds: string[];
  image: string;
  images: string[];
  descriptionAr: string;
  descriptionEn: string;
  featuresText: string;
  attributesText: string;
  usageInfoAr: string;
  warningsAr: string;
  storageAr: string;
  tagsText: string;
  searchKeywordsText: string;
  targetAudience: TargetAudience;
  price: string;
  offerPrice: string;
  stock: string;
  minStock: string;
  unitAr: string;
  unitEn: string;
  batchNumber: string;
  expirationDate: string;
  active: boolean;
  featured: boolean;
  bestSeller: boolean;
  recentlyAdded: boolean;
  audiences: ProductAudienceFilter[];
  priceVisible: boolean;
  deliveryEligible: boolean;
  giftPointsEnabled: boolean;
  giftPointsValue: string;
}

export function AdminProducts() {
  const {
    locale,
    products,
    categories,
    brands,
    settings,
    productMeta,
    adminAuth,
    uploadMediaAsset,
    saveProduct,
    saveProductMeta,
    deleteProduct,
    toggleProductActive,
    notify,
  } = usePharmacy();
  const isRtl = locale === 'ar';

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [editing, setEditing] = useState<ProductFormState | null>(null);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [advancedProduct, setAdvancedProduct] = useState<Product | null>(null);
  const [imageUrlInput, setImageUrlInput] = useState('');

  const filtered = useMemo(() => {
    const byCat =
      categoryFilter === 'all'
        ? products
        : products.filter((p) => p.categoryId === categoryFilter);
    const q = search.trim();
    if (!q) return byCat;
    const enriched = byCat.map((p) => {
      const m = productMeta[p.id];
      return {
        ...p,
        sku: m?.sku || p.sku,
        barcode: m?.barcode,
        manufacturer: m?.manufacturer,
        activeIngredient: m?.activeIngredient,
        searchSynonyms: m?.searchSynonyms,
        tags: [...(p.tags || []), ...(m?.tags || [])],
      };
    });
    return searchProductsCatalog(enriched, q, brands);
  }, [products, search, categoryFilter, productMeta, brands]);

  const openNewModal = () => {
    const defaultCat = categories[0];
    const defaultBrand = brands[0];
    setFormError('');
    setEditing({
      id: `prod-${Date.now()}`,
      sku: `ALB-${Math.floor(1000 + Math.random() * 9000)}`,
      nameAr: '',
      nameEn: '',
      brand: defaultBrand?.name || '',
      brandId: defaultBrand?.id || '',
      categoryId: defaultCat?.id || 'medicines',
      subcategoryId: defaultCat?.subcategories[0]?.id || '',
      extraCategoryIds: [],
      image: IMAGE_PRESETS[0].url,
      images: [IMAGE_PRESETS[0].url],
      descriptionAr: '',
      descriptionEn: '',
      featuresText: '',
      attributesText: '',
      usageInfoAr: '',
      warningsAr: '',
      storageAr: '',
      tagsText: '',
      searchKeywordsText: '',
      targetAudience: 'shared',
      price: '0',
      offerPrice: '',
      stock: '10',
      minStock: '5',
      unitAr: 'عبوة واحدة',
      unitEn: '1 Unit',
      batchNumber: 'ALB-2612',
      expirationDate: new Date(Date.now() + 365 * 86400000).toISOString().split('T')[0],
      active: true,
      featured: false,
      bestSeller: false,
      recentlyAdded: true,
      audiences: [],
      priceVisible: true,
      deliveryEligible: false,
      giftPointsEnabled: false,
      giftPointsValue: '0',
    });
  };

  const openEditModal = (p: Product) => {
    setFormError('');
    const matchedBrand = brands.find(
      (b) => b.id === p.brandId || b.name.toLowerCase() === p.brand.toLowerCase(),
    );
    setEditing({
      id: p.id,
      sku: p.sku,
      nameAr: p.nameAr,
      nameEn: p.nameEn,
      brand: p.brand,
      brandId: matchedBrand?.id || p.brandId || '',
      categoryId: p.categoryId,
      subcategoryId: p.subcategoryId,
      extraCategoryIds: p.extraCategoryIds || [],
      image: p.image,
      images: p.images && p.images.length > 0 ? p.images : [p.image],
      descriptionAr: p.descriptionAr,
      descriptionEn: p.descriptionEn,
      featuresText: (p.featuresAr || []).join('\n'),
      attributesText: (p.attributesAr || []).join('\n'),
      usageInfoAr: p.usageInfoAr || '',
      warningsAr: p.warningsAr || '',
      storageAr: p.storageAr || '',
      tagsText: (p.tags || []).join(', '),
      searchKeywordsText: (p.searchKeywords || []).join(', '),
      targetAudience: p.targetAudience || 'shared',
      price: String(p.price),
      offerPrice: p.offerPrice ? String(p.offerPrice) : '',
      stock: String(p.stock),
      minStock: String(p.minStock),
      unitAr: p.unitAr,
      unitEn: p.unitEn,
      batchNumber: p.batchNumber,
      expirationDate: p.expirationDate,
      active: p.active,
      featured: p.featured,
      bestSeller: p.bestSeller,
      recentlyAdded: p.recentlyAdded,
      ...(() => {
        const meta = getProductMeta(p, productMeta);
        return {
          audiences: [...(meta.audiences || [])],
          priceVisible: meta.priceVisible !== false,
          deliveryEligible: Boolean(meta.deliveryEligible),
          giftPointsEnabled: Boolean(meta.giftPointsEnabled),
          giftPointsValue: String(meta.giftPointsValue ?? 0),
        };
      })(),
    });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []) as File[];
    e.target.value = '';
    if (files.length === 0 || !editing) return;

    if (adminAuth.status === 'authenticated') {
      const entityId = editing.id || `prod-${Date.now()}`;
      if (!editing.id) {
        setEditing((prev) => (prev ? {...prev, id: entityId} : null));
      }
      setUploadingImages(true);
      let nextSortOrder = editing.images.length;
      for (const file of files) {
        const uploaded = await uploadMediaAsset({
          file,
          entityType: 'product',
          entityId,
          sortOrder: nextSortOrder,
        });
        if (uploaded?.imageUrl) {
          nextSortOrder += 1;
          setEditing((prev) => {
            if (!prev) return null;
            const nonPresetImages = prev.images.filter((u) => !u.startsWith('/src/assets/images/'));
            const baseImages = nonPresetImages.length > 0 ? nonPresetImages : [];
            const nextImages = baseImages.includes(uploaded.imageUrl)
              ? baseImages
              : [...baseImages, uploaded.imageUrl];
            return {...prev, id: prev.id || entityId, image: nextImages[0], images: nextImages};
          });
        }
      }
      setUploadingImages(false);
      return;
    }

    files.forEach((file) => {
      if (file.size > 600 * 1024) {
        notify(`«${file.name}» أكبر من 600 كيلوبايت. يرجى ضغط الصورة قبل الرفع.`, 'warning');
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => {
        notify('تعذّرت قراءة ملف الصورة. يرجى اختيار صورة صالحة بحجم مناسب.', 'warning');
      };
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          const dataUrl = reader.result;
          setEditing((prev) => {
            if (!prev) return null;
            const nextImages = [...prev.images, dataUrl];
            return {...prev, image: nextImages[0], images: nextImages};
          });
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const handleReplaceImageAt = async (index: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !editing) return;

    if (adminAuth.status === 'authenticated') {
      const entityId = editing.id || `prod-${Date.now()}`;
      setUploadingImages(true);
      const uploaded = await uploadMediaAsset({
        file,
        entityType: 'product',
        entityId,
        sortOrder: index,
      });
      setUploadingImages(false);
      if (uploaded?.imageUrl) {
        setEditing((prev) => {
          if (!prev) return null;
          const nextImages = [...prev.images];
          nextImages[index] = uploaded.imageUrl;
          return {...prev, id: prev.id || entityId, image: nextImages[0], images: nextImages};
        });
      }
      return;
    }

    if (file.size > 600 * 1024) {
      notify('حجم الصورة كبير للتخزين المحلي. يرجى اختيار صورة أصغر من 600 كيلوبايت.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => {
      notify('تعذّرت قراءة ملف الصورة البديلة.', 'warning');
    };
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const dataUrl = reader.result;
        setEditing((prev) => {
          if (!prev) return null;
          const nextImages = [...prev.images];
          nextImages[index] = dataUrl;
          return {...prev, image: nextImages[0], images: nextImages};
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const moveGalleryImage = (index: number, delta: number) => {
    setEditing((prev) => {
      if (!prev) return null;
      const target = index + delta;
      if (target < 0 || target >= prev.images.length) return prev;
      const next = [...prev.images];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return {...prev, image: next[0], images: next};
    });
  };

  const removeGalleryImage = (index: number) => {
    setEditing((prev) => {
      if (!prev) return null;
      const next = prev.images.filter((_, i) => i !== index);
      const safe = next.length > 0 ? next : [IMAGE_PRESETS[0].url];
      return {...prev, image: safe[0], images: safe};
    });
  };

  const makePrimaryImage = (index: number) => {
    setEditing((prev) => {
      if (!prev || index <= 0 || index >= prev.images.length) return prev;
      const next = [...prev.images];
      const [chosen] = next.splice(index, 1);
      next.unshift(chosen);
      return {...prev, image: next[0], images: next};
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const price = Number(editing.price);
    const offerPrice = editing.offerPrice.trim() ? Number(editing.offerPrice) : null;
    const stock = Number(editing.stock);
    const minStock = Number(editing.minStock);

    if (editing.nameAr.trim().length < 2) {
      setFormError('يرجى إدخال اسم المنتج بالعربية.');
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      setFormError('يرجى إدخال سعر صحيح (صفر أو أكثر).');
      return;
    }
    if (offerPrice !== null && (!Number.isFinite(offerPrice) || offerPrice <= 0 || offerPrice >= price)) {
      setFormError('سعر العرض يجب أن يكون أقل من السعر الأصلي وأكبر من صفر.');
      return;
    }
    if (!Number.isFinite(stock) || stock < 0) {
      setFormError('الكمية بالمخزون يجب أن تكون صفراً أو أكثر.');
      return;
    }

    const selectedBrandObj = brands.find((b) => b.id === editing.brandId);
    const featuresAr = editing.featuresText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const attributesAr = editing.attributesText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const tags = editing.tagsText
      .split(/[,،]/)
      .map((t) => t.trim())
      .filter(Boolean);
    const searchKeywords = editing.searchKeywordsText
      .split(/[,،]/)
      .map((t) => t.trim())
      .filter(Boolean);
    const gallery = editing.images.filter(Boolean);
    const primaryImg = gallery[0] || editing.image || IMAGE_PRESETS[0].url;

    setSaving(true);
    const ok = await saveProduct({
      id: editing.id,
      sku: editing.sku.trim() || `ALB-${Date.now().toString().slice(-4)}`,
      nameAr: editing.nameAr.trim(),
      nameEn: editing.nameEn.trim() || editing.nameAr.trim(),
      brand: selectedBrandObj?.name || editing.brand.trim() || 'Albasma Care',
      brandId: selectedBrandObj?.id || editing.brandId || undefined,
      categoryId: editing.categoryId,
      subcategoryId: editing.subcategoryId,
      extraCategoryIds: editing.extraCategoryIds.filter((cid) => cid !== editing.categoryId),
      image: primaryImg,
      images: gallery.length > 0 ? gallery : [primaryImg],
      descriptionAr: editing.descriptionAr.trim() || 'منتج مسجل في كتالوج الصيدلية.',
      descriptionEn: editing.descriptionEn.trim() || '',
      featuresAr: featuresAr.length > 0 ? featuresAr : undefined,
      attributesAr: attributesAr.length > 0 ? attributesAr : undefined,
      usageInfoAr: editing.usageInfoAr.trim() || undefined,
      warningsAr: editing.warningsAr.trim() || undefined,
      storageAr: editing.storageAr.trim() || undefined,
      tags: tags.length > 0 ? tags : undefined,
      searchKeywords: searchKeywords.length > 0 ? searchKeywords : undefined,
      targetAudience: editing.targetAudience,
      price,
      offerPrice,
      stock: Math.floor(stock),
      minStock: Math.max(0, Math.floor(Number.isFinite(minStock) ? minStock : 5)),
      unitAr: editing.unitAr.trim() || 'عبوة',
      unitEn: editing.unitEn.trim() || 'Unit',
      batchNumber: editing.batchNumber.trim() || 'ALB-BATCH',
      expirationDate: editing.expirationDate,
      active: editing.active,
      featured: editing.featured,
      bestSeller: editing.bestSeller,
      recentlyAdded: editing.recentlyAdded,
    });
    if (ok && editing.id) {
      const gpValue = Math.max(0, Math.floor(Number(editing.giftPointsValue) || 0));
      await saveProductMeta({
        ...productMeta,
        [editing.id]: {
          ...(productMeta[editing.id] || {}),
          audiences: editing.audiences,
          priceVisible: editing.priceVisible,
          deliveryEligible: editing.deliveryEligible,
          deliveryAvailable: editing.deliveryEligible,
          giftPointsEnabled: editing.giftPointsEnabled,
          giftPointsValue: gpValue,
        },
      });
    }
    setSaving(false);
    if (ok) {
      setEditing(null);
      setImageUrlInput('');
    }
  };

  const selectedCatObj = categories.find((c) => c.id === editing?.categoryId);

  return (
    <div className="fade-enter space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1E3140]">
            {isRtl ? 'إدارة المنتجات' : 'Product Management'}
          </h1>
          <p className="text-sm text-[#6C808F] mt-1 tabular-nums">
            {isRtl
              ? `${products.length} منتج · تتم مزامنة الأعمدة الأساسية الـ 12 مع Google Sheets`
              : `${products.length} products · 12 core columns synced with Google Sheets`}
          </p>
        </div>
        <button
          type="button"
          onClick={openNewModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-sm font-semibold transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>{isRtl ? 'إضافة منتج جديد' : 'Add Product'}</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="flex-1 flex items-center bg-white border border-[#DCE7EE] rounded-xl px-3">
          <Search className="w-4 h-4 text-[#6C808F] shrink-0" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              isRtl
                ? 'ابحث بالاسم أو العلامة أو SKU أو الباركود أو المادة الفعّالة...'
                : 'Search name, brand, SKU, barcode, or active ingredient...'
            }
            className="w-full py-2.5 px-2.5 text-sm bg-transparent focus:outline-none"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl bg-white border border-[#DCE7EE] text-sm font-medium text-[#1E3140] focus:border-[#1D6F8A] focus:outline-none"
        >
          <option value="all">{isRtl ? 'جميع الأقسام' : 'All Categories'}</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {isRtl ? cat.nameAr : cat.nameEn}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-[#DCE7EE] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#F7FAFC] text-xs text-[#536878] border-b border-[#DCE7EE]">
                <th className="text-start px-4 py-3 font-semibold">{isRtl ? 'المنتج' : 'Product'}</th>
                <th className="text-start px-4 py-3 font-semibold">{isRtl ? 'القسم' : 'Category'}</th>
                <th className="text-end px-4 py-3 font-semibold">{isRtl ? 'السعر' : 'Price'}</th>
                <th className="text-end px-4 py-3 font-semibold">{isRtl ? 'المخزون' : 'Stock'}</th>
                <th className="text-center px-4 py-3 font-semibold">{isRtl ? 'الحالة' : 'Status'}</th>
                <th className="text-end px-4 py-3 font-semibold">{isRtl ? 'إجراءات' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF3F7]">
              {filtered.map((p) => {
                const cat = categories.find((c) => c.id === p.categoryId);
                const stockState = getStockState(p);
                return (
                  <tr key={p.id} className="hover:bg-[#F7FAFC] transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3 min-w-[220px]">
                        <div className="w-11 h-11 rounded-lg bg-[#EDF5F9] overflow-hidden shrink-0">
                          <ProductImage src={p.image} alt={p.nameAr} focal={p.imageFocal} className="w-full h-full" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-[#1E3140] truncate max-w-[240px]">{p.nameAr}</p>
                          <div className="flex items-center gap-1.5 flex-wrap text-xs text-[#6C808F] mt-0.5">
                            <span>{p.brand}</span>
                            <span>·</span>
                            <span className="font-mono">{p.sku}</span>
                            <span>·</span>
                            <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-[#EDF5F9] text-[#1D6F8A]">
                              {AUDIENCE_LABELS[p.targetAudience || 'shared'].ar}
                            </span>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[#536878] whitespace-nowrap">
                      {cat ? (isRtl ? cat.nameAr : cat.nameEn) : '-'}
                    </td>
                    <td className="px-4 py-3 text-end whitespace-nowrap tabular-nums">
                      <div className="font-semibold text-[#1E3140]">
                        {formatCurrency(p.offerPrice || p.price, locale, settings.currencyAr, settings.currencyEn)}
                      </div>
                      {p.offerPrice && (
                        <div className="text-[11px] text-[#267E66] line-through">
                          {formatCurrency(p.price, locale, settings.currencyAr, settings.currencyEn)}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-end whitespace-nowrap tabular-nums">
                      <span
                        className={`font-semibold ${
                          stockState === 'out'
                            ? 'text-[#9E424F]'
                            : stockState === 'low'
                            ? 'text-[#A66316]'
                            : 'text-[#1E3140]'
                        }`}
                      >
                        {p.stock}
                      </span>
                      <span className="text-[11px] text-[#879AA8] block">
                        {isRtl ? `الحد: ${p.minStock}` : `Min: ${p.minStock}`}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleProductActive(p.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                          p.active
                            ? 'bg-[#E6F4EF] text-[#1E6652] hover:bg-[#D5ECE4]'
                            : 'bg-[#EDF3F7] text-[#6C808F] hover:bg-[#DCE7EE]'
                        }`}
                      >
                        {p.active ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        <span>{p.active ? (isRtl ? 'نشط' : 'Active') : isRtl ? 'مخفي' : 'Hidden'}</span>
                      </button>
                    </td>
                    <td className="px-4 py-3 text-end whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setAdvancedProduct(p)}
                          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold text-[#1E6652] bg-[#EAF6F2] hover:bg-[#D5ECE4]"
                          title={isRtl ? 'المحرر المتقدم (11 قسماً)' : 'Advanced 11-Section Editor'}
                          aria-label="المحرر المتقدم"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          <span className="hidden xl:inline">{isRtl ? 'متقدم' : 'Full'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(p)}
                          className="p-2 rounded-lg text-[#1D6F8A] hover:bg-[#E5F1F6]"
                          aria-label="تعديل"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(p)}
                          className="p-2 rounded-lg text-[#9E424F] hover:bg-[#FBEFF1]"
                          aria-label="حذف"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E3140]/40 p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={handleSave}
            className="fade-enter bg-white rounded-2xl border border-[#DCE7EE] max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-xl"
          >
            <div className="sticky top-0 bg-white px-6 py-4 border-b border-[#DCE7EE] flex items-center justify-between z-10">
              <h2 className="text-lg font-bold text-[#1E3140]">
                {editing.id
                  ? isRtl
                    ? 'تعديل بيانات المنتج'
                    : 'Edit Product'
                  : isRtl
                  ? 'إضافة منتج جديد'
                  : 'Add New Product'}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-lg hover:bg-[#EDF5F9]"
                aria-label="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="p-3 rounded-xl bg-[#EDF5F9] text-[#1D6F8A] text-[11px] leading-relaxed">
                <strong>{isRtl ? 'ملاحظة المزامنة (12 عموداً فقط):' : 'Sync scope (12 columns):'}</strong>{' '}
                {isRtl
                  ? `الحقول المحلية فقط (لا تُزامَن في ورقة Products حالياً): ${LOCAL_ONLY_PRODUCT_FIELDS.join(' · ')}`
                  : `Frontend-only fields not synced yet: ${LOCAL_ONLY_PRODUCT_FIELDS.join(' · ')}`}
              </div>
              {formError && (
                <div className="p-3 rounded-xl bg-[#FBEFF1] text-[#9E424F] text-xs font-medium">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">اسم المنتج (بالعربية) *</label>
                  <input
                    type="text"
                    value={editing.nameAr}
                    onChange={(e) => setEditing({...editing, nameAr: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm focus:border-[#1D6F8A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">Product Name (English)</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={editing.nameEn}
                    onChange={(e) => setEditing({...editing, nameEn: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm focus:border-[#1D6F8A] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">العلامة التجارية</label>
                  <select
                    value={editing.brandId}
                    onChange={(e) => {
                      const b = brands.find((x) => x.id === e.target.value);
                      setEditing({
                        ...editing,
                        brandId: e.target.value,
                        brand: b?.name || editing.brand,
                      });
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm focus:border-[#1D6F8A] focus:outline-none"
                  >
                    <option value="">-- بدون علامة --</option>
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.nameAr} ({b.name})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">رمز المنتج SKU</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={editing.sku}
                    onChange={(e) => setEditing({...editing, sku: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm font-mono focus:border-[#1D6F8A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">الوحدة (مثال: 200 مل)</label>
                  <input
                    type="text"
                    value={editing.unitAr}
                    onChange={(e) => setEditing({...editing, unitAr: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm focus:border-[#1D6F8A] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">القسم الرئيسي</label>
                  <select
                    value={editing.categoryId}
                    onChange={(e) => {
                      const nextCat = categories.find((c) => c.id === e.target.value);
                      setEditing({
                        ...editing,
                        categoryId: e.target.value,
                        subcategoryId: nextCat?.subcategories[0]?.id || '',
                      });
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm focus:border-[#1D6F8A] focus:outline-none"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nameAr}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">القسم الفرعي</label>
                  <select
                    value={editing.subcategoryId}
                    onChange={(e) => setEditing({...editing, subcategoryId: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm focus:border-[#1D6F8A] focus:outline-none"
                  >
                    {(selectedCatObj?.subcategories || []).map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.nameAr}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Target Audience: Men / Women / Shared */}
              <div>
                <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">
                  الفئة المستهدفة في المتجر (وضع الرجال / النساء / مشترك)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['shared', 'men', 'women'] as TargetAudience[]).map((aud) => (
                    <button
                      key={aud}
                      type="button"
                      onClick={() => setEditing({...editing, targetAudience: aud})}
                      className={`py-2 px-3 rounded-xl text-xs font-bold border transition-colors ${
                        editing.targetAudience === aud
                          ? 'bg-[#1D6F8A] text-white border-[#1D6F8A]'
                          : 'bg-[#F7FAFC] text-[#536878] border-[#DCE7EE] hover:bg-[#EDF5F9]'
                      }`}
                    >
                      {AUDIENCE_LABELS[aud].ar}
                    </button>
                  ))}
                </div>
              </div>

              {/* Extra category assignment without duplicating inventory */}
              <div>
                <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">
                  أقسام إضافية يظهر فيها نفس المنتج (دون تكرار المخزون)
                </label>
                <div className="flex flex-wrap gap-2">
                  {categories
                    .filter((c) => c.id !== editing.categoryId)
                    .map((cat) => {
                      const checked = editing.extraCategoryIds.includes(cat.id);
                      return (
                        <label
                          key={cat.id}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs cursor-pointer transition-colors ${
                            checked
                              ? 'bg-[#E5F1F6] border-[#1D6F8A] text-[#1D6F8A] font-semibold'
                              : 'bg-[#F7FAFC] border-[#DCE7EE] text-[#536878]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            className="hidden"
                            checked={checked}
                            onChange={() =>
                              setEditing({
                                ...editing,
                                extraCategoryIds: checked
                                  ? editing.extraCategoryIds.filter((id) => id !== cat.id)
                                  : [...editing.extraCategoryIds, cat.id],
                              })
                            }
                          />
                          <span>{cat.nameAr}</span>
                        </label>
                      );
                    })}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">السعر (د.ل) *</label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={editing.price}
                    onChange={(e) => setEditing({...editing, price: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm tabular-nums focus:border-[#1D6F8A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">سعر العرض (اختياري)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={editing.offerPrice}
                    onChange={(e) => setEditing({...editing, offerPrice: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm tabular-nums focus:border-[#1D6F8A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">المخزون الحالي</label>
                  <input
                    type="number"
                    min="0"
                    value={editing.stock}
                    onChange={(e) => setEditing({...editing, stock: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm tabular-nums focus:border-[#1D6F8A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">الحد الأدنى</label>
                  <input
                    type="number"
                    min="0"
                    value={editing.minStock}
                    onChange={(e) => setEditing({...editing, minStock: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm tabular-nums focus:border-[#1D6F8A] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">رقم التشغيلة (Batch)</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={editing.batchNumber}
                    onChange={(e) => setEditing({...editing, batchNumber: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm font-mono focus:border-[#1D6F8A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">تاريخ الانتهاء</label>
                  <input
                    type="date"
                    value={editing.expirationDate}
                    onChange={(e) => setEditing({...editing, expirationDate: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm tabular-nums focus:border-[#1D6F8A] focus:outline-none"
                  />
                </div>
              </div>

              {/* Multi-image gallery upload, reorder, replace, delete */}
              <div className="space-y-3 bg-[#F7FAFC] border border-[#DCE7EE] rounded-xl p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-[#354B5C]">
                    معرض صور المنتج ({editing.images.length} صور · الأولى هي الرئيسية)
                  </label>
                  <label className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E5F1F6] text-xs font-bold text-[#1D6F8A] hover:opacity-90 ${uploadingImages ? 'opacity-60 pointer-events-none' : 'cursor-pointer'}`}>
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {uploadingImages
                        ? isRtl
                          ? 'جاري الرفع إلى Drive...'
                          : 'Uploading...'
                        : isRtl
                        ? 'إضافة صور متعددة'
                        : 'Upload Images'}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      disabled={uploadingImages}
                      onChange={(e) => void handleImageUpload(e)}
                      className="hidden"
                    />
                  </label>
                </div>

                {/* Direct HTTPS Image URL input (compatible with Google Sheets validation) */}
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    dir="ltr"
                    value={imageUrlInput}
                    onChange={(e) => setImageUrlInput(e.target.value)}
                    placeholder="https://example.com/product.jpg"
                    className="flex-1 px-3 py-2 rounded-lg border border-[#DCE7EE] bg-white text-xs focus:border-[#1D6F8A] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const trimmed = imageUrlInput.trim();
                      if (!trimmed) return;
                      if (!(trimmed.startsWith('https://') || (trimmed.startsWith('/') && !trimmed.startsWith('//')))) {
                        notify('يجب أن يبدأ رابط الصورة بـ https:// أو / (لا يُسمح بـ data: أو //).', 'warning');
                        return;
                      }
                      setEditing((prev) => {
                        if (!prev) return null;
                        const nextImages = [trimmed, ...prev.images.filter((u) => u !== trimmed)];
                        return {...prev, image: nextImages[0], images: nextImages};
                      });
                      setImageUrlInput('');
                    }}
                    className="px-3 py-2 rounded-lg bg-[#1D6F8A] text-white text-xs font-semibold whitespace-nowrap hover:bg-[#175A70]"
                  >
                    {isRtl ? 'اعتماد الرابط كصورة رئيسية' : 'Use as Primary URL'}
                  </button>
                </div>
                <p className="text-[11px] text-[#6C808F]">
                  {adminAuth.status === 'authenticated'
                    ? isRtl
                      ? 'تُضغط الصور وتُرفع بأمان إلى Google Drive (JPEG/PNG/WebP فقط)، أو يمكنك لصق رابط HTTPS أو اختيار صورة جاهزة.'
                      : 'Images are compressed and uploaded securely to Google Drive (JPEG/PNG/WebP only), or paste an HTTPS URL.'
                    : isRtl
                    ? 'الوضع المحلي: تُحفظ الصور في المتصفح (أقل من 600KB) أو اختر صورة جاهزة / رابط HTTPS.'
                    : 'Local mode: images stay in browser storage (<600KB), or use an HTTPS URL or preset.'}
                </p>

                {/* Ordered Gallery Manager */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {editing.images.map((imgUrl, idx) => (
                    <div
                      key={`${idx}-${imgUrl.slice(-16)}`}
                      className={`bg-white rounded-xl border-2 overflow-hidden flex flex-col ${
                        idx === 0 ? 'border-[#1D6F8A]' : 'border-[#DCE7EE]'
                      }`}
                    >
                      <div className="relative aspect-[4/3] bg-[#EDF5F9]">
                        <img
                          src={imgUrl}
                          alt={`صورة ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        {idx === 0 && (
                          <span className="absolute top-1.5 start-1.5 px-1.5 py-0.5 rounded bg-[#1D6F8A] text-white text-[10px] font-bold">
                            رئيسية
                          </span>
                        )}
                      </div>
                      <div className="p-1.5 flex items-center justify-between gap-1 border-t border-[#EDF3F7]">
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveGalleryImage(idx, -1)}
                            className="p-1 rounded hover:bg-[#EDF5F9] disabled:opacity-30"
                            title="تقديم الصورة"
                          >
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === editing.images.length - 1}
                            onClick={() => moveGalleryImage(idx, 1)}
                            className="p-1 rounded hover:bg-[#EDF5F9] disabled:opacity-30"
                            title="تأخير الصورة"
                          >
                            <ArrowLeft className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="flex items-center gap-0.5">
                          {idx !== 0 && (
                            <button
                              type="button"
                              onClick={() => makePrimaryImage(idx)}
                              className="p-1 rounded text-[#A66316] hover:bg-[#FDF4E6]"
                              title="تعيين كرئيسية"
                            >
                              <Star className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <label
                            className="p-1 rounded text-[#1D6F8A] hover:bg-[#E5F1F6] cursor-pointer"
                            title="استبدال الصورة"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              disabled={uploadingImages}
                              onChange={(e) => void handleReplaceImageAt(idx, e)}
                              className="hidden"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => removeGalleryImage(idx)}
                            className="p-1 rounded text-[#9E424F] hover:bg-[#FBEFF1]"
                            title="حذف الصورة"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Preset quick-add strip */}
                <div>
                  <span className="block text-[11px] font-semibold text-[#6C808F] mb-1.5">
                    أو اختر صورة جاهزة لإضافتها للمعرض:
                  </span>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {IMAGE_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          setEditing((prev) => {
                            if (!prev) return null;
                            const exists = prev.images.includes(preset.url);
                            const next = exists ? prev.images : [...prev.images, preset.url];
                            return {...prev, image: next[0], images: next};
                          })
                        }
                        className="relative aspect-[4/3] rounded-lg overflow-hidden border border-[#DCE7EE] hover:border-[#1D6F8A] transition-colors"
                        title={preset.labelAr}
                      >
                        <img src={preset.url} alt={preset.labelAr} className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#354B5C] mb-1">
                  الوصف العام للمنتج
                </label>
                <textarea
                  rows={2}
                  value={editing.descriptionAr}
                  onChange={(e) => setEditing({...editing, descriptionAr: e.target.value})}
                  className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm focus:border-[#1D6F8A] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">
                    أبرز المميزات (ميزة في كل سطر)
                  </label>
                  <textarea
                    rows={2}
                    value={editing.featuresText}
                    onChange={(e) => setEditing({...editing, featuresText: e.target.value})}
                    placeholder="تركيبة لطيفة&#10;مناسب للاستخدام اليومي"
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-xs focus:border-[#1D6F8A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">
                    مواصفات وخصائص البحث (مواصفة في كل سطر)
                  </label>
                  <textarea
                    rows={2}
                    value={editing.attributesText}
                    onChange={(e) => setEditing({...editing, attributesText: e.target.value})}
                    placeholder="نوع البشرة: حساسة&#10;الحجم: 200 مل"
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-xs focus:border-[#1D6F8A] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">
                    كلمات مفتاحية للبحث (افصل بفاصلة — تدعم البحث الذكي)
                  </label>
                  <input
                    type="text"
                    value={editing.searchKeywordsText}
                    onChange={(e) => setEditing({...editing, searchKeywordsText: e.target.value})}
                    placeholder="بشرة حساسة, بشرة جافة, ترطيب, واقي شمس"
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-xs focus:border-[#1D6F8A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">
                    وسوم إضافية (افصل بفاصلة)
                  </label>
                  <input
                    type="text"
                    value={editing.tagsText}
                    onChange={(e) => setEditing({...editing, tagsText: e.target.value})}
                    placeholder="ترطيب, يومي, عرض خاص"
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-xs focus:border-[#1D6F8A] focus:outline-none"
                  />
                </div>
              </div>

              <div className="bg-[#FDF4E6]/60 border border-[#EED2A3] rounded-xl p-3.5 space-y-3">
                <p className="text-[11px] font-semibold text-[#7D4B10]">
                  بيانات اختيارية معتمدة من الصيدلي فقط (اتركها فارغة إن لم تكن مؤكدة من النشرة الرسمية):
                </p>
                <div>
                  <label className="block text-[11px] font-semibold text-[#536878] mb-1">إرشادات الاستخدام</label>
                  <input
                    type="text"
                    value={editing.usageInfoAr}
                    onChange={(e) => setEditing({...editing, usageInfoAr: e.target.value})}
                    className="w-full px-3 py-1.5 rounded-lg border border-[#DCE7EE] bg-white text-xs"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#536878] mb-1">تحذيرات معتمدة</label>
                    <input
                      type="text"
                      value={editing.warningsAr}
                      onChange={(e) => setEditing({...editing, warningsAr: e.target.value})}
                      className="w-full px-3 py-1.5 rounded-lg border border-[#DCE7EE] bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#536878] mb-1">شروط التخزين</label>
                    <input
                      type="text"
                      value={editing.storageAr}
                      onChange={(e) => setEditing({...editing, storageAr: e.target.value})}
                      className="w-full px-3 py-1.5 rounded-lg border border-[#DCE7EE] bg-white text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Flags */}
              <div className="flex flex-wrap gap-4 pt-1 text-sm text-[#354B5C]">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editing.active}
                    onChange={(e) => setEditing({...editing, active: e.target.checked})}
                    className="accent-[#267E66]"
                  />
                  <span>نشط بالمتجر</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editing.featured}
                    onChange={(e) => setEditing({...editing, featured: e.target.checked})}
                    className="accent-[#1D6F8A]"
                  />
                  <span>مميز</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editing.bestSeller}
                    onChange={(e) => setEditing({...editing, bestSeller: e.target.checked})}
                    className="accent-[#1D6F8A]"
                  />
                  <span>الأكثر مبيعاً</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editing.recentlyAdded}
                    onChange={(e) => setEditing({...editing, recentlyAdded: e.target.checked})}
                    className="accent-[#1D6F8A]"
                  />
                  <span>أضيف حديثاً</span>
                </label>
              </div>

              {/* Extended Product Metadata: Multi-Audience, Price Visibility, Delivery, Gift Points */}
              <div className="bg-[#F2F8FB] border border-[#CFE1EC] rounded-xl p-4 space-y-4">
                <div className="space-y-2">
                  <p className="text-xs font-extrabold text-[#1E3140]">
                    الفئات المناسبة للمنتج (يمكن اختيار أكثر من فئة بدون تكرار المنتج)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {PRODUCT_AUDIENCE_FILTERS.map((f) => {
                      const checked = editing.audiences.includes(f.id);
                      return (
                        <label
                          key={f.id}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                            checked
                              ? 'bg-[#1D6F8A] text-white border-[#1D6F8A]'
                              : 'bg-white text-[#354B5C] border-[#DCE7EE]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            className="hidden"
                            checked={checked}
                            onChange={() =>
                              setEditing({
                                ...editing,
                                audiences: checked
                                  ? editing.audiences.filter((id) => id !== f.id)
                                  : [...editing.audiences, f.id],
                              })
                            }
                          />
                          <span>{f.labelAr}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#DCE7EE]">
                  <label className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-white border border-[#DCE7EE] text-xs font-bold text-[#1E3140] cursor-pointer">
                    <span>إظهار السعر للعملاء (السعر 0 مسموح)</span>
                    <input
                      type="checkbox"
                      checked={editing.priceVisible}
                      onChange={(e) => setEditing({...editing, priceVisible: e.target.checked})}
                      className="w-4 h-4 accent-[#267E66]"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-white border border-[#DCE7EE] text-xs font-bold text-[#1E3140] cursor-pointer">
                    <span>متاح للتوصيل (أيقونة الدراجة)</span>
                    <input
                      type="checkbox"
                      checked={editing.deliveryEligible}
                      onChange={(e) => setEditing({...editing, deliveryEligible: e.target.checked})}
                      className="w-4 h-4 accent-[#267E66]"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#DCE7EE] items-center">
                  <label className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-white border border-[#DCE7EE] text-xs font-bold text-[#1E3140] cursor-pointer">
                    <span>تفعيل نقاط الهدايا لهذا المنتج</span>
                    <input
                      type="checkbox"
                      checked={editing.giftPointsEnabled}
                      onChange={(e) => setEditing({...editing, giftPointsEnabled: e.target.checked})}
                      className="w-4 h-4 accent-[#267E66]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold text-[#354B5C]">
                      عدد نقاط الهدايا (تُمنح بعد التسليم وموافقة العميل فقط)
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      disabled={!editing.giftPointsEnabled}
                      value={editing.giftPointsValue}
                      onChange={(e) => setEditing({...editing, giftPointsValue: e.target.value})}
                      className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] bg-white text-xs tabular-nums disabled:opacity-50"
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="sticky bottom-0 bg-[#F7FAFC] px-6 py-4 border-t border-[#DCE7EE] flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-xl bg-white border border-[#DCE7EE] text-sm font-medium text-[#536878]"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] disabled:opacity-60 text-white text-sm font-semibold"
              >
                {saving ? (isRtl ? 'جاري الحفظ...' : 'Saving...') : isRtl ? 'حفظ المنتج' : 'Save Product'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="أرشفة المنتج؟"
        message={`سيتم إخفاء «${deleteTarget?.nameAr || ''}» من المتجر (active = false) مع الاحتفاظ بالصف في Google Sheets.`}
        confirmLabel="أرشفة"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) void deleteProduct(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />

      {advancedProduct && (
        <ProductEditorDrawer
          product={advancedProduct}
          onClose={() => setAdvancedProduct(null)}
        />
      )}
    </div>
  );
}
