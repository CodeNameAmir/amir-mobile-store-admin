import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Bell,
  CheckCircle2,
  CreditCard,
  Download,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import type {
  PaymentReconciliationStatus,
  PaymentTransaction,
  PaymentTransactionStatus,
} from '../types/admin';
import { adminApi } from '../services/adminApi';
import { ApiError, isEndpointUnsupportedError } from '../services/apiClient';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { useToast } from '../context/ToastContext';
import {
  buildCsv,
  downloadCsvFile,
  formatPersianDateTime,
  formatToman,
  formatTomanWords,
  PAYMENT_TX_STATUS_LABELS,
  RECONCILIATION_LABELS,
  toEnglishDigits,
} from '../utils/formatters';
import {
  matchesDateRange,
  normalizeCodeSearch,
  normalizeSearchText,
  paginateSlice,
  resolveDateRangeBounds,
  resolveRecordDate,
  type DateRangePreset,
} from '../utils/dateRangeFilters';
import { collectAllPaginatedItems } from '../utils/paginatedCollector';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { PriceInput } from '../components/ui/PriceInput';
import { DateRangeFields } from '../components/ui/DateRangeFields';
import { StatusTag } from '../components/ui/StatusBadge';
import { Pagination } from '../components/ui/Pagination';
import {
  EmptyState,
  EndpointUnsupportedState,
  ErrorState,
  LoadingSkeleton,
} from '../components/ui/StateViews';

const STATUS_TONE: Record<
  PaymentTransactionStatus,
  'warning' | 'success' | 'danger' | 'neutral' | 'info'
> = {
  pending: 'warning',
  paid: 'success',
  failed: 'danger',
  refunded: 'neutral',
  partially_refunded: 'info',
};

const RECON_TONE: Record<PaymentReconciliationStatus, 'neutral' | 'success' | 'danger'> = {
  unmatched: 'neutral',
  matched: 'success',
  discrepancy: 'danger',
};

