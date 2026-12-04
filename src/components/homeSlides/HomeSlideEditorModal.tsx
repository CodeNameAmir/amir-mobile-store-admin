import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Image as ImageIcon,
  Link2,
  Package,
  Search,
  Upload,
  X,
} from 'lucide-react';
import type { HomeHeroSlideDTO, HomeHeroSlideInput, Product } from '../../types/admin';
import { adminApi } from '../../services/adminApi';
import { ApiError } from '../../services/apiClient';
import { useToast } from '../../context/ToastContext';
import { formatToman, toPersianDigits } from '../../utils/formatters';
import {
  applyProductAutofillToSlideForm,
  buildHomeSlidePayload,
  createEmptySlideForm,
  resolveSlidePreviewDisplay,
  slideToFormState,
  validateHomeHeroSlideInput,
  type HomeSlideFormState,
} from '../../utils/homeSlides';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { SwitchToggle } from '../ui/SwitchToggle';
import { ProductThumb } from '../ui/ProductThumb';

interface HomeSlideEditorModalProps {
  open: boolean;
  onClose: () => void;
  editingSlide: HomeHeroSlideDTO | null;
  nextSortOrder: number;
  products: Product[];
  productsLoading: boolean;
  onSubmit: (
    payload: HomeHeroSlideInput,
    editingId?: string
  ) => Promise<void>;
}

