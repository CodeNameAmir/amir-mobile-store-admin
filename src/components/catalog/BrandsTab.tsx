import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Award, Edit3, ExternalLink, Globe, Plus, RefreshCw, RotateCcw, Star, Trash2, Upload } from 'lucide-react';
import { Link } from '../../router';
import type { BrandInput, BrandItem } from '../../types/admin';
import { adminApi } from '../../services/adminApi';
import { ApiError, isEndpointUnsupportedError } from '../../services/apiClient';
import { useToast } from '../../context/ToastContext';
import { getBrandLogoStatus } from '../../utils/brandLogos';
import { slugifyProductId, toEnglishDigits, toPersianDigits, validateBrandInput } from '../../utils/formatters';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { StatusTag } from '../ui/StatusBadge';
import { SwitchToggle } from '../ui/SwitchToggle';
import { EmptyState, EndpointUnsupportedState, ErrorState, LoadingSkeleton } from '../ui/StateViews';
import { BrandLogoThumb } from './BrandLogoMark';

const EMPTY_BRAND: BrandInput = {
  name: '',
  labelFa: '',
  slug: '',
  logoUrl: '',
  logoAlt: '',
  websiteUrl: '',
  descriptionFa: '',
  seoTitle: '',
  seoDescription: '',
  canonicalUrl: '',
  sortOrder: 1,
  isFeatured: false,
  isActive: true,
};

