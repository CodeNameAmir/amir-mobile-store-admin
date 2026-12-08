import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Download,
  Package,
  RefreshCw,
} from 'lucide-react';
import type {
  DashboardData,
  DashboardGranularity,
  OrderRecord,
  OrderStatus,
  RevenueSeriesPoint,
} from '../types/admin';
import { adminApi } from '../services/adminApi';
import { fetchWithDedupe, getCachedValue } from '../services/adminCache';
import { ApiError } from '../services/apiClient';
import { useAuth } from '../context/AuthContext';
import { Link, useRouter } from '../router';
import {
  AUDIT_ACTION_LABELS,
  buildCsv,
  downloadCsvFile,
  formatPersianDate,
  formatPersianDateTime,
  formatPersianNumber,
  formatToman,
  formatTomanWords,
  ORDER_STATUS_LABELS,
  toPersianDigits,
} from '../utils/formatters';
import {
  computePeriodicSalesMetrics,
  mergeServerAndOrderPeriodicMetrics,
  reconcileDashboardMetrics,
  resolveDashboardSeries,
  resolveStatusBreakdown,
} from '../utils/salesAnalytics';
import { maskPhone } from '../utils/masking';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { OrderPaymentBadge, OrderStatusBadge, StockStatusTag } from '../components/ui/StatusBadge';
import { EmptyState, ErrorState, LoadingSkeleton } from '../components/ui/StateViews';
import { ProductThumb } from '../components/ui/ProductThumb';
import { GRANULARITY_LABELS, SalesRevenueChart } from '../components/analytics/SalesRevenueChart';

