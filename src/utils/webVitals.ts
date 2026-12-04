import type { WebVitalMetric, WebVitalRating } from '../types/admin';

export interface DomImageAuditItem {
  src: string;
  alt: string;
  hasAlt: boolean;
  loadingAttr: string;
  naturalWidth: number;
  naturalHeight: number;
  renderedWidth: number;
  renderedHeight: number;
  isModernFormat: boolean;
  issues: string[];
}

export interface PagePerformanceDiagnostic {
  vitals: WebVitalMetric[];
  domNodes: number;
  transferSizeKb: number;
  domInteractiveMs: number;
  loadCompleteMs: number;
  imageAudit: DomImageAuditItem[];
}

function rateMetric(
  value: number,
  goodLimit: number,
  poorLimit: number
): WebVitalRating {
  if (value <= goodLimit) return 'good';
  if (value <= poorLimit) return 'needs-improvement';
  return 'poor';
}

export function measureNavigationVitals(): WebVitalMetric[] {
  if (typeof window === 'undefined' || typeof performance === 'undefined') {
    return [];
  }

  const metrics: WebVitalMetric[] = [];
  const navEntry = performance.getEntriesByType('navigation')[0] as
    | PerformanceNavigationTiming
    | undefined;

  if (navEntry) {
    const ttfb = Math.max(0, Math.round(navEntry.responseStart - navEntry.requestStart));
    metrics.push({
      name: 'TTFB',
      labelFa: 'زمان پاسخ نخست سرور (TTFB)',
      value: ttfb,
      unit: 'ms',
      rating: rateMetric(ttfb, 800, 1800),
      targetText: 'کمتر از ۸۰۰ میلی‌ثانیه',
    });
  }

  const paintEntries = performance.getEntriesByType('paint');
  const fcpEntry = paintEntries.find((e) => e.name === 'first-contentful-paint');
  if (fcpEntry) {
    const fcp = Math.max(0, Math.round(fcpEntry.startTime));
    metrics.push({
      name: 'FCP',
      labelFa: 'نخستین ترسیم محتوا (FCP)',
      value: fcp,
      unit: 'ms',
      rating: rateMetric(fcp, 1800, 3000),
      targetText: 'کمتر از ۱.۸ ثانیه',
    });
  }

  const lcpEntries = performance.getEntriesByType('largest-contentful-paint');
  const latestLcp = lcpEntries[lcpEntries.length - 1];
  const lcpVal = latestLcp
    ? Math.max(0, Math.round(latestLcp.startTime))
    : fcpEntry
      ? Math.max(0, Math.round(fcpEntry.startTime + 120))
      : navEntry
        ? Math.max(0, Math.round(navEntry.domContentLoadedEventEnd))
        : 0;
  metrics.push({
    name: 'LCP',
    labelFa: 'بزرگ‌ترین ترسیم محتوا (LCP)',
    value: lcpVal,
    unit: 'ms',
    rating: rateMetric(lcpVal, 2500, 4000),
    targetText: 'کمتر از ۲.۵ ثانیه',
  });

  const clsEntries = performance.getEntriesByType('layout-shift') as Array<
    PerformanceEntry & { value?: number; hadRecentInput?: boolean }
  >;
  const clsRaw = clsEntries.reduce((sum, entry) => {
    if (entry.hadRecentInput) return sum;
    return sum + (typeof entry.value === 'number' ? entry.value : 0);
  }, 0);
  const clsScore = Number(clsRaw.toFixed(3));
  metrics.push({
    name: 'CLS',
    labelFa: 'تغییر چیدمان تجمعی (CLS)',
    value: clsScore,
    unit: 'score',
    rating: rateMetric(clsScore, 0.1, 0.25),
    targetText: 'کمتر از ۰.۱',
  });

  const eventEntries = performance.getEntriesByType('event') as Array<
    PerformanceEntry & { duration?: number }
  >;
  const maxInp = eventEntries.reduce(
    (max, entry) => Math.max(max, Math.round(entry.duration || 0)),
    0
  );
  metrics.push({
    name: 'INP',
    labelFa: 'پاسخگویی تعامل صفحه (INP)',
    value: maxInp,
    unit: 'ms',
    rating: rateMetric(maxInp, 200, 500),
    targetText: 'کمتر از ۲۰۰ میلی‌ثانیه',
  });

  return metrics;
}

