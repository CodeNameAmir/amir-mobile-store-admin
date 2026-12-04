import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Activity,
  BarChart2,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Globe,
  Link2,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useSeo } from '../context/SeoContext';
import { useToast } from '../context/ToastContext';
import { useRouter } from '../router';
import { toPersianDigits } from '../utils/formatters';
import {
  buildOrganizationSchema,
  createDefaultRobotsTxt,
} from '../utils/seo';
import type { SeoGlobalConfig, SeoRedirectRule } from '../types/admin';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Textarea } from '../components/ui/Textarea';
import { Select } from '../components/ui/Select';
import { StatusTag } from '../components/ui/StatusBadge';
import { SocialMetaPreview } from '../components/seo/SocialMetaPreview';
import { SeoVitalsAndImagesTab } from '../components/seo/SeoVitalsAndImagesTab';
import { SeoAiStudioTab } from '../components/seo/SeoAiStudioTab';

type SeoTab =
  | 'general'
  | 'sitemap-robots'
  | 'redirects'
  | 'integrations'
  | 'vitals'
  | 'ai-studio';

const TABS: Array<{ id: SeoTab; label: string; icon: typeof Globe }> = [
  { id: 'general', label: 'متا، شبکه اجتماعی و اسکیما', icon: Globe },
  { id: 'sitemap-robots', label: 'Sitemap.xml و Robots.txt', icon: FileCode2 },
  { id: 'redirects', label: 'ریدایرکت‌ها و ۴۰۴', icon: Link2 },
  { id: 'integrations', label: 'سرچ کنسول و آنالیتیکس', icon: BarChart2 },
  { id: 'vitals', label: 'Core Web Vitals و تصاویر', icon: Activity },
  { id: 'ai-studio', label: 'تولید محتوای سئویی AI', icon: Sparkles },
];

