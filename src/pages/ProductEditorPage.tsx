import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  Code2,
  Copy,
  Globe,
  Image as ImageIcon,
  Layers,
  Package,
  Plus,
  Save,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  BrandId,
  BrandItem,
  CategoryItem,
  CustomSpecItem,
  DeviceCondition,
  Product,
  ProductCategoryId,
  ProductColor,
  ProductInput,
  StorageVariant,
  WarrantyItem,
} from '../types/admin';
import { adminApi } from '../services/adminApi';
import { getCachedValue, setCachedValue } from '../services/adminCache';
import { ApiError, isEndpointUnsupportedError } from '../services/apiClient';
import { useRouter } from '../router';
import { useNotifications } from '../context/NotificationContext';
import { useSeo } from '../context/SeoContext';
import { useToast } from '../context/ToastContext';
import { usePageSeo } from '../hooks/usePageSeo';
import {
  BRAND_OPTIONS,
  CATEGORY_LABELS,
  computeDiscountPercent,
  DEVICE_CONDITION_LABELS,
  formatToman,
  formatTomanWords,
  generateIdempotencyKey,
  slugifyProductId,
  toEnglishDigits,
  toPersianDigits,
  validateProductInput,
} from '../utils/formatters';
import { buildPriceDropEventMessage } from '../utils/notifications';
import {
  analyzeEntitySeo,
  buildProductSchema,
  buildProductSeoUrl,
  isImageUrlWebpOrAvif,
} from '../utils/seo';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { PriceInput } from '../components/ui/PriceInput';
import { StatusTag } from '../components/ui/StatusBadge';
import { ErrorState, LoadingSkeleton } from '../components/ui/StateViews';
import {
  ProductVariantsSection,
  type DraftProductVariant,
} from '../components/products/ProductVariantsSection';
import { ProductAttributesSection } from '../components/products/ProductAttributesSection';
import { SocialMetaPreview } from '../components/seo/SocialMetaPreview';

const EMPTY_INPUT: ProductInput = {
  id: '',
  slug: '',
  nameFa: '',
  nameEn: '',
  modelName: '',
  descriptionFa: '',
  brand: 'Apple',
  brandId: null,
  category: 'phones',
  categoryId: null,
  price: 0,
  originalPrice: null,
  discountPercent: 0,
  inStock: true,
  stockCount: 10,
  expressDelivery: true,
  warranty: '۱۸ ماهه امیر سرویس + کد رجیستری همتا',
  warrantyId: null,
  badgeText: null,
  recommendPercent: 95,
  image: '',
  images: [],
  colorLabel: 'مشکی',
  colors: [{ id: 'midnight', name: 'مشکی', hex: '#1e293b' }],
  storageOptions: [{ label: '۲۵۶ گیگابایت', subtitle: 'نسخه استاندارد', priceDelta: 0 }],
  specs: {
    display: '',
    displayDetails: '',
    chipset: '',
    chipsetDetails: '',
    camera: '',
    cameraDetails: '',
    battery: '',
    batteryDetails: '',
    storageDefault: '۲۵۶ گیگابایت',
    ram: '۸ گیگ',
    os: '',
  },
  customSpecs: [],
  isPublished: true,
  isFeatured: false,
  isFeaturedDeal: false,
  isPopular: false,
  salesRank: 100,
  releaseOrder: 100,
  deviceCondition: 'new',
  seoTitle: '',
  seoDescription: '',
  canonicalUrl: '',
  imageAlt: '',
  imageAlts: {},
  ogTitle: '',
  ogDescription: '',
  ogImage: '',
  twitterTitle: '',
  twitterDescription: '',
  seoContentFa: '',
  noIndex: false,
};

const MOBILE_CUSTOM_SPEC_TEMPLATES: CustomSpecItem[] = [
  { label: 'تعداد سیم‌کارت', value: 'دو سیم‌کارت (نانو سیم + eSIM)' },
  { label: 'شبکه ارتباطی', value: '5G / 4G LTE' },
  { label: 'مقاومت بدنه', value: 'گواهی IP68 مقاوم در برابر آب و گردوغبار' },
  { label: 'پورت اتصال', value: 'USB Type-C' },
  { label: 'اقلام داخل جعبه', value: 'کابل شارژ اصلی و دفترچه راهنما' },
];

function toProductInput(product: Product): ProductInput {
  const cover = product.image || '';
  const mergedImages = Array.isArray(product.images)
    ? [...product.images]
    : cover
      ? [cover]
      : [];
  if (cover && !mergedImages.includes(cover)) {
    mergedImages.unshift(cover);
  }
  return {
    id: product.id,
    slug: product.slug,
    nameFa: product.nameFa,
    nameEn: product.nameEn,
    modelName: product.modelName || '',
    descriptionFa: product.descriptionFa || '',
    brand: product.brand,
    brandId: product.brandId ?? null,
    category: product.category,
    categoryId: product.categoryId ?? null,
    price: product.price,
    originalPrice: product.originalPrice ?? null,
    discountPercent: product.discountPercent ?? computeDiscountPercent(product.price, product.originalPrice),
    inStock: product.inStock,
    stockCount: product.stockCount,
    expressDelivery: product.expressDelivery,
    warranty: product.warranty || '۱۸ ماهه امیر سرویس + کد رجیستری همتا',
    warrantyId: product.warrantyId ?? null,
    badgeText: product.badgeText ?? null,
    recommendPercent: product.recommendPercent ?? 95,
    image: cover,
    images: mergedImages,
    colorLabel: product.colorLabel || 'مشکی',
    colors:
      Array.isArray(product.colors) && product.colors.length
        ? product.colors.map((c) => ({ ...c }))
        : EMPTY_INPUT.colors.map((c) => ({ ...c })),
    storageOptions:
      Array.isArray(product.storageOptions) && product.storageOptions.length
        ? product.storageOptions.map((s) => ({ ...s }))
        : EMPTY_INPUT.storageOptions.map((s) => ({ ...s })),
    specs: {
      display: product.specs?.display || '',
      displayDetails: product.specs?.displayDetails || '',
      chipset: product.specs?.chipset || '',
      chipsetDetails: product.specs?.chipsetDetails || '',
      camera: product.specs?.camera || '',
      cameraDetails: product.specs?.cameraDetails || '',
      battery: product.specs?.battery || '',
      batteryDetails: product.specs?.batteryDetails || '',
      storageDefault: product.specs?.storageDefault || '',
      ram: product.specs?.ram || '',
      os: product.specs?.os || '',
    },
    customSpecs: Array.isArray(product.customSpecs)
      ? product.customSpecs.map((item) => ({
          label: item.label || '',
          value: item.value || '',
        }))
      : [],
    isPublished: product.isPublished !== false,
    isFeatured: Boolean(product.isFeatured),
    isFeaturedDeal: Boolean(product.isFeaturedDeal),
    isPopular: Boolean(product.isPopular),
    salesRank: product.salesRank ?? 100,
    releaseOrder: product.releaseOrder ?? 100,
    deviceCondition: product.deviceCondition ?? 'new',
    seoTitle: product.seoTitle ?? '',
    seoDescription: product.seoDescription ?? '',
    canonicalUrl: product.canonicalUrl ?? '',
    imageAlt: product.imageAlt ?? '',
    imageAlts: product.imageAlts ? { ...product.imageAlts } : {},
    ogTitle: product.ogTitle ?? '',
    ogDescription: product.ogDescription ?? '',
    ogImage: product.ogImage ?? '',
    twitterTitle: product.twitterTitle ?? '',
    twitterDescription: product.twitterDescription ?? '',
    seoContentFa: product.seoContentFa ?? '',
    noIndex: Boolean(product.noIndex),
  };
}

interface ProductEditorPageProps {
  mode: 'create' | 'edit';
  productId?: string;
}

type EditorTab = 'general' | 'variants' | 'attributes';

