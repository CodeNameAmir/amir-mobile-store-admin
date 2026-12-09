import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Bell,
  BellRing,
  CheckCircle2,
  ExternalLink,
  Mail,
  MessageSquare,
  Radio,
  RefreshCw,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BackInStockChannel,
  BackInStockStatus,
  BackInStockSubscription,
} from '../types/admin';
import { adminApi } from '../services/adminApi';
import { ApiError, isEndpointUnsupportedError } from '../services/apiClient';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { useToast } from '../context/ToastContext';
import { Link, useRouter } from '../router';
import { formatPersianDateTime, isValidEmail, toPersianDigits } from '../utils/formatters';
import { maskEmail, maskPhone } from '../utils/masking';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Pagination } from '../components/ui/Pagination';
import { ProductThumb } from '../components/ui/ProductThumb';
import { StatusTag } from '../components/ui/StatusBadge';
import {
  EmptyState,
  EndpointUnsupportedState,
  ErrorState,
  LoadingSkeleton,
} from '../components/ui/StateViews';

const CHANNEL_LABELS: Record<BackInStockChannel, string> = {
  email: 'ایمیل',
  sms: 'پیامک',
  in_site: 'درون‌سایتی',
  push: 'اعلان Push',
  both: 'ایمیل و پیامک',
};

const STATUS_LABELS: Record<BackInStockStatus, string> = {
  pending: 'در انتظار اطلاع‌رسانی',
  notified: 'ارسال‌شده',
  cancelled: 'لغوشده',
};

const STATUS_TONES: Record<BackInStockStatus, 'warning' | 'success' | 'neutral'> = {
  pending: 'warning',
  notified: 'success',
  cancelled: 'neutral',
};

