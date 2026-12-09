import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  EyeOff,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { DeliverySlot, OrderRecord, OrderStatus } from '../types/admin';
import { adminApi } from '../services/adminApi';
import { fetchWithDedupe, getCachedValue, invalidateCachePrefix } from '../services/adminCache';
import { ApiError } from '../services/apiClient';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { useToast } from '../context/ToastContext';
import { useStoreCheckoutMethods } from '../hooks/useStoreCheckoutMethods';
import { useRouter } from '../router';
import {
  buildCsv,
  DELIVERY_SLOT_LABELS,
  downloadCsvFile,
  formatToman,
  ORDER_STATUS_LABELS,
  resolveOrderPaymentMethodLabel,
  resolveOrderPaymentMethodSummary,
  resolveOrderPaymentSummary,
  resolveOrderShippingSummary,
  STANDARD_PAYMENT_METHODS,
  STANDARD_SHIPPING_CARRIERS,
  toPersianDigits,
} from '../utils/formatters';
import {
  filterAndSortOrders,
  matchesOrderFilters,
  type OrderPaymentFilter,
  type OrderSortOption,
  type OrderTrackingFilter,
} from '../utils/orderFilters';
import {
  formatGregorianKeyToJalali,
  paginateSlice,
  resolveDateRangeBounds,
  type DateRangePreset,
} from '../utils/dateRangeFilters';
import { collectAllPaginatedItems } from '../utils/paginatedCollector';
import { maskPhone } from '../utils/masking';
import { buildOrderEventMessage } from '../utils/notifications';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { PriceInput } from '../components/ui/PriceInput';
import { DateRangeFields } from '../components/ui/DateRangeFields';
import { Pagination } from '../components/ui/Pagination';
import { OrderPaymentBadge, OrderStatusBadge } from '../components/ui/StatusBadge';
import { EmptyState, ErrorState, LoadingSkeleton } from '../components/ui/StateViews';
import { OrderDetailDrawer } from '../components/orders/OrderDetailDrawer';
import { ManualOrderModal } from '../components/orders/ManualOrderModal';