export function HomeSlideEditorModal({
  open,
  onClose,
  editingSlide,
  nextSortOrder,
  products,
  productsLoading,
  onSubmit,
}: HomeSlideEditorModalProps) {
  const { pushToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [form, setForm] = useState<HomeSlideFormState>(() =>
    createEmptySlideForm(nextSortOrder)
  );
  const [productQuery, setProductQuery] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingSlide) {
      setForm(slideToFormState(editingSlide));
    } else {
      setForm(createEmptySlideForm(nextSortOrder));
    }
    setProductQuery('');
    setErrors({});
  }, [open, editingSlide, nextSortOrder]);

  const productsById = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of products) {
      map.set(p.id, p);
    }
    return map;
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.nameFa.toLowerCase().includes(q) ||
        p.nameEn.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
    );
  }, [products, productQuery]);

  const preview = useMemo(
    () =>
      resolveSlidePreviewDisplay(
        {
          productId: form.productId || undefined,
          image: form.image,
          discountBadge: form.discountBadge || undefined,
          captionTitle: form.captionTitle,
          captionSub: form.captionSub,
          title: form.title,
        },
        productsById
      ),
    [form, productsById]
  );

  const handleSelectProduct = (nextProductId: string) => {
    setForm((prev) => ({ ...prev, productId: nextProductId }));
  };

  const handleAutofillFromProduct = () => {
    if (!preview.linkedProduct) return;
    setForm((prev) => applyProductAutofillToSlideForm(preview.linkedProduct!, prev));
    pushToast({
      tone: 'info',
      title: 'فیلدهای متنی از محصول تکمیل شد',
      description: 'فیلدهای تصویر و زیرعنوان قیمت برای خواندن خودکار خالی نگه داشته شدند.',
    });
  };

  const handleUploadImage = async (file: File | null) => {
    if (!file) return;
    setUploadingImage(true);
    try {
      const res = await adminApi.uploadAdminImage(file);
      setForm((prev) => ({ ...prev, image: res.url }));
      setErrors((prev) => {
        const next = { ...prev };
        delete next.image;
        return next;
      });
      pushToast({ tone: 'success', title: 'تصویر اسلاید آپلود شد' });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'خطا در آپلود تصویر',
        description: err instanceof ApiError ? err.message : 'می‌توانید نشانی تصویر را به‌صورت دستی وارد کنید.',
      });
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const validationErrors = validateHomeHeroSlideInput(form);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setSaving(true);
    try {
      const payload = buildHomeSlidePayload(form);
      await onSubmit(payload, editingSlide?.id);
      onClose();
    } catch {
      // Toast handled by parent page
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingSlide ? 'ویرایش اسلاید صفحه اصلی' : 'افزودن اسلاید جدید به صفحه اصلی'}
      subtitle="متن‌ها، لینک‌های دکمه، محصول متصل و تنظیمات نمایش بنر صفحه نخست را پیکربندی کنید"
      maxWidthClass="max-w-5xl"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            انصراف
          </Button>
          <Button type="submit" form="home-slide-editor-form" variant="primary" loading={saving}>
            {editingSlide ? 'ذخیره تغییرات اسلاید' : 'ایجاد اسلاید'}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form Column */}
        <form
          id="home-slide-editor-form"
          onSubmit={handleSubmit}
          className="lg:col-span-7 space-y-5 text-xs"
        >
          {/* Product Linker */}
          <div className="rounded-xl border border-black/[0.08] bg-[#f6f6f7] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Package className="h-4 w-4 text-[#0f49bd]" strokeWidth={1.5} aria-hidden="true" />
                <span className="font-semibold text-[#111315]">
                  اتصال به محصول کاتالوگ (اختیاری)
                </span>
              </div>
              {form.productId && (
                <button
                  type="button"
                  onClick={() => handleSelectProduct('')}
                  className="inline-flex items-center gap-1 text-[11px] text-[#b42318] hover:underline"
                >
                  <X className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                  قطع اتصال محصول
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#7c818c]"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={productQuery}
                  onChange={(e) => setProductQuery(e.target.value)}
                  placeholder="فیلتر محصول بر اساس نام یا برند..."
                  aria-label="فیلتر محصولات برای اتصال به اسلاید"
                  className="w-full h-9 pr-8 pl-3 rounded-lg border border-black/[0.12] bg-white text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd]"
                />
              </div>

              <div>
                <label htmlFor="slide-product-select" className="sr-only">
                  انتخاب محصول متصل
                </label>
                <select
                  id="slide-product-select"
                  value={form.productId}
                  onChange={(e) => handleSelectProduct(e.target.value)}
                  disabled={productsLoading && products.length === 0}
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.12] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                >
                  <option value="">
                    {productsLoading && products.length === 0
                      ? 'در حال دریافت فهرست محصولات...'
                      : 'بدون اتصال به محصول (بنر مستقل)'}
                  </option>
                  {form.productId && !productsById.has(form.productId) && (
                    <option value={form.productId}>
                      شناسه محصول فعلی: {form.productId}
                    </option>
                  )}
                  {filteredProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nameFa} — {formatToman(p.price)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {preview.linkedProduct && (
              <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-white border border-black/[0.08]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <ProductThumb
                    src={preview.linkedProduct.image}
                    alt={preview.linkedProduct.nameFa}
                    sizeClass="h-10 w-10"
                  />
                  <div className="min-w-0">
                    <p className="font-semibold text-[#111315] truncate">
                      {preview.linkedProduct.nameFa}
                    </p>
                    <p className="text-[11px] text-[#52565e] tabular-nums-fa">
                      قیمت فعلی: {formatToman(preview.linkedProduct.price)}
                      {(preview.linkedProduct.discountPercent ?? 0) > 0
                        ? ` · ${toPersianDigits(preview.linkedProduct.discountPercent ?? 0)}٪ تخفیف`
                        : ''}
                    </p>
                  </div>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={handleAutofillFromProduct}
                >
                  تکمیل خودکار لینک و کپشن
                </Button>
              </div>
            )}
          </div>

          {/* Primary Text Fields */}
          <div className="space-y-3">
            <div>
              <label htmlFor="slide-title" className="block font-medium text-[#111315] mb-1.5">
                تیتر اصلی اسلاید <span className="text-[#b42318]">*</span>
              </label>
              <input
                id="slide-title"
                type="text"
                required
                value={form.title}
                onChange={(e) => {
                  setForm((p) => ({ ...p, title: e.target.value }));
                  if (errors.title) setErrors((prev) => ({ ...prev, title: '' }));
                }}
                placeholder="مثلاً: آیفون ۱۸ پرو مکس با رجیستری رسمی"
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-right text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
              {errors.title && (
                <p className="mt-1 text-[11px] text-[#b42318]">{errors.title}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="slide-badge" className="block font-medium text-[#111315] mb-1.5">
                  برچسب کوتاه بالای تیتر
                </label>
                <input
                  id="slide-badge"
                  type="text"
                  value={form.badge}
                  onChange={(e) => setForm((p) => ({ ...p, badge: e.target.value }))}
                  placeholder="پرچمدار جدید اپل · نسخه ZAA"
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                />
              </div>

              <div>
                <label htmlFor="slide-sort-order" className="block font-medium text-[#111315] mb-1.5">
                  ترتیب نمایش (۱ به بالا)
                </label>
                <input
                  id="slide-sort-order"
                  type="number"
                  min={1}
                  dir="ltr"
                  value={form.sortOrder}
                  onChange={(e) => {
                    const val = Math.max(1, Math.floor(Number(e.target.value) || 1));
                    setForm((p) => ({ ...p, sortOrder: val }));
                  }}
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white font-mono text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                />
                {errors.sortOrder && (
                  <p className="mt-1 text-[11px] text-[#b42318]">{errors.sortOrder}</p>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="slide-subtitle" className="block font-medium text-[#111315] mb-1.5">
                توضیح کوتاه زیر تیتر
              </label>
              <textarea
                id="slide-subtitle"
                rows={2}
                value={form.subtitle}
                onChange={(e) => setForm((p) => ({ ...p, subtitle: e.target.value }))}
                placeholder="تحویل فوری در تهران و ارسال بیمه‌شده به سراسر کشور با ۱۸ ماه گارانتی"
                className="w-full p-3 rounded-lg border border-black/[0.14] bg-white text-xs text-right text-[#111315] leading-5 focus:outline-none focus:border-[#0f49bd]"
              />
            </div>
          </div>

          {/* CTA & Secondary Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-black/[0.08]">
            <div>
              <label htmlFor="slide-cta-label" className="block font-medium text-[#111315] mb-1.5">
                متن دکمه اصلی
              </label>
              <input
                id="slide-cta-label"
                type="text"
                value={form.ctaLabel}
                onChange={(e) => setForm((p) => ({ ...p, ctaLabel: e.target.value }))}
                placeholder="خرید iPhone 18 Pro Max"
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
            </div>
            <div>
              <label htmlFor="slide-cta-href" className="block font-medium text-[#111315] mb-1.5">
                لینک مقصد دکمه اصلی
              </label>
              <input
                id="slide-cta-href"
                type="text"
                dir="ltr"
                value={form.ctaHref}
                onChange={(e) => {
                  setForm((p) => ({ ...p, ctaHref: e.target.value }));
                  if (errors.ctaHref) setErrors((prev) => ({ ...prev, ctaHref: '' }));
                }}
                placeholder="/product/iphone-18-pro-max-zaa-256"
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white font-mono text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
              {errors.ctaHref && (
                <p className="mt-1 text-[11px] text-[#b42318]">{errors.ctaHref}</p>
              )}
            </div>

            <div>
              <label htmlFor="slide-sec-label" className="block font-medium text-[#111315] mb-1.5">
                متن دکمه دوم
              </label>
              <input
                id="slide-sec-label"
                type="text"
                value={form.secondaryLabel}
                onChange={(e) => setForm((p) => ({ ...p, secondaryLabel: e.target.value }))}
                placeholder="مشاهده تمام گوشی‌ها"
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
            </div>
            <div>
              <label htmlFor="slide-sec-href" className="block font-medium text-[#111315] mb-1.5">
                لینک مقصد دکمه دوم
              </label>
              <input
                id="slide-sec-href"
                type="text"
                dir="ltr"
                value={form.secondaryHref}
                onChange={(e) => {
                  setForm((p) => ({ ...p, secondaryHref: e.target.value }));
                  if (errors.secondaryHref) setErrors((prev) => ({ ...prev, secondaryHref: '' }));
                }}
                placeholder="/catalog?cat=phones"
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white font-mono text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
              {errors.secondaryHref && (
                <p className="mt-1 text-[11px] text-[#b42318]">{errors.secondaryHref}</p>
              )}
            </div>
          </div>

          {/* Visual & Showcase Card */}
          <div className="space-y-3 pt-2 border-t border-black/[0.08]">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label htmlFor="slide-image" className="block font-medium text-[#111315]">
                  آدرس تصویر اسلاید (اختیاری)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      void handleUploadImage(e.target.files?.[0] ?? null);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    disabled={uploadingImage}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 text-[11px] text-[#0f49bd] hover:underline disabled:opacity-50"
                  >
                    <Upload className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                    {uploadingImage ? 'در حال آپلود...' : 'آپلود تصویر'}
                  </button>
                </div>
              </div>
              <input
                id="slide-image"
                type="text"
                dir="ltr"
                value={form.image}
                onChange={(e) => {
                  setForm((p) => ({ ...p, image: e.target.value }));
                  if (errors.image) setErrors((prev) => ({ ...prev, image: '' }));
                }}
                placeholder="https://... یا خالی بگذارید تا تصویر محصول متصل نمایش داده شود"
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white font-mono text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
              {errors.image ? (
                <p className="mt-1 text-[11px] text-[#b42318]">{errors.image}</p>
              ) : (
                <p className="mt-1 text-[11px] text-[#7c818c]">
                  در صورت خالی ماندن، تصویر محصول متصل در کاتالوگ استفاده می‌شود.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="slide-discount-badge" className="block font-medium text-[#111315] mb-1.5">
                  نشان تخفیف روی کارت تصویر
                </label>
                <input
                  id="slide-discount-badge"
                  type="text"
                  value={form.discountBadge}
                  onChange={(e) => setForm((p) => ({ ...p, discountBadge: e.target.value }))}
                  placeholder="خالی = خواندن از تخفیف محصول"
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                />
              </div>

              <div>
                <label htmlFor="slide-caption-title" className="block font-medium text-[#111315] mb-1.5">
                  تیتر باکس روی کارت تصویر
                </label>
                <input
                  id="slide-caption-title"
                  type="text"
                  value={form.captionTitle}
                  onChange={(e) => setForm((p) => ({ ...p, captionTitle: e.target.value }))}
                  placeholder="مثلاً: iPhone 18 Pro Max 256GB"
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="slide-caption-sub" className="block font-medium text-[#111315] mb-1.5">
                زیرعنوان باکس تصویر (قیمت یا متن کوتاه)
              </label>
              <input
                id="slide-caption-sub"
                type="text"
                value={form.captionSub}
                onChange={(e) => setForm((p) => ({ ...p, captionSub: e.target.value }))}
                placeholder="خالی بگذارید تا قیمت زنده محصول (شروع از ... تومان) خودکار نمایش داده شود"
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
              <p className="mt-1 text-[11px] text-[#7c818c]">
                اگر این فیلد خالی بماند و محصول متصل باشد، قیمت زنده به‌صورت «شروع از ... تومان» نمایش داده می‌شود.
              </p>
            </div>
          </div>

          <div className="pt-2 border-t border-black/[0.08]">
            <SwitchToggle
              id="slide-is-active"
              checked={form.isActive}
              onChange={(checked) => setForm((p) => ({ ...p, isActive: checked }))}
              label="نمایش اسلاید در صفحه اصلی فروشگاه"
              description="اسلایدهای غیرفعال در پنل باقی می‌مانند اما در بنر صفحه نخست فروشگاه نمایش داده نمی‌شوند."
            />
          </div>
        </form>

        {/* Live Preview Column */}
        <div className="lg:col-span-5 lg:sticky lg:top-0 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#111315]">پیش‌نمایش لحظه‌ای کارت اسلاید</span>
            <span className="text-[11px] text-[#7c818c] tabular-nums-fa">
              ترتیب #{toPersianDigits(form.sortOrder)}
            </span>
          </div>

          <div className="rounded-xl border border-black/[0.1] bg-[#14171d] text-white p-4 space-y-4">
            <div className="space-y-2">
              {form.badge.trim() && (
                <span className="inline-flex items-center px-2 py-0.5 rounded bg-white/[0.08] border border-white/[0.12] text-[10px] text-[#e2e8f0]">
                  {form.badge}
                </span>
              )}
              <h3 className="text-sm font-semibold text-white leading-6">
                {form.title.trim() || 'تیتر اصلی اسلاید'}
              </h3>
              {form.subtitle.trim() && (
                <p className="text-[11px] text-[#b4bcc9] leading-5">{form.subtitle}</p>
              )}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {form.ctaLabel.trim() && (
                  <span className="px-3 py-1.5 rounded-md bg-[#0f49bd] text-white text-[11px] font-medium">
                    {form.ctaLabel}
                  </span>
                )}
                {form.secondaryLabel.trim() && (
                  <span className="px-3 py-1.5 rounded-md border border-white/20 text-white/90 text-[11px]">
                    {form.secondaryLabel}
                  </span>
                )}
              </div>
              {form.ctaHref.trim() && (
                <p className="inline-flex items-center gap-1 text-[10px] font-mono text-[#8f97a6]" dir="ltr">
                  <Link2 className="h-2.5 w-2.5" strokeWidth={1.5} aria-hidden="true" />
                  {form.ctaHref}
                </p>
              )}
            </div>

            <div className="rounded-lg border border-white/[0.12] bg-[#1c2028] p-3 space-y-2.5">
              <div className="relative h-36 rounded-md bg-[#111318] border border-white/[0.08] overflow-hidden flex items-center justify-center">
                {preview.resolvedImage ? (
                  <img
                    src={preview.resolvedImage}
                    alt={preview.resolvedCaptionTitle}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-contain p-2"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-1 text-white/40">
                    <ImageIcon className="h-6 w-6" strokeWidth={1.5} aria-hidden="true" />
                    <span className="text-[10px]">تصویر بنر</span>
                  </div>
                )}

                {preview.resolvedDiscountBadge && (
                  <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-[#b42318] text-white text-[10px] font-medium tabular-nums-fa">
                    {preview.resolvedDiscountBadge}
                  </span>
                )}
              </div>

              <div>
                <p className="text-xs font-semibold text-white truncate">
                  {preview.resolvedCaptionTitle}
                </p>
                <p className="mt-0.5 text-[11px] text-[#93c5fd] tabular-nums-fa truncate">
                  {preview.resolvedCaptionSub || 'بدون زیرعنوان'}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-black/[0.08] bg-[#f6f6f7] p-3 space-y-2 text-[11px] text-[#52565e]">
            <p className="font-medium text-[#111315]">وضعیت داده‌های خودکار</p>
            <div className="flex items-center justify-between gap-2">
              <span>تصویر</span>
              <span className="font-medium text-[#111315] truncate">
                {form.image.trim()
                  ? 'آدرس اختصاصی اسلاید'
                  : preview.isImageInherited
                    ? 'خوانده‌شده از تصویر محصول متصل'
                    : 'تعیین‌نشده'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>نشان تخفیف</span>
              <span className="font-medium text-[#111315] truncate">
                {form.discountBadge.trim()
                  ? 'متن اختصاصی اسلاید'
                  : preview.isDiscountInherited
                    ? `خودکار از محصول (${preview.resolvedDiscountBadge})`
                    : 'بدون نشان تخفیف'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>زیرعنوان قیمت</span>
              <span className="font-medium text-[#111315] truncate">
                {form.captionSub.trim()
                  ? 'متن اختصاصی اسلاید'
                  : preview.isCaptionSubAutoPrice
                    ? `خودکار (${preview.resolvedCaptionSub})`
                    : 'خالی'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