export function BackInStockPage() {
  const { searchParams, navigate } = useRouter();
  const { can, canViewFullPii } = useAuth();
  const { dispatchEventNotification, sendBulkBroadcast } = useNotifications();
  const { pushToast } = useToast();

  const productFilterId = (searchParams.get('productId') || '').trim();

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<BackInStockStatus | 'all'>('all');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<BackInStockSubscription[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [endpointMissing, setEndpointMissing] = useState(false);

  const [notifyingId, setNotifyingId] = useState<string | null>(null);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkMessage, setBulkMessage] = useState(
    'محصول مورد نظر شما در فروشگاه موبایل امیر موجود شد و هم‌اکنون قابل سفارش است.'
  );
  const [bulkReplyTo, setBulkReplyTo] = useState('');
  const [bulkSending, setBulkSending] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<BackInStockSubscription | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canManageProducts = can('products.update') || can('inventory.adjust');

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const loadSubscriptions = useCallback(async () => {
    setLoading(true);
    setError(null);
    setEndpointMissing(false);
    try {
      const res = await adminApi.listBackInStockSubscriptions({
        search: debouncedSearch.trim() || undefined,
        status: statusFilter,
        productId: productFilterId || undefined,
        page,
        pageSize: 20,
      });
      setItems(res.items);
      setTotal(res.total);
      setTotalPages(res.totalPages);
    } catch (err) {
      if (isEndpointUnsupportedError(err)) {
        setEndpointMissing(true);
      } else {
        setError(
          err instanceof ApiError
            ? err.message
            : 'خطا در دریافت فهرست درخواست‌های اطلاع‌رسانی موجودی.'
        );
      }
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, statusFilter, productFilterId, page]);

  useEffect(() => {
    void loadSubscriptions();
  }, [loadSubscriptions]);

  useEffect(() => {
    void adminApi
      .getGeneralStoreSettings()
      .then((res) => {
        const candidate = (
          res.settings.notifications?.email?.replyToEmail ||
          res.settings.contact?.supportEmail ||
          res.settings.contact?.email ||
          ''
        ).trim();
        if (candidate) {
          setBulkReplyTo((prev) => prev || candidate);
        }
      })
      .catch(() => undefined);
  }, []);

  const summary = useMemo(() => {
    let pending = 0;
    let notified = 0;
    let inStockPending = 0;
    for (const row of items) {
      if (row.status === 'pending') {
        pending += 1;
        if (row.productInStock) {
          inStockPending += 1;
        }
      } else if (row.status === 'notified') {
        notified += 1;
      }
    }
    return { pending, notified, inStockPending };
  }, [items]);

  const clearProductFilter = () => {
    setPage(1);
    navigate('/back-in-stock', { replace: true });
  };

  const handleNotifySingle = async (row: BackInStockSubscription) => {
    if (!canManageProducts) return;
    setNotifyingId(row.id);
    const cleanReplyTo = bulkReplyTo.trim();
    try {
      const res = await adminApi.notifyBackInStock({
        subscriptionIds: [row.id],
        productId: row.productId,
        channel: row.channel,
        onlyInStock: false,
        ...(cleanReplyTo ? { replyTo: cleanReplyTo, replyToEmail: cleanReplyTo } : {}),
      });
      void dispatchEventNotification(
        {
          eventType: 'back_in_stock',
          channels:
            row.channel === 'both'
              ? ['in_site', 'email', 'sms']
              : [row.channel === 'sms' ? 'sms' : row.channel === 'push' ? 'push' : row.channel === 'in_site' ? 'in_site' : 'email', 'in_site'],
          title: `موجود شدن ${row.productNameFa || row.productId}`,
          message: `محصول درخواستی شما (${row.productNameFa || row.productId}) هم‌اکنون در فروشگاه موجود شد.`,
          link: `/back-in-stock?productId=${encodeURIComponent(row.productId)}`,
          targetUserId: row.userId ?? null,
          targetUserName: row.customerName ?? null,
          recipientEmail: row.email ?? null,
          recipientPhone: row.phone ?? null,
          ...(cleanReplyTo ? { replyTo: cleanReplyTo, replyToEmail: cleanReplyTo } : {}),
        },
        { silentToast: true }
      );
      pushToast({
        tone: 'success',
        title:
          res.message ||
          `اطلاع‌رسانی موجود شدن کالا برای ${toPersianDigits(Math.max(1, res.notifiedCount))} درخواست ارسال شد.`,
      });
      await loadSubscriptions();
    } catch (err) {
      pushToast({
        tone: 'error',
        title: isEndpointUnsupportedError(err)
          ? 'مسیر ارسال اطلاع‌رسانی موجودی در سرور API هنوز فعال نشده است.'
          : err instanceof ApiError
            ? err.message
            : 'خطا در ارسال اطلاع‌رسانی به مشتری.',
      });
    } finally {
      setNotifyingId(null);
    }
  };

  const handleBulkNotify = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManageProducts) return;
    const cleanReplyTo = bulkReplyTo.trim();
    if (cleanReplyTo && !isValidEmail(cleanReplyTo)) {
      pushToast({
        tone: 'error',
        title: 'نشانی ایمیل پاسخ (Reply-To) معتبر نیست.',
      });
      return;
    }
    setBulkSending(true);
    try {
      const res = await adminApi.notifyBackInStock({
        ...(productFilterId ? { productId: productFilterId } : { notifyAllInStock: true }),
        onlyInStock: true,
        customMessage: bulkMessage.trim() || undefined,
        ...(cleanReplyTo ? { replyTo: cleanReplyTo, replyToEmail: cleanReplyTo } : {}),
      });
      if (res.notifiedCount > 0) {
        void sendBulkBroadcast({
          eventType: 'back_in_stock',
          channels: ['in_site', 'email', 'sms', 'push'],
          audienceMode: 'selected_users',
          title: 'موجود شدن کالاهای درخواستی شما',
          message: bulkMessage.trim() || 'کالای درخواستی شما هم‌اکنون در انبار موجود شد.',
          link: productFilterId
            ? `/back-in-stock?productId=${encodeURIComponent(productFilterId)}`
            : '/back-in-stock',
          ...(cleanReplyTo ? { replyTo: cleanReplyTo, replyToEmail: cleanReplyTo } : {}),
        });
      }
      pushToast({
        tone: res.notifiedCount > 0 ? 'success' : 'info',
        title:
          res.message ||
          (res.notifiedCount > 0
            ? `اطلاع‌رسانی برای ${toPersianDigits(res.notifiedCount)} مشتری منتظر کالاهای موجود ارسال شد.`
            : 'درخواست در انتظاری برای کالاهای دارای موجودی یافت نشد.'),
      });
      setBulkModalOpen(false);
      await loadSubscriptions();
    } catch (err) {
      pushToast({
        tone: 'error',
        title: isEndpointUnsupportedError(err)
          ? 'مسیر ارسال گروهی اطلاع‌رسانی موجودی در سرور API هنوز فعال نشده است.'
          : err instanceof ApiError
            ? err.message
            : 'خطا در ارسال گروهی اطلاع‌رسانی موجودی.',
      });
    } finally {
      setBulkSending(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminApi.deleteBackInStockSubscription(deleteTarget.id);
      pushToast({
        tone: 'success',
        title: 'درخواست اطلاع‌رسانی حذف شد.',
      });
      setDeleteTarget(null);
      await loadSubscriptions();
    } catch (err) {
      pushToast({
        tone: 'error',
        title: err instanceof ApiError ? err.message : 'خطا در حذف درخواست اطلاع‌رسانی.',
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-base font-semibold text-[#111315]">
            اطلاع‌رسانی موجود شدن محصول
          </h1>
          <p className="mt-0.5 text-xs text-[#52565e]">
            مدیریت درخواست‌های «موجود شد خبرم کن» مشتریان و ارسال اعلان خودکار پس از شارژ انبار
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadSubscriptions()}
            icon={<RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
          >
            به‌روزرسانی
          </Button>
          {canManageProducts && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setBulkModalOpen(true)}
              icon={<Send className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
            >
              اطلاع‌رسانی به منتظران کالاهای موجود
            </Button>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="rounded-xl bg-white border border-black/[0.08] p-4">
          <p className="text-[11px] font-medium text-[#7c818c]">در انتظار اطلاع‌رسانی</p>
          <p className="mt-1.5 text-lg font-semibold text-[#9a4a06] tabular-nums-fa">
            {toPersianDigits(summary.pending)} درخواست
          </p>
        </div>
        <div className="rounded-xl bg-white border border-black/[0.08] p-4">
          <p className="text-[11px] font-medium text-[#7c818c]">کالای موجود و آماده ارسال اعلان</p>
          <p className="mt-1.5 text-lg font-semibold text-[#0f49bd] tabular-nums-fa">
            {toPersianDigits(summary.inStockPending)} درخواست
          </p>
        </div>
        <div className="rounded-xl bg-white border border-black/[0.08] p-4">
          <p className="text-[11px] font-medium text-[#7c818c]">اطلاع‌رسانی‌شده (صفحه فعلی)</p>
          <p className="mt-1.5 text-lg font-semibold text-[#166534] tabular-nums-fa">
            {toPersianDigits(summary.notified)} مورد
          </p>
        </div>
      </div>

      <Card padding="none">
        {/* Filters */}
        <div className="p-4 border-b border-black/[0.07] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search
                className="h-4 w-4 text-[#7c818c] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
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
                placeholder="جستجو بر اساس نام کالا، ایمیل، موبایل یا نام مشتری"
                aria-label="جستجو در درخواست‌های اطلاع‌رسانی موجودی"
                className="w-full h-9 pr-9 pl-3 rounded-lg bg-[#f6f6f7] border border-black/[0.08] text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:bg-white focus:border-[#0f49bd]"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as BackInStockStatus | 'all');
                setPage(1);
              }}
              aria-label="فیلتر وضعیت اطلاع‌رسانی"
              className="h-9 px-3 rounded-lg bg-[#f6f6f7] border border-black/[0.08] text-xs text-[#111315] focus:outline-none focus:bg-white focus:border-[#0f49bd]"
            >
              <option value="all">همه وضعیت‌ها</option>
              <option value="pending">در انتظار اطلاع‌رسانی</option>
              <option value="notified">ارسال‌شده</option>
              <option value="cancelled">لغوشده</option>
            </select>

            {productFilterId && (
              <span className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-[#eef3fc] border border-[#c7d7f8] text-[11px] font-medium text-[#0f49bd]">
                <span>فیلتر محصول:</span>
                <span className="font-mono" dir="ltr">
                  {productFilterId}
                </span>
                <button
                  type="button"
                  onClick={clearProductFilter}
                  aria-label="حذف فیلتر محصول"
                  className="hover:text-[#111315] transition-colors"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                </button>
              </span>
            )}
          </div>

          <span className="text-xs text-[#7c818c] tabular-nums-fa">
            مجموع: {toPersianDigits(total)} درخواست
          </span>
        </div>

        {/* Table Content */}
        {loading ? (
          <div className="p-5">
            <LoadingSkeleton rows={6} />
          </div>
        ) : endpointMissing ? (
          <div className="p-5">
            <EndpointUnsupportedState
              endpointHint="GET /api/admin/back-in-stock"
              onRetry={() => void loadSubscriptions()}
            />
          </div>
        ) : error ? (
          <div className="p-5">
            <ErrorState message={error} onRetry={() => void loadSubscriptions()} />
          </div>
        ) : items.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={<BellRing className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />}
              title="درخواست اطلاع‌رسانی موجودی ثبت نشده است"
              description="هنگامی که کاربران در صفحه کالاهای ناموجود روی گزینه «موجود شد اطلاع بده» کلیک کنند، درخواست آن‌ها در این فهرست نمایش داده می‌شود."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="border-b border-black/[0.07] bg-[#f9fafb] text-[11px] font-medium text-[#7c818c]">
                  <th className="py-3 px-4 font-medium">محصول</th>
                  <th className="py-3 px-4 font-medium">مشتری / مخاطب</th>
                  <th className="py-3 px-4 font-medium">وضعیت موجودی انبار</th>
                  <th className="py-3 px-4 font-medium">کانال اعلان</th>
                  <th className="py-3 px-4 font-medium">وضعیت درخواست</th>
                  <th className="py-3 px-4 font-medium">تاریخ ثبت</th>
                  <th className="py-3 px-4 font-medium text-left">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.06] text-xs">
                {items.map((row) => {
                  const displayEmail = row.email
                    ? canViewFullPii
                      ? row.email
                      : maskEmail(row.email)
                    : null;
                  const displayPhone = row.phone
                    ? canViewFullPii
                      ? row.phone
                      : maskPhone(row.phone)
                    : null;

                  return (
                    <tr
                      key={row.id}
                      className="hover:bg-[#f9fafb] transition-colors duration-150"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5 min-w-[200px]">
                          <ProductThumb
                            src={row.productImage || ''}
                            alt={row.productNameFa || row.productId}
                            sizeClass="h-10 w-10"
                          />
                          <div className="min-w-0">
                            <p className="font-medium text-[#111315] truncate max-w-[220px]">
                              {row.productNameFa || row.productId}
                            </p>
                            <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[#7c818c]">
                              {row.variantLabel && <span>{row.variantLabel}</span>}
                              <Link
                                to={`/products/edit?id=${encodeURIComponent(row.productId)}`}
                                className="inline-flex items-center gap-0.5 text-[#0f49bd] hover:underline font-mono"
                                dir="ltr"
                              >
                                <span>{row.productId}</span>
                                <ExternalLink className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                              </Link>
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="space-y-0.5">
                          <p className="font-medium text-[#111315]">
                            {row.customerName || 'مهمان فروشگاه'}
                          </p>
                          {displayEmail && (
                            <p className="text-[11px] text-[#52565e] font-mono" dir="ltr">
                              {displayEmail}
                            </p>
                          )}
                          {displayPhone && (
                            <p className="text-[11px] text-[#7c818c] font-mono tabular-nums-fa" dir="ltr">
                              {toPersianDigits(displayPhone)}
                            </p>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        {row.productInStock === undefined ? (
                          <StatusTag tone="neutral">نامشخص</StatusTag>
                        ) : row.productInStock ? (
                          <StatusTag tone="success">
                            موجود
                            {typeof row.productStockCount === 'number'
                              ? ` (${toPersianDigits(row.productStockCount)} عدد)`
                              : ''}
                          </StatusTag>
                        ) : (
                          <StatusTag tone="danger">ناموجود</StatusTag>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1.5 text-[#52565e]">
                          {row.channel === 'sms' ? (
                            <MessageSquare className="h-3.5 w-3.5 text-[#7c818c]" strokeWidth={1.5} aria-hidden="true" />
                          ) : row.channel === 'push' ? (
                            <Radio className="h-3.5 w-3.5 text-[#7c818c]" strokeWidth={1.5} aria-hidden="true" />
                          ) : row.channel === 'in_site' ? (
                            <Bell className="h-3.5 w-3.5 text-[#7c818c]" strokeWidth={1.5} aria-hidden="true" />
                          ) : (
                            <Mail className="h-3.5 w-3.5 text-[#7c818c]" strokeWidth={1.5} aria-hidden="true" />
                          )}
                          <span>{CHANNEL_LABELS[row.channel] || row.channel}</span>
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        <div className="space-y-1">
                          <StatusTag tone={STATUS_TONES[row.status]}>
                            {STATUS_LABELS[row.status]}
                          </StatusTag>
                          {row.notifiedAt && (
                            <p className="text-[10px] text-[#7c818c] tabular-nums-fa">
                              ارسال: {formatPersianDateTime(row.notifiedAt)}
                            </p>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4 text-[#52565e] whitespace-nowrap tabular-nums-fa">
                        {formatPersianDateTime(row.createdAt)}
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          {canManageProducts && (
                            <Button
                              variant={row.status === 'pending' && row.productInStock ? 'primary' : 'outline'}
                              size="sm"
                              loading={notifyingId === row.id}
                              disabled={notifyingId !== null}
                              onClick={() => void handleNotifySingle(row)}
                              icon={
                                row.status === 'notified' ? (
                                  <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                                ) : (
                                  <Send className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                                )
                              }
                            >
                              {row.status === 'notified' ? 'ارسال مجدد' : 'ارسال اطلاع‌رسانی'}
                            </Button>
                          )}

                          {canManageProducts && (
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label="حذف درخواست"
                              onClick={() => setDeleteTarget(row)}
                              icon={<Trash2 className="h-3.5 w-3.5 text-[#b42318]" strokeWidth={1.5} aria-hidden="true" />}
                            >
                              حذف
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
        )}

        {!loading && !error && !endpointMissing && totalPages > 1 && (
          <div className="p-4 border-t border-black/[0.07]">
            <Pagination
              page={page}
              totalPages={totalPages}
              total={total}
              pageSize={20}
              onPageChange={setPage}
            />
          </div>
        )}
      </Card>

      {/* Bulk Notify Modal */}
      <Modal
        open={bulkModalOpen}
        onClose={() => !bulkSending && setBulkModalOpen(false)}
        title="ارسال اطلاع‌رسانی به منتظران کالاهای موجود"
        maxWidthClass="max-w-lg"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setBulkModalOpen(false)}
              disabled={bulkSending}
            >
              انصراف
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="bulk-notify-form"
              loading={bulkSending}
              icon={<Send className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
            >
              ارسال اطلاع‌رسانی
            </Button>
          </>
        }
      >
        <form id="bulk-notify-form" onSubmit={(e) => void handleBulkNotify(e)} className="space-y-4">
          <div className="rounded-lg bg-[#f6f6f7] border border-black/[0.08] p-3 text-xs leading-6 text-[#52565e]">
            {productFilterId
              ? `تمامی مشتریان در انتظار برای محصول «${productFilterId}» (در صورت موجود بودن کالا) ایمیل اطلاع‌رسانی دریافت می‌کنند و وضعیت درخواست آن‌ها به «ارسال‌شده» تغییر می‌یابد.`
              : 'برای تمام محصولاتی که هم‌اکنون موجود شده‌اند، به درخواست‌های در انتظار ایمیل اطلاع‌رسانی ارسال می‌شود.'}
          </div>

          <div>
            <label htmlFor="bulk-notify-reply-to" className="block text-xs font-medium text-[#111315] mb-1.5">
              ایمیل پاسخ (Reply-To)
            </label>
            <input
              id="bulk-notify-reply-to"
              type="email"
              dir="ltr"
              value={bulkReplyTo}
              onChange={(e) => setBulkReplyTo(e.target.value)}
              placeholder="support@codenameamir.ir"
              className="w-full h-9 px-3 rounded-lg border border-black/[0.14] font-mono text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#111315] mb-1.5">
              متن پیام اطلاع‌رسانی
            </label>
            <textarea
              rows={4}
              value={bulkMessage}
              onChange={(e) => setBulkMessage(e.target.value)}
              className="w-full p-3 rounded-lg bg-[#f6f6f7] border border-black/[0.08] text-xs leading-6 text-[#111315] focus:outline-none focus:bg-white focus:border-[#0f49bd]"
              placeholder="متن ایمیل اطلاع‌رسانی موجود شدن کالا..."
            />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        onConfirm={() => void handleDeleteConfirm()}
        title="حذف درخواست اطلاع‌رسانی"
        description={
          deleteTarget
            ? `آیا از حذف درخواست اطلاع‌رسانی برای «${deleteTarget.productNameFa || deleteTarget.productId}» مطمئن هستید؟`
            : ''
        }
        confirmLabel="حذف درخواست"
        loading={deleting}
      />
    </div>
  );
}