export function SeoCenterPage() {
  const { searchParams, navigate } = useRouter();
  const { pushToast } = useToast();
  const {
    seoConfig,
    redirects,
    sitemapXml,
    saving,
    updateSeoConfig,
    saveRedirects,
    generateAndSyncSitemap,
  } = useSeo();

  const initialTab = (searchParams.get('tab') as SeoTab) || 'general';
  const [activeTab, setActiveTab] = useState<SeoTab>(
    TABS.some((t) => t.id === initialTab) ? initialTab : 'general'
  );

  const [draft, setDraft] = useState<SeoGlobalConfig>(seoConfig);
  const [noindexText, setNoindexText] = useState(seoConfig.noindexPaths.join('\n'));
  const [sameAsText, setSameAsText] = useState(seoConfig.organization.sameAs.join('\n'));

  const [newFromPath, setNewFromPath] = useState('');
  const [newToPath, setNewToPath] = useState('');
  const [newStatusCode, setNewStatusCode] = useState<'301' | '302'>('301');
  const [newNote, setNewNote] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    setDraft(seoConfig);
    setNoindexText(seoConfig.noindexPaths.join('\n'));
    setSameAsText(seoConfig.organization.sameAs.join('\n'));
  }, [seoConfig]);

  const handleTabChange = (tab: SeoTab) => {
    setActiveTab(tab);
    navigate(`/seo?tab=${tab}`, { replace: true });
  };

  const handleSaveConfig = async (e?: FormEvent) => {
    e?.preventDefault();
    try {
      const next: SeoGlobalConfig = {
        ...draft,
        noindexPaths: noindexText
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean),
        organization: {
          ...draft.organization,
          sameAs: sameAsText
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean),
        },
      };
      await updateSeoConfig(next);
      pushToast({
        tone: 'success',
        title: 'تنظیمات سئو، اسکیما و ابزارهای تحلیل با موفقیت ذخیره و همگام‌سازی شد.',
      });
    } catch {
      pushToast({ tone: 'error', title: 'خطا در ذخیره‌سازی تنظیمات سئو.' });
    }
  };

  const handleRegenerateSitemap = async () => {
    try {
      const res = await generateAndSyncSitemap();
      pushToast({
        tone: 'success',
        title: `فایل Sitemap.xml با ${toPersianDigits(res.urlCount)} نشانی استاندارد تولید و در مسیر /sitemap.xml فعال شد.`,
      });
    } catch {
      pushToast({ tone: 'error', title: 'تولید نقشه سایت با خطا مواجه شد.' });
    }
  };

  const handleDownloadXml = () => {
    const blob = new Blob([sitemapXml], { type: 'application/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sitemap.xml';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      pushToast({ tone: 'error', title: 'مرورگر اجازه کپی خودکار نداد.' });
    }
  };

  const handleAddRedirect = async (e: FormEvent) => {
    e.preventDefault();
    const cleanFrom = newFromPath.trim();
    const cleanTo = newToPath.trim();
    if (!cleanFrom || !cleanTo) {
      pushToast({ tone: 'error', title: 'مسیر مبدا و مقصد هر دو الزامی هستند.' });
      return;
    }
    const normalizedFrom = cleanFrom.startsWith('/') ? cleanFrom : `/${cleanFrom}`;
    const normalizedTo =
      cleanTo.startsWith('/') || /^https?:\/\//i.test(cleanTo) ? cleanTo : `/${cleanTo}`;

    if (normalizedFrom === normalizedTo) {
      pushToast({ tone: 'error', title: 'مسیر مبدا و مقصد نمی‌توانند یکسان باشند.' });
      return;
    }

    const nextRule: SeoRedirectRule = {
      id: `redir-${Date.now()}`,
      fromPath: normalizedFrom,
      toPath: normalizedTo,
      statusCode: newStatusCode === '302' ? 302 : 301,
      isActive: true,
      note: newNote.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    try {
      await saveRedirects([nextRule, ...redirects]);
      setNewFromPath('');
      setNewToPath('');
      setNewNote('');
      pushToast({ tone: 'success', title: 'قانون ریدایرکت ثبت و روی سرور فعال شد.' });
    } catch {
      pushToast({ tone: 'error', title: 'ثبت ریدایرکت با خطا مواجه شد.' });
    }
  };

  const handleToggleRedirect = async (id: string) => {
    const next = redirects.map((r) => (r.id === id ? { ...r, isActive: !r.isActive } : r));
    await saveRedirects(next);
  };

  const handleDeleteRedirect = async (id: string) => {
    const next = redirects.filter((r) => r.id !== id);
    await saveRedirects(next);
    pushToast({ tone: 'info', title: 'قانون ریدایرکت حذف شد.' });
  };

  const orgSchemaJson = useMemo(
    () => JSON.stringify(buildOrganizationSchema(draft.organization), null, 2),
    [draft.organization]
  );

  const sitemapUrlCount = useMemo(() => (sitemapXml.match(/<url>/g) || []).length, [sitemapXml]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-[#111315]">
            مرکز سئو و بهینه‌سازی موتورهای جستجو (SEO)
          </h1>
          <p className="text-xs text-[#52565e] mt-1">
            مدیریت عنوان و متا، Open Graph، Twitter Card، داده‌های ساختاریافته Schema.org، Sitemap، Robots، سرچ کنسول، آنالیتیکس و Core Web Vitals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/robots.txt"
            target="_blank"
            rel="noopener noreferrer"
            className="h-9 px-3 rounded-lg border border-black/[0.1] bg-white text-xs font-medium text-[#52565e] hover:text-[#111315] hover:bg-[#f6f6f7] inline-flex items-center gap-1.5 transition-colors duration-150"
          >
            <span className="font-mono" dir="ltr">
              /robots.txt
            </span>
            <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
          </a>
          <a
            href="/sitemap.xml"
            target="_blank"
            rel="noopener noreferrer"
            className="h-9 px-3 rounded-lg border border-black/[0.1] bg-white text-xs font-medium text-[#52565e] hover:text-[#111315] hover:bg-[#f6f6f7] inline-flex items-center gap-1.5 transition-colors duration-150"
          >
            <span className="font-mono" dir="ltr">
              /sitemap.xml
            </span>
            <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
          </a>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 p-1.5 rounded-xl bg-white border border-black/[0.08]">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleTabChange(tab.id)}
              className={`h-9 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-2 transition-colors duration-150 ${
                isActive
                  ? 'bg-[#111315] text-white'
                  : 'text-[#52565e] hover:bg-[#f6f6f7] hover:text-[#111315]'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'general' && (
        <form onSubmit={(e) => void handleSaveConfig(e)} className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <Card padding="lg" className="lg:col-span-7 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#111315]">
                  تنظیمات پایه متا، Canonical و شبکه‌های اجتماعی
                </h2>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  loading={saving}
                  icon={<Save className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
                >
                  ذخیره تغییرات
                </Button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="الگوی عنوان صفحات (%s نام صفحه)"
                  value={draft.siteTitleTemplate}
                  onChange={(e) => setDraft({ ...draft, siteTitleTemplate: e.target.value })}
                  hint="مثال: %s | فروشگاه موبایل امیر"
                />
                <Input
                  label="نشانی دامنه کانونیکال فروشگاه (Canonical Base)"
                  dir="ltr"
                  className="font-mono text-left"
                  value={draft.canonicalBaseUrl}
                  onChange={(e) => setDraft({ ...draft, canonicalBaseUrl: e.target.value })}
                />
              </div>

              <Input
                label="عنوان پیش‌فرض فروشگاه"
                value={draft.defaultTitle}
                onChange={(e) => setDraft({ ...draft, defaultTitle: e.target.value })}
              />

              <Textarea
                label="توضیحات متای پیش‌فرض (Meta Description)"
                rows={3}
                value={draft.defaultDescription}
                onChange={(e) => setDraft({ ...draft, defaultDescription: e.target.value })}
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Input
                  label="تصویر پیش‌فرض Open Graph"
                  dir="ltr"
                  className="font-mono text-left sm:col-span-2"
                  value={draft.defaultOgImage}
                  onChange={(e) => setDraft({ ...draft, defaultOgImage: e.target.value })}
                />
                <Select
                  label="نوع کارت توییتر (Twitter Card)"
                  value={draft.twitterCardType}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      twitterCardType: e.target.value as 'summary' | 'summary_large_image',
                    })
                  }
                  options={[
                    { value: 'summary_large_image', label: 'کارت بزرگ با تصویر' },
                    { value: 'summary', label: 'کارت فشرده' },
                  ]}
                />
              </div>

              <Input
                label="شناسه اکانت توییتر/X (twitter:site)"
                dir="ltr"
                className="font-mono text-left"
                value={draft.twitterHandle}
                onChange={(e) => setDraft({ ...draft, twitterHandle: e.target.value })}
              />

              <div className="pt-2 border-t border-black/[0.06] space-y-3">
                <h3 className="text-xs font-semibold text-[#111315]">
                  جلوگیری از ایندکس صفحات غیرضروری (Robots Meta NoIndex)
                </h3>
                <label className="flex items-center gap-2 text-xs text-[#52565e] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.noindexAdminPanel}
                    onChange={(e) =>
                      setDraft({ ...draft, noindexAdminPanel: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-black/20 accent-[#0f49bd]"
                  />
                  <span>
                    اعمال <code className="font-mono text-[#111315]">noindex, nofollow</code> روی تمام صفحات پنل مدیریت
                  </span>
                </label>

                <Textarea
                  label="مسیرهای مسدود برای ایندکس گوگل در فروشگاه (هر خط یک مسیر)"
                  dir="ltr"
                  rows={4}
                  className="font-mono text-left"
                  value={noindexText}
                  onChange={(e) => setNoindexText(e.target.value)}
                  hint="این مسیرها از Sitemap.xml نیز حذف می‌شوند و متای noindex دریافت می‌کنند."
                />
              </div>
            </Card>

            <div className="lg:col-span-5 space-y-6">
              <SocialMetaPreview
                seoTitle={draft.defaultTitle}
                seoDescription={draft.defaultDescription}
                pageUrl={draft.canonicalBaseUrl}
                ogImage={draft.defaultOgImage}
                siteName={draft.organization.nameFa}
              />

              <Card padding="lg" className="space-y-3">
                <h3 className="text-sm font-semibold text-[#111315]">
                  داده‌های ساختاریافته فروشگاه (Organization / MobilePhoneStore Schema)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="نام فروشگاه"
                    value={draft.organization.nameFa}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        organization: { ...draft.organization, nameFa: e.target.value },
                      })
                    }
                  />
                  <Input
                    label="شماره تماس"
                    dir="ltr"
                    className="font-mono text-left"
                    value={draft.organization.phone}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        organization: { ...draft.organization, phone: e.target.value },
                      })
                    }
                  />
                  <Input
                    label="ایمیل رسمی"
                    dir="ltr"
                    className="font-mono text-left"
                    value={draft.organization.email}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        organization: { ...draft.organization, email: e.target.value },
                      })
                    }
                  />
                  <Input
                    label="نشانی لوگو (Logo URL)"
                    dir="ltr"
                    className="font-mono text-left"
                    value={draft.organization.logoUrl}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        organization: { ...draft.organization, logoUrl: e.target.value },
                      })
                    }
                  />
                </div>
                <Input
                  label="آدرس فیزیکی فروشگاه"
                  value={draft.organization.addressFa}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      organization: { ...draft.organization, addressFa: e.target.value },
                    })
                  }
                />
                <Textarea
                  label="لینک شبکه‌های اجتماعی رسمی (sameAs - هر خط یک URL)"
                  dir="ltr"
                  rows={2}
                  className="font-mono text-left"
                  value={sameAsText}
                  onChange={(e) => setSameAsText(e.target.value)}
                />
                <pre
                  dir="ltr"
                  className="p-3 rounded-xl bg-[#f6f6f7] border border-black/[0.08] text-[11px] font-mono text-[#111315] overflow-x-auto max-h-52"
                >
                  {orgSchemaJson}
                </pre>
              </Card>
            </div>
          </div>
        </form>
      )}

      {activeTab === 'sitemap-robots' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card padding="lg" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#111315]">تولید پویا Sitemap.xml</h2>
                <p className="text-xs text-[#7c818c] mt-0.5">
                  شامل محصولات منتشرشده، دسته‌بندی‌ها، صفحات برندها و مقالات وبلاگ ({toPersianDigits(sitemapUrlCount)} نشانی فعال).
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleDownloadXml}
                  icon={<Download className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
                >
                  دانلود XML
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  loading={saving}
                  onClick={() => void handleRegenerateSitemap()}
                  icon={<RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
                >
                  تولید و انتشار Sitemap
                </Button>
              </div>
            </div>

            <pre
              dir="ltr"
              className="p-3.5 rounded-xl bg-[#f6f6f7] border border-black/[0.08] text-[11px] font-mono text-[#111315] overflow-auto h-96 leading-5"
            >
              {sitemapXml}
            </pre>
          </Card>

          <Card padding="lg" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#111315]">تنظیم فایل Robots.txt</h2>
                <p className="text-xs text-[#7c818c] mt-0.5">
                  کنترل دسترسی ربات‌های جستجو به مسیرهای خصوصی، فیلترها و نقشه سایت.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      robotsTxt: createDefaultRobotsTxt(draft.canonicalBaseUrl),
                    })
                  }
                  icon={<RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
                >
                  بازنشانی استاندارد
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  loading={saving}
                  onClick={() => void handleSaveConfig()}
                  icon={<Save className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
                >
                  انتشار Robots.txt
                </Button>
              </div>
            </div>

            <Textarea
              dir="ltr"
              rows={16}
              className="font-mono text-left text-xs leading-6"
              value={draft.robotsTxt}
              onChange={(e) => setDraft({ ...draft, robotsTxt: e.target.value })}
            />
          </Card>
        </div>
      )}

      {activeTab === 'redirects' && (
        <div className="space-y-6">
          <Card padding="lg" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[#111315]">
                  مدیریت ریدایرکت صفحات تغییر آدرس داده‌شده (301 / 302)
                </h2>
                <p className="text-xs text-[#7c818c] mt-1">
                  قوانین فعال بلافاصله روی سرور Express و مسیریابی پنل اعمال می‌شوند و از خطای ۴۰۴ هنگام تغییر نامک محصول یا دسته جلوگیری می‌کنند.
                </p>
              </div>
              <LinkButtonTo404Preview />
            </div>

            <form
              onSubmit={(e) => void handleAddRedirect(e)}
              className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end pt-1"
            >
              <div className="md:col-span-3">
                <Input
                  label="مسیر قدیمی (مبدا)"
                  dir="ltr"
                  className="font-mono text-left"
                  placeholder="/product/old-iphone-slug"
                  value={newFromPath}
                  onChange={(e) => setNewFromPath(e.target.value)}
                />
              </div>
              <div className="md:col-span-4">
                <Input
                  label="مسیر جدید (مقصد)"
                  dir="ltr"
                  className="font-mono text-left"
                  placeholder="/product/iphone-16-pro-max"
                  value={newToPath}
                  onChange={(e) => setNewToPath(e.target.value)}
                />
              </div>
              <div className="md:col-span-2">
                <Select
                  label="نوع کد وضعیت"
                  value={newStatusCode}
                  onChange={(e) => setNewStatusCode(e.target.value === '302' ? '302' : '301')}
                  options={[
                    { value: '301', label: '۳۰۱ (دائمی)' },
                    { value: '302', label: '۳۰۲ (موقت)' },
                  ]}
                />
              </div>
              <div className="md:col-span-2">
                <Input
                  label="یادداشت"
                  placeholder="تغییر اسلاگ محصول"
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                />
              </div>
              <div className="md:col-span-1">
                <Button
                  type="submit"
                  variant="primary"
                  className="w-full"
                  loading={saving}
                  aria-label="افزودن ریدایرکت"
                  icon={<Plus className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />}
                >
                  ثبت
                </Button>
              </div>
            </form>
          </Card>

          <Card padding="none">
            {redirects.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#7c818c]">
                هنوز ریدایرکت سفارشی ثبت نشده است. قوانین SPA پایه نیز در فایل <code className="font-mono">public/_redirects</code> نگهداری می‌شوند.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-[#f6f6f7] text-[#52565e] border-b border-black/[0.08]">
                    <tr>
                      <th className="py-3 px-4 font-medium">مسیر مبدا</th>
                      <th className="py-3 px-4 font-medium">مسیر مقصد</th>
                      <th className="py-3 px-4 font-medium">نوع</th>
                      <th className="py-3 px-4 font-medium">یادداشت</th>
                      <th className="py-3 px-4 font-medium">وضعیت</th>
                      <th className="py-3 px-4 font-medium">عملیات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.06]">
                    {redirects.map((rule) => (
                      <tr key={rule.id} className="hover:bg-[#f6f6f7]/60">
                        <td className="py-3 px-4 font-mono text-[#111315]" dir="ltr">
                          {rule.fromPath}
                        </td>
                        <td className="py-3 px-4 font-mono text-[#0f49bd]" dir="ltr">
                          {rule.toPath}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums-fa">{rule.statusCode}</td>
                        <td className="py-3 px-4 text-[#52565e]">{rule.note || '—'}</td>
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => void handleToggleRedirect(rule.id)}
                            className="cursor-pointer"
                          >
                            <StatusTag tone={rule.isActive ? 'success' : 'neutral'}>
                              {rule.isActive ? 'فعال' : 'غیرفعال'}
                            </StatusTag>
                          </button>
                        </td>
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => void handleDeleteRedirect(rule.id)}
                            aria-label="حذف قانون ریدایرکت"
                            className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-[#52565e] hover:text-[#b42318] hover:bg-[#fef3f2] transition-colors"
                          >
                            <Trash2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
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
      )}

      {activeTab === 'integrations' && (
        <form onSubmit={(e) => void handleSaveConfig(e)} className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card padding="lg" className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#111315] flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#0f49bd]" strokeWidth={1.5} aria-hidden="true" />
                اتصال به Google Search Console و Bing Webmaster
              </h2>
              <StatusTag tone={draft.googleSiteVerification.trim() ? 'success' : 'warning'}>
                {draft.googleSiteVerification.trim() ? 'توکن ثبت شده' : 'نیازمند کد تایید'}
              </StatusTag>
            </div>
            <p className="text-xs text-[#7c818c] leading-5">
              کد تایید متاتگ (HTML Tag Verification) را از پنل Google Search Console دریافت و وارد کنید. به محض ذخیره، تگ <code className="font-mono">google-site-verification</code> در <code className="font-mono">&lt;head&gt;</code> سایت تزریق می‌شود.
            </p>

            <Input
              label="کد تایید Google Search Console (مقدار content)"
              dir="ltr"
              className="font-mono text-left"
              placeholder="e.g. abc123XYZ_verification_token"
              value={draft.googleSiteVerification}
              onChange={(e) => setDraft({ ...draft, googleSiteVerification: e.target.value })}
            />

            <Input
              label="کد تایید Bing Webmaster (msvalidate.01 - اختیاری)"
              dir="ltr"
              className="font-mono text-left"
              value={draft.bingSiteVerification}
              onChange={(e) => setDraft({ ...draft, bingSiteVerification: e.target.value })}
            />

            <div className="p-3 rounded-xl bg-[#f6f6f7] border border-black/[0.08] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#111315]">نشانی Sitemap جهت ثبت در Search Console:</span>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy(
                      'sitemap',
                      `${draft.canonicalBaseUrl.replace(/\/+$/, '')}/sitemap.xml`
                    )
                  }
                  className="inline-flex items-center gap-1 text-[#0f49bd] hover:underline"
                >
                  {copiedId === 'sitemap' ? (
                    <Check className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  )}
                  کپی نشانی
                </button>
              </div>
              <p className="font-mono text-[11px] text-[#52565e]" dir="ltr">
                {`${draft.canonicalBaseUrl.replace(/\/+$/, '')}/sitemap.xml`}
              </p>
            </div>
          </Card>

          <Card padding="lg" className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#111315] flex items-center gap-2">
                <BarChart2 className="h-4 w-4 text-[#0f49bd]" strokeWidth={1.5} aria-hidden="true" />
                اتصال به ابزارهای تحلیل بازدید (Analytics)
              </h2>
              <StatusTag
                tone={
                  draft.ga4MeasurementId.trim() || draft.gtmContainerId.trim()
                    ? 'success'
                    : 'neutral'
                }
              >
                {draft.ga4MeasurementId.trim() || draft.gtmContainerId.trim()
                  ? 'متصل'
                  : 'پیکربندی‌نشده'}
              </StatusTag>
            </div>
            <p className="text-xs text-[#7c818c] leading-5">
              با وارد کردن شناسه معتبر GA4، Google Tag Manager یا Microsoft Clarity، اسکریپت رسمی ابزار تحلیل بازدید به‌صورت خودکار در صفحات بارگذاری می‌شود.
            </p>

            <Input
              label="شناسه اندازه‌گیری Google Analytics 4 (Measurement ID)"
              dir="ltr"
              className="font-mono text-left"
              placeholder="G-XXXXXXXXXX"
              value={draft.ga4MeasurementId}
              onChange={(e) => setDraft({ ...draft, ga4MeasurementId: e.target.value })}
            />

            <Input
              label="شناسه کانتینر Google Tag Manager (GTM)"
              dir="ltr"
              className="font-mono text-left"
              placeholder="GTM-XXXXXXX"
              value={draft.gtmContainerId}
              onChange={(e) => setDraft({ ...draft, gtmContainerId: e.target.value })}
            />

            <Input
              label="شناسه پروژه Microsoft Clarity (اختیاری)"
              dir="ltr"
              className="font-mono text-left"
              placeholder="abc123def4"
              value={draft.clarityProjectId}
              onChange={(e) => setDraft({ ...draft, clarityProjectId: e.target.value })}
            />

            <div className="pt-2 flex justify-end">
              <Button
                type="submit"
                variant="primary"
                loading={saving}
                icon={<Save className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />}
              >
                ذخیره و فعال‌سازی اتصالات
              </Button>
            </div>
          </Card>
        </form>
      )}

      {activeTab === 'vitals' && <SeoVitalsAndImagesTab />}
      {activeTab === 'ai-studio' && <SeoAiStudioTab />}
    </div>
  );
}

function LinkButtonTo404Preview() {
  const { navigate } = useRouter();
  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      onClick={() => navigate('/non-existent-test-page')}
      icon={<ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
    >
      مشاهده صفحه ۴۰۴
    </Button>
  );
}
