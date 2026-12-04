import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Copy, Sparkles } from 'lucide-react';
import { adminApi } from '../../services/adminApi';
import { ApiError } from '../../services/apiClient';
import { useToast } from '../../context/ToastContext';
import { useSeo } from '../../context/SeoContext';
import { buildBrandSeoUrl, buildCategorySeoUrl, buildProductSeoUrl } from '../../utils/seo';
import type {
  BrandItem,
  CategoryItem,
  CmsPost,
  Product,
  SeoGeneratedContent,
  SeoTargetType,
} from '../../types/admin';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Select } from '../ui/Select';
import { Input } from '../ui/Input';
import { Textarea } from '../ui/Textarea';
import { SocialMetaPreview } from './SocialMetaPreview';

export function SeoAiStudioTab() {
  const { pushToast } = useToast();
  const { seoConfig } = useSeo();

  const [targetType, setTargetType] = useState<SeoTargetType>('product');
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [brands, setBrands] = useState<BrandItem[]>([]);
  const [posts, setPosts] = useState<CmsPost[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [loadingEntities, setLoadingEntities] = useState(true);

  const [generating, setGenerating] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generated, setGenerated] = useState<SeoGeneratedContent | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadEntities = useCallback(async () => {
    setLoadingEntities(true);
    try {
      const [pRes, cRes, bRes, postRes] = await Promise.allSettled([
        adminApi.listProducts({ page: 1, pageSize: 100 }),
        adminApi.listCategories(),
        adminApi.listBrands(),
        adminApi.listCmsPosts(),
      ]);
      const pList = pRes.status === 'fulfilled' ? pRes.value.items : [];
      const cList = cRes.status === 'fulfilled' ? cRes.value.categories : [];
      const bList = bRes.status === 'fulfilled' ? bRes.value.brands : [];
      const postList = postRes.status === 'fulfilled' ? postRes.value.posts : [];

      setProducts(pList);
      setCategories(cList);
      setBrands(bList);
      setPosts(postList);
      if (pList[0]) setSelectedId(pList[0].id);
    } finally {
      setLoadingEntities(false);
    }
  }, []);

  useEffect(() => {
    void loadEntities();
  }, [loadEntities]);

  const entityOptions = useMemo(() => {
    if (targetType === 'product') {
      return products.map((p) => ({ value: p.id, label: `${p.nameFa} (${p.brand})` }));
    }
    if (targetType === 'category') {
      return categories.map((c) => ({ value: c.id, label: c.label }));
    }
    if (targetType === 'brand') {
      return brands.map((b) => ({ value: b.id, label: b.labelFa || b.name }));
    }
    return posts.map((p) => ({ value: p.id, label: p.titleFa }));
  }, [brands, categories, posts, products, targetType]);

  useEffect(() => {
    if (entityOptions.length > 0 && !entityOptions.some((o) => o.value === selectedId)) {
      setSelectedId(entityOptions[0].value);
    }
  }, [entityOptions, selectedId]);

  const selectedEntity = useMemo(() => {
    if (targetType === 'product') return products.find((p) => p.id === selectedId) || null;
    if (targetType === 'category') return categories.find((c) => c.id === selectedId) || null;
    if (targetType === 'brand') return brands.find((b) => b.id === selectedId) || null;
    return posts.find((p) => p.id === selectedId) || null;
  }, [brands, categories, posts, products, selectedId, targetType]);

  const handleGenerate = async () => {
    if (!selectedEntity) return;
    setGenerating(true);
    setError(null);
    try {
      let payload;
      if (targetType === 'product') {
        const p = selectedEntity as Product;
        payload = {
          targetType: 'product' as const,
          nameFa: p.nameFa,
          nameEn: p.nameEn,
          brand: p.brand,
          category: p.category,
          specsSummary: [p.specs?.chipset, p.specs?.ram, p.specs?.storageDefault, p.specs?.camera]
            .filter(Boolean)
            .join(' | '),
          existingDescription: p.descriptionFa || '',
          slug: p.slug || p.id,
          price: p.price,
        };
      } else if (targetType === 'category') {
        const c = selectedEntity as CategoryItem;
        payload = {
          targetType: 'category' as const,
          nameFa: c.label,
          nameEn: c.titleEn,
          existingDescription: c.descriptionFa,
          slug: c.slug,
        };
      } else if (targetType === 'brand') {
        const b = selectedEntity as BrandItem;
        payload = {
          targetType: 'brand' as const,
          nameFa: b.labelFa || b.name,
          nameEn: b.name,
          existingDescription: b.descriptionFa || '',
          slug: b.slug,
        };
      } else {
        const post = selectedEntity as CmsPost;
        payload = {
          targetType: 'post' as const,
          nameFa: post.titleFa,
          category: post.categoryFa,
          existingDescription: post.excerptFa || post.contentFa?.slice(0, 300),
          slug: post.slug,
        };
      }

      const { seo: result } = await adminApi.generateAiSeoContent(payload);
      setGenerated(result);
      pushToast({
        tone: 'success',
        title: 'بسته کامل محتوای سئو و شبکه‌های اجتماعی تولید شد.',
      });
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'تولید محتوای سئویی ناموفق بود. لطفاً اتصال سرویس هوش مصنوعی سرور را بررسی کنید.';
      setError(msg);
      pushToast({ tone: 'error', title: msg });
    } finally {
      setGenerating(false);
    }
  };

  const handleApplyToEntity = async () => {
    if (!selectedEntity || !generated) return;
    setApplying(true);
    try {
      if (targetType === 'product') {
        const p = selectedEntity as Product;
        await adminApi.updateProduct(p.id, {
          seoTitle: generated.seoTitle,
          seoDescription: generated.seoDescription,
          seoContentFa: generated.seoContentFa,
          ogTitle: generated.ogTitle,
          ogDescription: generated.ogDescription,
          twitterTitle: generated.twitterTitle,
          twitterDescription: generated.twitterDescription,
          imageAlt: generated.imageAlt,
        });
      } else if (targetType === 'category') {
        const c = selectedEntity as CategoryItem;
        await adminApi.updateCategory(c.id, {
          label: c.label,
          titleEn: c.titleEn,
          slug: c.slug,
          subtitle: c.subtitle,
          descriptionFa: c.descriptionFa,
          iconName: c.iconName,
          parentId: c.parentId,
          image: c.image,
          imageAlt: generated.imageAlt,
          seoTitle: generated.seoTitle,
          seoDescription: generated.seoDescription,
          seoContentFa: generated.seoContentFa,
          isActive: c.isActive,
          sortOrder: c.sortOrder,
        });
      } else if (targetType === 'brand') {
        const b = selectedEntity as BrandItem;
        await adminApi.saveBrand({
          id: b.id,
          name: b.name,
          labelFa: b.labelFa,
          slug: b.slug,
          logoUrl: b.logoUrl,
          logoAlt: generated.imageAlt,
          websiteUrl: b.websiteUrl,
          descriptionFa: b.descriptionFa,
          seoTitle: generated.seoTitle,
          seoDescription: generated.seoDescription,
          seoContentFa: generated.seoContentFa,
          isFeatured: b.isFeatured,
          isActive: b.isActive,
          sortOrder: b.sortOrder,
        });
      } else {
        const post = selectedEntity as CmsPost;
        await adminApi.saveCmsPost(
          {
            titleFa: post.titleFa,
            slug: post.slug,
            categoryFa: post.categoryFa,
            excerptFa: post.excerptFa,
            contentFa: post.contentFa,
            coverImage: post.coverImage,
            coverImageAlt: generated.imageAlt,
            seoTitle: generated.seoTitle,
            seoDescription: generated.seoDescription,
            canonicalUrl: post.canonicalUrl,
            status: post.status,
          },
          post.id
        );
      }
      pushToast({
        tone: 'success',
        title: 'محتوای سئو با موفقیت روی آیتم انتخاب‌شده ذخیره شد.',
      });
      void loadEntities();
    } catch (err) {
      pushToast({
        tone: 'error',
        title: err instanceof ApiError ? err.message : 'ذخیره خودکار سئو روی سرور با خطا مواجه شد.',
      });
    } finally {
      setApplying(false);
    }
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      pushToast({ tone: 'error', title: 'کپی خودکار توسط مرورگر مسدود شد.' });
    }
  };

  const previewUrl = useMemo(() => {
    if (!selectedEntity) return seoConfig.canonicalBaseUrl;
    if (targetType === 'product') return buildProductSeoUrl(selectedEntity as Product, seoConfig.canonicalBaseUrl);
    if (targetType === 'category') return buildCategorySeoUrl(selectedEntity as CategoryItem, seoConfig.canonicalBaseUrl);
    if (targetType === 'brand') return buildBrandSeoUrl(selectedEntity as BrandItem, seoConfig.canonicalBaseUrl);
    return `${seoConfig.canonicalBaseUrl}/blog/${(selectedEntity as CmsPost).slug}`;
  }, [selectedEntity, seoConfig.canonicalBaseUrl, targetType]);

  return (
    <div className="space-y-6">
      <Card padding="lg" className="space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-[#111315] flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#0f49bd]" strokeWidth={1.5} aria-hidden="true" />
            تولید محتوای سئویی هوشمند برای محصولات، دسته‌بندی‌ها و برندها
          </h2>
          <p className="text-xs text-[#7c818c] mt-1">
            بر اساس مشخصات فنی و قیمت واقعی محصول یا دسته‌بندی، عنوان متا، توضیحات سئو، متن تخصصی معرفی صفحه، تگ‌های Open Graph، Twitter Card و Alt تصویر تولید می‌شود.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-3">
            <Select
              label="نوع صفحه هدف"
              value={targetType}
              onChange={(e) => {
                setTargetType(e.target.value as SeoTargetType);
                setGenerated(null);
              }}
              options={[
                { value: 'product', label: 'محصول' },
                { value: 'category', label: 'دسته‌بندی' },
                { value: 'brand', label: 'صفحه برند' },
                { value: 'post', label: 'مقاله وبلاگ' },
              ]}
            />
          </div>
          <div className="md:col-span-6">
            <Select
              label="انتخاب آیتم از کاتالوگ"
              value={selectedId}
              disabled={loadingEntities || entityOptions.length === 0}
              onChange={(e) => {
                setSelectedId(e.target.value);
                setGenerated(null);
              }}
              options={
                entityOptions.length > 0
                  ? entityOptions
                  : [{ value: '', label: loadingEntities ? 'در حال دریافت...' : 'موردی یافت نشد' }]
              }
            />
          </div>
          <div className="md:col-span-3">
            <Button
              type="button"
              variant="primary"
              className="w-full"
              loading={generating}
              disabled={!selectedEntity}
              onClick={() => void handleGenerate()}
              icon={<Sparkles className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />}
            >
              تولید بسته سئو با AI
            </Button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-[#fef3f2] border border-[#b42318]/20 text-xs text-[#b42318]">
            {error}
          </div>
        )}
      </Card>

      {generated && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card padding="lg" className="lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#111315]">خروجی پیشنهادی قابل ویرایش</h3>
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={applying}
                onClick={() => void handleApplyToEntity()}
              >
                اعمال و ذخیره روی آیتم
              </Button>
            </div>

            <Input
              label="عنوان سئو (Meta Title)"
              value={generated.seoTitle}
              onChange={(e) => setGenerated({ ...generated, seoTitle: e.target.value })}
            />
            <Textarea
              label="توضیحات متا (Meta Description)"
              rows={2}
              value={generated.seoDescription}
              onChange={(e) => setGenerated({ ...generated, seoDescription: e.target.value })}
            />
            <Textarea
              label="محتوای سئویی پایین صفحه (برای محصول یا دسته‌بندی)"
              rows={5}
              value={generated.seoContentFa}
              onChange={(e) => setGenerated({ ...generated, seoContentFa: e.target.value })}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="متن جایگزین تصویر (Image Alt)"
                value={generated.imageAlt}
                onChange={(e) => setGenerated({ ...generated, imageAlt: e.target.value })}
              />
              <Input
                label="نامک استاندارد پیشنهادی (Slug)"
                dir="ltr"
                className="font-mono text-left"
                value={generated.suggestedSlug}
                onChange={(e) => setGenerated({ ...generated, suggestedSlug: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="عنوان Open Graph"
                value={generated.ogTitle}
                onChange={(e) => setGenerated({ ...generated, ogTitle: e.target.value })}
              />
              <Input
                label="عنوان Twitter Card"
                value={generated.twitterTitle}
                onChange={(e) => setGenerated({ ...generated, twitterTitle: e.target.value })}
              />
            </div>

            {generated.focusKeywords.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#52565e]">کلمات کلیدی کانونی</span>
                  <button
                    type="button"
                    onClick={() => void handleCopy('kw', generated.focusKeywords.join('، '))}
                    className="inline-flex items-center gap-1 text-[11px] text-[#0f49bd] hover:underline"
                  >
                    {copiedKey === 'kw' ? (
                      <Check className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                    ) : (
                      <Copy className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                    )}
                    کپی کلمات کلیدی
                  </button>
                </div>
                <p className="text-xs text-[#52565e] p-2.5 rounded-lg bg-[#f6f6f7] border border-black/[0.08]">
                  {generated.focusKeywords.join(' • ')}
                </p>
              </div>
            )}
          </Card>

          <div className="lg:col-span-5">
            <SocialMetaPreview
              seoTitle={generated.seoTitle}
              seoDescription={generated.seoDescription}
              pageUrl={previewUrl}
              ogTitle={generated.ogTitle}
              ogDescription={generated.ogDescription}
              twitterTitle={generated.twitterTitle}
              twitterDescription={generated.twitterDescription}
              ogImage={
                targetType === 'product'
                  ? (selectedEntity as Product | null)?.image
                  : seoConfig.defaultOgImage
              }
            />
          </div>
        </div>
      )}
    </div>
  );
}