export function BrandsTab() {
  const { pushToast } = useToast();

  const [brands, setBrands] = useState<BrandItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [unsupported, setUnsupported] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<BrandInput>(EMPTY_BRAND);
  const [slugTouched, setSlugTouched] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<BrandItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadBrands = useCallback(async () => {
    setLoading(true);
    setError(null);
    setUnsupported(false);
    try {
      const res = await adminApi.listBrands();
      setBrands(Array.isArray(res.brands) ? res.brands : []);
    } catch (err) {
      if (isEndpointUnsupportedError(err)) {
        setUnsupported(true);
      } else {
        setError(err instanceof ApiError ? err.message : 'خطا در دریافت لیست برندها.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBrands();
  }, [loadBrands]);

  const openCreateModal = () => {
    setEditingId(null);
    setForm({ ...EMPTY_BRAND, sortOrder: brands.length + 1 });
    setSlugTouched(false);
    setFormErrors({});
    setServerError(null);
    setModalOpen(true);
  };

  const openEditModal = (brand: BrandItem) => {
    setEditingId(brand.id);
    setForm({
      id: brand.id,
      name: brand.name,
      labelFa: brand.labelFa,
      slug: brand.slug,
      logoUrl: brand.logoUrl,
      logoAlt: brand.logoAlt || '',
      websiteUrl: brand.websiteUrl,
      descriptionFa: brand.descriptionFa || '',
      seoTitle: brand.seoTitle || '',
      seoDescription: brand.seoDescription || '',
      canonicalUrl: brand.canonicalUrl || '',
      sortOrder: brand.sortOrder ?? 1,
      isFeatured: brand.isFeatured,
      isActive: brand.isActive,
    });
    setSlugTouched(true);
    setFormErrors({});
    setServerError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned: BrandInput = {
      ...(editingId ? { id: editingId } : {}),
      name: form.name.trim(),
      labelFa: (form.labelFa || '').trim(),
      slug: slugifyProductId(form.slug),
      logoUrl: (form.logoUrl || '').trim(),
      logoAlt: (form.logoAlt || '').trim(),
      websiteUrl: (form.websiteUrl || '').trim(),
      descriptionFa: (form.descriptionFa || '').trim(),
      seoTitle: (form.seoTitle || '').trim(),
      seoDescription: (form.seoDescription || '').trim(),
      canonicalUrl: (form.canonicalUrl || '').trim(),
      sortOrder: Number.isInteger(Number(form.sortOrder)) ? Number(form.sortOrder) : 1,
      isFeatured: Boolean(form.isFeatured),
      isActive: Boolean(form.isActive),
    };

    const validation = validateBrandInput(cleaned);
    if (Object.keys(validation).length > 0) {
      setFormErrors(validation);
      return;
    }

    setFormErrors({});
    setServerError(null);
    setSaving(true);
    try {
      await adminApi.saveBrand(cleaned);
      pushToast({
        tone: 'success',
        title: editingId ? 'برند ویرایش شد' : 'برند جدید ثبت شد',
        description: cleaned.labelFa || cleaned.name,
      });
      setModalOpen(false);
      await loadBrands();
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : 'خطا در ذخیره برند.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminApi.deleteBrand(deleteTarget.id);
      pushToast({
        tone: 'success',
        title: 'برند حذف شد',
        description: deleteTarget.labelFa || deleteTarget.name,
      });
      setDeleteTarget(null);
      await loadBrands();
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'خطا در حذف برند',
        description: err instanceof ApiError ? err.message : 'امکان حذف این برند وجود ندارد.',
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingLogo(true);
    setServerError(null);
    try {
      const { url } = await adminApi.uploadAdminImage(file);
      setForm((p) => ({ ...p, logoUrl: url }));
      pushToast({
        tone: 'success',
        title: 'لوگوی برند آپلود شد',
        description: 'برای نهایی شدن تغییرات، فرم برند را ذخیره کنید.',
      });
    } catch (err) {
      const message =
        isEndpointUnsupportedError(err)
          ? 'مسیر آپلود فایل روی سرور فعال نیست؛ می‌توانید نشانی تصویر لوگو را به‌صورت مستقیم وارد کنید.'
          : err instanceof ApiError
            ? err.message
            : 'خطا در آپلود تصویر لوگو.';
      setServerError(message);
    } finally {
      setUploadingLogo(false);
    }
  };

  const logoStatus = getBrandLogoStatus(form.logoUrl, form.name, form.slug);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#52565e]">
          مدیریت برندهای معتبر فروشگاه، لوگو، وب‌سایت رسمی و انتخاب برندهای ویژه صفحه اصلی
        </p>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadBrands()}
            icon={<RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
          >
            به‌روزرسانی
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={openCreateModal}
            icon={<Plus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
          >
            افزودن برند
          </Button>
        </div>
      </div>

      <Card padding="md">
        {loading ? (
          <LoadingSkeleton rows={5} />
        ) : unsupported ? (
          <EndpointUnsupportedState
            title="بخش مدیریت برندها در سرور API هنوز فعال نشده است"
            description="رابط مدیریت برندها آماده است، اما مسیر برندها در Backend فعال نشده است."
            endpointHint="GET /api/admin/brands"
            onRetry={() => void loadBrands()}
          />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void loadBrands()} />
        ) : brands.length === 0 ? (
          <EmptyState
            title="هنوز برندی ثبت نشده است"
            description="اولین برند تولیدکننده را به کاتالوگ فروشگاه اضافه کنید."
            icon={<Award className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />}
            action={
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={openCreateModal}
                icon={<Plus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
              >
                افزودن اولین برند
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="border-b border-black/[0.08] text-xs font-medium text-[#52565e]">
                  <th className="py-3 px-3">برند</th>
                  <th className="py-3 px-3">نامک (Slug)</th>
                  <th className="py-3 px-3">ترتیب</th>
                  <th className="py-3 px-3">وب‌سایت رسمی</th>
                  <th className="py-3 px-3">جایگاه نمایش</th>
                  <th className="py-3 px-3">وضعیت</th>
                  <th className="py-3 px-3 text-left">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.06] text-xs">
                {[...brands]
                  .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
                  .map((brand) => {
                  const rowLogoStatus = getBrandLogoStatus(brand.logoUrl, brand.name, brand.slug);
                  const rowLogoLabel =
                    rowLogoStatus === 'custom'
                      ? 'تصویر سفارشی'
                      : rowLogoStatus === 'builtin'
                        ? 'لوگوی پیش‌فرض فروشگاه'
                        : 'بدون لوگو';
                  return (
                  <tr key={brand.id} className="hover:bg-[#f7f8fa] transition-colors duration-150">
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-3">
                        <BrandLogoThumb src={brand.logoUrl} name={brand.name} slug={brand.slug} size="sm" />
                        <div className="min-w-0">
                          <p className="font-semibold text-[#111315]">{brand.name}</p>
                          <p className="text-[11px] text-[#52565e]">
                            <span>{brand.labelFa || '—'}</span>
                            <span className="mx-1.5 text-[#9aa0ab]" aria-hidden="true">·</span>
                            <span className="text-[#7c818c]">{rowLogoLabel}</span>
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono text-[#0f49bd]" dir="ltr">
                      {brand.slug}
                    </td>
                    <td className="py-3 px-3 text-[#52565e] tabular-nums-fa">
                      {toPersianDigits(brand.sortOrder ?? 1)}
                    </td>
                    <td className="py-3 px-3 text-[#52565e]" dir="ltr">
                      {brand.websiteUrl ? (
                        <a
                          href={brand.websiteUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-[#0f49bd] hover:underline"
                        >
                          <span className="truncate max-w-[180px]">{brand.websiteUrl}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                        </a>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {brand.isFeatured ? (
                        <StatusTag tone="warning" icon={<Star className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />}>
                          برند ویژه
                        </StatusTag>
                      ) : (
                        <span className="text-[#7c818c]">عادی</span>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {brand.isActive ? (
                        <StatusTag tone="success">فعال</StatusTag>
                      ) : (
                        <StatusTag tone="neutral">غیرفعال</StatusTag>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-left">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          to={`/brands/${encodeURIComponent(brand.slug)}`}
                          className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-lg border border-black/[0.1] bg-white hover:bg-[#f6f6f7] text-xs font-medium text-[#0f49bd] transition-colors duration-150"
                        >
                          <Globe className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                          <span>صفحه و سئو</span>
                        </Link>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => openEditModal(brand)}
                          aria-label={`ویرایش برند ${brand.name}`}
                          icon={<Edit3 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
                        >
                          ویرایش
                        </Button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(brand)}
                          aria-label={`حذف برند ${brand.name}`}
                          className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-[#52565e] hover:bg-[#fef3f2] hover:text-[#b42318] transition-colors duration-150"
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'ویرایش اطلاعات برند' : 'افزودن برند جدید'}
        subtitle="ثبت نام، نامک یکتا، لوگو و تنظیم نمایش در ویترین برندهای ویژه"
        maxWidthClass="max-w-lg"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalOpen(false)}
              disabled={saving}
            >
              انصراف
            </Button>
            <Button type="submit" form="brand-form" variant="primary" loading={saving}>
              {editingId ? 'ذخیره برند' : 'ثبت برند'}
            </Button>
          </>
        }
      >
        <form id="brand-form" onSubmit={handleSave} className="space-y-4">
          {serverError && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-[#fef3f2] border border-[#fecaca] text-xs font-medium text-[#b42318]"
            >
              {serverError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="brand-name" className="block text-xs font-medium text-[#111315] mb-1.5">
                نام انگلیسی برند *
              </label>
              <input
                id="brand-name"
                type="text"
                dir="ltr"
                value={form.name}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm((p) => ({
                    ...p,
                    name: val,
                    slug: !slugTouched ? slugifyProductId(val) : p.slug,
                  }));
                }}
                placeholder="Apple"
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
              {formErrors.name && <p className="mt-1 text-xs text-[#b42318]">{formErrors.name}</p>}
            </div>

            <div>
              <label htmlFor="brand-label-fa" className="block text-xs font-medium text-[#111315] mb-1.5">
                نام فارسی برند
              </label>
              <input
                id="brand-label-fa"
                type="text"
                value={form.labelFa || ''}
                onChange={(e) => setForm((p) => ({ ...p, labelFa: e.target.value }))}
                placeholder="اپل"
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
            </div>

            <div>
              <label htmlFor="brand-slug" className="block text-xs font-medium text-[#111315] mb-1.5">
                نامک یکتا (Slug) *
              </label>
              <input
                id="brand-slug"
                type="text"
                dir="ltr"
                value={form.slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setForm((p) => ({ ...p, slug: slugifyProductId(e.target.value) }));
                }}
                placeholder="apple"
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] font-mono text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
              {formErrors.slug && <p className="mt-1 text-xs text-[#b42318]">{formErrors.slug}</p>}
            </div>

            <div>
              <label htmlFor="brand-sort" className="block text-xs font-medium text-[#111315] mb-1.5">
                ترتیب نمایش
              </label>
              <input
                id="brand-sort"
                type="number"
                dir="ltr"
                value={form.sortOrder}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    sortOrder: Math.floor(Number(toEnglishDigits(e.target.value)) || 0),
                  }))
                }
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] text-xs text-[#111315] tabular-nums-fa focus:outline-none focus:border-[#0f49bd]"
              />
              {formErrors.sortOrder && (
                <p className="mt-1 text-xs text-[#b42318]">{formErrors.sortOrder}</p>
              )}
            </div>

            <div className="sm:col-span-2 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="brand-logo" className="block text-xs font-medium text-[#111315]">
                  آدرس تصویر لوگو (اختیاری)
                </label>
                <div className="flex items-center gap-2">
                  {Boolean(form.logoUrl?.trim()) && (
                    <button
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, logoUrl: '' }))}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#52565e] hover:text-[#111315] transition-colors duration-150"
                    >
                      <RotateCcw className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                      <span>حذف تصویر سفارشی</span>
                    </button>
                  )}
                  <label className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border border-black/[0.12] bg-white hover:bg-[#f6f6f7] text-[11px] font-medium text-[#111315] cursor-pointer transition-colors duration-150">
                    <Upload className="h-3 w-3 text-[#52565e]" strokeWidth={1.5} aria-hidden="true" />
                    <span>{uploadingLogo ? 'در حال آپلود...' : 'آپلود تصویر'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      onChange={(e) => void handleLogoUpload(e)}
                      disabled={uploadingLogo}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

              <input
                id="brand-logo"
                type="text"
                dir="ltr"
                value={form.logoUrl || ''}
                onChange={(e) => setForm((p) => ({ ...p, logoUrl: e.target.value }))}
                placeholder="https://example.com/logo.png"
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] font-mono text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />

              <div className="flex items-center gap-3 p-3 rounded-lg bg-[#f6f6f7] border border-black/[0.08]">
                <BrandLogoThumb
                  src={form.logoUrl}
                  name={form.name || 'BR'}
                  slug={form.slug}
                  size="lg"
                />
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-medium text-[#111315]">
                    {logoStatus === 'custom'
                      ? 'پیش‌نمایش تصویر سفارشی'
                      : logoStatus === 'builtin'
                        ? 'لوگوی پیش‌فرض فروشگاه فعال است'
                        : 'لوگویی برای این برند ثبت نشده است'}
                  </p>
                  <p className="text-[11px] leading-5 text-[#52565e]">
                    {logoStatus === 'custom'
                      ? 'این تصویر به‌جای لوگوی پیش‌فرض در فروشگاه نمایش داده می‌شود.'
                      : logoStatus === 'builtin'
                        ? 'فروشگاه برای برندهای شناخته‌شده این لوگوی داخلی را نمایش می‌دهد. تنها در صورت نیاز به جایگزینی، نشانی تصویر سفارشی وارد یا آپلود کنید.'
                        : 'نشانی تصویر یا فایل SVG/PNG لوگو را وارد یا آپلود کنید تا در صفحه برندهای فروشگاه نمایش داده شود.'}
                  </p>
                </div>
              </div>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="brand-web" className="block text-xs font-medium text-[#111315] mb-1.5">
                وب‌سایت رسمی
              </label>
              <input
                id="brand-web"
                type="url"
                dir="ltr"
                value={form.websiteUrl || ''}
                onChange={(e) => setForm((p) => ({ ...p, websiteUrl: e.target.value }))}
                placeholder="https://www.apple.com"
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
            </div>

            <div>
              <label htmlFor="brand-logo-alt" className="block text-xs font-medium text-[#111315] mb-1.5">
                متن جایگزین لوگو (Alt Text)
              </label>
              <input
                id="brand-logo-alt"
                type="text"
                value={form.logoAlt || ''}
                onChange={(e) => setForm((p) => ({ ...p, logoAlt: e.target.value }))}
                placeholder="لوگوی رسمی برند اپل"
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
            </div>

            <div>
              <label htmlFor="brand-seo-title" className="block text-xs font-medium text-[#111315] mb-1.5">
                عنوان سئو صفحه برند
              </label>
              <input
                id="brand-seo-title"
                type="text"
                value={form.seoTitle || ''}
                onChange={(e) => setForm((p) => ({ ...p, seoTitle: e.target.value }))}
                placeholder="خرید گوشی اپل با گارانتی معتبر"
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="brand-seo-desc" className="block text-xs font-medium text-[#111315] mb-1.5">
                توضیحات متا صفحه برند
              </label>
              <input
                id="brand-seo-desc"
                type="text"
                value={form.seoDescription || ''}
                onChange={(e) => setForm((p) => ({ ...p, seoDescription: e.target.value }))}
                placeholder="قیمت روز و خرید انواع گوشی برند با گارانتی ۱۸ ماهه از فروشگاه موبایل امیر"
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
            </div>

            <div className="sm:col-span-2 pt-2 border-t border-black/[0.06] space-y-2">
              <SwitchToggle
                id="brand-featured"
                checked={form.isFeatured}
                onChange={(val) => setForm((p) => ({ ...p, isFeatured: val }))}
                label="برند ویژه"
                description="نمایش برجسته برند در ویترین صفحه اول فروشگاه"
              />
              <SwitchToggle
                id="brand-active"
                checked={form.isActive}
                onChange={(val) => setForm((p) => ({ ...p, isActive: val }))}
                label="وضعیت فعال"
              />
            </div>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
        loading={deleting}
        title="حذف برند"
        description={`آیا از حذف برند «${deleteTarget?.labelFa || deleteTarget?.name || ''}» اطمینان دارید؟`}
        confirmLabel="حذف برند"
      />
    </div>
  );
}
