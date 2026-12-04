import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Image as ImageIcon,
  RefreshCw,
} from 'lucide-react';
import { adminApi } from '../../services/adminApi';
import { Link } from '../../router';
import { toPersianDigits } from '../../utils/formatters';
import { isImageUrlWebpOrAvif } from '../../utils/seo';
import {
  collectPagePerformanceDiagnostic,
  observeLiveWebVitals,
  type PagePerformanceDiagnostic,
} from '../../utils/webVitals';
import type { BrandItem, CategoryItem, Product, WebVitalRating } from '../../types/admin';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { StatusTag } from '../ui/StatusBadge';

const RATING_TONE: Record<WebVitalRating, 'success' | 'warning' | 'danger'> = {
  good: 'success',
  'needs-improvement': 'warning',
  poor: 'danger',
};

const RATING_LABEL: Record<WebVitalRating, string> = {
  good: 'مطلوب',
  'needs-improvement': 'نیازمند بهبود',
  poor: 'ضعیف',
};

interface CatalogImageIssue {
  id: string;
  entityType: 'محصول' | 'دسته‌بندی' | 'برند';
  name: string;
  editTo: string;
  hasAlt: boolean;
  isModernFormat: boolean;
  imageUrl: string;
}

export function SeoVitalsAndImagesTab() {
  const [diagnostic, setDiagnostic] = useState<PagePerformanceDiagnostic>(() =>
    collectPagePerformanceDiagnostic()
  );
  const [catalogIssues, setCatalogIssues] = useState<CatalogImageIssue[]>([]);
  const [scanningCatalog, setScanningCatalog] = useState(false);
  const [catalogStats, setCatalogStats] = useState({ total: 0, missingAlt: 0, nonWebp: 0 });

  useEffect(() => {
    const stop = observeLiveWebVitals((metrics) => {
      setDiagnostic((prev) => ({
        ...prev,
        vitals: metrics,
      }));
    });
    return stop;
  }, []);

  const refreshDiagnostics = useCallback(() => {
    setDiagnostic(collectPagePerformanceDiagnostic());
  }, []);

  const scanCatalogImages = useCallback(async () => {
    setScanningCatalog(true);
    try {
      const [prodRes, catRes, brandRes] = await Promise.allSettled([
        adminApi.listProducts({ page: 1, pageSize: 120 }),
        adminApi.listCategories(),
        adminApi.listBrands(),
      ]);

      const issues: CatalogImageIssue[] = [];
      let total = 0;
      let missingAlt = 0;
      let nonWebp = 0;

      const products: Product[] = prodRes.status === 'fulfilled' ? prodRes.value.items : [];
      for (const p of products) {
        if (!p.image) continue;
        total += 1;
        const hasAlt = Boolean((p.imageAlt || '').trim());
        const isModern = isImageUrlWebpOrAvif(p.image);
        if (!hasAlt) missingAlt += 1;
        if (!isModern) nonWebp += 1;
        if (!hasAlt || !isModern) {
          issues.push({
            id: `prod-${p.id}`,
            entityType: 'محصول',
            name: p.nameFa,
            editTo: `/products/${encodeURIComponent(p.id)}/edit`,
            hasAlt,
            isModernFormat: isModern,
            imageUrl: p.image,
          });
        }
      }

      const categories: CategoryItem[] =
        catRes.status === 'fulfilled' ? catRes.value.categories : [];
      for (const c of categories) {
        if (!c.image) continue;
        total += 1;
        const hasAlt = Boolean((c.imageAlt || '').trim());
        const isModern = isImageUrlWebpOrAvif(c.image);
        if (!hasAlt) missingAlt += 1;
        if (!isModern) nonWebp += 1;
        if (!hasAlt || !isModern) {
          issues.push({
            id: `cat-${c.id}`,
            entityType: 'دسته‌بندی',
            name: c.label,
            editTo: '/catalog',
            hasAlt,
            isModernFormat: isModern,
            imageUrl: c.image,
          });
        }
      }

      const brands: BrandItem[] = brandRes.status === 'fulfilled' ? brandRes.value.brands : [];
      for (const b of brands) {
        if (!b.logoUrl) continue;
        total += 1;
        const hasAlt = Boolean((b.logoAlt || '').trim());
        const isModern = isImageUrlWebpOrAvif(b.logoUrl);
        if (!hasAlt) missingAlt += 1;
        if (!isModern) nonWebp += 1;
        if (!hasAlt || !isModern) {
          issues.push({
            id: `brand-${b.id}`,
            entityType: 'برند',
            name: b.labelFa || b.name,
            editTo: `/brands/${encodeURIComponent(b.slug)}`,
            hasAlt,
            isModernFormat: isModern,
            imageUrl: b.logoUrl,
          });
        }
      }

      setCatalogStats({ total, missingAlt, nonWebp });
      setCatalogIssues(issues);
    } finally {
      setScanningCatalog(false);
    }
  }, []);

  useEffect(() => {
    void scanCatalogImages();
  }, [scanCatalogImages]);

  const domImageIssues = useMemo(
    () => diagnostic.imageAudit.filter((item) => item.issues.length > 0),
    [diagnostic.imageAudit]
  );

  return (
    <div className="space-y-6">
      <Card padding="lg" className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#111315] flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#0f49bd]" strokeWidth={1.5} aria-hidden="true" />
              سنجش لحظه‌ای Core Web Vitals (مرورگر فعلی)
            </h2>
            <p className="text-xs text-[#7c818c] mt-1">
              شاخص‌های حیاتی تجربه صفحه گوگل (LCP، CLS، INP، FCP و TTFB) از طریق PerformanceObserver اندازه‌گیری می‌شوند.
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={refreshDiagnostics}
            icon={<RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
          >
            به‌روزرسانی سنجش
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {diagnostic.vitals.map((metric) => (
            <div
              key={metric.name}
              className="p-3.5 rounded-xl bg-[#f6f6f7] border border-black/[0.08] flex flex-col justify-between gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono font-semibold text-[#111315]" dir="ltr">
                  {metric.name}
                </span>
                <StatusTag tone={RATING_TONE[metric.rating]}>{RATING_LABEL[metric.rating]}</StatusTag>
              </div>
              <div>
                <p className="text-lg font-semibold text-[#111315] tabular-nums-fa">
                  {metric.unit === 'score'
                    ? toPersianDigits(metric.value.toFixed(3))
                    : `${toPersianDigits(metric.value)} ms`}
                </p>
                <p className="text-[11px] text-[#52565e] mt-0.5">{metric.labelFa}</p>
              </div>
              <p className="text-[11px] text-[#7c818c] border-t border-black/[0.06] pt-2">
                هدف گوگل: {metric.targetText}
              </p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="p-3 rounded-lg bg-white border border-black/[0.08]">
            <p className="text-[11px] text-[#7c818c]">تعداد گره‌های DOM</p>
            <p className="text-sm font-semibold text-[#111315] mt-0.5 tabular-nums-fa">
              {toPersianDigits(diagnostic.domNodes)}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-white border border-black/[0.08]">
            <p className="text-[11px] text-[#7c818c]">حجم انتقال صفحه</p>
            <p className="text-sm font-semibold text-[#111315] mt-0.5 tabular-nums-fa">
              {toPersianDigits(diagnostic.transferSizeKb)} کیلوبایت
            </p>
          </div>
          <div className="p-3 rounded-lg bg-white border border-black/[0.08]">
            <p className="text-[11px] text-[#7c818c]">تعامل‌پذیری DOM</p>
            <p className="text-sm font-semibold text-[#111315] mt-0.5 tabular-nums-fa">
              {toPersianDigits(diagnostic.domInteractiveMs)} ms
            </p>
          </div>
          <div className="p-3 rounded-lg bg-white border border-black/[0.08]">
            <p className="text-[11px] text-[#7c818c]">بارگذاری کامل</p>
            <p className="text-sm font-semibold text-[#111315] mt-0.5 tabular-nums-fa">
              {toPersianDigits(diagnostic.loadCompleteMs)} ms
            </p>
          </div>
        </div>
      </Card>

      <Card padding="lg" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#111315] flex items-center gap-2">
              <ImageIcon className="h-4 w-4 text-[#0f49bd]" strokeWidth={1.5} aria-hidden="true" />
              ممیزی بهینه‌سازی تصاویر و متن جایگزین (Alt) کاتالوگ
            </h2>
            <p className="text-xs text-[#7c818c] mt-1">
              بررسی متن جایگزین (Alt Text)، ویژگی loading=&quot;lazy&quot; و استفاده از فرمت‌های بهینه WebP/AVIF در محصولات، دسته‌ها و برندها.
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={scanningCatalog}
            onClick={() => void scanCatalogImages()}
            icon={<RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
          >
            اسکن مجدد کاتالوگ
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-xl bg-[#f6f6f7] border border-black/[0.08]">
            <p className="text-[11px] text-[#7c818c]">تصاویر اصلی بررسی‌شده</p>
            <p className="text-base font-semibold text-[#111315] mt-1 tabular-nums-fa">
              {toPersianDigits(catalogStats.total)} مورد
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#f6f6f7] border border-black/[0.08]">
            <p className="text-[11px] text-[#7c818c]">فاقد متن جایگزین اختصاصی (Alt)</p>
            <p className="text-base font-semibold text-[#b42318] mt-1 tabular-nums-fa">
              {toPersianDigits(catalogStats.missingAlt)} مورد
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#f6f6f7] border border-black/[0.08]">
            <p className="text-[11px] text-[#7c818c]">فرمت غیر WebP/AVIF</p>
            <p className="text-base font-semibold text-[#b54708] mt-1 tabular-nums-fa">
              {toPersianDigits(catalogStats.nonWebp)} مورد
            </p>
          </div>
        </div>

        {catalogIssues.length === 0 ? (
          <div className="p-4 rounded-xl bg-[#ecfdf3] border border-[#027a48]/20 text-xs text-[#027a48] flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
            تمام تصاویر اصلی کاتالوگ دارای متن Alt و فرمت بهینه هستند.
          </div>
        ) : (
          <div className="overflow-x-auto border border-black/[0.08] rounded-xl">
            <table className="w-full text-right text-xs">
              <thead className="bg-[#f6f6f7] text-[#52565e] border-b border-black/[0.08]">
                <tr>
                  <th className="py-2.5 px-3 font-medium">نوع</th>
                  <th className="py-2.5 px-3 font-medium">عنوان آیتم</th>
                  <th className="py-2.5 px-3 font-medium">وضعیت Alt</th>
                  <th className="py-2.5 px-3 font-medium">فرمت تصویر</th>
                  <th className="py-2.5 px-3 font-medium">ویرایش</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.06] bg-white">
                {catalogIssues.slice(0, 20).map((issue) => (
                  <tr key={issue.id} className="hover:bg-[#f6f6f7]/60">
                    <td className="py-2.5 px-3 text-[#52565e]">{issue.entityType}</td>
                    <td className="py-2.5 px-3 font-medium text-[#111315]">{issue.name}</td>
                    <td className="py-2.5 px-3">
                      {issue.hasAlt ? (
                        <StatusTag tone="success">دارد</StatusTag>
                      ) : (
                        <StatusTag tone="danger">فاقد Alt</StatusTag>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      {issue.isModernFormat ? (
                        <StatusTag tone="success">WebP/AVIF</StatusTag>
                      ) : (
                        <StatusTag tone="warning">پیشنهاد تبدیل به WebP</StatusTag>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <Link
                        to={issue.editTo}
                        className="inline-flex items-center gap-1 text-[#0f49bd] hover:underline font-medium"
                      >
                        <span>اصلاح</span>
                        <ExternalLink className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {domImageIssues.length > 0 && (
          <div className="p-3.5 rounded-xl bg-[#fffaeb] border border-[#b54708]/20 space-y-2 text-xs">
            <p className="font-medium text-[#b54708] flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
              توصیه تصاویر رندرشده در صفحه فعلی ({toPersianDigits(domImageIssues.length)} مورد)
            </p>
            <ul className="space-y-1 text-[#52565e]">
              {domImageIssues.slice(0, 5).map((img, i) => (
                <li key={`${img.src}-${i}`} className="truncate">
                  <span className="font-mono text-[11px]" dir="ltr">
                    {img.src.slice(0, 48)}
                  </span>{' '}
                  — {img.issues.join('، ')}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>
    </div>
  );
}