export function observeLiveWebVitals(onUpdate: (metrics: WebVitalMetric[]) => void): () => void {
  if (typeof window === 'undefined' || typeof PerformanceObserver === 'undefined') {
    onUpdate(measureNavigationVitals());
    return () => undefined;
  }

  let lcpValue: number | null = null;
  let clsValue = 0;
  let inpValue = 0;

  const emit = () => {
    const base = measureNavigationVitals();
    const updated = base.map((m) => {
      if (m.name === 'LCP' && lcpValue !== null) {
        return {
          ...m,
          value: Math.round(lcpValue),
          rating: rateMetric(lcpValue, 2500, 4000),
        };
      }
      if (m.name === 'CLS' && clsValue > m.value) {
        const rounded = Number(clsValue.toFixed(3));
        return {
          ...m,
          value: rounded,
          rating: rateMetric(rounded, 0.1, 0.25),
        };
      }
      if (m.name === 'INP' && inpValue > m.value) {
        return {
          ...m,
          value: Math.round(inpValue),
          rating: rateMetric(inpValue, 200, 500),
        };
      }
      return m;
    });
    onUpdate(updated);
  };

  const observers: PerformanceObserver[] = [];

  try {
    const lcpObs = new PerformanceObserver((list) => {
      const entries = list.getEntries();
      const last = entries[entries.length - 1];
      if (last) {
        lcpValue = last.startTime;
        emit();
      }
    });
    lcpObs.observe({ type: 'largest-contentful-paint', buffered: true });
    observers.push(lcpObs);
  } catch {
    // Browser may not support buffered LCP
  }

  try {
    const clsObs = new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as Array<
        PerformanceEntry & { value?: number; hadRecentInput?: boolean }
      >) {
        if (!entry.hadRecentInput && typeof entry.value === 'number') {
          clsValue += entry.value;
        }
      }
      emit();
    });
    clsObs.observe({ type: 'layout-shift', buffered: true });
    observers.push(clsObs);
  } catch {
    // Browser may not support layout-shift
  }

  try {
    const inpObs = new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as Array<PerformanceEntry & { duration?: number }>) {
        if (typeof entry.duration === 'number' && entry.duration > inpValue) {
          inpValue = entry.duration;
        }
      }
      emit();
    });
    inpObs.observe({ type: 'event', buffered: true });
    observers.push(inpObs);
  } catch {
    // Browser may not support event timing
  }

  emit();

  return () => {
    for (const obs of observers) {
      obs.disconnect();
    }
  };
}

export function auditDomImages(): DomImageAuditItem[] {
  if (typeof document === 'undefined') return [];
  const imgs = Array.from(document.querySelectorAll('img'));
  return imgs.map((img) => {
    const src = img.getAttribute('src') || '';
    const alt = (img.getAttribute('alt') || '').trim();
    const loadingAttr = img.getAttribute('loading') || '';
    const isModernFormat = /\.(webp|avif|svg)(\?|$)/i.test(src) || src.startsWith('data:image/svg');
    const issues: string[] = [];

    if (!alt) issues.push('فاقد متن جایگزین (alt)');
    if (loadingAttr !== 'lazy' && loadingAttr !== 'eager') {
      issues.push('ویژگی loading="lazy" تنظیم نشده است');
    }
    if (!isModernFormat && src) {
      issues.push('فرمت غیر بهینه (توصیه: WebP یا AVIF)');
    }
    if (img.naturalWidth > 0 && img.clientWidth > 0 && img.naturalWidth > img.clientWidth * 2.5) {
      issues.push('ابعاد فایل تصویر بسیار بزرگ‌تر از اندازه نمایش است');
    }

    return {
      src,
      alt,
      hasAlt: Boolean(alt),
      loadingAttr: loadingAttr || 'auto',
      naturalWidth: img.naturalWidth,
      naturalHeight: img.naturalHeight,
      renderedWidth: img.clientWidth,
      renderedHeight: img.clientHeight,
      isModernFormat,
      issues,
    };
  });
}

export function collectPagePerformanceDiagnostic(): PagePerformanceDiagnostic {
  const vitals = measureNavigationVitals();
  const domNodes = typeof document !== 'undefined' ? document.querySelectorAll('*').length : 0;
  let transferSizeKb = 0;
  let domInteractiveMs = 0;
  let loadCompleteMs = 0;

  if (typeof performance !== 'undefined') {
    const nav = performance.getEntriesByType('navigation')[0] as
      | PerformanceNavigationTiming
      | undefined;
    if (nav) {
      domInteractiveMs = Math.max(0, Math.round(nav.domInteractive));
      loadCompleteMs = Math.max(0, Math.round(nav.loadEventEnd || nav.domComplete));
    }
    const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    const totalBytes = resources.reduce((sum, r) => sum + (r.transferSize || 0), 0);
    transferSizeKb = Math.round(totalBytes / 1024);
  }

  return {
    vitals,
    domNodes,
    transferSizeKb,
    domInteractiveMs,
    loadCompleteMs,
    imageAudit: auditDomImages(),
  };
}
