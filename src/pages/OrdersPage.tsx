import { useCallback, useEffect, useState } from 'react';
import { Download, Eye, EyeOff, Plus, Search } from 'lucide-react';
import type { DeliverySlot, OrderRecord, OrderStatus } from '../types/admin';
import { adminApi } from '../services/adminApi';
import { fetchWithDedupe, getCachedValue } from '../services/adminCache';
import { ApiError } from '../services/apiClient';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { useToast } from '../context/ToastContext';
import { useRouter } from '../router';
import {
  buildCsv,
  downloadCsvFile,
  formatToman,
  ORDER_STATUS_LABELS,
  resolveOrderPaymentMethodLabel,
  resolveOrderPaymentSummary,
  resolveOrderShippingSummary,
  toPersianDigits,
} from '../utils/formatters';
import { maskPhone } from '../utils/masking';
import { buildOrderEventMessage } from '../utils/notifications';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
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

  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(() => searchParams.get('search') || '');
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'all'>('all');
  const [slotFilter, setSlotFilter] = useState<DeliverySlot | 'all'>('all');
  const [page, setPage] = useState(1);
  const [revealPii, setRevealPii] = useState(false);

  const [items, setItems] = useState<OrderRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [manualModalOpen, setManualModalOpen] = useState(false);

  const canUpdateOrders = can('orders.update');
  const canCancelOrders = can('orders.cancel');
  const showFullPii = canViewFullPii && revealPii;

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
      const cacheKey = `orders:${debouncedSearch.trim()}:${statusFilter}:${slotFilter}:${page}`;
      const cached = !forceRefresh
        ? getCachedValue<{ items: OrderRecord[]; total: number; totalPages: number }>(cacheKey)
        : null;

      if (cached) {
        setItems(Array.isArray(cached.data.items) ? cached.data.items : []);
        setTotal(cached.data.total);
        setTotalPages(cached.data.totalPages);
        setLoading(false);
        setError(null);
        if (cached.isFresh) return;
      } else {
        setLoading(true);
        setError(null);
      }

      try {
        const res = await fetchWithDedupe(cacheKey, () =>
          adminApi.listOrders({
            search: debouncedSearch.trim() || undefined,
            status: statusFilter,
            deliverySlot: slotFilter,
            page,
            pageSize: 12,
          })
        );
        setItems(Array.isArray(res.items) ? res.items : []);
        setTotal(res.total);
        setTotalPages(res.totalPages);
      } catch (err) {
        if (!cached) {
          setError(err instanceof ApiError ? err.message : 'خطا در دریافت لیست سفارش‌ها.');
        }
      } finally {
        setLoading(false);
      }
    },
    [debouncedSearch, statusFilter, slotFilter, page]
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

  const handleExportCsv = () => {
    if (safeItems.length === 0) return;
    const csv = buildCsv(
      ['کد سفارش', 'مشتری', 'تلفن', 'شهر', 'نوع ارسال', 'روش پرداخت', 'کد شاپرک', 'کد رهگیری پستی', 'مبلغ کل', 'وضعیت پردازش', 'وضعیت پرداخت', 'تاریخ'],
      safeItems.map((o) => [
        o.orderCode,
        o.customerName,
        showFullPii ? o.customerPhone : maskPhone(o.customerPhone),
        o.city,
        resolveOrderShippingSummary(o).label,
        resolveOrderPaymentMethodLabel(o),
        o.shaparakRef,
        o.trackingCode || '—',
        o.totalAmount,
        ORDER_STATUS_LABELS[o.status] || String(o.status || 'نامشخص'),
        resolveOrderPaymentSummary(o).label,
        o.createdAt,
      ])
    );
    downloadCsvFile('ams-orders.csv', csv);
  };

  return (
    <div className="space-y-6">
      <div className={selectedOrder ? 'space-y-6 ams-no-print' : 'space-y-6'}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-[#111315]">مدیریت سفارش‌ها و مرسولات</h1>
            <p className="mt-1 text-xs text-[#52565e]">
              بررسی جزئیات، کد رهگیری شاپرک و پستی، تغییر وضعیت ارسال و مدیریت لغو سفارش
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
              disabled={safeItems.length === 0}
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
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[240px]">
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
                placeholder="جستجو با کد سفارش، نام یا موبایل مشتری"
                aria-label="جستجوی سفارش"
                className="w-full h-9 pr-9 pl-3 rounded-lg border border-black/[0.14] bg-[#f6f6f7] text-xs text-[#111315] placeholder:text-[#7c818c] focus:bg-white focus:outline-none focus:border-[#0f49bd]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="فیلتر وضعیت سفارش"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as OrderStatus | 'all');
                  setPage(1);
                }}
                className="h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              >
                <option value="all">همه وضعیت‌ها</option>
                {Object.entries(ORDER_STATUS_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>

              <select
                aria-label="فیلتر روش ارسال"
                value={slotFilter}
                onChange={(e) => {
                  setSlotFilter(e.target.value as DeliverySlot | 'all');
                  setPage(1);
                }}
                className="h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              >
                <option value="all">همه روش‌های ارسال</option>
                <option value="express">ارسال اکسپرس</option>
                <option value="standard">پست پیشتاز</option>
              </select>
            </div>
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
              description="عبارت جستجو یا وضعیت سفارش را تغییر دهید."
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
                      <th className="py-3 px-3">مبلغ و ارسال</th>
                      <th className="py-3 px-3">وضعیت سفارش و پرداخت</th>
                      <th className="py-3 px-3">تاریخ</th>
                      <th className="py-3 px-3 text-left">جزئیات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.06] text-xs">
                    {safeItems.map((order) => {
                      const safeOrderItems = Array.isArray(order.items) ? order.items : [];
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
                            <p className="text-[11px] text-[#52565e]">
                              ارسال: {resolveOrderShippingSummary(order).shortLabel}
                            </p>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="flex flex-col items-start gap-1">
                              <OrderStatusBadge status={order.status} />
                              <OrderPaymentBadge order={order} />
                              <span className="text-[11px] text-[#52565e]">
                                {resolveOrderPaymentMethodLabel(order)}
                              </span>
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
                pageSize={12}
                onPageChange={setPage}
              />
            </>
          )}
        </Card>
      </div>

      <OrderDetailDrawer
        order={selectedOrder}
        canUpdate={canUpdateOrders}
        canCancel={canCancelOrders}
        canViewFullPii={canViewFullPii}
        onClose={() => setSelectedOrder(null)}
        onUpdateOrder={handleUpdateOrder}
        onCancelOrder={handleCancelOrder}
      />

      <ManualOrderModal
        open={manualModalOpen}
        onClose={() => setManualModalOpen(false)}
        onCreated={async () => {
          setPage(1);
          await loadOrders(true);
        }}
      />
    </div>
  );
}