export function OrdersPage() {
  const { searchParams } = useRouter();
  const { preferences, can, canViewFullPii } = useAuth();
  const { dispatchEventNotification } = useNotifications();
  const { pushToast } = useToast();

  const { shippingMethods: storeShippingMethods, paymentMethods: storePaymentMethods } =
    useStoreCheckoutMethods();

  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(() => searchParams.get('search') || '');
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'all'>('all');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<OrderPaymentFilter>('all');
  const [slotFilter, setSlotFilter] = useState<DeliverySlot | 'all'>('all');
  const [shippingCarrierFilter, setShippingCarrierFilter] = useState<string>('all');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState<string>('all');
  const [cityFilter, setCityFilter] = useState<string>('all');
  const [trackingFilter, setTrackingFilter] = useState<OrderTrackingFilter>('all');
  const [minAmount, setMinAmount] = useState<number | null>(null);
  const [maxAmount, setMaxAmount] = useState<number | null>(null);
  const [datePreset, setDatePreset] = useState<DateRangePreset>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState<OrderSortOption>('newest');
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);
  const [revealPii, setRevealPii] = useState(false);

  const [items, setItems] = useState<OrderRecord[]>([]);
  const [filteredAllOrders, setFilteredAllOrders] = useState<OrderRecord[] | null>(null);
  const [knownCities, setKnownCities] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [manualModalOpen, setManualModalOpen] = useState(false);

  const canUpdateOrders = can('orders.update');
  const canCancelOrders = can('orders.cancel');
  const showFullPii = canViewFullPii && revealPii;

  const shippingCarrierOptions = useMemo(() => {
    const standardCodes = new Set<string>(STANDARD_SHIPPING_CARRIERS.map((c) => c.code));
    const customExtras = storeShippingMethods
      .filter((sm) => sm.code && !standardCodes.has(sm.code.trim().toLowerCase()))
      .map((sm) => ({ code: sm.code, label: sm.label }));
    return [
      ...STANDARD_SHIPPING_CARRIERS.map((c) => ({ code: c.code, label: c.label })),
      ...customExtras,
    ];
  }, [storeShippingMethods]);

  const paymentMethodOptions = useMemo(() => {
    const standardCodes = new Set<string>(STANDARD_PAYMENT_METHODS.map((p) => p.code));
    const customExtras = storePaymentMethods
      .filter((pm) => pm.id && !standardCodes.has(pm.id.trim().toLowerCase()))
      .map((pm) => ({ code: pm.id, label: pm.label }));
    return [
      ...STANDARD_PAYMENT_METHODS.map((p) => ({ code: p.code, label: p.label })),
      ...customExtras,
    ];
  }, [storePaymentMethods]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const querySearch = searchParams.get('search');
    if (querySearch !== null) {
      setSearch(querySearch);
      setDebouncedSearch(querySearch);
      setPage(1);
    }
    const orderCodeParam = searchParams.get('orderCode');
    if (orderCodeParam) {
      void adminApi
        .getOrder(orderCodeParam)
        .then((res) => setSelectedOrder(res.order))
        .catch(() => undefined);
    }
  }, [searchParams]);

  const loadOrders = useCallback(
    async (forceRefresh = false) => {
      if (forceRefresh) {
        invalidateCachePrefix('orders:');
      }

      const effectiveBounds = resolveDateRangeBounds(datePreset, dateFrom, dateTo);
      const cacheKey = [
        'orders:list',
        debouncedSearch.trim(),
        statusFilter,
        paymentStatusFilter,
        slotFilter,
        shippingCarrierFilter,
        paymentMethodFilter,
        cityFilter,
        trackingFilter,
        minAmount ?? '',
        maxAmount ?? '',
        datePreset,
        effectiveBounds.fromKey ?? '',
        effectiveBounds.toKey ?? '',
        sortBy,
        page,
        pageSize,
      ].join(':');

      const cached = !forceRefresh
        ? getCachedValue<{
            items: OrderRecord[];
            total: number;
            totalPages: number;
            page: number;
            allFiltered?: OrderRecord[] | null;
          }>(cacheKey)
        : null;

      if (cached) {
        setItems(Array.isArray(cached.data.items) ? cached.data.items : []);
        setTotal(cached.data.total);
        setTotalPages(cached.data.totalPages);
        setFilteredAllOrders(cached.data.allFiltered ?? null);
        setLoading(false);
        setError(null);
        if (cached.isFresh) return;
      } else {
        setLoading(true);
        setError(null);
      }

      try {
        const res = await fetchWithDedupe(cacheKey, async () => {
          const criteria = {
            search: debouncedSearch.trim(),
            status: statusFilter,
            paymentStatus: paymentStatusFilter,
            deliverySlot: slotFilter,
            shippingCarrier: shippingCarrierFilter,
            paymentMethod: paymentMethodFilter,
            city: cityFilter,
            trackingStatus: trackingFilter,
            minAmount,
            maxAmount,
            datePreset,
            dateFrom,
            dateTo,
            sort: sortBy,
          };

          const hasClientOnlyFilter =
            paymentStatusFilter !== 'all' ||
            shippingCarrierFilter !== 'all' ||
            paymentMethodFilter !== 'all' ||
            cityFilter !== 'all' ||
            trackingFilter !== 'all' ||
            (minAmount !== null && minAmount > 0) ||
            (maxAmount !== null && maxAmount > 0) ||
            datePreset !== 'all' ||
            Boolean(dateFrom) ||
            Boolean(dateTo) ||
            sortBy !== 'newest';

          const firstRes = await adminApi.listOrders({
            search: debouncedSearch.trim() || undefined,
            status: statusFilter,
            deliverySlot: slotFilter,
            shippingCarrier: shippingCarrierFilter,
            paymentMethod: paymentMethodFilter,
            dateFrom: effectiveBounds.fromKey || undefined,
            dateTo: effectiveBounds.toKey || undefined,
            page,
            pageSize,
          });

          const firstItems = Array.isArray(firstRes.items) ? firstRes.items : [];
          const hasServerMismatch =
            firstItems.length > pageSize ||
            (firstItems.length === 0 && firstRes.total > 0) ||
            (firstRes.pageSize !== pageSize && firstRes.total > pageSize) ||
            (firstRes.page !== page && firstRes.total > firstItems.length) ||
            firstItems.some(
              (o) =>
                !matchesOrderFilters(
                  o,
                  {
                    search: debouncedSearch.trim(),
                    status: statusFilter,
                    deliverySlot: slotFilter,
                  },
                  storeShippingMethods,
                  storePaymentMethods
                )
            );

          // If search returned 0 items from server (e.g. backend didn't normalize # / Persian digits / nested item names), verify against full snapshot
          const shouldVerifyEmptySearch =
            Boolean(debouncedSearch.trim()) && firstItems.length === 0;

          if (!hasClientOnlyFilter && !hasServerMismatch && !shouldVerifyEmptySearch) {
            return {
              items: firstItems,
              total: firstRes.total,
              totalPages: firstRes.totalPages,
              page: firstRes.page,
              allFiltered: null as OrderRecord[] | null,
            };
          }

          const allOrders = await fetchWithDedupe('orders:snapshot:all', () =>
            collectAllPaginatedItems(
              (p, ps) => adminApi.listOrders({ page: p, pageSize: ps }),
              (o) => o.orderCode || o.id || ''
            )
          );

          const filtered = filterAndSortOrders(
            allOrders,
            criteria,
            storeShippingMethods,
            storePaymentMethods
          );
          const paged = paginateSlice(filtered, page, pageSize);

          return {
            items: paged.items,
            total: paged.total,
            totalPages: paged.totalPages,
            page: paged.page,
            allFiltered: filtered,
          };
        });

        const nextItems = Array.isArray(res.items) ? res.items : [];
        setItems(nextItems);
        setTotal(res.total);
        setTotalPages(res.totalPages);
        setFilteredAllOrders(res.allFiltered ?? null);
        if (res.page !== page) {
          setPage(res.page);
        }

        const citySource = res.allFiltered ?? nextItems;
        if (citySource.length > 0) {
          setKnownCities((prev) => {
            const merged = new Set(prev);
            for (const o of citySource) {
              if (o.city && o.city.trim()) merged.add(o.city.trim());
            }
            return Array.from(merged).sort((a, b) => a.localeCompare(b, 'fa'));
          });
        }
      } catch (err) {
        if (!cached) {
          setError(err instanceof ApiError ? err.message : 'خطا در دریافت لیست سفارش‌ها.');
        }
      } finally {
        setLoading(false);
      }
    },
    [
      debouncedSearch,
      statusFilter,
      paymentStatusFilter,
      slotFilter,
      shippingCarrierFilter,
      paymentMethodFilter,
      cityFilter,
      trackingFilter,
      minAmount,
      maxAmount,
      datePreset,
      dateFrom,
      dateTo,
      sortBy,
      page,
      pageSize,
      storeShippingMethods,
      storePaymentMethods,
    ]
  );

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const handleToggleRevealPii = () => {
    if (!canViewFullPii) return;
    const next = !revealPii;
    setRevealPii(next);
    if (next) {
      void adminApi.recordSensitiveAccess({
        targetType: 'order_list',
        targetId: `page-${page}`,
        field: 'customer_phone',
      });
    }
  };

  const openOrderDrawer = async (order: OrderRecord) => {
    setSelectedOrder(order);
    try {
      const res = await adminApi.getOrder(order.orderCode);
      setSelectedOrder((prev) =>
        prev && prev.orderCode === order.orderCode ? res.order : prev
      );
    } catch {
      // Keep list record visible if detail fetch fails transiently
    }
  };

  const reconcileConfirmedOrder = async (
    orderCode: string,
    serverOrder: OrderRecord | null
  ): Promise<OrderRecord | null> => {
    if (serverOrder) {
      setSelectedOrder(serverOrder);
      setItems((prev) =>
        prev.map((o) => (o.orderCode === orderCode ? serverOrder : o))
      );
      return serverOrder;
    }
    // Re-fetch authoritative order from server instead of optimistic local fabrication
    try {
      const refreshed = await adminApi.getOrder(orderCode);
      setSelectedOrder(refreshed.order);
      setItems((prev) =>
        prev.map((o) => (o.orderCode === orderCode ? refreshed.order : o))
      );
      return refreshed.order;
    } catch {
      await loadOrders(true);
      return null;
    }
  };

  const handleUpdateOrder = async (
    orderCode: string,
    payload: {
      status: OrderStatus;
      adminNote: string;
      trackingCode?: string | null;
      notifyCustomer?: boolean;
    },
    orderId?: string
  ) => {
    const previousOrder =
      selectedOrder?.orderCode === orderCode
        ? selectedOrder
        : items.find((o) => o.orderCode === orderCode) || null;
    try {
      const res = await adminApi.updateOrder(
        orderCode,
        {
          status: payload.status,
          adminNote: payload.adminNote,
          trackingCode: payload.trackingCode,
        },
        orderId
      );
      const confirmed = await reconcileConfirmedOrder(orderCode, res.order);
      const targetOrder = confirmed || previousOrder;
      const finalStatus = confirmed?.status ?? payload.status;

      if (payload.notifyCustomer !== false) {
        const msgPayload = buildOrderEventMessage({
          orderCode,
          customerName: targetOrder?.customerName,
          status: finalStatus,
          trackingCode: payload.trackingCode ?? targetOrder?.trackingCode,
          totalAmount: targetOrder?.totalAmount,
        });
        void dispatchEventNotification(
          {
            eventType: msgPayload.eventType,
            channels: ['in_site', 'sms', 'email', 'push'],
            title: msgPayload.title,
            message: msgPayload.message,
            link: `/orders?orderCode=${encodeURIComponent(orderCode)}`,
            targetUserId: targetOrder?.userId ?? null,
            targetUserName: targetOrder?.customerName ?? null,
            recipientPhone: targetOrder?.customerPhone ?? null,
            metadata: {
              orderCode,
              status: finalStatus,
              trackingCode: payload.trackingCode ?? targetOrder?.trackingCode ?? null,
            },
          },
          { silentToast: true }
        );
      }

      pushToast({
        tone: 'success',
        title: 'سفارش به‌روزرسانی شد',
        description: `وضعیت سفارش #${orderCode} به «${ORDER_STATUS_LABELS[finalStatus] || finalStatus}» تغییر یافت.`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'خطا در به‌روزرسانی سفارش',
        description: err instanceof ApiError ? err.message : 'دوباره تلاش کنید.',
      });
      throw err;
    }
  };

  const handleCancelOrder = async (
    orderCode: string,
    payload: { reason: string; restoreStock: boolean },
    orderId?: string
  ) => {
    const previousOrder =
      selectedOrder?.orderCode === orderCode
        ? selectedOrder
        : items.find((o) => o.orderCode === orderCode) || null;
    try {
      const res = await adminApi.cancelOrder(orderCode, payload, orderId);
      const confirmed = await reconcileConfirmedOrder(orderCode, res.order);
      const targetOrder = confirmed || previousOrder;
      const msgPayload = buildOrderEventMessage({
        orderCode,
        customerName: targetOrder?.customerName,
        status: 'cancelled',
      });
      void dispatchEventNotification(
        {
          eventType: msgPayload.eventType,
          channels: ['in_site', 'sms', 'email', 'push'],
          title: msgPayload.title,
          message: `${msgPayload.message} دلیل: ${payload.reason}`,
          link: `/orders?orderCode=${encodeURIComponent(orderCode)}`,
          targetUserId: targetOrder?.userId ?? null,
          targetUserName: targetOrder?.customerName ?? null,
          recipientPhone: targetOrder?.customerPhone ?? null,
          metadata: { orderCode, status: 'cancelled' },
        },
        { silentToast: true }
      );
      pushToast({
        tone: 'success',
        title: 'سفارش لغو شد',
        description: `سفارش #${orderCode} در سرور لغو و موجودی مرتبط بررسی شد.`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'خطا در لغو سفارش',
        description: err instanceof ApiError ? err.message : 'لغو سفارش انجام نشد.',
      });
      throw err;
    }
  };

  const safeItems = Array.isArray(items) ? items : [];
  const exportSource = filteredAllOrders && filteredAllOrders.length > 0 ? filteredAllOrders : safeItems;

  const filteredAmountSum = useMemo(() => {
    const src = filteredAllOrders ?? safeItems;
    return src.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);
  }, [filteredAllOrders, safeItems]);

  const handleExportCsv = () => {
    if (exportSource.length === 0) return;
    const csv = buildCsv(
      [
        'کد سفارش',
        'مشتری',
        'تلفن',
        'شهر',
        'نحوه ارسال',
        'بازه ارسال',
        'نحوه پرداخت',
        'کد شاپرک',
        'کد رهگیری پستی',
        'مالیات (تومان)',
        'مبلغ کل',
        'وضعیت پردازش',
        'وضعیت پرداخت',
        'تاریخ',
      ],
      exportSource.map((o) => [
        o.orderCode,
        o.customerName,
        showFullPii ? o.customerPhone : maskPhone(o.customerPhone),
        o.city,
        resolveOrderShippingSummary(o, storeShippingMethods).label,
        DELIVERY_SLOT_LABELS[o.deliverySlot] || o.deliverySlot,
        resolveOrderPaymentMethodLabel(o, storePaymentMethods),
        o.shaparakRef,
        o.trackingCode || '—',
        o.taxAmount ?? 0,
        o.totalAmount,
        ORDER_STATUS_LABELS[o.status] || String(o.status || 'نامشخص'),
        resolveOrderPaymentSummary(o).label,
        o.createdAt,
      ])
    );
    downloadCsvFile('ams-orders.csv', csv);
  };

  const activeAdvancedCount =
    (shippingCarrierFilter !== 'all' ? 1 : 0) +
    (paymentMethodFilter !== 'all' ? 1 : 0) +
    (slotFilter !== 'all' ? 1 : 0) +
    (cityFilter !== 'all' ? 1 : 0) +
    (trackingFilter !== 'all' ? 1 : 0) +
    (minAmount !== null && minAmount > 0 ? 1 : 0) +
    (maxAmount !== null && maxAmount > 0 ? 1 : 0) +
    (dateFrom || dateTo ? 1 : 0);

  const hasActiveFilters =
    Boolean(search.trim()) ||
    statusFilter !== 'all' ||
    paymentStatusFilter !== 'all' ||
    datePreset !== 'all' ||
    sortBy !== 'newest' ||
    activeAdvancedCount > 0;

  const handleResetFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setStatusFilter('all');
    setPaymentStatusFilter('all');
    setSlotFilter('all');
    setShippingCarrierFilter('all');
    setPaymentMethodFilter('all');
    setCityFilter('all');
    setTrackingFilter('all');
    setMinAmount(null);
    setMaxAmount(null);
    setDatePreset('all');
    setDateFrom('');
    setDateTo('');
    setSortBy('newest');
    setPage(1);
  };

  const activeDateBounds = resolveDateRangeBounds(datePreset, dateFrom, dateTo);

  return (
    <div className="space-y-6">
      <div className={selectedOrder ? 'space-y-6 ams-no-print' : 'space-y-6'}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-[#111315]">مدیریت سفارش‌ها و مرسولات</h1>
            <p className="mt-1 text-xs text-[#52565e]">
              جستجوی سریع با کد سفارش، نام مشتری، موبایل، کد رهگیری، بازه زمانی و مبلغ
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void loadOrders(true)}
              icon={<RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
            >
              به‌روزرسانی
            </Button>
            {canViewFullPii && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleToggleRevealPii}
                icon={
                  showFullPii ? (
                    <EyeOff className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  )
                }
              >
                {showFullPii ? 'پوشاندن شماره تماس' : 'نمایش شماره تماس'}
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              disabled={exportSource.length === 0}
              onClick={handleExportCsv}
              icon={<Download className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
            >
              خروجی CSV سفارش‌ها
            </Button>
            {canUpdateOrders && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setManualModalOpen(true)}
                icon={<Plus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
              >
                ثبت سفارش دستی
              </Button>
            )}
          </div>
        </div>

        <Card padding="sm">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[260px]">
                <Search
                  className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#7c818c]"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="جستجو با کد سفارش (#AMS...)، نام، موبایل، کد رهگیری یا نام کالا"
                  aria-label="جستجوی سفارش"
                  className="w-full h-9 pr-9 pl-8 rounded-lg border border-black/[0.14] bg-[#f6f6f7] text-xs text-[#111315] placeholder:text-[#7c818c] focus:bg-white focus:outline-none focus:border-[#0f49bd]"
                />
                {search && (
                  <button
                    type="button"
                    aria-label="پاک کردن عبارت جستجو"
                    onClick={() => {
                      setSearch('');
                      setDebouncedSearch('');
                      setPage(1);
                    }}
                    className="absolute left-2 top-1/2 -translate-y-1/2 h-5 w-5 inline-flex items-center justify-center rounded text-[#7c818c] hover:text-[#111315]"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  </button>
                )}
              </div>

              <select
                aria-label="فیلتر وضعیت سفارش"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as OrderStatus | 'all');
                  setPage(1);
                }}
                className="h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              >
                <option value="all">همه وضعیت‌های سفارش</option>
                {Object.entries(ORDER_STATUS_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>

              <select
                aria-label="فیلتر وضعیت پرداخت"
                value={paymentStatusFilter}
                onChange={(e) => {
                  setPaymentStatusFilter(e.target.value as OrderPaymentFilter);
                  setPage(1);
                }}
                className="h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              >
                <option value="all">همه وضعیت‌های پرداخت</option>
                <option value="paid">پرداخت تاییدشده</option>
                <option value="unpaid">پرداخت‌نشده</option>
                <option value="pending">در انتظار تایید درگاه</option>
                <option value="failed">پرداخت ناموفق</option>
                <option value="refunded">مستردشده</option>
              </select>

              <DateRangeFields
                preset={datePreset}
                dateFrom={dateFrom}
                dateTo={dateTo}
                showCustomInputs={false}
                onPresetChange={(next) => {
                  setDatePreset(next);
                  if (next !== 'custom') {
                    setDateFrom('');
                    setDateTo('');
                  } else {
                    setAdvancedOpen(true);
                  }
                  setPage(1);
                }}
                onDateFromChange={(val) => {
                  setDateFrom(val);
                  setPage(1);
                }}
                onDateToChange={(val) => {
                  setDateTo(val);
                  setPage(1);
                }}
              />

              <select
                aria-label="مرتب‌سازی سفارش‌ها"
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value as OrderSortOption);
                  setPage(1);
                }}
                className="h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              >
                <option value="newest">جدیدترین سفارش‌ها</option>
                <option value="oldest">قدیمی‌ترین سفارش‌ها</option>
                <option value="amount_desc">بیشترین مبلغ</option>
                <option value="amount_asc">کمترین مبلغ</option>
              </select>

              <Button
                type="button"
                variant={advancedOpen || activeAdvancedCount > 0 ? 'secondary' : 'outline'}
                size="sm"
                onClick={() => setAdvancedOpen((prev) => !prev)}
                icon={
                  <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                }
              >
                <span>
                  فیلترهای پیشرفته
                  {activeAdvancedCount > 0 ? ` (${toPersianDigits(activeAdvancedCount)})` : ''}
                </span>
                {advancedOpen ? (
                  <ChevronUp className="h-3.5 w-3.5 mr-1" strokeWidth={1.5} aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 mr-1" strokeWidth={1.5} aria-hidden="true" />
                )}
              </Button>

              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleResetFilters}
                  icon={<RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
                >
                  حذف فیلترها
                </Button>
              )}
            </div>

            {(advancedOpen || datePreset === 'custom') && (
              <div className="pt-3 border-t border-black/[0.08] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="sm:col-span-2 lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="order-date-from"
                      className="block text-[11px] font-medium text-[#52565e] mb-1"
                    >
                      از تاریخ
                    </label>
                    <input
                      id="order-date-from"
                      type="date"
                      value={dateFrom}
                      onChange={(e) => {
                        setDateFrom(e.target.value);
                        setDatePreset('custom');
                        setPage(1);
                      }}
                      className="w-full h-9 px-2.5 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                    />
                    {dateFrom && (
                      <p className="mt-1 text-[10px] text-[#52565e] tabular-nums-fa">
                        معادل {formatGregorianKeyToJalali(dateFrom)}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="order-date-to"
                      className="block text-[11px] font-medium text-[#52565e] mb-1"
                    >
                      تا تاریخ
                    </label>
                    <input
                      id="order-date-to"
                      type="date"
                      value={dateTo}
                      onChange={(e) => {
                        setDateTo(e.target.value);
                        setDatePreset('custom');
                        setPage(1);
                      }}
                      className="w-full h-9 px-2.5 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                    />
                    {dateTo && (
                      <p className="mt-1 text-[10px] text-[#52565e] tabular-nums-fa">
                        معادل {formatGregorianKeyToJalali(dateTo)}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="order-min-amount"
                    className="block text-[11px] font-medium text-[#52565e] mb-1"
                  >
                    حداقل مبلغ سفارش (تومان)
                  </label>
                  <PriceInput
                    id="order-min-amount"
                    value={minAmount}
                    onChange={(val) => {
                      setMinAmount(val);
                      setPage(1);
                    }}
                    placeholder="مثلاً ۱٬۰۰۰٬۰۰۰"
                  />
                </div>

                <div>
                  <label
                    htmlFor="order-max-amount"
                    className="block text-[11px] font-medium text-[#52565e] mb-1"
                  >
                    حداکثر مبلغ سفارش (تومان)
                  </label>
                  <PriceInput
                    id="order-max-amount"
                    value={maxAmount}
                    onChange={(val) => {
                      setMaxAmount(val);
                      setPage(1);
                    }}
                    placeholder="مثلاً ۱۰۰٬۰۰۰٬۰۰۰"
                  />
                </div>

                <div>
                  <label
                    htmlFor="order-carrier-filter"
                    className="block text-[11px] font-medium text-[#52565e] mb-1"
                  >
                    نحوه ارسال
                  </label>
                  <select
                    id="order-carrier-filter"
                    value={shippingCarrierFilter}
                    onChange={(e) => {
                      setShippingCarrierFilter(e.target.value);
                      setPage(1);
                    }}
                    className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                  >
                    <option value="all">همه روش‌های ارسال</option>
                    {shippingCarrierOptions.map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="order-payment-method-filter"
                    className="block text-[11px] font-medium text-[#52565e] mb-1"
                  >
                    روش پرداخت
                  </label>
                  <select
                    id="order-payment-method-filter"
                    value={paymentMethodFilter}
                    onChange={(e) => {
                      setPaymentMethodFilter(e.target.value);
                      setPage(1);
                    }}
                    className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                  >
                    <option value="all">همه روش‌های پرداخت</option>
                    {paymentMethodOptions.map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="order-slot-filter"
                    className="block text-[11px] font-medium text-[#52565e] mb-1"
                  >
                    بازه زمانی ارسال
                  </label>
                  <select
                    id="order-slot-filter"
                    value={slotFilter}
                    onChange={(e) => {
                      setSlotFilter(e.target.value as DeliverySlot | 'all');
                      setPage(1);
                    }}
                    className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                  >
                    <option value="all">همه بازه‌های ارسال</option>
                    <option value="express">ارسال اکسپرس</option>
                    <option value="standard">ارسال استاندارد</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor="order-city-filter"
                      className="block text-[11px] font-medium text-[#52565e] mb-1"
                    >
                      شهر مقصد
                    </label>
                    <select
                      id="order-city-filter"
                      value={cityFilter}
                      onChange={(e) => {
                        setCityFilter(e.target.value);
                        setPage(1);
                      }}
                      className="w-full h-9 px-2.5 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                    >
                      <option value="all">همه شهرها</option>
                      {knownCities.map((city) => (
                        <option key={city} value={city}>
                          {city}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="order-tracking-filter"
                      className="block text-[11px] font-medium text-[#52565e] mb-1"
                    >
                      کد رهگیری پستی
                    </label>
                    <select
                      id="order-tracking-filter"
                      value={trackingFilter}
                      onChange={(e) => {
                        setTrackingFilter(e.target.value as OrderTrackingFilter);
                        setPage(1);
                      }}
                      className="w-full h-9 px-2.5 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                    >
                      <option value="all">همه مرسولات</option>
                      <option value="with_tracking">دارای کد رهگیری</option>
                      <option value="without_tracking">بدون کد رهگیری</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {(hasActiveFilters || total > 0) && !loading && !error && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/[0.06] text-[11px] text-[#52565e] tabular-nums-fa">
                <div className="flex flex-wrap items-center gap-3">
                  <span>
                    نتایج یافت‌شده:{' '}
                    <strong className="font-semibold text-[#111315]">
                      {toPersianDigits(total)} سفارش
                    </strong>
                  </span>
                  {(activeDateBounds.fromKey || activeDateBounds.toKey) && (
                    <span>
                      بازه تاریخ:{' '}
                      <strong className="font-medium text-[#111315]">
                        {activeDateBounds.fromKey
                          ? formatGregorianKeyToJalali(activeDateBounds.fromKey)
                          : 'ابتدا'}{' '}
                        تا{' '}
                        {activeDateBounds.toKey
                          ? formatGregorianKeyToJalali(activeDateBounds.toKey)
                          : 'امروز'}
                      </strong>
                    </span>
                  )}
                </div>
                {filteredAllOrders && (
                  <span>
                    مجموع مبلغ سفارش‌های فیلترشده:{' '}
                    <strong className="font-semibold text-[#111315]">
                      {formatToman(filteredAmountSum)}
                    </strong>
                  </span>
                )}
              </div>
            )}
          </div>
        </Card>

        <Card padding="md">
          {loading ? (
            <LoadingSkeleton rows={6} />
          ) : error ? (
            <ErrorState message={error} onRetry={() => void loadOrders(true)} />
          ) : safeItems.length === 0 ? (
            <EmptyState
              title="سفارشی با این فیلترها یافت نشد"
              description="عبارت جستجو یا فیلترهای ارسال، پرداخت و وضعیت سفارش را تغییر دهید."
            />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-right border-collapse">
                  <thead>
                    <tr className="border-b border-black/[0.08] text-xs font-medium text-[#52565e]">
                      <th className="py-3 px-3">کد سفارش</th>
                      <th className="py-3 px-3">خریدار</th>
                      <th className="py-3 px-3">اقلام</th>
                      <th className="py-3 px-3">مبلغ کل</th>
                      <th className="py-3 px-3">نحوه ارسال</th>
                      <th className="py-3 px-3">وضعیت سفارش و پرداخت</th>
                      <th className="py-3 px-3">تاریخ</th>
                      <th className="py-3 px-3 text-left">جزئیات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.06] text-xs">
                    {safeItems.map((order) => {
                      const safeOrderItems = Array.isArray(order.items) ? order.items : [];
                      const shippingSummary = resolveOrderShippingSummary(
                        order,
                        storeShippingMethods
                      );
                      const paymentMethodSummary = resolveOrderPaymentMethodSummary(
                        order,
                        storePaymentMethods
                      );
                      return (
                        <tr
                          key={order.orderCode}
                          className="hover:bg-[#f7f8fa] transition-colors duration-150"
                        >
                          <td
                            className={`${
                              preferences.compactRows ? 'py-2' : 'py-3.5'
                            } px-3 font-mono font-medium text-[#0f49bd] tabular-nums-fa`}
                            dir="ltr"
                          >
                            #{order.orderCode}
                          </td>
                          <td className="py-3 px-3">
                            <p className="font-semibold text-[#111315]">{order.customerName}</p>
                            <p className="text-[11px] text-[#52565e] tabular-nums-fa">
                              {showFullPii
                                ? toPersianDigits(order.customerPhone)
                                : maskPhone(order.customerPhone)}
                              {order.city ? ` · ${order.city}` : ''}
                            </p>
                          </td>
                          <td className="py-3 px-3 text-[#52565e] max-w-[220px]">
                            <p className="truncate font-medium text-[#111315]">
                              {safeOrderItems[0]?.nameFa || '—'}
                            </p>
                            {safeOrderItems.length > 1 && (
                              <p className="text-[11px] text-[#52565e] tabular-nums-fa">
                                و {toPersianDigits(safeOrderItems.length - 1)} قلم دیگر
                              </p>
                            )}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap tabular-nums-fa">
                            <p className="font-semibold text-[#111315]">
                              {formatToman(order.totalAmount)}
                            </p>
                            {typeof order.taxAmount === 'number' && order.taxAmount > 0 && (
                              <p className="text-[11px] text-[#52565e]">
                                مالیات: {formatToman(order.taxAmount)}
                              </p>
                            )}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <p
                              className="font-medium text-[#111315]"
                              title={shippingSummary.label}
                            >
                              {shippingSummary.shortLabel}
                            </p>
                            <p className="text-[11px] text-[#52565e]">
                              {DELIVERY_SLOT_LABELS[order.deliverySlot] || order.deliverySlot}
                            </p>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="flex flex-col items-start gap-1">
                              <OrderStatusBadge status={order.status} />
                              <div className="flex flex-wrap items-center gap-1.5">
                                <OrderPaymentBadge order={order} />
                                <span
                                  className="text-[11px] font-medium text-[#52565e]"
                                  title={paymentMethodSummary.label}
                                >
                                  {paymentMethodSummary.shortLabel}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap text-[#52565e]">
                            {order.createdAt}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap text-left">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => void openOrderDrawer(order)}
                              icon={<Eye className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
                            >
                              بررسی
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <Pagination
                page={page}
                totalPages={totalPages}
                total={total}
                pageSize={pageSize}
                onPageChange={setPage}
                pageSizeOptions={[12, 24, 50]}
                onPageSizeChange={(nextSize) => {
                  setPageSize(nextSize);
                  setPage(1);
                }}
              />
            </>
          )}
        </Card>
      </div>

      <OrderDetailDrawer
        order={selectedOrder}
        shippingMethods={storeShippingMethods}
        paymentMethods={storePaymentMethods}
        canUpdate={canUpdateOrders}
        canCancel={canCancelOrders}
        canViewFullPii={canViewFullPii}
        onClose={() => setSelectedOrder(null)}
        onUpdateOrder={handleUpdateOrder}
        onCancelOrder={handleCancelOrder}
      />

      <ManualOrderModal
        open={manualModalOpen}
        shippingMethods={storeShippingMethods}
        paymentMethods={storePaymentMethods}
        onClose={() => setManualModalOpen(false)}
        onCreated={async () => {
          setPage(1);
          await loadOrders(true);
        }}
      />
    </div>
  );
}