export function PaymentsPage() {
  const { can } = useAuth();
  const { dispatchEventNotification } = useNotifications();
  const { pushToast } = useToast();

  const canRefundOrReconcile = can('payments.refund');

  const [payments, setPayments] = useState<PaymentTransaction[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<PaymentTransactionStatus | 'all'>('all');
  const [reconFilter, setReconFilter] = useState<PaymentReconciliationStatus | 'all'>('all');
  const [datePreset, setDatePreset] = useState<DateRangePreset>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [unsupported, setUnsupported] = useState(false);

  const [reconcilingId, setReconcilingId] = useState<string | null>(null);

  const [refundTarget, setRefundTarget] = useState<PaymentTransaction | null>(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [refundRef, setRefundRef] = useState('');
  const [refundError, setRefundError] = useState<string | null>(null);
  const [refunding, setRefunding] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const matchesPaymentFilter = useCallback(
    (tx: PaymentTransaction, includeDate: boolean) => {
      const q = normalizeSearchText(debouncedSearch);
      if (q) {
        const codeQ = normalizeCodeSearch(debouncedSearch);
        const orderCodeNorm = normalizeCodeSearch(tx.orderCode);
        const haystack = [tx.orderCode, tx.gateway, tx.authority, tx.shaparakRef, tx.id]
          .map((v) => normalizeSearchText(v))
          .filter(Boolean)
          .join(' ');
        const matched =
          (codeQ && orderCodeNorm.includes(codeQ)) ||
          q.split(' ').every((term) => haystack.includes(term));
        if (!matched) return false;
      }
      if (statusFilter !== 'all' && tx.status !== statusFilter) return false;
      if (reconFilter !== 'all' && tx.reconciliationStatus !== reconFilter) return false;
      if (includeDate && (datePreset !== 'all' || dateFrom || dateTo)) {
        const bounds = resolveDateRangeBounds(datePreset, dateFrom, dateTo);
        if (!matchesDateRange([tx.createdAt, tx.verifiedAt], bounds)) return false;
      }
      return true;
    },
    [debouncedSearch, statusFilter, reconFilter, datePreset, dateFrom, dateTo]
  );

  const loadPayments = useCallback(async () => {
    setLoading(true);
    setError(null);
    setUnsupported(false);
    try {
      const hasDateFilter = datePreset !== 'all' || Boolean(dateFrom) || Boolean(dateTo);
      const res = await adminApi.listPayments({
        search: debouncedSearch || undefined,
        status: statusFilter,
        reconciliationStatus: reconFilter,
        page,
        pageSize,
      });

      const firstItems = Array.isArray(res.items) ? res.items : [];
      const hasMismatch =
        firstItems.length > pageSize ||
        (firstItems.length === 0 && res.total > 0) ||
        (res.pageSize !== pageSize && res.total > pageSize) ||
        (res.page !== page && res.total > firstItems.length) ||
        firstItems.some((tx) => !matchesPaymentFilter(tx, false)) ||
        (Boolean(debouncedSearch) && firstItems.length === 0);

      if (!hasDateFilter && !hasMismatch) {
        setPayments(firstItems);
        setTotal(res.total);
        setTotalPages(res.totalPages);
        if (res.page !== page) setPage(res.page);
      } else {
        const allTx = await collectAllPaginatedItems(
          (p, ps) => adminApi.listPayments({ page: p, pageSize: ps }),
          (tx) => tx.id || tx.orderCode
        );
        const filtered = allTx
          .filter((tx) => matchesPaymentFilter(tx, true))
          .sort((a, b) => {
            const ta = resolveRecordDate([a.createdAt, a.verifiedAt])?.getTime() ?? 0;
            const tb = resolveRecordDate([b.createdAt, b.verifiedAt])?.getTime() ?? 0;
            return tb - ta;
          });
        const paged = paginateSlice(filtered, page, pageSize);
        setPayments(paged.items);
        setTotal(paged.total);
        setTotalPages(paged.totalPages);
        if (paged.page !== page) setPage(paged.page);
      }
    } catch (err) {
      if (isEndpointUnsupportedError(err)) {
        setUnsupported(true);
      } else {
        setError(
          err instanceof ApiError ? err.message : 'خطا در دریافت فهرست تراکنش‌های پرداخت.'
        );
      }
    } finally {
      setLoading(false);
    }
  }, [
    debouncedSearch,
    statusFilter,
    reconFilter,
    datePreset,
    dateFrom,
    dateTo,
    page,
    pageSize,
    matchesPaymentFilter,
  ]);

  useEffect(() => {
    void loadPayments();
  }, [loadPayments]);

  const handleReconcile = async (
    tx: PaymentTransaction,
    nextStatus: PaymentReconciliationStatus
  ) => {
    setReconcilingId(tx.id);
    try {
      const res = await adminApi.reconcilePayment(tx.id, nextStatus);
      setPayments((prev) => prev.map((item) => (item.id === tx.id ? res.payment : item)));
      if (nextStatus === 'matched' && res.payment.status === 'paid') {
        void dispatchEventNotification(
          {
            eventType: 'payment_success',
            channels: ['in_site', 'sms', 'email', 'push'],
            title: `تایید پرداخت سفارش #${tx.orderCode}`,
            message: `پرداخت مبلغ ${formatToman(tx.amountToman)} برای سفارش #${tx.orderCode} تایید و تطبیق شد.`,
            link: `/orders?orderCode=${encodeURIComponent(tx.orderCode)}`,
            metadata: { orderCode: tx.orderCode, paymentId: tx.id, amountToman: tx.amountToman },
          },
          { silentToast: true }
        );
      }
      pushToast({
        tone: 'success',
        title: 'وضعیت مغایرت‌گیری به‌روزرسانی شد',
        description: `سفارش ${tx.orderCode} — ${RECONCILIATION_LABELS[nextStatus]}`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'خطا در مغایرت‌گیری تراکنش',
        description: err instanceof ApiError ? err.message : 'امکان ثبت مغایرت‌گیری وجود ندارد.',
      });
    } finally {
      setReconcilingId(null);
    }
  };

  const handleNotifyPaymentStatus = async (tx: PaymentTransaction) => {
    const isSuccess = tx.status === 'paid';
    const eventType = isSuccess ? 'payment_success' : 'payment_failed';
    const title = isSuccess
      ? `تایید پرداخت سفارش #${tx.orderCode}`
      : `پرداخت ناموفق سفارش #${tx.orderCode}`;
    const message = isSuccess
      ? `پرداخت مبلغ ${formatToman(tx.amountToman)} برای سفارش #${tx.orderCode} (رهگیری ${tx.shaparakRef || tx.authority || 'درگاه'}) با موفقیت تایید شد.`
      : `تراکنش مبلغ ${formatToman(tx.amountToman)} برای سفارش #${tx.orderCode} ناموفق یا ناتمام بود. لطفاً مجدداً پرداخت کنید.`;

    await dispatchEventNotification(
      {
        eventType,
        channels: ['in_site', 'sms', 'email', 'push'],
        title,
        message,
        link: `/orders?orderCode=${encodeURIComponent(tx.orderCode)}`,
        metadata: { orderCode: tx.orderCode, paymentId: tx.id, status: tx.status },
      },
      { silentToast: true }
    );
    pushToast({
      tone: 'success',
      title: isSuccess ? 'اعلان پرداخت موفق ارسال شد' : 'اعلان پرداخت ناموفق ارسال شد',
      description: `سفارش ${tx.orderCode}`,
    });
  };

  const openRefundModal = (tx: PaymentTransaction) => {
    setRefundTarget(tx);
    setRefundAmount(String(tx.amountToman));
    setRefundReason('');
    setRefundRef('');
    setRefundError(null);
  };

  const handleSubmitRefund = async (e: FormEvent) => {
    e.preventDefault();
    if (!refundTarget) return;
    const numericAmount = Number(toEnglishDigits(refundAmount).trim());
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setRefundError('مبلغ استرداد باید بزرگ‌تر از صفر باشد.');
      return;
    }
    if (numericAmount > refundTarget.amountToman) {
      setRefundError('مبلغ استرداد نمی‌تواند از مبلغ کل تراکنش بیشتر باشد.');
      return;
    }
    const cleanReason = refundReason.trim();
    if (cleanReason.length < 3) {
      setRefundError('ذکر دلیل استرداد (حداقل ۳ کاراکتر) الزامی است.');
      return;
    }

    setRefundError(null);
    setRefunding(true);
    try {
      await adminApi.refundPayment(refundTarget.id, {
        amountToman: Math.round(numericAmount),
        reason: cleanReason,
        refundRef: refundRef.trim() || null,
      });
      pushToast({
        tone: 'success',
        title: 'استرداد وجه ثبت شد',
        description: `سفارش ${refundTarget.orderCode} — ${formatToman(numericAmount)}`,
      });
      setRefundTarget(null);
      await loadPayments();
    } catch (err) {
      setRefundError(
        err instanceof ApiError ? err.message : 'خطا در ثبت استرداد وجه تراکنش.'
      );
    } finally {
      setRefunding(false);
    }
  };

  const handleExportCsv = () => {
    const csv = buildCsv(
      [
        'کد سفارش',
        'درگاه',
        'شناسه Authority',
        'کد پیگیری شاپرک',
        'مبلغ (تومان)',
        'وضعیت تراکنش',
        'وضعیت مغایرت‌گیری',
        'زمان تایید',
        'تاریخ ایجاد',
      ],
      payments.map((tx) => [
        tx.orderCode,
        tx.gateway,
        tx.authority || '—',
        tx.shaparakRef || '—',
        tx.amountToman,
        PAYMENT_TX_STATUS_LABELS[tx.status],
        RECONCILIATION_LABELS[tx.reconciliationStatus],
        tx.verifiedAt || '—',
        tx.createdAt,
      ])
    );
    downloadCsvFile(`payments-${new Date().toISOString().slice(0, 10)}.csv`, csv);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#111315]">تراکنش‌های پرداخت و استرداد وجه</h1>
          <p className="mt-1 text-xs text-[#52565e]">
            پایش وضعیت درگاه شاپرک، تطبیق مالی (مغایرت‌گیری) و ثبت استرداد وجه سفارش‌ها
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            disabled={payments.length === 0}
            icon={<Download className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
          >
            خروجی CSV
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadPayments()}
            icon={<RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
          >
            به‌روزرسانی
          </Button>
        </div>
      </div>

      <Card padding="sm">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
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
                placeholder="جستجو با کد سفارش، کد شاپرک، درگاه یا Authority"
                aria-label="جستجوی تراکنش پرداخت"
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
              aria-label="فیلتر وضعیت تراکنش"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as PaymentTransactionStatus | 'all');
                setPage(1);
              }}
              className="h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
            >
              <option value="all">همه وضعیت‌های پرداخت</option>
              {(Object.keys(PAYMENT_TX_STATUS_LABELS) as PaymentTransactionStatus[]).map((st) => (
                <option key={st} value={st}>
                  {PAYMENT_TX_STATUS_LABELS[st]}
                </option>
              ))}
            </select>

            <select
              aria-label="فیلتر وضعیت مغایرت‌گیری"
              value={reconFilter}
              onChange={(e) => {
                setReconFilter(e.target.value as PaymentReconciliationStatus | 'all');
                setPage(1);
              }}
              className="h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
            >
              <option value="all">همه وضعیت‌های مغایرت</option>
              {(Object.keys(RECONCILIATION_LABELS) as PaymentReconciliationStatus[]).map((rc) => (
                <option key={rc} value={rc}>
                  {RECONCILIATION_LABELS[rc]}
                </option>
              ))}
            </select>

            <DateRangeFields
              preset={datePreset}
              dateFrom={dateFrom}
              dateTo={dateTo}
              onPresetChange={(next) => {
                setDatePreset(next);
                if (next !== 'custom') {
                  setDateFrom('');
                  setDateTo('');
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

            {(search.trim() ||
              statusFilter !== 'all' ||
              reconFilter !== 'all' ||
              datePreset !== 'all' ||
              dateFrom ||
              dateTo) && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setDebouncedSearch('');
                  setStatusFilter('all');
                  setReconFilter('all');
                  setDatePreset('all');
                  setDateFrom('');
                  setDateTo('');
                  setPage(1);
                }}
                icon={<RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
              >
                حذف فیلترها
              </Button>
            )}
          </div>
        </div>
      </Card>

      <Card padding="md">
        {loading ? (
          <LoadingSkeleton rows={6} />
        ) : unsupported ? (
          <EndpointUnsupportedState
            title="ماژول تراکنش‌های پرداخت در سرور API هنوز فعال نشده است"
            description="برای مشاهده دفترکل پرداخت‌های شاپرک، تطبیق بانکی و ثبت استرداد وجه، باید مسیرهای پرداخت روی سرور بک‌اند پیاده‌سازی شوند."
            endpointHint="GET /api/admin/payments | POST /api/admin/payments/:id/refund"
            onRetry={() => void loadPayments()}
          />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void loadPayments()} />
        ) : payments.length === 0 ? (
          <EmptyState
            title="تراکنش پرداختی یافت نشد"
            description="با تغییر فیلترها یا ثبت سفارش‌های جدید در فروشگاه، تراکنش‌ها در اینجا ثبت می‌شوند."
            icon={<CreditCard className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />}
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="border-b border-black/[0.08] text-xs font-medium text-[#52565e]">
                    <th className="py-3 px-3">کد سفارش</th>
                    <th className="py-3 px-3">درگاه و رهگیری شاپرک</th>
                    <th className="py-3 px-3">مبلغ</th>
                    <th className="py-3 px-3">وضعیت پرداخت</th>
                    <th className="py-3 px-3">مغایرت‌گیری</th>
                    <th className="py-3 px-3">زمان ثبت</th>
                    <th className="py-3 px-3 text-left">عملیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.06] text-xs">
                  {payments.map((tx) => {
                    const refundable = tx.status === 'paid' || tx.status === 'partially_refunded';
                    return (
                      <tr
                        key={tx.id}
                        className="hover:bg-[#f7f8fa] transition-colors duration-150"
                      >
                        <td className="py-3 px-3 font-mono font-semibold text-[#0f49bd]" dir="ltr">
                          {tx.orderCode}
                        </td>
                        <td className="py-3 px-3">
                          <p className="font-medium text-[#111315]">{tx.gateway}</p>
                          <p className="text-[11px] font-mono text-[#52565e] mt-0.5" dir="ltr">
                            {tx.shaparakRef || tx.authority || '—'}
                          </p>
                        </td>
                        <td className="py-3 px-3 font-semibold text-[#111315] tabular-nums-fa whitespace-nowrap">
                          <p>{formatToman(tx.amountToman)}</p>
                          <p className="text-[10px] font-normal text-[#7c818c]">
                            {formatTomanWords(tx.amountToman)}
                          </p>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <StatusTag tone={STATUS_TONE[tx.status]}>
                            {PAYMENT_TX_STATUS_LABELS[tx.status]}
                          </StatusTag>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <StatusTag tone={RECON_TONE[tx.reconciliationStatus]}>
                            {RECONCILIATION_LABELS[tx.reconciliationStatus]}
                          </StatusTag>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-[#52565e] tabular-nums-fa">
                          {formatPersianDateTime(tx.verifiedAt || tx.createdAt)}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-left">
                          <div className="inline-flex items-center gap-1.5">
                            {canRefundOrReconcile && tx.reconciliationStatus !== 'matched' && (
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                loading={reconcilingId === tx.id}
                                onClick={() => void handleReconcile(tx, 'matched')}
                                icon={
                                  <CheckCircle2
                                    className="h-3.5 w-3.5"
                                    strokeWidth={1.5}
                                    aria-hidden="true"
                                  />
                                }
                              >
                                تایید تطبیق
                              </Button>
                            )}
                            {canRefundOrReconcile && refundable && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => openRefundModal(tx)}
                                icon={
                                  <RotateCcw
                                    className="h-3.5 w-3.5"
                                    strokeWidth={1.5}
                                    aria-hidden="true"
                                  />
                                }
                              >
                                استرداد وجه
                              </Button>
                            )}
                            {(tx.status === 'paid' || tx.status === 'failed' || tx.status === 'pending') && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => void handleNotifyPaymentStatus(tx)}
                                icon={
                                  <Bell
                                    className="h-3.5 w-3.5"
                                    strokeWidth={1.5}
                                    aria-hidden="true"
                                  />
                                }
                              >
                                {tx.status === 'paid' ? 'اعلان تایید' : 'اعلان خطای پرداخت'}
                              </Button>
                            )}
                          </div>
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
              pageSizeOptions={[15, 30, 50]}
              onPageChange={setPage}
              onPageSizeChange={(nextSize) => {
                setPageSize(nextSize);
                setPage(1);
              }}
            />
          </>
        )}
      </Card>

      <Modal
        open={Boolean(refundTarget)}
        onClose={() => setRefundTarget(null)}
        title={`ثبت استرداد وجه سفارش ${refundTarget?.orderCode || ''}`}
        subtitle={
          refundTarget
            ? `مبلغ تراکنش اصلی: ${formatToman(refundTarget.amountToman)}`
            : undefined
        }
        maxWidthClass="max-w-md"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setRefundTarget(null)}
              disabled={refunding}
            >
              انصراف
            </Button>
            <Button type="submit" form="refund-form" variant="danger" loading={refunding}>
              ثبت نهایی استرداد
            </Button>
          </>
        }
      >
        <form id="refund-form" onSubmit={handleSubmitRefund} className="space-y-4">
          {refundError && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-[#fef3f2] border border-[#fecaca] text-xs font-medium text-[#b42318]"
            >
              {refundError}
            </div>
          )}

          <div>
            <label htmlFor="ref-amount" className="block text-xs font-medium text-[#111315] mb-1.5">
              مبلغ استرداد (تومان) *
            </label>
            <PriceInput
              id="ref-amount"
              value={Number(toEnglishDigits(refundAmount)) || 0}
              onChange={(val) => setRefundAmount(String(val ?? 0))}
            />
          </div>

          <div>
            <label htmlFor="ref-code" className="block text-xs font-medium text-[#111315] mb-1.5">
              شماره پیگیری بانکی / شبا (اختیاری)
            </label>
            <input
              id="ref-code"
              type="text"
              dir="ltr"
              value={refundRef}
              onChange={(e) => setRefundRef(e.target.value)}
              placeholder="SHAPARAK-REF-..."
              className="w-full h-9 px-3 rounded-lg border border-black/[0.14] font-mono text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
            />
          </div>

          <div>
            <label htmlFor="ref-reason" className="block text-xs font-medium text-[#111315] mb-1.5">
              دلیل استرداد وجه *
            </label>
            <textarea
              id="ref-reason"
              rows={3}
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
              placeholder="مثال: لغو سفارش پیش از ارسال به درخواست مشتری"
              className="w-full p-3 rounded-lg border border-black/[0.14] text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