export function DashboardPage() {
  const { preferences, canViewFullPii } = useAuth();
  const { navigate } = useRouter();
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [granularity, setGranularity] = useState<DashboardGranularity>('daily');

  const [data, setData] = useState<DashboardData | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [ordersTotalFromList, setOrdersTotalFromList] = useState<number | null>(null);
  const [dailyBaselineSeries, setDailyBaselineSeries] = useState<RevenueSeriesPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOrdersForAnalytics = useCallback(async (forceRefresh = false) => {
    const ordersCacheKey = 'dashboard:orders:analytics:all';
    const cachedOrders = !forceRefresh
      ? getCachedValue<{ items: OrderRecord[]; total: number }>(ordersCacheKey)
      : null;
    if (cachedOrders) {
      setOrders(cachedOrders.data.items);
      setOrdersTotalFromList(cachedOrders.data.total);
      if (cachedOrders.isFresh) return;
    }

    try {
      const result = await fetchWithDedupe(ordersCacheKey, async () => {
        const firstPage = await adminApi.listOrders({ page: 1, pageSize: 100 });
        const byKey = new Map<string, OrderRecord>();
        const pushOrder = (o: OrderRecord) => {
          const key = (o.orderCode || o.id || `${byKey.size}`).trim();
          if (!byKey.has(key)) byKey.set(key, o);
        };
        for (const item of firstPage.items || []) pushOrder(item);

        const targetTotal = Math.max(firstPage.total || 0, byKey.size);
        const reportedPageSize = Math.max(1, firstPage.items?.length || firstPage.pageSize || 100);
        const neededPages = Math.min(
          20,
          Math.max(firstPage.totalPages || 1, Math.ceil(targetTotal / reportedPageSize))
        );

        if (neededPages > 1 && byKey.size < targetTotal) {
          const extra = await Promise.all(
            Array.from({ length: neededPages - 1 }, (_, i) =>
              adminApi
                .listOrders({ page: i + 2, pageSize: 100 })
                .then((r) => r.items || [])
                .catch(() => [] as OrderRecord[])
            )
          );
          for (const pageItems of extra) {
            for (const item of pageItems) pushOrder(item);
          }
        }
        return {
          items: Array.from(byKey.values()),
          total: Math.max(targetTotal, byKey.size),
        };
      });
      setOrders(result.items);
      setOrdersTotalFromList(result.total);
    } catch {
      // Keep existing orders or server-provided recentOrders
    }
  }, []);

  const loadDashboard = useCallback(
    async (forceRefresh = false) => {
      const cacheKey = `dashboard:${preferences.lowStockThreshold}:${granularity}:${dateFrom}:${dateTo}`;
      const cached = !forceRefresh ? getCachedValue<DashboardData>(cacheKey) : null;

      if (cached) {
        setData(cached.data);
        if (granularity === 'daily' && Array.isArray(cached.data.revenueSeries)) {
          setDailyBaselineSeries(cached.data.revenueSeries);
        }
        setLoading(false);
        setError(null);
        if (cached.isFresh) return;
      } else {
        setLoading(true);
        setError(null);
      }

      try {
        const res = await fetchWithDedupe(cacheKey, () =>
          adminApi.getDashboard({
            lowStockThreshold: preferences.lowStockThreshold,
            dateFrom: dateFrom || undefined,
            dateTo: dateTo || undefined,
            granularity,
          })
        );
        setData(res);
        if (granularity === 'daily' && Array.isArray(res.revenueSeries)) {
          setDailyBaselineSeries(res.revenueSeries);
        }
      } catch (err) {
        if (!cached) {
          setError(err instanceof ApiError ? err.message : 'خطا در دریافت آمار داشبورد.');
        }
      } finally {
        setLoading(false);
      }
    },
    [preferences.lowStockThreshold, granularity, dateFrom, dateTo]
  );

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    void loadOrdersForAnalytics();
  }, [loadOrdersForAnalytics]);

  const effectiveOrders = useMemo(() => {
    if (orders.length > 0) return orders;
    return Array.isArray(data?.recentOrders) ? data.recentOrders : [];
  }, [orders, data?.recentOrders]);

  const ordersLoadedCompletely = useMemo(() => {
    if (orders.length === 0) return false;
    const expectedTotal = Math.max(data?.metrics?.totalOrders ?? 0, ordersTotalFromList ?? 0);
    return expectedTotal === 0 || orders.length >= expectedTotal;
  }, [orders.length, data?.metrics?.totalOrders, ordersTotalFromList]);

  const reconciledMetrics = useMemo(() => {
    if (!data?.metrics) return null;
    return reconcileDashboardMetrics(data.metrics, effectiveOrders, {
      ordersLoadedCompletely,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
    });
  }, [data?.metrics, effectiveOrders, ordersLoadedCompletely, dateFrom, dateTo]);

  const periodicMetrics = useMemo(() => {
    const orderComputed = computePeriodicSalesMetrics(effectiveOrders, new Date(), {
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
    });
    if (!reconciledMetrics) return orderComputed;
    return mergeServerAndOrderPeriodicMetrics(reconciledMetrics, orderComputed);
  }, [reconciledMetrics, effectiveOrders, dateFrom, dateTo]);

  const resolvedRevenueSeries = useMemo(
    () =>
      resolveDashboardSeries({
        serverSeries: data?.revenueSeries,
        dailyBaselineSeries,
        orders: effectiveOrders,
        ordersLoadedCompletely,
        granularity,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      }),
    [data?.revenueSeries, dailyBaselineSeries, effectiveOrders, ordersLoadedCompletely, granularity, dateFrom, dateTo]
  );

  const statusRevenueMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const order of effectiveOrders) {
      if (!order?.status) continue;
      const st = String(order.status).trim().toLowerCase();
      const amount = Number.isFinite(order.totalAmount) ? Math.max(0, Math.round(order.totalAmount)) : 0;
      map.set(st, (map.get(st) ?? 0) + amount);
    }
    return map;
  }, [effectiveOrders]);

  const handleExportRecentOrders = () => {
    const safeOrders = Array.isArray(data?.recentOrders) ? data.recentOrders : [];
    if (safeOrders.length === 0) return;
    const csv = buildCsv(
      ['کد سفارش', 'نام مشتری', 'تلفن', 'شهر', 'مبلغ کل (تومان)', 'وضعیت', 'تاریخ'],
      safeOrders.map((o) => [
        o.orderCode,
        o.customerName,
        canViewFullPii ? o.customerPhone : maskPhone(o.customerPhone),
        o.city,
        o.totalAmount,
        ORDER_STATUS_LABELS[o.status] || String(o.status || 'نامشخص'),
        o.createdAt,
      ])
    );
    downloadCsvFile('ams-recent-orders.csv', csv);
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 h-28 rounded-xl bg-white border border-black/[0.08]" />
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="h-28 rounded-xl bg-white border border-black/[0.08]"
              />
            ))}
          </div>
        </div>
        <Card>
          <LoadingSkeleton rows={6} />
        </Card>
      </div>
    );
  }

  if (error || !data || !data.metrics) {
    return (
      <ErrorState
        message={error || 'اطلاعات داشبورد در دسترس نیست یا ساختار پاسخ سرور نامعتبر است.'}
        onRetry={() => void loadDashboard(true)}
      />
    );
  }

  const metrics = reconciledMetrics ?? {
    ...data.metrics,
    confirmedOrdersCount: Math.max(0, data.metrics.totalOrders - (data.metrics.cancelledOrdersCount ?? 0)),
    reconciledFromOrders: false,
  };
  const safeStatusBreakdown = resolveStatusBreakdown(data.statusBreakdown, effectiveOrders);
  const safeLowStockProducts = Array.isArray(data.lowStockProducts) ? data.lowStockProducts : [];
  const safeRecentOrders = Array.isArray(data.recentOrders) ? data.recentOrders : [];
  const safeTopSelling = Array.isArray(data.topSellingProducts) ? data.topSellingProducts : [];
  const safeRecentActivities = Array.isArray(data.recentActivities) ? data.recentActivities : [];

  const rawStatusTotal = safeStatusBreakdown.reduce(
    (sum, item) => sum + (Number.isFinite(item?.count) ? Math.max(0, item.count) : 0),
    0
  );
  const totalStatusCount = Math.max(1, rawStatusTotal);

  const statusColorBar: Record<OrderStatus, string> = {
    pending_payment: 'bg-[#d97706]',
    paid: 'bg-[#0f49bd]',
    preparing: 'bg-[#d97706]',
    shipped: 'bg-[#52565e]',
    delivered: 'bg-[#16a34a]',
    cancelled: 'bg-[#b42318]',
    expired: 'bg-[#9aa0ab]',
    returned: 'bg-[#d97706]',
  };

  return (
    <div className="space-y-6">
      {/* Contextual title & filter controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-[#111315]">
            نمای کلی عملیات و فروش
          </h1>
          <p className="mt-1 text-xs text-[#52565e]">
            <span>فروشگاه موبایل امیر</span>
            <span className="mx-2 text-[#9aa0ab]" aria-hidden="true">·</span>
            <span className="tabular-nums-fa">{formatPersianDate(new Date().toISOString())}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            aria-label="شروع بازه"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="h-9 px-2.5 rounded-lg border border-black/[0.14] bg-white text-[11px] text-[#111315] focus:outline-none focus:border-[#0f49bd]"
          />
          <input
            type="date"
            aria-label="پایان بازه"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="h-9 px-2.5 rounded-lg border border-black/[0.14] bg-white text-[11px] text-[#111315] focus:outline-none focus:border-[#0f49bd]"
          />
          {(dateFrom || dateTo) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setDateFrom('');
                setDateTo('');
              }}
            >
              پاک کردن بازه
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void loadDashboard(true);
              void loadOrdersForAnalytics(true);
            }}
            icon={<RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
          >
            به‌روزرسانی
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={safeRecentOrders.length === 0}
            onClick={handleExportRecentOrders}
            icon={<Download className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
          >
            خروجی CSV
          </Button>
        </div>
      </div>

      {/* Asymmetric KPI Strip: 1 Lead Metric + 3 Compact Figures */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card padding="md" className="lg:col-span-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#52565e]">فروش تاییدشده (پرداخت قطعی)</span>
            <Link
              to="/orders"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0f49bd] hover:underline"
            >
              <span>جزئیات سفارش‌ها</span>
              <ArrowLeft className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
            </Link>
          </div>
          <div>
            <p className="text-2xl font-semibold text-[#111315] tabular-nums-fa">
              {formatToman(metrics.confirmedRevenue)}
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-[#52565e]">
              {formatTomanWords(metrics.confirmedRevenue)}
            </p>
            <p className="mt-1 text-xs text-[#52565e] tabular-nums-fa">
              {formatPersianNumber(metrics.confirmedOrdersCount)} سفارش تاییدشده از{' '}
              {formatPersianNumber(metrics.totalOrders)} سفارش کل
              {metrics.pendingPaymentCount !== undefined && metrics.pendingPaymentCount > 0
                ? ` · ${formatPersianNumber(metrics.pendingPaymentCount)} در انتظار پرداخت`
                : ''}
            </p>
          </div>
        </Card>

        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card padding="md" className="flex flex-col justify-between gap-3">
            <span className="text-xs font-medium text-[#52565e]">صف آماده‌سازی</span>
            <div>
              <p className="text-lg font-semibold text-[#111315] tabular-nums-fa">
                {formatPersianNumber(metrics.totalOrders)} سفارش
              </p>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs tabular-nums-fa">
                <span className="inline-flex items-center gap-1.5 text-[#9a4a06] font-medium">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#d97706] shrink-0" aria-hidden="true" />
                  <span>{formatPersianNumber(metrics.pendingOrdersCount)} در انتظار ارسال</span>
                </span>
                {metrics.cancelledOrdersCount !== undefined && metrics.cancelledOrdersCount > 0 && (
                  <span className="text-[#b42318] font-medium">
                    · {formatPersianNumber(metrics.cancelledOrdersCount)} لغوشده
                  </span>
                )}
              </p>
            </div>
          </Card>

          <Card padding="md" className="flex flex-col justify-between gap-3">
            <span className="text-xs font-medium text-[#52565e]">مشتریان فروشگاه</span>
            <div>
              <p className="text-lg font-semibold text-[#111315] tabular-nums-fa">
                {formatPersianNumber(metrics.totalCustomers)} حساب
              </p>
              <p className="mt-1 text-xs text-[#52565e] tabular-nums-fa">
                {metrics.newCustomersCount !== undefined
                  ? `${formatPersianNumber(metrics.newCustomersCount)} عضو جدید در بازه`
                  : 'کاربران ثبت‌نام‌شده در سامانه'}
              </p>
            </div>
          </Card>

          <Card padding="md" className="flex flex-col justify-between gap-3">
            <span className="text-xs font-medium text-[#52565e]">وضعیت کالاها</span>
            <div>
              <p className="text-lg font-semibold text-[#111315] tabular-nums-fa">
                {formatPersianNumber(metrics.totalProducts)} محصول
              </p>
              <p className="mt-1 text-xs text-[#52565e] tabular-nums-fa">
                <span className="text-[#9a4a06] font-medium">
                  {formatPersianNumber(metrics.lowStockCount)} کم‌موجود
                </span>
                <span className="mx-1.5 text-[#9aa0ab]" aria-hidden="true">·</span>
                <span className="text-[#b42318] font-medium">
                  {formatPersianNumber(metrics.outOfStockProducts)} ناموجود
                </span>
              </p>
              {(metrics.publishedProducts !== undefined || metrics.unpublishedProducts !== undefined) && (
                <p className="mt-1 text-[11px] text-[#7c818c] tabular-nums-fa">
                  {metrics.publishedProducts !== undefined
                    ? `${formatPersianNumber(metrics.publishedProducts)} منتشرشده`
                    : ''}
                  {metrics.publishedProducts !== undefined && metrics.unpublishedProducts !== undefined
                    ? ' · '
                    : ''}
                  {metrics.unpublishedProducts !== undefined
                    ? `${formatPersianNumber(metrics.unpublishedProducts)} پیش‌نویس`
                    : ''}
                </p>
              )}
            </div>
          </Card>
        </div>
      </div>

      {/* Periodic Sales Breakdown (Today, This Month, This Year, AOV) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card padding="sm" className="space-y-1">
          <p className="text-[11px] text-[#52565e]">فروش امروز</p>
          <p className="text-sm font-semibold text-[#111315] tabular-nums-fa">
            {formatToman(periodicMetrics.todayRevenue)}
          </p>
          <p className="text-[11px] text-[#7c818c] tabular-nums-fa">
            {formatPersianNumber(periodicMetrics.todayOrders)} سفارش ثبت‌شده
          </p>
        </Card>

        <Card padding="sm" className="space-y-1">
          <p className="text-[11px] text-[#52565e]">فروش این ماه</p>
          <p className="text-sm font-semibold text-[#111315] tabular-nums-fa">
            {formatToman(periodicMetrics.monthlyRevenue)}
          </p>
          <p className="text-[11px] text-[#7c818c] tabular-nums-fa">
            {periodicMetrics.currentMonthLabel} · {formatPersianNumber(periodicMetrics.monthlyOrders)} سفارش
          </p>
        </Card>

        <Card padding="sm" className="space-y-1">
          <p className="text-[11px] text-[#52565e]">فروش امسال</p>
          <p className="text-sm font-semibold text-[#111315] tabular-nums-fa">
            {formatToman(periodicMetrics.annualRevenue)}
          </p>
          <p className="text-[11px] text-[#7c818c] tabular-nums-fa">
            سال {periodicMetrics.currentYearLabel} · {formatPersianNumber(periodicMetrics.annualOrders)} سفارش
          </p>
        </Card>

        <Card padding="sm" className="space-y-1">
          <p className="text-[11px] text-[#52565e]">میانگین سبد خرید (AOV)</p>
          <p className="text-sm font-semibold text-[#0f49bd] tabular-nums-fa">
            {formatToman(periodicMetrics.averageOrderValue)}
          </p>
          <p className="text-[11px] text-[#7c818c] tabular-nums-fa">
            در سفارش‌های تاییدشده
          </p>
        </Card>
      </div>

      {/* Main Analytics + Low Stock Alerts Split */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        <Card padding="lg" className="xl:col-span-2 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#111315]">
                نمودار فروش ({GRANULARITY_LABELS[granularity]}) و ترکیب وضعیت سفارش‌ها
              </h2>
              <p className="mt-0.5 text-xs text-[#52565e]">
                گزارش دوره‌ای فروش تاییدشده در فروشگاه
              </p>
            </div>
            <Link
              to="/orders"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0f49bd] hover:underline"
            >
              <span>مدیریت سفارش‌ها</span>
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            </Link>
          </div>

          <SalesRevenueChart
            data={resolvedRevenueSeries}
            granularity={granularity}
            onGranularityChange={setGranularity}
          />

          <div className="pt-4 border-t border-black/[0.08] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[#111315]">
                ترکیب وضعیت سفارش‌ها
              </h3>
              <span className="text-[11px] text-[#52565e] tabular-nums-fa">
                مجموع: {formatPersianNumber(rawStatusTotal)} سفارش
              </span>
            </div>

            {safeStatusBreakdown.length === 0 ? (
              <p className="text-xs text-[#7c818c]">
                اطلاعات ترکیب وضعیت سفارش‌ها در دسترس نیست
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {safeStatusBreakdown.map((item) => {
                  const countVal = Number.isFinite(item?.count) ? Math.max(0, item.count) : 0;
                  const pct = Math.round((countVal / totalStatusCount) * 100);
                  const normalizedStatus = String(item.status || '').trim().toLowerCase() as OrderStatus;
                  const statusLabel =
                    ORDER_STATUS_LABELS[normalizedStatus] || String(item.status || 'نامشخص');
                  const barClass = statusColorBar[normalizedStatus] || 'bg-[#7c818c]';
                  const statusRev = statusRevenueMap.get(normalizedStatus) ?? 0;

                  return (
                    <div key={String(item.status)} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-1 text-xs">
                        <span className="text-[#52565e] truncate">{statusLabel}</span>
                        <span className="font-semibold text-[#111315] tabular-nums-fa shrink-0">
                          {formatPersianNumber(countVal)} ({formatPersianNumber(pct)}٪)
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[#f1f2f4] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${barClass}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      {statusRev > 0 && (
                        <p className="text-[11px] text-[#7c818c] tabular-nums-fa">
                          {formatToman(statusRev)}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </Card>

        <Card padding="lg" className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#111315]">هشدار موجودی انبار</h2>
            <Link
              to="/inventory"
              className="text-xs font-medium text-[#0f49bd] hover:underline"
            >
              مشاهده همه
            </Link>
          </div>

          <p className="text-xs text-[#52565e] tabular-nums-fa">
            کالاهای با موجودی کمتر یا مساوی {toPersianDigits(preferences.lowStockThreshold)} عدد
          </p>

          {safeLowStockProducts.length === 0 ? (
            <EmptyState
              title="تمام کالاها موجودی کافی دارند"
              description="هیچ کالایی زیر آستانه هشدار قرار ندارد."
              icon={<Package className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />}
            />
          ) : (
            <div className="divide-y divide-black/[0.06]">
              {safeLowStockProducts.map((product) => (
                <div
                  key={product.id}
                  className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <ProductThumb src={product.image} alt={product.nameFa} sizeClass="h-9 w-9" />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#111315] line-clamp-1">
                        {product.nameFa}
                      </p>
                      <p className="text-[11px] text-[#52565e] truncate tabular-nums-fa">
                        {product.brand} · {toPersianDigits(product.stockCount)} عدد باقیمانده
                      </p>
                    </div>
                  </div>
                  <StockStatusTag
                    inStock={product.inStock}
                    stockCount={product.stockCount}
                    lowThreshold={preferences.lowStockThreshold}
                  />
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Recent Orders Table */}
      <Card padding="lg" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#111315]">آخرین سفارش‌های ثبت‌شده</h2>
            <p className="mt-0.5 text-xs text-[#52565e]">
              برای بررسی اقلام و تغییر وضعیت، کد سفارش را انتخاب کنید
            </p>
          </div>
          <Link
            to="/orders"
            className="inline-flex items-center gap-1 text-xs font-medium text-[#0f49bd] hover:underline"
          >
            <span>مشاهده همه سفارش‌ها</span>
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
          </Link>
        </div>

        {safeRecentOrders.length === 0 ? (
          <EmptyState
            title="هنوز سفارشی ثبت نشده است"
            description="پس از ثبت اولین سفارش در فروشگاه، جزئیات آن اینجا نمایش داده می‌شود."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="border-b border-black/[0.08] text-xs font-medium text-[#52565e]">
                  <th className="py-2.5 px-3">کد سفارش</th>
                  <th className="py-2.5 px-3">مشتری</th>
                  <th className="py-2.5 px-3">تعداد اقلام</th>
                  <th className="py-2.5 px-3">مبلغ کل</th>
                  <th className="py-2.5 px-3">وضعیت سفارش و پرداخت</th>
                  <th className="py-2.5 px-3">زمان ثبت</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.06] text-xs">
                {safeRecentOrders.map((order) => {
                  const safeOrderItems = Array.isArray(order.items) ? order.items : [];
                  return (
                    <tr
                      key={order.orderCode}
                      className="hover:bg-[#f7f8fa] transition-colors duration-150"
                    >
                      <td className="py-3 px-3 font-mono font-medium text-[#0f49bd] tabular-nums-fa" dir="ltr">
                        <button
                          type="button"
                          onClick={() => navigate(`/orders?orderCode=${encodeURIComponent(order.orderCode)}`)}
                          className="hover:underline"
                        >
                          #{order.orderCode}
                        </button>
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-medium text-[#111315]">{order.customerName}</p>
                        <p className="text-[11px] text-[#7c818c] tabular-nums-fa">
                          {canViewFullPii
                            ? toPersianDigits(order.customerPhone)
                            : maskPhone(order.customerPhone)}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-[#52565e] tabular-nums-fa">
                        {toPersianDigits(safeOrderItems.length)} کالا
                      </td>
                      <td className="py-3 px-3 font-medium text-[#111315] tabular-nums-fa">
                        {formatToman(order.totalAmount)}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <OrderStatusBadge status={order.status} />
                          <OrderPaymentBadge order={order} />
                        </div>
                      </td>
                      <td className="py-3 px-3 text-[#52565e]">{order.createdAt}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {(safeTopSelling.length > 0 || safeRecentActivities.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {safeTopSelling.length > 0 && (
            <Card padding="lg" className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#111315]">محصولات پرفروش</h2>
                <Link
                  to="/products"
                  className="text-xs font-medium text-[#0f49bd] hover:underline"
                >
                  فهرست محصولات
                </Link>
              </div>
              <div className="divide-y divide-black/[0.06]">
                {safeTopSelling.map((item) => (
                  <div key={item.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <ProductThumb src={item.image} alt={item.nameFa} sizeClass="h-9 w-9" />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[#111315] truncate">{item.nameFa}</p>
                        <p className="text-[11px] text-[#52565e] truncate tabular-nums-fa">
                          {item.brand ? `${item.brand} · ` : ''}
                          {formatPersianNumber(item.soldCount)} فروش
                        </p>
                      </div>
                    </div>
                    <p className="text-xs font-semibold text-[#111315] whitespace-nowrap tabular-nums-fa">
                      {formatToman(item.revenue)}
                    </p>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {safeRecentActivities.length > 0 && (
            <Card padding="lg" className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#111315]">فعالیت‌های اخیر مدیریت</h2>
                <Link
                  to="/audit-logs"
                  className="text-xs font-medium text-[#0f49bd] hover:underline"
                >
                  مشاهده گزارش کامل
                </Link>
              </div>
              <div className="divide-y divide-black/[0.06]">
                {safeRecentActivities.map((log) => (
                  <div key={log.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-[#111315] truncate">
                        {AUDIT_ACTION_LABELS[log.action] || log.action}
                      </p>
                      <p className="text-[11px] text-[#52565e] font-mono truncate" dir="ltr">
                        {log.adminEmail}
                      </p>
                    </div>
                    <span className="text-[11px] text-[#7c818c] whitespace-nowrap tabular-nums-fa">
                      {formatPersianDateTime(log.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