export function ProductEditorPage({ mode, productId }: ProductEditorPageProps) {
  const isEdit = mode === 'edit';
  const { navigate, searchParams } = useRouter();
  const { dispatchEventNotification } = useNotifications();
  const { seoConfig } = useSeo();
  const { pushToast } = useToast();

  const initialTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<EditorTab>(
    initialTab === 'variants' || initialTab === 'attributes' ? initialTab : 'general'
  );
  const [form, setForm] = useState<ProductInput>(EMPTY_INPUT);
  const [loadedProduct, setLoadedProduct] = useState<Product | null>(null);
  const [categoriesList, setCategoriesList] = useState<CategoryItem[]>([]);
  const [brandsList, setBrandsList] = useState<BrandItem[]>([]);
  const [warrantiesList, setWarrantiesList] = useState<WarrantyItem[]>([]);
  const [galleryUrlInput, setGalleryUrlInput] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [idTouched, setIdTouched] = useState(isEdit);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loadingProduct, setLoadingProduct] = useState(isEdit);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [generatingAiSeo, setGeneratingAiSeo] = useState(false);
  const [showSchemaPreview, setShowSchemaPreview] = useState(false);
  const [copiedProductUrl, setCopiedProductUrl] = useState(false);
  const [draftVariants, setDraftVariants] = useState<DraftProductVariant[]>([]);
  const [variantsCount, setVariantsCount] = useState<number>(0);

  const productSeoUrl = useMemo(
    () =>
      buildProductSeoUrl(
        {
          id: form.id || productId || 'product',
          slug: form.slug || form.id || 'product',
          canonicalUrl: form.canonicalUrl,
        },
        seoConfig.canonicalBaseUrl
      ),
    [form.canonicalUrl, form.id, form.slug, productId, seoConfig.canonicalBaseUrl]
  );

  const productSchemaObj = useMemo(
    () =>
      buildProductSchema(
        {
          ...loadedProduct,
          id: form.id || productId || 'new-product',
          slug: form.slug || form.id || 'new-product',
          nameFa: form.nameFa || 'محصول موبایل',
          nameEn: form.nameEn,
          modelName: form.modelName,
          descriptionFa: form.descriptionFa,
          seoDescription: form.seoDescription,
          canonicalUrl: form.canonicalUrl,
          brand: form.brand,
          price: form.price,
          inStock: form.inStock,
          stockCount: form.stockCount,
          deviceCondition: form.deviceCondition,
          image: form.image,
          images: form.images,
        },
        {
          baseUrl: seoConfig.canonicalBaseUrl,
          sellerName: seoConfig.organization.nameFa,
        }
      ),
    [form, loadedProduct, productId, seoConfig.canonicalBaseUrl, seoConfig.organization.nameFa]
  );

  usePageSeo({
    title: isEdit
      ? form.seoTitle?.trim() || (form.nameFa ? `ویرایش ${form.nameFa}` : 'ویرایش محصول')
      : 'افزودن محصول جدید',
    description: form.seoDescription?.trim() || form.descriptionFa?.trim() || undefined,
    canonicalUrl: productSeoUrl,
    ogTitle: form.ogTitle?.trim() || undefined,
    ogDescription: form.ogDescription?.trim() || undefined,
    ogImage: form.ogImage?.trim() || form.image?.trim() || undefined,
    ogType: 'product',
    twitterTitle: form.twitterTitle?.trim() || undefined,
    twitterDescription: form.twitterDescription?.trim() || undefined,
    noIndex: Boolean(form.noIndex),
    breadcrumbs: [
      { label: 'پیشخوان', to: '/' },
      { label: 'محصولات', to: '/products' },
      { label: isEdit ? form.nameFa || 'ویرایش محصول' : 'افزودن محصول جدید' },
    ],
    schemas: form.nameFa ? [productSchemaObj] : undefined,
  });

  const handleGenerateAiSeo = async () => {
    if (!form.nameFa.trim() && !form.nameEn.trim()) {
      pushToast({ tone: 'warning', title: 'ابتدا نام فارسی یا انگلیسی محصول را وارد کنید.' });
      return;
    }
    setGeneratingAiSeo(true);
    try {
      const { seo: generated } = await adminApi.generateAiSeoContent({
        targetType: 'product',
        nameFa: form.nameFa.trim() || form.nameEn.trim(),
        nameEn: form.nameEn.trim(),
        brand: form.brand,
        category: form.category,
        specsSummary: [form.specs.chipset, form.specs.ram, form.specs.storageDefault, form.specs.camera]
          .filter(Boolean)
          .join(' | '),
        existingDescription: form.descriptionFa || '',
        slug: form.slug || form.id,
        price: form.price,
      });
      setForm((prev) => ({
        ...prev,
        seoTitle: generated.seoTitle,
        seoDescription: generated.seoDescription,
        seoContentFa: generated.seoContentFa,
        ogTitle: generated.ogTitle,
        ogDescription: generated.ogDescription,
        twitterTitle: generated.twitterTitle,
        twitterDescription: generated.twitterDescription,
        imageAlt: generated.imageAlt || prev.imageAlt,
      }));
      pushToast({
        tone: 'success',
        title: 'بسته کامل سئو محصول با هوش مصنوعی تولید شد',
        description: 'عنوان متا، توضیحات سئو، متن تخصصی صفحه، Open Graph و Alt تصویر تکمیل شدند.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: err instanceof ApiError ? err.message : 'تولید محتوای سئویی ناموفق بود.',
      });
    } finally {
      setGeneratingAiSeo(false);
    }
  };

  useEffect(() => {
    void adminApi
      .listCategories()
      .then((res) => setCategoriesList(res.categories))
      .catch(() => undefined);
    void adminApi
      .listBrands()
      .then((res) => setBrandsList(res.brands))
      .catch(() => undefined);
    void adminApi
      .listWarranties()
      .then((res) => setWarrantiesList(res.warranties))
      .catch(() => undefined);
  }, []);

  const loadExistingProduct = useCallback(async () => {
    if (!isEdit) return;
    const cleanId = (productId || '').trim();
    if (!cleanId) {
      setLoadError('شناسه محصول برای ویرایش مشخص نشده است.');
      setLoadingProduct(false);
      return;
    }

    const cached = getCachedValue<Product>(`product:${cleanId}`);
    if (cached) {
      setForm(toProductInput(cached.data));
      setLoadedProduct(cached.data);
      setIdTouched(true);
      setLoadingProduct(false);
      setLoadError(null);
      if (cached.isFresh && cached.data.variants !== undefined) return;
    } else {
      setLoadingProduct(true);
      setLoadError(null);
    }

    try {
      const res = await adminApi.getProduct(cleanId);
      setCachedValue(`product:${cleanId}`, res.product);
      setForm(toProductInput(res.product));
      setLoadedProduct(res.product);
      setIdTouched(true);
      setLoadError(null);
    } catch (err) {
      if (!cached) {
        setLoadError(err instanceof ApiError ? err.message : 'خطا در بارگذاری اطلاعات محصول.');
      }
    } finally {
      setLoadingProduct(false);
    }
  }, [isEdit, productId]);

  const cloneFromId = !isEdit ? (searchParams.get('cloneFrom') || '').trim() : '';

  useEffect(() => {
    if (isEdit) {
      void loadExistingProduct();
      return;
    }

    if (cloneFromId) {
      setLoadingProduct(true);
      setLoadError(null);
      void adminApi
        .getProduct(cloneFromId)
        .then((res) => {
          const base = toProductInput(res.product);
          setForm({
            ...base,
            id: '',
            slug: '',
            nameFa: `${base.nameFa} (کپی)`,
            nameEn: base.nameEn ? `${base.nameEn} Copy` : '',
            isPublished: false,
          });
          setIdTouched(false);
          setErrors({});
        })
        .catch((err) => {
          setLoadError(err instanceof ApiError ? err.message : 'خطا در کپی کردن اطلاعات محصول.');
        })
        .finally(() => {
          setLoadingProduct(false);
        });
      return;
    }

    setForm(EMPTY_INPUT);
    setLoadedProduct(null);
    setDraftVariants([]);
    setVariantsCount(0);
    setIdTouched(false);
    setErrors({});
    setLoadingProduct(false);
    setLoadError(null);
  }, [isEdit, cloneFromId, loadExistingProduct]);

  useEffect(() => {
    setImageFailed(false);
  }, [form.image]);

  useEffect(() => {
    if (isEdit && Array.isArray(loadedProduct?.variants)) {
      setVariantsCount(loadedProduct.variants.length);
    }
  }, [isEdit, loadedProduct?.variants]);

  const safeColors = Array.isArray(form.colors) ? form.colors : [];
  const safeStorageOptions = Array.isArray(form.storageOptions) ? form.storageOptions : [];
  const safeCustomSpecs = Array.isArray(form.customSpecs) ? form.customSpecs : [];

  const handleNameEnChange = (value: string) => {
    setForm((prev) => {
      const next = { ...prev, nameEn: value };
      if (!isEdit && !idTouched) {
        const autoSlug = slugifyProductId(value);
        next.id = autoSlug;
        next.slug = autoSlug;
      }
      return next;
    });
  };

  const handlePriceChange = (priceVal: number, originalVal: number | null) => {
    const discountPercent = computeDiscountPercent(priceVal, originalVal);
    setForm((prev) => ({
      ...prev,
      price: priceVal,
      originalPrice: originalVal,
      discountPercent,
    }));
  };

  const addColor = () => {
    setForm((prev) => {
      const current = Array.isArray(prev.colors) ? prev.colors : [];
      return {
        ...prev,
        colors: [...current, { id: `color-${current.length + 1}`, name: '', hex: '#1e293b' }],
      };
    });
  };

  const updateColor = (idx: number, patch: Partial<ProductColor>) => {
    setForm((prev) => ({
      ...prev,
      colors: (Array.isArray(prev.colors) ? prev.colors : []).map((c, i) =>
        i === idx ? { ...c, ...patch } : c
      ),
    }));
  };

  const removeColor = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      colors: (Array.isArray(prev.colors) ? prev.colors : []).filter((_, i) => i !== idx),
    }));
  };

  const addStorageOption = () => {
    setForm((prev) => ({
      ...prev,
      storageOptions: [
        ...(Array.isArray(prev.storageOptions) ? prev.storageOptions : []),
        { label: '', subtitle: '', priceDelta: 0 },
      ],
    }));
  };

  const updateStorageOption = (idx: number, patch: Partial<StorageVariant>) => {
    setForm((prev) => ({
      ...prev,
      storageOptions: (Array.isArray(prev.storageOptions) ? prev.storageOptions : []).map((s, i) =>
        i === idx ? { ...s, ...patch } : s
      ),
    }));
  };

  const removeStorageOption = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      storageOptions: (Array.isArray(prev.storageOptions) ? prev.storageOptions : []).filter(
        (_, i) => i !== idx
      ),
    }));
  };

  const addCustomSpec = () => {
    setForm((prev) => ({
      ...prev,
      customSpecs: [
        ...(Array.isArray(prev.customSpecs) ? prev.customSpecs : []),
        { label: '', value: '' },
      ],
    }));
  };

  const updateCustomSpec = (idx: number, patch: Partial<CustomSpecItem>) => {
    setForm((prev) => ({
      ...prev,
      customSpecs: (Array.isArray(prev.customSpecs) ? prev.customSpecs : []).map((item, i) =>
        i === idx ? { ...item, ...patch } : item
      ),
    }));
  };

  const moveCustomSpec = (idx: number, direction: -1 | 1) => {
    setForm((prev) => {
      const current = [...(Array.isArray(prev.customSpecs) ? prev.customSpecs : [])];
      const targetIdx = idx + direction;
      if (targetIdx < 0 || targetIdx >= current.length) return prev;
      const [moved] = current.splice(idx, 1);
      current.splice(targetIdx, 0, moved);
      return { ...prev, customSpecs: current };
    });
  };

  const removeCustomSpec = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      customSpecs: (Array.isArray(prev.customSpecs) ? prev.customSpecs : []).filter(
        (_, i) => i !== idx
      ),
    }));
  };

  const safeGalleryImages = Array.isArray(form.images) ? form.images : [];

  const addGalleryImage = () => {
    const clean = galleryUrlInput.trim();
    if (!clean) return;
    setForm((prev) => {
      const current = Array.isArray(prev.images) ? prev.images : [];
      const nextImages = current.includes(clean) ? current : [...current, clean];
      return {
        ...prev,
        image: prev.image.trim() || clean,
        images: nextImages,
      };
    });
    setGalleryUrlInput('');
  };

  const removeGalleryImage = (urlToRemove: string) => {
    setForm((prev) => {
      const nextImages = (Array.isArray(prev.images) ? prev.images : []).filter(
        (u) => u !== urlToRemove
      );
      const nextCover = prev.image === urlToRemove ? (nextImages[0] || '') : prev.image;
      return {
        ...prev,
        image: nextCover,
        images: nextImages,
      };
    });
  };

  const setAsCoverImage = (url: string) => {
    setForm((prev) => {
      const current = Array.isArray(prev.images) ? prev.images : [];
      const rest = current.filter((u) => u !== url);
      return {
        ...prev,
        image: url,
        images: [url, ...rest],
      };
    });
  };

  const moveGalleryImage = (idx: number, direction: -1 | 1) => {
    setForm((prev) => {
      const current = [...(Array.isArray(prev.images) ? prev.images : [])];
      const targetIdx = idx + direction;
      if (targetIdx < 0 || targetIdx >= current.length) return prev;
      const [moved] = current.splice(idx, 1);
      current.splice(targetIdx, 0, moved);
      return {
        ...prev,
        images: current,
        image: current[0] || prev.image,
      };
    });
  };

  const handleUploadImageFile = async (file: File | null) => {
    if (!file) return;
    setUploadingImage(true);
    try {
      const { url } = await adminApi.uploadAdminImage(file);
      setForm((prev) => {
        const current = Array.isArray(prev.images) ? prev.images : [];
        const nextImages = current.includes(url) ? current : [...current, url];
        return {
          ...prev,
          image: prev.image.trim() || url,
          images: nextImages,
        };
      });
      pushToast({
        tone: 'success',
        title: 'تصویر با موفقیت آپلود شد',
        description: 'تصویر به گالری محصول اضافه گردید.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: isEndpointUnsupportedError(err)
          ? 'آپلود فایل در سرور فعال نیست'
          : 'خطا در آپلود تصویر',
        description: isEndpointUnsupportedError(err)
          ? 'مسیر /api/admin/uploads روی سرور پیاده‌سازی نشده است. فعلاً نشانی تصویر را به‌صورت دستی وارد کنید.'
          : err instanceof ApiError
            ? err.message
            : 'خطا در ارسال فایل تصویر.',
      });
    } finally {
      setUploadingImage(false);
    }
  };

  const applyMobileSpecTemplate = () => {
    setForm((prev) => {
      const existing = Array.isArray(prev.customSpecs) ? prev.customSpecs : [];
      const existingLabels = new Set(existing.map((s) => s.label.trim()).filter(Boolean));
      const additions = MOBILE_CUSTOM_SPEC_TEMPLATES.filter((t) => !existingLabels.has(t.label));
      if (additions.length === 0) return prev;
      return {
        ...prev,
        customSpecs: [...existing, ...additions.map((t) => ({ ...t }))],
      };
    });
    pushToast({
      tone: 'success',
      title: 'الگوی مشخصات موبایل اعمال شد',
      description: 'ردیف‌های خالی به جدول مشخصات اضافه شدند.',
    });
  };

  const submitProduct = async (redirectAfterCreateTo?: 'variants' | 'list') => {
    const currentColors = Array.isArray(form.colors) ? form.colors : [];
    const currentStorage = Array.isArray(form.storageOptions) ? form.storageOptions : [];
    const currentCustomSpecs = Array.isArray(form.customSpecs) ? form.customSpecs : [];
    const coverImage = (form.image || '').trim();
    const gallerySet = new Set<string>();
    if (coverImage) gallerySet.add(coverImage);
    for (const img of Array.isArray(form.images) ? form.images : []) {
      const clean = (img || '').trim();
      if (clean) gallerySet.add(clean);
    }

    const matchedBrand = brandsList.find(
      (b) => b.name === form.brand || b.slug === form.brand || b.id === form.brandId
    );
    const matchedCategory = categoriesList.find(
      (c) => c.slug === form.category || c.id === form.categoryId
    );

    const cleaned: ProductInput = {
      ...form,
      id: (form.id || '').trim().toLowerCase(),
      slug: (form.slug || '').trim().toLowerCase(),
      nameFa: (form.nameFa || '').trim(),
      nameEn: (form.nameEn || '').trim(),
      modelName: form.modelName?.trim() || null,
      descriptionFa: form.descriptionFa?.trim() || null,
      brandId: form.brandId || matchedBrand?.id || null,
      categoryId: form.categoryId || matchedCategory?.id || null,
      warranty: (form.warranty || '').trim(),
      warrantyId: form.warrantyId || null,
      badgeText: form.badgeText?.trim() || null,
      recommendPercent:
        form.recommendPercent !== undefined
          ? Math.min(100, Math.max(0, Math.round(Number(form.recommendPercent) || 0)))
          : 95,
      image: coverImage,
      images: Array.from(gallerySet),
      colorLabel: (form.colorLabel || '').trim() || currentColors[0]?.name || 'مشکی',
      colors: currentColors
        .filter((c) => c?.name?.trim())
        .map((c, idx) => ({
          id: (c.id || '').trim() || `color-${idx + 1}`,
          name: c.name.trim(),
          hex: c.hex || '#1e293b',
        })),
      storageOptions: currentStorage
        .filter((s) => s?.label?.trim())
        .map((s) => ({
          label: s.label.trim(),
          subtitle: (s.subtitle || '').trim(),
          priceDelta: Number(s.priceDelta) || 0,
        })),
      customSpecs: currentCustomSpecs
        .filter((item) => item?.label?.trim() || item?.value?.trim())
        .map((item) => ({
          label: (item.label || '').trim(),
          value: (item.value || '').trim(),
        })),
      isPublished: Boolean(form.isPublished),
      isFeatured: Boolean(form.isFeatured),
      inStock: form.stockCount === 0 ? false : Boolean(form.inStock),
      deviceCondition: form.deviceCondition ?? 'new',
      seoTitle: form.seoTitle?.trim() || null,
      seoDescription: form.seoDescription?.trim() || null,
      canonicalUrl: form.canonicalUrl?.trim() || null,
      imageAlt: form.imageAlt?.trim() || null,
      imageAlts: form.imageAlts || {},
      ogTitle: form.ogTitle?.trim() || null,
      ogDescription: form.ogDescription?.trim() || null,
      ogImage: form.ogImage?.trim() || null,
      twitterTitle: form.twitterTitle?.trim() || null,
      twitterDescription: form.twitterDescription?.trim() || null,
      seoContentFa: form.seoContentFa?.trim() || null,
      noIndex: Boolean(form.noIndex),
    };

    const validation = validateProductInput(cleaned);
    if (Object.keys(validation).length > 0) {
      setErrors(validation);
      setActiveTab('general');
      pushToast({
        tone: 'error',
        title: 'لطفاً خطاهای فرم را بررسی کنید',
        description: Object.values(validation)[0],
      });
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      if (isEdit) {
        const previousProduct = loadedProduct;
        const res = await adminApi.updateProduct(cleaned.id, cleaned);
        setCachedValue(`product:${res.product.id}`, res.product);
        setLoadedProduct(res.product);

        if (previousProduct && res.product.price < previousProduct.price) {
          const dropInfo = buildPriceDropEventMessage({
            productName: res.product.nameFa,
            oldPrice: previousProduct.price,
            newPrice: res.product.price,
          });
          void dispatchEventNotification(
            {
              eventType: 'price_drop',
              channels: ['in_site', 'email', 'push'],
              title: dropInfo.title,
              message: dropInfo.message,
              link: `/products/edit?id=${encodeURIComponent(res.product.id)}`,
              metadata: {
                productId: res.product.id,
                oldPrice: previousProduct.price,
                newPrice: res.product.price,
              },
            },
            { silentToast: true }
          );
        }

        if (
          previousProduct &&
          (!previousProduct.inStock || previousProduct.stockCount <= 0) &&
          res.product.inStock &&
          res.product.stockCount > 0
        ) {
          void dispatchEventNotification(
            {
              eventType: 'back_in_stock',
              channels: ['in_site', 'sms', 'email', 'push'],
              title: `موجود شدن ${res.product.nameFa}`,
              message: `کالای «${res.product.nameFa}» مجدداً موجود شد (${toPersianDigits(res.product.stockCount)} عدد).`,
              link: `/back-in-stock?productId=${encodeURIComponent(res.product.id)}`,
              metadata: { productId: res.product.id, stockCount: res.product.stockCount },
            },
            { silentToast: true }
          );
        }

        pushToast({
          tone: 'success',
          title: 'تغییرات کامل محصول ذخیره شد',
          description: res.product.nameFa,
        });
        navigate('/products');
      } else {
        const res = await adminApi.createProduct(cleaned);
        setCachedValue(`product:${res.product.id}`, res.product);

        let createdVariantsCount = 0;
        const variantErrors: string[] = [];

        if (draftVariants.length > 0) {
          let fallbackWarehouseId = '';
          const needsWarehouse = draftVariants.some(
            (d) => d.initialStock > 0 && !d.warehouseId
          );
          if (needsWarehouse) {
            try {
              const whRes = await adminApi.listWarehouses();
              const activeWh =
                whRes.warehouses.find((w) => w.isActive !== false) ||
                whRes.warehouses[0];
              fallbackWarehouseId = activeWh?.id || '';
            } catch {
              fallbackWarehouseId = '';
            }
          }

          for (const draft of draftVariants) {
            const { draftId: _draftId, initialStock, warehouseId, ...variantPayload } = draft;
            try {
              const createdVar = await adminApi.createProductVariant(
                res.product.id,
                variantPayload
              );
              createdVariantsCount += 1;
              const targetWh = warehouseId || fallbackWarehouseId;
              if (initialStock > 0 && targetWh) {
                try {
                  await adminApi.createStockMovement({
                    warehouseId: targetWh,
                    variantId: createdVar.variant.id,
                    movementType: 'opening_balance',
                    quantityChange: Math.floor(initialStock),
                    noteFa: `موجودی اولیه هنگام ایجاد محصول و تنوع ${variantPayload.sku}`,
                    idempotencyKey: generateIdempotencyKey(),
                  });
                } catch (stockErr) {
                  variantErrors.push(
                    `${variantPayload.sku}: تنوع ایجاد شد (موجودی ۰) اما ثبت موجودی خطا داد (${
                      stockErr instanceof ApiError ? stockErr.message : 'خطای سرور'
                    })`
                  );
                }
              }
            } catch (err) {
              variantErrors.push(
                `${variantPayload.sku}: ${err instanceof ApiError ? err.message : 'خطا'}`
              );
            }
          }
          setDraftVariants([]);
        }

        if (variantErrors.length > 0) {
          pushToast({
            tone: 'warning',
            title: 'محصول ثبت شد اما برخی تنوع‌ها خطا داشتند',
            description: variantErrors.slice(0, 2).join(' | '),
          });
          navigate(`/products/edit?id=${encodeURIComponent(res.product.id)}&tab=variants`);
        } else {
          pushToast({
            tone: 'success',
            title:
              createdVariantsCount > 0
                ? `محصول و ${toPersianDigits(createdVariantsCount)} تنوع با موفقیت ثبت شد`
                : 'محصول جدید با موفقیت ثبت شد',
            description: res.product.nameFa,
          });
          if (redirectAfterCreateTo === 'variants') {
            navigate(`/products/edit?id=${encodeURIComponent(res.product.id)}&tab=variants`);
          } else {
            navigate('/products');
          }
        }
      }
    } catch (err) {
      pushToast({
        tone: 'error',
        title: isEdit ? 'خطا در ذخیره ویرایش محصول' : 'خطا در ایجاد محصول جدید',
        description: err instanceof ApiError ? err.message : 'لطفاً دوباره تلاش کنید.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await submitProduct('list');
  };

  if (loadingProduct) {
    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-xl font-semibold text-[#111315]">بارگذاری اطلاعات محصول</h1>
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate('/products')}
            icon={<ArrowRight className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />}
          >
            بازگشت به محصولات
          </Button>
        </div>
        <Card padding="lg">
          <LoadingSkeleton rows={6} />
        </Card>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-xl font-semibold text-[#111315]">ویرایش کامل محصول</h1>
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate('/products')}
            icon={<ArrowRight className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />}
          >
            بازگشت به محصولات
          </Button>
        </div>
        <ErrorState message={loadError} onRetry={() => void loadExistingProduct()} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-black/[0.08]">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-[#52565e]">
            <button
              type="button"
              onClick={() => navigate('/products')}
              className="hover:text-[#0f49bd] transition-colors duration-150"
            >
              مدیریت محصولات
            </button>
            <span aria-hidden="true">/</span>
            <span className="text-[#111315] font-medium">
              {isEdit ? 'ویرایش کامل محصول' : 'افزودن محصول جدید'}
            </span>
          </div>
          <h1 className="mt-1.5 text-xl font-semibold text-[#111315] truncate">
            {isEdit ? form.nameFa || `ویرایش ${productId}` : 'ثبت محصول جدید در کاتالوگ'}
          </h1>
          <p className="mt-1 text-xs text-[#52565e]">
            {isEdit
              ? 'ویرایش مشخصات فنی، تنوع رنگ، ظرفیت‌ها، قیمت‌گذاری و تنظیمات نمایش در فروشگاه'
              : 'تکمیل جزئیات محصول برای انتشار در فروشگاه آنلاین'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate('/products')}
            disabled={submitting}
            icon={<ArrowRight className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />}
          >
            انصراف و بازگشت
          </Button>
          {isEdit && form.id && (
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => navigate(`/products/new?cloneFrom=${encodeURIComponent(form.id)}`)}
              icon={<Copy className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />}
            >
              کپی محصول
            </Button>
          )}
          {!isEdit && (
            <Button
              type="button"
              variant="secondary"
              loading={submitting}
              onClick={() => void submitProduct('variants')}
              icon={<Layers className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />}
            >
              ثبت و تعریف تنوع‌ها
            </Button>
          )}
          <Button
            type="button"
            variant="primary"
            loading={submitting}
            onClick={() => void submitProduct()}
            icon={<Save className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />}
          >
            {isEdit ? 'ذخیره تغییرات کامل' : 'ثبت و انتشار محصول'}
          </Button>
        </div>
      </div>

      {/* V3 Editor Section Tabs */}
      <div
        className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#f1f2f4] border border-black/[0.06] w-fit"
        role="tablist"
        aria-label="بخش‌های ویرایشگر محصول"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'general'}
          onClick={() => setActiveTab('general')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 ${
            activeTab === 'general'
              ? 'bg-white text-[#111315] shadow-[0_1px_2px_rgba(17,19,21,0.06)] font-semibold'
              : 'text-[#52565e] hover:text-[#111315]'
          }`}
        >
          <Package className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
          <span>اطلاعات پایه و مشخصات</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'variants'}
          onClick={() => setActiveTab('variants')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 ${
            activeTab === 'variants'
              ? 'bg-white text-[#111315] shadow-[0_1px_2px_rgba(17,19,21,0.06)] font-semibold'
              : 'text-[#52565e] hover:text-[#111315]'
          }`}
        >
          <Layers className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
          <span>
            تنوع‌ها و قیمت‌گذاری
            {(isEdit ? variantsCount : draftVariants.length) > 0
              ? ` (${toPersianDigits(isEdit ? variantsCount : draftVariants.length)})`
              : ''}
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'attributes'}
          onClick={() => setActiveTab('attributes')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 ${
            activeTab === 'attributes'
              ? 'bg-white text-[#111315] shadow-[0_1px_2px_rgba(17,19,21,0.06)] font-semibold'
              : 'text-[#52565e] hover:text-[#111315]'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
          <span>ویژگی‌های فنی استاندارد</span>
        </button>
      </div>

      {activeTab === 'variants' ? (
        <ProductVariantsSection
          mode={isEdit && form.id ? 'edit' : 'create'}
          productId={form.id || form.slug || ''}
          initialVariants={isEdit ? loadedProduct?.variants : undefined}
          productDefaults={{
            nameEn: form.nameEn,
            brand: form.brand,
            price: form.price,
            originalPrice: form.originalPrice,
            warrantyId: form.warrantyId,
            colors: safeColors,
            storageOptions: safeStorageOptions,
          }}
          draftVariants={draftVariants}
          onDraftVariantsChange={setDraftVariants}
          onVariantsCountChange={setVariantsCount}
        />
      ) : activeTab === 'attributes' ? (
        isEdit && form.id ? (
          <ProductAttributesSection
            productId={form.id}
            categorySlug={form.category}
            initialValues={loadedProduct?.attributeValues}
          />
        ) : (
          <Card padding="lg">
            <div className="py-8 text-center space-y-3 max-w-md mx-auto">
              <div className="h-10 w-10 rounded-lg bg-[#f1f2f4] border border-black/[0.08] text-[#52565e] flex items-center justify-center mx-auto">
                <SlidersHorizontal className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
              </div>
              <h2 className="text-sm font-semibold text-[#111315]">
                ابتدا محصول را ثبت کنید
              </h2>
              <p className="text-xs text-[#52565e] leading-5">
                پس از ثبت اولیه محصول، می‌توانید مقادیر ویژگی‌های فنی استاندارد را برای آن تنظیم و ذخیره کنید.
              </p>
            </div>
          </Card>
        )
      ) : (
      /* Main 2-column Workspace */
      <form onSubmit={handleSubmit} className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Primary Editor Column */}
        <div className="xl:col-span-8 space-y-6">
          {/* Section 1: Core Identity */}
          <Card padding="lg">
            <div className="mb-4 pb-3 border-b border-black/[0.06]">
              <h2 className="text-sm font-semibold text-[#111315]">۱. هویت کالا و دسته‌بندی</h2>
              <p className="mt-1 text-xs text-[#52565e]">
                نام‌های نمایشی، شناسه یکتا، برند و دسته‌بندی محصول در کاتالوگ
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="pe-name-fa" className="block text-xs font-medium text-[#111315] mb-1.5">
                  نام فارسی محصول *
                </label>
                <input
                  id="pe-name-fa"
                  type="text"
                  value={form.nameFa}
                  onChange={(e) => setForm((p) => ({ ...p, nameFa: e.target.value }))}
                  placeholder="گوشی موبایل اپل مدل iPhone 16 Pro Max ظرفیت ۲۵۶ گیگابایت"
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd]"
                />
                {errors.nameFa && <p className="mt-1 text-xs text-[#b42318]">{errors.nameFa}</p>}
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="pe-name-en" className="block text-xs font-medium text-[#111315] mb-1.5">
                  نام انگلیسی محصول *
                </label>
                <input
                  id="pe-name-en"
                  type="text"
                  dir="ltr"
                  value={form.nameEn}
                  onChange={(e) => handleNameEnChange(e.target.value)}
                  placeholder="Apple iPhone 16 Pro Max 256GB"
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white font-mono text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd]"
                />
                {errors.nameEn && <p className="mt-1 text-xs text-[#b42318]">{errors.nameEn}</p>}
              </div>

              <div>
                <label htmlFor="pe-model-name" className="block text-xs font-medium text-[#111315] mb-1.5">
                  نام مدل / کد تجاری کوتاه
                </label>
                <input
                  id="pe-model-name"
                  type="text"
                  dir="ltr"
                  value={form.modelName || ''}
                  onChange={(e) => setForm((p) => ({ ...p, modelName: e.target.value }))}
                  placeholder="Galaxy S26 Ultra / iPhone 16 Pro Max"
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white font-mono text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd]"
                />
              </div>

              <div>
                <label htmlFor="pe-id" className="block text-xs font-medium text-[#111315] mb-1.5">
                  شناسه یکتا *
                </label>
                <input
                  id="pe-id"
                  type="text"
                  dir="ltr"
                  disabled={isEdit}
                  value={form.id}
                  onChange={(e) => {
                    setIdTouched(true);
                    const val = slugifyProductId(e.target.value);
                    setForm((p) => ({ ...p, id: val, slug: p.slug || val }));
                  }}
                  placeholder="iphone-16-pro-max"
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white font-mono text-xs text-[#111315] placeholder:text-[#7c818c] disabled:bg-[#f6f6f7] disabled:text-[#52565e] focus:outline-none focus:border-[#0f49bd]"
                />
                {errors.id && <p className="mt-1 text-xs text-[#b42318]">{errors.id}</p>}
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="pe-slug" className="block text-xs font-medium text-[#111315] mb-1.5">
                  نامک آدرس *
                </label>
                <input
                  id="pe-slug"
                  type="text"
                  dir="ltr"
                  value={form.slug}
                  onChange={(e) => {
                    setIdTouched(true);
                    setForm((p) => ({ ...p, slug: slugifyProductId(e.target.value) }));
                  }}
                  placeholder="iphone-16-pro-max"
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white font-mono text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd]"
                />
                {errors.slug && <p className="mt-1 text-xs text-[#b42318]">{errors.slug}</p>}
              </div>

              <div>
                <label htmlFor="pe-brand" className="block text-xs font-medium text-[#111315] mb-1.5">
                  برند *
                </label>
                <select
                  id="pe-brand"
                  value={form.brand}
                  onChange={(e) => {
                    const selectedName = e.target.value as BrandId;
                    const found = brandsList.find((b) => b.name === selectedName);
                    setForm((p) => ({
                      ...p,
                      brand: selectedName,
                      brandId: found?.id ?? null,
                    }));
                  }}
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                >
                  {(brandsList.length > 0
                    ? brandsList.map((b) => ({
                        value: b.name,
                        label: b.labelFa ? `${b.name} (${b.labelFa})` : b.name,
                      }))
                    : BRAND_OPTIONS.map((b) => ({ value: b, label: b }))
                  ).map((b) => (
                    <option key={b.value} value={b.value}>
                      {b.label}
                    </option>
                  ))}
                  {form.brand &&
                    !brandsList.some((b) => b.name === form.brand) &&
                    !BRAND_OPTIONS.includes(form.brand) && (
                      <option value={form.brand}>{form.brand}</option>
                    )}
                </select>
              </div>

              <div>
                <label htmlFor="pe-category" className="block text-xs font-medium text-[#111315] mb-1.5">
                  دسته‌بندی *
                </label>
                <select
                  id="pe-category"
                  value={form.category}
                  onChange={(e) => {
                    const selectedSlug = e.target.value as ProductCategoryId;
                    const found = categoriesList.find((c) => c.slug === selectedSlug);
                    setForm((p) => ({
                      ...p,
                      category: selectedSlug,
                      categoryId: found?.id ?? null,
                    }));
                  }}
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                >
                  {(categoriesList.length > 0
                    ? categoriesList.map((c) => ({ value: c.slug, label: c.label }))
                    : Object.entries(CATEGORY_LABELS).map(([key, label]) => ({
                        value: key,
                        label,
                      }))
                  ).map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                  {form.category &&
                    !categoriesList.some((c) => c.slug === form.category) &&
                    !(form.category in CATEGORY_LABELS) && (
                      <option value={form.category}>{form.category}</option>
                    )}
                </select>
              </div>

              <div>
                <label htmlFor="pe-warranty-id" className="block text-xs font-medium text-[#111315] mb-1.5">
                  انتخاب گارانتی ثبت‌شده (V3)
                </label>
                <select
                  id="pe-warranty-id"
                  value={form.warrantyId || ''}
                  onChange={(e) => {
                    const selectedId = e.target.value || null;
                    const found = warrantiesList.find((w) => w.id === selectedId);
                    setForm((p) => ({
                      ...p,
                      warrantyId: selectedId,
                      warranty: found ? found.providerName : p.warranty,
                    }));
                  }}
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                >
                  <option value="">عنوان گارانتی دستی</option>
                  {warrantiesList.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.providerName} ({toPersianDigits(w.durationMonths)} ماه)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="pe-warranty" className="block text-xs font-medium text-[#111315] mb-1.5">
                  عنوان نمایشی گارانتی *
                </label>
                <input
                  id="pe-warranty"
                  type="text"
                  value={form.warranty}
                  onChange={(e) => setForm((p) => ({ ...p, warranty: e.target.value }))}
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                />
                {errors.warranty && <p className="mt-1 text-xs text-[#b42318]">{errors.warranty}</p>}
              </div>

              <div>
                <label htmlFor="pe-condition" className="block text-xs font-medium text-[#111315] mb-1.5">
                  وضعیت فیزیکی دستگاه
                </label>
                <select
                  id="pe-condition"
                  value={form.deviceCondition ?? 'new'}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, deviceCondition: e.target.value as DeviceCondition }))
                  }
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                >
                  {(Object.keys(DEVICE_CONDITION_LABELS) as DeviceCondition[]).map((cond) => (
                    <option key={cond} value={cond}>
                      {DEVICE_CONDITION_LABELS[cond]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="pe-desc-fa" className="block text-xs font-medium text-[#111315] mb-1.5">
                  توضیحات معرفی محصول (فارسی)
                </label>
                <textarea
                  id="pe-desc-fa"
                  rows={3}
                  value={form.descriptionFa || ''}
                  onChange={(e) => setForm((p) => ({ ...p, descriptionFa: e.target.value }))}
                  placeholder="نقد و بررسی کوتاه، نکات مهم اقلام داخل جعبه و توضیحات تکمیلی برای صفحه محصول..."
                  className="w-full p-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] leading-5 placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd]"
                />
              </div>
            </div>
          </Card>

          {/* Section 2: Pricing & Inventory */}
          <Card padding="lg">
            <div className="mb-4 pb-3 border-b border-black/[0.06]">
              <h2 className="text-sm font-semibold text-[#111315]">۲. قیمت‌گذاری، تخفیف و موجودی انبار</h2>
              <p className="mt-1 text-xs text-[#52565e]">
                محاسبه خودکار درصد تخفیف و کنترل وضعیت موجودی و ارسال فوری
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="pe-price" className="block text-xs font-medium text-[#111315] mb-1.5">
                  قیمت فروش فعلی (تومان) *
                </label>
                <PriceInput
                  id="pe-price"
                  value={form.price}
                  onChange={(nextPrice) => handlePriceChange(nextPrice ?? 0, form.originalPrice)}
                  placeholder="مثلاً ۶۵٬۰۰۰٬۰۰۰"
                />
                {errors.price && <p className="mt-1 text-xs text-[#b42318]">{errors.price}</p>}
              </div>

              <div>
                <label htmlFor="pe-orig-price" className="block text-xs font-medium text-[#111315] mb-1.5">
                  قیمت قبل از تخفیف (تومان)
                </label>
                <PriceInput
                  id="pe-orig-price"
                  nullable
                  value={form.originalPrice}
                  onChange={(nextOrig) => handlePriceChange(form.price, nextOrig)}
                  placeholder="اختیاری"
                  hint={
                    form.discountPercent > 0
                      ? `تخفیف خودکار: ${toPersianDigits(form.discountPercent)}٪`
                      : 'بدون خط‌خوردگی قیمت'
                  }
                />
                {errors.originalPrice && (
                  <p className="mt-1 text-xs text-[#b42318]">{errors.originalPrice}</p>
                )}
              </div>

              <div>
                <label htmlFor="pe-stock" className="block text-xs font-medium text-[#111315] mb-1.5">
                  تعداد موجودی انبار *
                </label>
                <input
                  id="pe-stock"
                  type="number"
                  min={0}
                  dir="ltr"
                  value={form.stockCount}
                  onChange={(e) => {
                    const count = Math.max(0, Math.floor(Number(toEnglishDigits(e.target.value)) || 0));
                    setForm((p) => ({
                      ...p,
                      stockCount: count,
                      inStock: count > 0 ? p.inStock : false,
                    }));
                  }}
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs font-semibold text-[#111315] tabular-nums-fa focus:outline-none focus:border-[#0f49bd]"
                />
                {errors.stockCount && (
                  <p className="mt-1 text-xs text-[#b42318]">{errors.stockCount}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="pe-badge" className="block text-xs font-medium text-[#111315] mb-1.5">
                  برچسب تبلیغاتی روی کارت
                </label>
                <input
                  id="pe-badge"
                  type="text"
                  value={form.badgeText ?? ''}
                  onChange={(e) => setForm((p) => ({ ...p, badgeText: e.target.value || null }))}
                  placeholder="مثال: ۴٪ تخفیف · پرفروش · رجیسترشده"
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd]"
                />
              </div>

              <div>
                <label htmlFor="pe-color-label" className="block text-xs font-medium text-[#111315] mb-1.5">
                  عنوان رنگ پیش‌فرض
                </label>
                <input
                  id="pe-color-label"
                  type="text"
                  value={form.colorLabel}
                  onChange={(e) => setForm((p) => ({ ...p, colorLabel: e.target.value }))}
                  placeholder="مشکی تیتانیوم"
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd]"
                />
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-black/[0.06] flex flex-wrap gap-6">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#111315] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.stockCount > 0 ? form.inStock : false}
                  disabled={form.stockCount === 0}
                  onChange={(e) => setForm((p) => ({ ...p, inStock: e.target.checked }))}
                  className="h-4 w-4 rounded border-black/[0.14] accent-[#0f49bd]"
                />
                <span>موجود برای فروش در فروشگاه</span>
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#111315] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.expressDelivery}
                  onChange={(e) => setForm((p) => ({ ...p, expressDelivery: e.target.checked }))}
                  className="h-4 w-4 rounded border-black/[0.14] accent-[#0f49bd]"
                />
                <span>امکان ارسال اکسپرس (پیک سریع)</span>
              </label>
            </div>
          </Card>

          {/* Section 3: Variants (Colors & Storage Options) */}
          <Card padding="lg">
            <div className="mb-4 pb-3 border-b border-black/[0.06] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#111315]">۳. تنوع رنگ‌بندی و ظرفیت‌ها</h2>
                <p className="mt-1 text-xs text-[#52565e]">
                  گزینه‌های انتخابی خریدار در صفحه محصول (این رنگ‌ها و ظرفیت‌ها در تب «تنوع‌ها و قیمت‌گذاری» هم آماده انتخاب می‌شوند)
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setActiveTab('variants')}
                icon={<Layers className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
              >
                مدیریت قیمت و موجودی هر تنوع
              </Button>
            </div>

            <div className="space-y-6">
              {/* Colors */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-[#111315]">
                    رنگ‌های قابل سفارش ({toPersianDigits(safeColors.length)})
                  </h3>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={addColor}
                    icon={<Plus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
                  >
                    افزودن رنگ
                  </Button>
                </div>

                <div className="space-y-2.5">
                  {safeColors.map((c, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-12 items-center gap-2.5 p-2.5 rounded-xl bg-[#f6f6f7] border border-black/[0.06]"
                    >
                      <div className="col-span-2 sm:col-span-1 flex items-center justify-center">
                        <input
                          type="color"
                          aria-label={`انتخابگر رنگ ${idx + 1}`}
                          value={c.hex || '#1e293b'}
                          onChange={(e) => updateColor(idx, { hex: e.target.value })}
                          className="h-9 w-9 rounded-lg border border-black/[0.14] p-0.5 cursor-pointer bg-white"
                        />
                      </div>
                      <div className="col-span-10 sm:col-span-4">
                        <input
                          type="text"
                          placeholder="نام فارسی رنگ (مثال: تیتانیوم صحرایی)"
                          value={c.name}
                          onChange={(e) => updateColor(idx, { name: e.target.value })}
                          className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd]"
                        />
                      </div>
                      <div className="col-span-6 sm:col-span-3">
                        <input
                          type="text"
                          dir="ltr"
                          placeholder="شناسه رنگ (desert)"
                          value={c.id}
                          onChange={(e) => updateColor(idx, { id: slugifyProductId(e.target.value) })}
                          className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white font-mono text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd]"
                        />
                      </div>
                      <div className="col-span-4 sm:col-span-3">
                        <input
                          type="text"
                          dir="ltr"
                          placeholder="#1e293b"
                          value={c.hex}
                          onChange={(e) => updateColor(idx, { hex: e.target.value })}
                          className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white font-mono text-xs text-[#111315] tabular-nums-fa placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd]"
                        />
                      </div>
                      <div className="col-span-2 sm:col-span-1 flex justify-end">
                        {safeColors.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeColor(idx)}
                            aria-label="حذف رنگ"
                            className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-[#b42318] hover:bg-[#fef3f2] transition-colors duration-150"
                          >
                            <Trash2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Storage Options */}
              <div className="pt-4 border-t border-black/[0.06] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-[#111315]">
                    نسخه‌ها و ظرفیت‌های حافظه ({toPersianDigits(safeStorageOptions.length)})
                  </h3>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={addStorageOption}
                    icon={<Plus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
                  >
                    افزودن نسخه
                  </Button>
                </div>

                <div className="space-y-2.5">
                  {safeStorageOptions.map((opt, idx) => {
                    const variantFinalPrice = Math.max(0, (form.price || 0) + (Number(opt.priceDelta) || 0));
                    return (
                      <div
                        key={idx}
                        className="grid grid-cols-12 items-center gap-2.5 p-2.5 rounded-xl bg-[#f6f6f7] border border-black/[0.06]"
                      >
                        <div className="col-span-12 sm:col-span-3">
                          <input
                            type="text"
                            placeholder="برچسب (۲۵۶ گیگابایت)"
                            value={opt.label}
                            onChange={(e) => updateStorageOption(idx, { label: e.target.value })}
                            className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd]"
                          />
                        </div>
                        <div className="col-span-12 sm:col-span-3">
                          <input
                            type="text"
                            placeholder="توضیح نسخه (پک ZAA)"
                            value={opt.subtitle}
                            onChange={(e) => updateStorageOption(idx, { subtitle: e.target.value })}
                            className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd]"
                          />
                        </div>
                        <div className="col-span-12 sm:col-span-3">
                          <PriceInput
                            size="sm"
                            allowNegative
                            ariaLabel="اختلاف قیمت (تومان)"
                            placeholder="اختلاف قیمت (تومان)"
                            value={opt.priceDelta}
                            onChange={(val) =>
                              updateStorageOption(idx, { priceDelta: val ?? 0 })
                            }
                          />
                        </div>
                        <div className="col-span-10 sm:col-span-2 text-left text-[11px] font-medium text-[#0f49bd] tabular-nums-fa whitespace-nowrap">
                          {form.price > 0 ? (
                            <div>
                              <p>{formatToman(variantFinalPrice, false)}</p>
                              <p className="text-[10px] text-[#52565e] font-normal">
                                {formatTomanWords(variantFinalPrice)}
                              </p>
                            </div>
                          ) : (
                            '—'
                          )}
                        </div>
                        <div className="col-span-2 sm:col-span-1 flex justify-end">
                          {safeStorageOptions.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeStorageOption(idx)}
                              aria-label="حذف نسخه"
                              className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-[#b42318] hover:bg-[#fef3f2] transition-colors duration-150"
                            >
                              <Trash2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </Card>

          {/* Section 4: Complete Technical Specifications */}
          <Card padding="lg">
            <div className="mb-4 pb-3 border-b border-black/[0.06]">
              <h2 className="text-sm font-semibold text-[#111315]">۴. مشخصات فنی کامل</h2>
              <p className="mt-1 text-xs text-[#52565e]">
                فیلدهای استاندارد نمایشی و مشخصات دلخواه تکمیلی جهت جدول مقایسه و صفحه جزئیات محصول
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="sp-display" className="block text-xs font-medium text-[#111315] mb-1.5">
                  نمایشگر (خلاصه)
                </label>
                <input
                  id="sp-display"
                  type="text"
                  value={form.specs.display}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, specs: { ...p.specs, display: e.target.value } }))
                  }
                  placeholder="۶.۹ اینچ LTPO Super Retina XDR"
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd]"
                />
              </div>
              <div>
                <label htmlFor="sp-display-det" className="block text-xs font-medium text-[#111315] mb-1.5">
                  جزئیات نمایشگر
                </label>
                <input
                  id="sp-display-det"
                  type="text"
                  value={form.specs.displayDetails}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, specs: { ...p.specs, displayDetails: e.target.value } }))
                  }
                  placeholder="نرخ نوسازی ۱۲۰ هرتز · روشنایی ۲۰۰۰ نیت"
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd]"
                />
              </div>

              <div>
                <label htmlFor="sp-chipset" className="block text-xs font-medium text-[#111315] mb-1.5">
                  تراشه / پردازنده
                </label>
                <input
                  id="sp-chipset"
                  type="text"
                  value={form.specs.chipset}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, specs: { ...p.specs, chipset: e.target.value } }))
                  }
                  placeholder="Apple A18 Pro (۳ نانومتری)"
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd]"
                />
              </div>
              <div>
                <label htmlFor="sp-chipset-det" className="block text-xs font-medium text-[#111315] mb-1.5">
                  جزئیات پردازنده
                </label>
                <input
                  id="sp-chipset-det"
                  type="text"
                  value={form.specs.chipsetDetails}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, specs: { ...p.specs, chipsetDetails: e.target.value } }))
                  }
                  placeholder="۶ هسته CPU + ۶ هسته GPU + موتور عصبی ۱۶ هسته‌ای"
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd]"
                />
              </div>

              <div>
                <label htmlFor="sp-camera" className="block text-xs font-medium text-[#111315] mb-1.5">
                  دوربین اصلی
                </label>
                <input
                  id="sp-camera"
                  type="text"
                  value={form.specs.camera}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, specs: { ...p.specs, camera: e.target.value } }))
                  }
                  placeholder="۴۸ + ۴۸ + ۱۲ مگاپیکسل"
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd]"
                />
              </div>
              <div>
                <label htmlFor="sp-camera-det" className="block text-xs font-medium text-[#111315] mb-1.5">
                  جزئیات دوربین
                </label>
                <input
                  id="sp-camera-det"
                  type="text"
                  value={form.specs.cameraDetails}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, specs: { ...p.specs, cameraDetails: e.target.value } }))
                  }
                  placeholder="زوم اپتیکال ۵x · فیلم‌برداری 4K Dolby Vision 120fps"
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd]"
                />
              </div>

              <div>
                <label htmlFor="sp-battery" className="block text-xs font-medium text-[#111315] mb-1.5">
                  ظرفیت باتری
                </label>
                <input
                  id="sp-battery"
                  type="text"
                  value={form.specs.battery}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, specs: { ...p.specs, battery: e.target.value } }))
                  }
                  placeholder="۴۶۸۵ میلی‌آمپرساعت"
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd]"
                />
              </div>
              <div>
                <label htmlFor="sp-battery-det" className="block text-xs font-medium text-[#111315] mb-1.5">
                  جزئیات باتری و شارژ
                </label>
                <input
                  id="sp-battery-det"
                  type="text"
                  value={form.specs.batteryDetails}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, specs: { ...p.specs, batteryDetails: e.target.value } }))
                  }
                  placeholder="شارژ سریع ۴۵ وات · شارژ بی‌سیم MagSafe 25W"
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd]"
                />
              </div>

              <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                <div>
                  <label htmlFor="sp-storage" className="block text-xs font-medium text-[#111315] mb-1.5">
                    حافظه پیش‌فرض
                  </label>
                  <input
                    id="sp-storage"
                    type="text"
                    value={form.specs.storageDefault}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, specs: { ...p.specs, storageDefault: e.target.value } }))
                    }
                    placeholder="۲۵۶ گیگابایت"
                    className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd]"
                  />
                </div>
                <div>
                  <label htmlFor="sp-ram" className="block text-xs font-medium text-[#111315] mb-1.5">
                    حافظه رم (RAM)
                  </label>
                  <input
                    id="sp-ram"
                    type="text"
                    value={form.specs.ram}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, specs: { ...p.specs, ram: e.target.value } }))
                    }
                    placeholder="۸ گیگابایت"
                    className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd]"
                  />
                </div>
                <div>
                  <label htmlFor="sp-os" className="block text-xs font-medium text-[#111315] mb-1.5">
                    سیستم‌عامل
                  </label>
                  <input
                    id="sp-os"
                    type="text"
                    value={form.specs.os}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, specs: { ...p.specs, os: e.target.value } }))
                    }
                    placeholder="iOS 18"
                    className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd]"
                  />
                </div>
              </div>
            </div>

            {/* Dynamic Unlimited Custom Specifications */}
            <div className="mt-6 pt-5 border-t border-black/[0.06] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-[#111315]">
                    مشخصات فنی دلخواه ({toPersianDigits(safeCustomSpecs.length)})
                  </h3>
                  <p className="mt-0.5 text-[11px] text-[#52565e]">
                    امکان افزودن تعداد دلخواه مشخصه (عنوان و مقدار) مانند کشور مونتاژ، کد مرجع یا قابلیت‌های ویژه
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={applyMobileSpecTemplate}
                    icon={<Sparkles className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
                  >
                    اعمال الگوی مشخصات موبایل
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={addCustomSpec}
                    icon={<Plus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
                  >
                    افزودن مشخصه جدید
                  </Button>
                </div>
              </div>

              {errors.customSpecs && (
                <p role="alert" className="p-2.5 rounded-lg bg-[#fef3f2] border border-[#fecaca] text-xs font-medium text-[#b42318]">
                  {errors.customSpecs}
                </p>
              )}

              {safeCustomSpecs.length === 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[#f6f6f7] border border-dashed border-black/[0.14]">
                  <p className="text-xs text-[#52565e]">
                    هنوز مشخصه دلخواهی اضافه نشده است. می‌توانید هر تعداد ویژگی اختصاصی برای این کالا ثبت کنید.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={addCustomSpec}
                    icon={<Plus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
                  >
                    افزودن اولین مشخصه
                  </Button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {safeCustomSpecs.map((spec, idx) => {
                    const missingLabel = Boolean(errors.customSpecs && !spec.label.trim() && spec.value.trim());
                    const missingValue = Boolean(errors.customSpecs && !spec.value.trim() && spec.label.trim());

                    return (
                      <div
                        key={idx}
                        className="grid grid-cols-12 items-center gap-2.5 p-2.5 rounded-xl bg-[#f6f6f7] border border-black/[0.06]"
                      >
                        <div className="col-span-12 sm:col-span-4">
                          <input
                            type="text"
                            aria-label={`عنوان مشخصه دلخواه ${toPersianDigits(idx + 1)}`}
                            placeholder="عنوان مشخصه (مثال: کشور مونتاژ)"
                            value={spec.label}
                            onChange={(e) => updateCustomSpec(idx, { label: e.target.value })}
                            className={`w-full h-9 px-3 rounded-lg border bg-white text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd] ${
                              missingLabel ? 'border-[#b42318]' : 'border-black/[0.14]'
                            }`}
                          />
                        </div>
                        <div className="col-span-9 sm:col-span-6">
                          <input
                            type="text"
                            aria-label={`مقدار مشخصه دلخواه ${toPersianDigits(idx + 1)}`}
                            placeholder="مقدار مشخصه (مثال: ویتنام (Vietnam))"
                            value={spec.value}
                            onChange={(e) => updateCustomSpec(idx, { value: e.target.value })}
                            className={`w-full h-9 px-3 rounded-lg border bg-white text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd] ${
                              missingValue ? 'border-[#b42318]' : 'border-black/[0.14]'
                            }`}
                          />
                        </div>
                        <div className="col-span-3 sm:col-span-2 flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => moveCustomSpec(idx, -1)}
                            disabled={idx === 0}
                            aria-label={`انتقال مشخصه ${toPersianDigits(idx + 1)} به بالا`}
                            className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-[#52565e] hover:text-[#111315] hover:bg-white disabled:opacity-35 disabled:pointer-events-none transition-colors duration-150"
                          >
                            <ArrowUp className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveCustomSpec(idx, 1)}
                            disabled={idx === safeCustomSpecs.length - 1}
                            aria-label={`انتقال مشخصه ${toPersianDigits(idx + 1)} به پایین`}
                            className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-[#52565e] hover:text-[#111315] hover:bg-white disabled:opacity-35 disabled:pointer-events-none transition-colors duration-150"
                          >
                            <ArrowDown className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeCustomSpec(idx)}
                            aria-label={`حذف مشخصه ${toPersianDigits(idx + 1)}`}
                            className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-[#b42318] hover:bg-[#fef3f2] transition-colors duration-150"
                          >
                            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {safeCustomSpecs.length >= 3 && (
                    <div className="pt-1 flex justify-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={addCustomSpec}
                        icon={<Plus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
                      >
                        افزودن مشخصه دیگر
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </Card>

          {/* Section 5: SEO & Search Preview */}
          <Card padding="lg">
            <div className="mb-4 pb-3 border-b border-black/[0.06] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-[#0f49bd]" strokeWidth={1.5} aria-hidden="true" />
                <div>
                  <h2 className="text-sm font-semibold text-[#111315]">۵. بهینه‌سازی موتورهای جستجو (SEO) و شبکه‌های اجتماعی</h2>
                  <p className="mt-0.5 text-xs text-[#52565e]">
                    تنظیم عنوان متا، توضیحات، Open Graph، Twitter Card، نشانی اختصاصی و Product Schema
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowSchemaPreview((v) => !v)}
                  icon={<Code2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
                >
                  {showSchemaPreview ? 'بستن Schema' : 'Product Schema'}
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  loading={generatingAiSeo}
                  onClick={() => void handleGenerateAiSeo()}
                  icon={<Sparkles className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
                >
                  تولید محتوای سئویی با AI
                </Button>
              </div>
            </div>

            <div className="space-y-4">
              <div className="p-3 rounded-xl bg-[#f6f6f7] border border-black/[0.08] flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="text-[#7c818c]">نشانی اختصاصی محصول:</span>
                  <p className="font-mono text-[#137333] truncate mt-0.5" dir="ltr">
                    {productSeoUrl}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <StatusTag
                    tone={
                      analyzeEntitySeo({
                        title: form.seoTitle,
                        description: form.seoDescription,
                        slug: form.slug || form.id,
                        imageAlt: form.imageAlt,
                        hasImage: Boolean(form.image),
                        canonicalUrl: form.canonicalUrl,
                      }).score >= 75
                        ? 'success'
                        : 'warning'
                    }
                  >
                    سلامت سئو:{' '}
                    {toPersianDigits(
                      analyzeEntitySeo({
                        title: form.seoTitle,
                        description: form.seoDescription,
                        slug: form.slug || form.id,
                        imageAlt: form.imageAlt,
                        hasImage: Boolean(form.image),
                        canonicalUrl: form.canonicalUrl,
                      }).score
                    )}
                    ٪
                  </StatusTag>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(productSeoUrl);
                        setCopiedProductUrl(true);
                        setTimeout(() => setCopiedProductUrl(false), 1500);
                      } catch {
                        // ignore
                      }
                    }}
                    className="h-7 px-2.5 rounded-md border border-black/[0.1] bg-white text-[#0f49bd] hover:bg-[#eef3fc] inline-flex items-center gap-1"
                  >
                    {copiedProductUrl ? (
                      <Check className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                    ) : (
                      <Copy className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                    )}
                    <span>کپی URL</span>
                  </button>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="pe-seo-title" className="text-xs font-medium text-[#111315]">
                    عنوان سئو (Meta Title)
                  </label>
                  <span className="text-[11px] text-[#7c818c] tabular-nums-fa">
                    {toPersianDigits((form.seoTitle || '').length)} / ۶۰ کاراکتر
                  </span>
                </div>
                <input
                  id="pe-seo-title"
                  type="text"
                  value={form.seoTitle || ''}
                  onChange={(e) => setForm((p) => ({ ...p, seoTitle: e.target.value }))}
                  placeholder={form.nameFa || 'خرید گوشی موبایل با گارانتی معتبر — فروشگاه موبایل امیر'}
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="pe-seo-desc" className="text-xs font-medium text-[#111315]">
                    توضیحات سئو (Meta Description)
                  </label>
                  <span className="text-[11px] text-[#7c818c] tabular-nums-fa">
                    {toPersianDigits((form.seoDescription || '').length)} / ۱۶۰ کاراکتر
                  </span>
                </div>
                <textarea
                  id="pe-seo-desc"
                  rows={2}
                  value={form.seoDescription || ''}
                  onChange={(e) => setForm((p) => ({ ...p, seoDescription: e.target.value }))}
                  placeholder="مشخصات فنی، قیمت روز و خرید اینترنتی با گارانتی رسمی و ارسال فوری..."
                  className="w-full p-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] leading-5 placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd]"
                />
              </div>

              <div>
                <label htmlFor="pe-seo-content" className="block text-xs font-medium text-[#111315] mb-1.5">
                  محتوای تکمیلی سئویی صفحه محصول (SEO Rich Copy)
                </label>
                <textarea
                  id="pe-seo-content"
                  rows={3}
                  value={form.seoContentFa || ''}
                  onChange={(e) => setForm((p) => ({ ...p, seoContentFa: e.target.value }))}
                  placeholder="توضیحات تحلیلی و سئویی درباره ارزش خرید، دوربین، باتری و رجیستری محصول..."
                  className="w-full p-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] leading-5 placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="pe-canonical" className="block text-xs font-medium text-[#111315] mb-1.5">
                    نشانی کانونیکال (Canonical URL - اختیاری)
                  </label>
                  <input
                    id="pe-canonical"
                    type="url"
                    dir="ltr"
                    value={form.canonicalUrl || ''}
                    onChange={(e) => setForm((p) => ({ ...p, canonicalUrl: e.target.value }))}
                    placeholder={`https://amir-mobile-store.codenameamir.ir/product/${form.slug || 'slug'}`}
                    className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white font-mono text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd]"
                  />
                </div>
                <div className="flex items-end pb-1.5">
                  <label className="flex items-center gap-2 text-xs text-[#52565e] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(form.noIndex)}
                      onChange={(e) => setForm((p) => ({ ...p, noIndex: e.target.checked }))}
                      className="h-4 w-4 rounded border-black/20 accent-[#0f49bd]"
                    />
                    <span>جلوگیری از ایندکس صفحه محصول (NoIndex)</span>
                  </label>
                </div>
              </div>

              <div className="pt-3 border-t border-black/[0.06] grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="pe-og-title" className="block text-xs font-medium text-[#111315] mb-1.5">
                    عنوان Open Graph (اشتراک‌گذاری)
                  </label>
                  <input
                    id="pe-og-title"
                    type="text"
                    value={form.ogTitle || ''}
                    onChange={(e) => setForm((p) => ({ ...p, ogTitle: e.target.value }))}
                    placeholder={form.seoTitle || form.nameFa || 'عنوان نمایش در تلگرام و واتساپ'}
                    className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315]"
                  />
                </div>
                <div>
                  <label htmlFor="pe-tw-title" className="block text-xs font-medium text-[#111315] mb-1.5">
                    عنوان Twitter Card
                  </label>
                  <input
                    id="pe-tw-title"
                    type="text"
                    value={form.twitterTitle || ''}
                    onChange={(e) => setForm((p) => ({ ...p, twitterTitle: e.target.value }))}
                    placeholder={form.ogTitle || form.seoTitle || form.nameFa || 'عنوان کارت توییتر'}
                    className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315]"
                  />
                </div>
                <div>
                  <label htmlFor="pe-og-desc" className="block text-xs font-medium text-[#111315] mb-1.5">
                    توضیحات Open Graph
                  </label>
                  <input
                    id="pe-og-desc"
                    type="text"
                    value={form.ogDescription || ''}
                    onChange={(e) => setForm((p) => ({ ...p, ogDescription: e.target.value }))}
                    placeholder="توضیح کوتاه برای پیش‌نمایش لینک در پیام‌رسان‌ها"
                    className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315]"
                  />
                </div>
                <div>
                  <label htmlFor="pe-og-image" className="block text-xs font-medium text-[#111315] mb-1.5">
                    تصویر اختصاصی Open Graph (اختیاری)
                  </label>
                  <input
                    id="pe-og-image"
                    type="url"
                    dir="ltr"
                    value={form.ogImage || ''}
                    onChange={(e) => setForm((p) => ({ ...p, ogImage: e.target.value }))}
                    placeholder={form.image || 'https://cdn.example.com/og-product.webp'}
                    className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white font-mono text-xs text-[#111315]"
                  />
                </div>
              </div>

              <SocialMetaPreview
                seoTitle={form.seoTitle?.trim() || form.nameFa || 'عنوان محصول در نتایج جستجو'}
                seoDescription={
                  form.seoDescription?.trim() ||
                  form.descriptionFa?.trim() ||
                  'توضیحات متا پس از وارد کردن در این بخش نمایش داده می‌شود.'
                }
                pageUrl={productSeoUrl}
                ogTitle={form.ogTitle?.trim() || undefined}
                ogDescription={form.ogDescription?.trim() || undefined}
                ogImage={form.ogImage?.trim() || form.image?.trim()}
                twitterTitle={form.twitterTitle?.trim() || undefined}
                twitterDescription={form.twitterDescription?.trim() || undefined}
                siteName={seoConfig.organization.nameFa}
              />

              {showSchemaPreview && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-[#111315]">
                    اسکیمای ساختاریافته محصول (Product + Offer JSON-LD)
                  </p>
                  <pre
                    dir="ltr"
                    className="p-3 rounded-xl bg-[#f6f6f7] border border-black/[0.08] text-[11px] font-mono text-[#111315] overflow-auto max-h-72"
                  >
                    {JSON.stringify(productSchemaObj, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </Card>
        </div>

        {/* Sidebar Column: Image Preview & Merchandising */}
        <div className="xl:col-span-4 space-y-6 xl:sticky xl:top-24">
          <Card padding="lg">
            <div className="mb-4 pb-3 border-b border-black/[0.06] flex items-center gap-2">
              <ImageIcon className="h-4 w-4 text-[#52565e]" strokeWidth={1.5} aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[#111315]">تصویر و پیش‌نمایش کارت</h2>
            </div>

            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label htmlFor="pe-image" className="block text-xs font-medium text-[#111315]">
                    نشانی تصویر اصلی (کاور)
                  </label>
                  {form.image.trim() && (
                    <span className="text-[11px] text-[#7c818c]">
                      {isImageUrlWebpOrAvif(form.image) ? 'فرمت بهینه WebP/AVIF' : 'توصیه: فرمت WebP'}
                    </span>
                  )}
                </div>
                <input
                  id="pe-image"
                  type="url"
                  dir="ltr"
                  value={form.image}
                  onChange={(e) => setForm((p) => ({ ...p, image: e.target.value }))}
                  placeholder="https://cdn.example.com/iphone-16.webp"
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white font-mono text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd]"
                />
              </div>

              <div>
                <label htmlFor="pe-image-alt" className="block text-xs font-medium text-[#111315] mb-1.5">
                  متن جایگزین تصویر اصلی (Alt Text)
                </label>
                <input
                  id="pe-image-alt"
                  type="text"
                  value={form.imageAlt || ''}
                  onChange={(e) => setForm((p) => ({ ...p, imageAlt: e.target.value }))}
                  placeholder={`گوشی موبایل ${form.nameFa || 'مدل جدید'} با گارانتی معتبر`}
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd]"
                />
              </div>

              {/* Clean Live Product Card Preview */}
              <div className="p-4 rounded-xl bg-[#f6f6f7] border border-black/[0.08] space-y-3">
                <div className="aspect-[4/3] w-full rounded-lg bg-white border border-black/[0.06] flex items-center justify-center overflow-hidden p-3">
                  {form.image.trim() && !imageFailed ? (
                    <img
                      src={form.image.trim()}
                      alt={form.imageAlt?.trim() || form.nameFa || 'پیش‌نمایش تصویر محصول'}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={() => setImageFailed(true)}
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-[#7c818c] text-center">
                      <Smartphone className="h-6 w-6" strokeWidth={1.5} aria-hidden="true" />
                      <span className="text-[11px]">
                        {form.image.trim() ? 'تصویر قابل بارگذاری نیست' : 'پیش‌نمایش تصویر کالا'}
                      </span>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-[#52565e]">
                    <span>{form.brand}</span>
                    <span aria-hidden="true">·</span>
                    <span>{CATEGORY_LABELS[form.category] || form.category}</span>
                    {form.badgeText && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#0f49bd] font-medium">{form.badgeText}</span>
                      </>
                    )}
                  </div>
                  <p className="text-xs font-semibold text-[#111315] line-clamp-2">
                    {form.nameFa || 'عنوان فارسی محصول'}
                  </p>
                  <div className="flex items-baseline justify-between gap-2 pt-1 tabular-nums-fa">
                    <span className="text-sm font-semibold text-[#0f49bd]">
                      {form.price > 0 ? formatToman(form.price) : '۰ تومان'}
                    </span>
                    {form.originalPrice && form.originalPrice > form.price && (
                      <span className="text-[11px] text-[#7c818c] line-through">
                        {formatToman(form.originalPrice, false)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Multi-image Gallery Manager */}
              <div className="pt-3 border-t border-black/[0.06] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="pe-gallery-url" className="block text-xs font-medium text-[#111315]">
                    گالری تصاویر محصول ({toPersianDigits(safeGalleryImages.length)})
                  </label>
                  <label className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-black/[0.12] bg-white text-[11px] font-medium text-[#111315] hover:bg-[#f6f6f7] cursor-pointer transition-colors duration-150">
                    <Upload className="h-3 w-3 text-[#52565e]" strokeWidth={1.5} aria-hidden="true" />
                    <span>{uploadingImage ? 'در حال آپلود...' : 'آپلود تصویر'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingImage}
                      onChange={(e) => {
                        const file = e.target.files?.[0] ?? null;
                        e.target.value = '';
                        void handleUploadImageFile(file);
                      }}
                      className="sr-only"
                    />
                  </label>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    id="pe-gallery-url"
                    type="url"
                    dir="ltr"
                    value={galleryUrlInput}
                    onChange={(e) => setGalleryUrlInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addGalleryImage();
                      }
                    }}
                    placeholder="https://cdn.example.com/angle-2.jpg"
                    className="flex-1 h-9 px-3 rounded-lg border border-black/[0.14] bg-white font-mono text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd]"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={addGalleryImage}
                    icon={<Plus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
                  >
                    افزودن
                  </Button>
                </div>

                {safeGalleryImages.length > 0 && (
                  <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
                    {safeGalleryImages.map((imgUrl, idx) => {
                      const isCover = form.image.trim() === imgUrl;
                      return (
                        <div
                          key={`${imgUrl}-${idx}`}
                          className="p-2 rounded-lg bg-[#f6f6f7] border border-black/[0.06] space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <img
                                src={imgUrl}
                                alt={form.imageAlts?.[imgUrl] || `تصویر ${idx + 1} ${form.nameFa || ''}`}
                                loading="lazy"
                                decoding="async"
                                referrerPolicy="no-referrer"
                                className="h-8 w-8 rounded border border-black/[0.08] bg-white object-contain shrink-0"
                              />
                              <span className="font-mono text-[11px] text-[#52565e] truncate" dir="ltr">
                                {imgUrl}
                              </span>
                            </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => moveGalleryImage(idx, -1)}
                              disabled={idx === 0}
                              aria-label="انتقال تصویر به بالا"
                              className="h-7 w-6 inline-flex items-center justify-center rounded text-[#52565e] hover:bg-white hover:text-[#111315] disabled:opacity-35 disabled:pointer-events-none transition-colors duration-150"
                            >
                              <ArrowUp className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveGalleryImage(idx, 1)}
                              disabled={idx === safeGalleryImages.length - 1}
                              aria-label="انتقال تصویر به پایین"
                              className="h-7 w-6 inline-flex items-center justify-center rounded text-[#52565e] hover:bg-white hover:text-[#111315] disabled:opacity-35 disabled:pointer-events-none transition-colors duration-150"
                            >
                              <ArrowDown className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setAsCoverImage(imgUrl)}
                              title={isCover ? 'تصویر اصلی فعلی' : 'تنظیم به‌عنوان تصویر اصلی'}
                              className={`h-7 px-2 rounded text-[11px] font-medium transition-colors duration-150 ${
                                isCover
                                  ? 'bg-[#eef3fc] text-[#0f49bd] border border-[#c7d7f8]'
                                  : 'bg-white text-[#52565e] border border-black/[0.1] hover:text-[#111315]'
                              }`}
                            >
                              {isCover ? (
                                <span className="inline-flex items-center gap-1">
                                  <Check className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                                  اصلی
                                </span>
                              ) : (
                                'اصلی کن'
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => removeGalleryImage(imgUrl)}
                              aria-label="حذف تصویر از گالری"
                              className="h-7 w-7 inline-flex items-center justify-center rounded text-[#b42318] hover:bg-[#fef3f2] transition-colors duration-150"
                            >
                              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                            </button>
                          </div>
                          </div>
                          <input
                            type="text"
                            aria-label={`متن جایگزین تصویر ${idx + 1}`}
                            value={form.imageAlts?.[imgUrl] || ''}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              setForm((prev) => ({
                                ...prev,
                                imageAlts: {
                                  ...(prev.imageAlts || {}),
                                  [imgUrl]: nextVal,
                                },
                              }));
                            }}
                            placeholder={`متن جایگزین تصویر ${toPersianDigits(idx + 1)} (Alt Text)`}
                            className="w-full h-7 px-2.5 rounded border border-black/[0.1] bg-white text-[11px] text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd]"
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </Card>

          <Card padding="lg">
            <div className="mb-4 pb-3 border-b border-black/[0.06]">
              <h2 className="text-sm font-semibold text-[#111315]">نمایش در فروشگاه و رتبه‌بندی</h2>
            </div>

            <div className="space-y-4">
              <div className="space-y-2.5">
                <label className="flex items-center gap-2.5 text-xs font-medium text-[#111315] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isPublished}
                    onChange={(e) => setForm((p) => ({ ...p, isPublished: e.target.checked }))}
                    className="h-4 w-4 rounded border-black/[0.14] accent-[#0f49bd]"
                  />
                  <span>منتشرشده و قابل مشاهده در فروشگاه</span>
                </label>

                <label className="flex items-center gap-2.5 text-xs font-medium text-[#111315] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isFeatured}
                    onChange={(e) => setForm((p) => ({ ...p, isFeatured: e.target.checked }))}
                    className="h-4 w-4 rounded border-black/[0.14] accent-[#0f49bd]"
                  />
                  <span>محصول برگزیده کاتالوگ</span>
                </label>

                <label className="flex items-center gap-2.5 text-xs font-medium text-[#111315] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isFeaturedDeal}
                    onChange={(e) => setForm((p) => ({ ...p, isFeaturedDeal: e.target.checked }))}
                    className="h-4 w-4 rounded border-black/[0.14] accent-[#0f49bd]"
                  />
                  <span>نمایش در پیشنهادهای ویژه صفحه اصلی</span>
                </label>

                <label className="flex items-center gap-2.5 text-xs font-medium text-[#111315] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isPopular}
                    onChange={(e) => setForm((p) => ({ ...p, isPopular: e.target.checked }))}
                    className="h-4 w-4 rounded border-black/[0.14] accent-[#0f49bd]"
                  />
                  <span>نمایش در بخش محبوب‌ترین محصولات</span>
                </label>
              </div>

              <div className="grid grid-cols-3 gap-3 pt-3 border-t border-black/[0.06]">
                <div>
                  <label htmlFor="pe-recommend-pct" className="block text-[11px] font-medium text-[#111315] mb-1.5">
                    درصد پیشنهاد (٪)
                  </label>
                  <input
                    id="pe-recommend-pct"
                    type="number"
                    min={0}
                    max={100}
                    dir="ltr"
                    value={form.recommendPercent ?? 95}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        recommendPercent: Math.min(
                          100,
                          Math.max(0, Math.floor(Number(toEnglishDigits(e.target.value)) || 0))
                        ),
                      }))
                    }
                    className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] tabular-nums-fa focus:outline-none focus:border-[#0f49bd]"
                  />
                  {errors.recommendPercent && (
                    <p className="mt-1 text-[11px] text-[#b42318]">{errors.recommendPercent}</p>
                  )}
                </div>
                <div>
                  <label htmlFor="pe-sales-rank" className="block text-[11px] font-medium text-[#111315] mb-1.5">
                    رتبه پرفروش
                  </label>
                  <input
                    id="pe-sales-rank"
                    type="number"
                    min={1}
                    dir="ltr"
                    value={form.salesRank ?? 100}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        salesRank: Math.max(1, Number(toEnglishDigits(e.target.value)) || 100),
                      }))
                    }
                    className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] tabular-nums-fa focus:outline-none focus:border-[#0f49bd]"
                  />
                </div>
                <div>
                  <label htmlFor="pe-release-order" className="block text-[11px] font-medium text-[#111315] mb-1.5">
                    ترتیب انتشار
                  </label>
                  <input
                    id="pe-release-order"
                    type="number"
                    min={1}
                    dir="ltr"
                    value={form.releaseOrder ?? 100}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        releaseOrder: Math.max(1, Number(toEnglishDigits(e.target.value)) || 100),
                      }))
                    }
                    className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] tabular-nums-fa focus:outline-none focus:border-[#0f49bd]"
                  />
                </div>
              </div>
            </div>
          </Card>
        </div>
      </form>
      )}
    </div>
  );
}
