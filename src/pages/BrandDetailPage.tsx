import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  Package,
  Save,
  Sparkles,
} from 'lucide-react';
import { adminApi } from '../services/adminApi';
import { ApiError } from '../services/apiClient';
import { useRouter } from '../router';
import { useToast } from '../context/ToastContext';
import { useSeo } from '../context/SeoContext';
import { usePageSeo } from '../hooks/usePageSeo';
import { formatToman, toPersianDigits } from '../utils/formatters';
import {
  analyzeEntitySeo,
  buildBrandCollectionSchema,
  buildBrandSeoUrl,
  normalizeCleanSlug,
} from '../utils/seo';
import type { BrandInput, BrandItem, Product } from '../types/admin';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Textarea } from '../components/ui/Textarea';
import { StatusTag } from '../components/ui/StatusBadge';
import { ErrorState, LoadingSkeleton } from '../components/ui/StateViews';
import { BrandLogoThumb } from '../components/catalog/BrandLogoMark';
import { ProductThumb } from '../components/ui/ProductThumb';
import { SocialMetaPreview } from '../components/seo/SocialMetaPreview';

export function BrandDetailPage({ slug }: { slug: string }) {
  const { navigate } = useRouter();
  const { pushToast } = useToast();
  const { seoConfig } = useSeo();

  const [brand, setBrand] = useState<BrandItem | null>(null);
  const [brandProducts, setBrandProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const [form, setForm] = useState<BrandInput>({
    name: '',
    labelFa: '',
    slug: '',
    logoUrl: '',
    logoAlt: '',
    websiteUrl: '',
    descriptionFa: '',
    seoTitle: '',
    seoDescription: '',
    seoContentFa: '',
    canonicalUrl: '',
    noIndex: false,
    isFeatured: false,
    isActive: true,
    sortOrder: 0,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [brandsRes, productsRes] = await Promise.all([
        adminApi.listBrands(),
        adminApi.listProducts({ page: 1, pageSize: 120 }),
      ]);
      const brands = Array.isArray(brandsRes.brands) ? brandsRes.brands : [];
      const decoded = decodeURIComponent(slug).toLowerCase();
      const matched =
        brands.find(
          (b) =>
            b.slug.toLowerCase() === decoded ||
            b.id.toLowerCase() === decoded ||
            b.name.toLowerCase() === decoded
        ) || null;

      if (!matched) {
        setBrand(null);
        setBrandProducts([]);
        setError('برند مورد نظر در کاتالوگ فروشگاه یافت نشد.');
        return;
      }

      setBrand(matched);
      setForm({
        id: matched.id,
        name: matched.name,
        labelFa: matched.labelFa || '',
        slug: matched.slug,
        logoUrl: matched.logoUrl || '',
        logoAlt: matched.logoAlt || `لوگوی رسمی برند ${matched.labelFa || matched.name}`,
        websiteUrl: matched.websiteUrl || '',
        descriptionFa: matched.descriptionFa || '',
        seoTitle: matched.seoTitle || `خرید گوشی ${matched.labelFa || matched.name} با گارانتی معتبر`,
        seoDescription:
          matched.seoDescription ||
          `مشاهده قیمت روز، مشخصات و خرید انواع گوشی ${matched.labelFa || matched.name} با گارانتی ۱۸ ماهه از فروشگاه موبایل امیر.`,
        seoContentFa: matched.seoContentFa || '',
        canonicalUrl: matched.canonicalUrl || '',
        noIndex: Boolean(matched.noIndex),
        isFeatured: matched.isFeatured,
        isActive: matched.isActive,
        sortOrder: matched.sortOrder,
      });

      const matchingProducts = productsRes.items.filter(
        (p) =>
          p.brand.toLowerCase() === matched.name.toLowerCase() ||
          p.brand.toLowerCase() === matched.slug.toLowerCase() ||
          (matched.labelFa && p.brand.toLowerCase() === matched.labelFa.toLowerCase())
      );
      setBrandProducts(matchingProducts);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'خطا در دریافت اطلاعات صفحه برند.');
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const storefrontBrandUrl = useMemo(() => {
    if (!brand) return seoConfig.canonicalBaseUrl;
    return buildBrandSeoUrl(
      {
        slug: form.slug || brand.slug,
        name: form.name || brand.name,
        canonicalUrl: form.canonicalUrl,
      },
      seoConfig.canonicalBaseUrl
    );
  }, [brand, form.canonicalUrl, form.name, form.slug, seoConfig.canonicalBaseUrl]);

  const collectionSchema = useMemo(() => {
    if (!brand) return null;
    return buildBrandCollectionSchema(
      {
        ...brand,
        name: form.name || brand.name,
        labelFa: form.labelFa || '',
        slug: form.slug || brand.slug,
        logoUrl: form.logoUrl || '',
        websiteUrl: form.websiteUrl || '',
        descriptionFa: form.descriptionFa,
        seoTitle: form.seoTitle,
        seoDescription: form.seoDescription,
        canonicalUrl: form.canonicalUrl,
      },
      brandProducts,
      seoConfig.canonicalBaseUrl
    );
  }, [brand, brandProducts, form, seoConfig.canonicalBaseUrl]);

  usePageSeo({
    title: form.seoTitle || `صفحه برند ${brand?.labelFa || brand?.name || slug}`,
    description: form.seoDescription || form.descriptionFa,
    canonicalUrl: storefrontBrandUrl,
    ogImage: form.logoUrl || seoConfig.defaultOgImage,
    noIndex: Boolean(form.noIndex),
    breadcrumbs: [
      { label: 'پیشخوان', to: '/' },
      { label: 'برندها', to: '/brands' },
      { label: brand?.labelFa || brand?.name || slug },
    ],
    schemas: collectionSchema ? [collectionSchema] : undefined,
  });

  const seoHealth = useMemo(
    () =>
      analyzeEntitySeo({
        title: form.seoTitle,
        description: form.seoDescription,
        slug: form.slug,
        imageAlt: form.logoAlt,
        hasImage: Boolean(form.logoUrl),
        canonicalUrl: form.canonicalUrl,
      }),
    [form]
  );

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!brand) return;
    setSaving(true);
    try {
      const { brand: updated } = await adminApi.saveBrand({
        ...form,
        id: brand.id,
        slug: normalizeCleanSlug(form.slug || form.name) || brand.slug,
      });
      setBrand(updated);
      pushToast({
        tone: 'success',
        title: 'اطلاعات صفحه اختصاصی و سئوی برند با موفقیت ذخیره شد.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: err instanceof ApiError ? err.message : 'ذخیره اطلاعات برند ناموفق بود.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateAi = async () => {
    if (!brand) return;
    setGeneratingAi(true);
    try {
      const { seo: generated } = await adminApi.generateAiSeoContent({
        targetType: 'brand',
        nameFa: form.labelFa || form.name,
        nameEn: form.name,
        existingDescription: form.descriptionFa,
        slug: form.slug,
      });
      setForm((prev) => ({
        ...prev,
        seoTitle: generated.seoTitle,
        seoDescription: generated.seoDescription,
        seoContentFa: generated.seoContentFa,
        logoAlt: generated.imageAlt || prev.logoAlt,
      }));
      pushToast({
        tone: 'success',
        title: 'متن سئو و متاتگ‌های صفحه برند با هوش مصنوعی تولید شد.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: err instanceof ApiError ? err.message : 'تولید محتوای هوش مصنوعی با خطا مواجه شد.',
      });
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(storefrontBrandUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1500);
    } catch {
      pushToast({ tone: 'error', title: 'امکان کپی خودکار وجود ندارد.' });
    }
  };

  if (loading) {
    return (
      <Card padding="lg">
        <LoadingSkeleton rows={6} />
      </Card>
    );
  }

  if (error || !brand) {
    return (
      <ErrorState
        message={error || 'برند یافت نشد.'}
        onRetry={() => void loadData()}
      />
    );
  }

  const inStockCount = brandProducts.filter((p) => p.inStock && p.stockCount > 0).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <BrandLogoThumb
            src={form.logoUrl}
            name={form.logoAlt || form.name}
            slug={form.slug}
            size="lg"
          />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-semibold text-[#111315]">
                صفحه اختصاصی برند {form.labelFa || form.name}
              </h1>
              <StatusTag tone={form.noIndex ? 'warning' : 'success'}>
                {form.noIndex ? 'NoIndex' : 'قابل ایندکس'}
              </StatusTag>
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-[#52565e]">
              <span className="font-mono" dir="ltr">
                {storefrontBrandUrl}
              </span>
              <button
                type="button"
                onClick={() => void handleCopyUrl()}
                className="inline-flex items-center gap-1 text-[#0f49bd] hover:underline"
              >
                {copiedUrl ? (
                  <Check className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                ) : (
                  <Copy className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                )}
                کپی آدرس
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => navigate('/brands')}
            icon={<ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
          >
            همه برندها
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={generatingAi}
            onClick={() => void handleGenerateAi()}
            icon={<Sparkles className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
          >
            تولید سئوی برند با AI
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card padding="md">
          <p className="text-xs text-[#7c818c]">امتیاز سلامت سئو برند</p>
          <p className="text-xl font-semibold text-[#111315] mt-1 tabular-nums-fa">
            {toPersianDigits(seoHealth.score)} از ۱۰۰
          </p>
        </Card>
        <Card padding="md">
          <p className="text-xs text-[#7c818c]">محصولات ثبت‌شده این برند</p>
          <p className="text-xl font-semibold text-[#111315] mt-1 tabular-nums-fa">
            {toPersianDigits(brandProducts.length)} محصول
          </p>
        </Card>
        <Card padding="md">
          <p className="text-xs text-[#7c818c]">کالاهای موجود و آماده فروش</p>
          <p className="text-xl font-semibold text-[#027a48] mt-1 tabular-nums-fa">
            {toPersianDigits(inStockCount)} محصول
          </p>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={(e) => void handleSave(e)} className="lg:col-span-7 space-y-5">
          <Card padding="lg" className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#111315]">
                بهینه‌سازی سئو و محتوای صفحه برند
              </h2>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                loading={saving}
                icon={<Save className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
              >
                ذخیره تنظیمات برند
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="نام انگلیسی برند"
                dir="ltr"
                className="font-mono text-left"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
              <Input
                label="عنوان فارسی برند"
                value={form.labelFa || ''}
                onChange={(e) => setForm({ ...form, labelFa: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="آدرس اختصاصی برند (Slug)"
                dir="ltr"
                className="font-mono text-left"
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                hint="نشانی فروشگاه: /brand/apple"
                required
              />
              <Input
                label="متن جایگزین لوگوی برند (Logo Alt)"
                value={form.logoAlt || ''}
                onChange={(e) => setForm({ ...form, logoAlt: e.target.value })}
              />
            </div>

            <Input
              label="عنوان سئو صفحه برند (Meta Title)"
              value={form.seoTitle || ''}
              onChange={(e) => setForm({ ...form, seoTitle: e.target.value })}
            />

            <Textarea
              label="توضیحات متا صفحه برند (Meta Description)"
              rows={2}
              value={form.seoDescription || ''}
              onChange={(e) => setForm({ ...form, seoDescription: e.target.value })}
            />

            <Input
              label="آدرس کانونیکال اختصاصی (Canonical URL - اختیاری)"
              dir="ltr"
              className="font-mono text-left"
              placeholder={storefrontBrandUrl}
              value={form.canonicalUrl || ''}
              onChange={(e) => setForm({ ...form, canonicalUrl: e.target.value })}
            />

            <Textarea
              label="معرفی کوتاه برند (نمایش بالای صفحه برند)"
              rows={2}
              value={form.descriptionFa || ''}
              onChange={(e) => setForm({ ...form, descriptionFa: e.target.value })}
            />

            <Textarea
              label="محتوای جامع سئویی پایین صفحه برند"
              rows={5}
              value={form.seoContentFa || ''}
              onChange={(e) => setForm({ ...form, seoContentFa: e.target.value })}
            />

            <label className="flex items-center gap-2 text-xs text-[#52565e] cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.noIndex)}
                onChange={(e) => setForm({ ...form, noIndex: e.target.checked })}
                className="h-4 w-4 rounded border-black/20 accent-[#0f49bd]"
              />
              <span>جلوگیری از ایندکس شدن صفحه این برند (NoIndex)</span>
            </label>
          </Card>
        </form>

        <div className="lg:col-span-5 space-y-5">
          <SocialMetaPreview
            seoTitle={form.seoTitle || form.labelFa || form.name}
            seoDescription={form.seoDescription || form.descriptionFa || ''}
            pageUrl={storefrontBrandUrl}
            ogImage={form.logoUrl || seoConfig.defaultOgImage}
            siteName={seoConfig.organization.nameFa}
          />

          <Card padding="lg" className="space-y-3">
            <h3 className="text-xs font-semibold text-[#111315]">
              چک‌لیست سئو صفحه برند
            </h3>
            <ul className="space-y-2 text-xs">
              {seoHealth.issues.map((issue) => (
                <li
                  key={issue.id}
                  className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#f6f6f7] border border-black/[0.06]"
                >
                  <span className="text-[#52565e]">{issue.message}</span>
                  <StatusTag
                    tone={
                      issue.severity === 'ok'
                        ? 'success'
                        : issue.severity === 'warning'
                          ? 'warning'
                          : 'danger'
                    }
                  >
                    {issue.severity === 'ok' ? 'تایید' : issue.severity === 'warning' ? 'بهبود' : 'خطا'}
                  </StatusTag>
                </li>
              ))}
            </ul>
          </Card>

          {collectionSchema && (
            <Card padding="lg" className="space-y-2">
              <h3 className="text-xs font-semibold text-[#111315]">
                داده‌های ساختاریافته صفحه برند (CollectionPage + Brand JSON-LD)
              </h3>
              <pre
                dir="ltr"
                className="p-3 rounded-xl bg-[#f6f6f7] border border-black/[0.08] text-[11px] font-mono text-[#111315] overflow-auto max-h-64"
              >
                {JSON.stringify(collectionSchema, null, 2)}
              </pre>
            </Card>
          )}
        </div>
      </div>

      <Card padding="none">
        <div className="px-5 py-4 border-b border-black/[0.08] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#111315] flex items-center gap-2">
            <Package className="h-4 w-4 text-[#0f49bd]" strokeWidth={1.5} aria-hidden="true" />
            محصولات این برند ({toPersianDigits(brandProducts.length)})
          </h2>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => navigate('/products/new')}
          >
            افزودن محصول جدید
          </Button>
        </div>

        {brandProducts.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#7c818c]">
            هنوز محصولی با برند {brand.labelFa || brand.name} ثبت نشده است.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-[#f6f6f7] text-[#52565e] border-b border-black/[0.08]">
                <tr>
                  <th className="py-2.5 px-4 font-medium">محصول</th>
                  <th className="py-2.5 px-4 font-medium">آدرس اختصاصی</th>
                  <th className="py-2.5 px-4 font-medium">Alt تصویر</th>
                  <th className="py-2.5 px-4 font-medium">قیمت</th>
                  <th className="py-2.5 px-4 font-medium">وضعیت سئو</th>
                  <th className="py-2.5 px-4 font-medium">ویرایش</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.06]">
                {brandProducts.map((p) => (
                  <tr key={p.id} className="hover:bg-[#f6f6f7]/60">
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <ProductThumb src={p.image} alt={p.imageAlt || p.nameFa} />
                        <span className="font-medium text-[#111315]">{p.nameFa}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[#52565e]" dir="ltr">
                      /product/{p.slug || p.id}
                    </td>
                    <td className="py-2.5 px-4">
                      {p.imageAlt ? (
                        <StatusTag tone="success">دارد</StatusTag>
                      ) : (
                        <StatusTag tone="warning">خالی</StatusTag>
                      )}
                    </td>
                    <td className="py-2.5 px-4 tabular-nums-fa font-medium">
                      {formatToman(p.price)}
                    </td>
                    <td className="py-2.5 px-4">
                      <StatusTag tone={p.seoTitle && p.seoDescription ? 'success' : 'warning'}>
                        {p.seoTitle && p.seoDescription ? 'تکمیل' : 'ناقص'}
                      </StatusTag>
                    </td>
                    <td className="py-2.5 px-4">
                      <button
                        type="button"
                        onClick={() => navigate(`/products/${encodeURIComponent(p.id)}/edit`)}
                        className="inline-flex items-center gap-1 text-[#0f49bd] hover:underline font-medium"
                      >
                        <span>ویرایش سئو</span>
                        <ExternalLink className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
