import { useMemo, useState } from 'react';
import {
  Bell,
  Check,
  CheckCheck,
  ExternalLink,
  Mail,
  MessageSquareText,
  Radio,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { useNotifications } from '../../context/NotificationContext';
import { useToast } from '../../context/ToastContext';
import { useRouter } from '../../router';
import type { AdminNotification, NotificationChannel, NotificationEventType } from '../../types/admin';
import { formatPersianDateTime, toPersianDigits } from '../../utils/formatters';
import {
  NOTIFICATION_CHANNEL_LABELS,
  NOTIFICATION_EVENT_META,
  NOTIFICATION_EVENT_TYPES,
} from '../../utils/notifications';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Pagination } from '../ui/Pagination';
import { EmptyState, LoadingSkeleton } from '../ui/StateViews';
import { StatusTag } from '../ui/StatusBadge';

const PAGE_SIZE = 10;

const CHANNEL_ICON: Record<NotificationChannel, typeof Bell> = {
  in_site: Bell,
  sms: MessageSquareText,
  email: Mail,
  push: Radio,
};

function getEventTone(type: string): 'info' | 'success' | 'warning' | 'danger' | 'neutral' {
  if (type in NOTIFICATION_EVENT_META) {
    return NOTIFICATION_EVENT_META[type as NotificationEventType].tone;
  }
  return 'neutral';
}

function getEventLabel(type: string): string {
  if (type in NOTIFICATION_EVENT_META) {
    return NOTIFICATION_EVENT_META[type as NotificationEventType].label;
  }
  return type;
}

function resolveNotificationChannels(item: AdminNotification): NotificationChannel[] {
  if (item.channels && item.channels.length > 0) return item.channels;
  if (item.channel) return [item.channel];
  return ['in_site'];
}

export function NotificationCenterTab() {
  const { navigate } = useRouter();
  const { pushToast } = useToast();
  const {
    notifications,
    unreadCount,
    loading,
    refreshNotifications,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    clearReadNotifications,
  } = useNotifications();

  const [scopeFilter, setScopeFilter] = useState<'all' | 'user' | 'admin' | 'broadcast'>('all');
  const [readFilter, setReadFilter] = useState<'all' | 'unread' | 'read'>('all');
  const [eventFilter, setEventFilter] = useState<string>('all');
  const [channelFilter, setChannelFilter] = useState<'all' | NotificationChannel>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearingRead, setClearingRead] = useState(false);

  const readCount = useMemo(
    () => notifications.filter((item) => item.isRead).length,
    [notifications]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notifications.filter((item) => {
      if (scopeFilter !== 'all' && (item.audienceScope || 'user') !== scopeFilter) {
        return false;
      }
      if (readFilter === 'unread' && item.isRead) return false;
      if (readFilter === 'read' && !item.isRead) return false;
      if (eventFilter !== 'all' && item.type !== eventFilter) return false;
      const itemChannels = resolveNotificationChannels(item);
      if (channelFilter !== 'all' && !itemChannels.includes(channelFilter)) return false;

      if (q) {
        const haystack = [
          item.title,
          item.description || '',
          item.targetUserName || '',
          item.targetEmail || '',
          item.targetPhone || '',
          getEventLabel(item.type),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [notifications, scopeFilter, readFilter, eventFilter, channelFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedItems = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, currentPage]);

  const handleMarkAllRead = async () => {
    await markAllAsRead('all');
    pushToast({
      tone: 'success',
      title: 'تمام اعلان‌ها به‌عنوان خوانده‌شده علامت‌گذاری شدند',
    });
  };

  const handleClearRead = async () => {
    setClearingRead(true);
    try {
      await clearReadNotifications('all');
      setConfirmClearOpen(false);
      pushToast({
        tone: 'info',
        title: 'اعلان‌های خوانده‌شده حذف شدند',
      });
    } finally {
      setClearingRead(false);
    }
  };

  const handleOpenLink = async (item: AdminNotification) => {
    if (!item.isRead) {
      await markAsRead(item.id, true);
    }
    if (item.link) {
      navigate(item.link);
    }
  };

  return (
    <div className="space-y-4">
      <Card padding="md">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-[#52565e]">نمایش:</span>
            {(
              [
                ['all', 'همه اعلان‌ها'],
                ['unread', `خوانده‌نشده (${toPersianDigits(unreadCount)})`],
                ['read', `خوانده‌شده (${toPersianDigits(readCount)})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setReadFilter(key);
                  setPage(1);
                }}
                className={`h-8 px-3 rounded-lg text-xs font-medium border transition-colors duration-150 ${
                  readFilter === key
                    ? 'bg-[#111315] text-white border-[#111315]'
                    : 'bg-white text-[#52565e] border-black/[0.1] hover:bg-[#f6f6f7] hover:text-[#111315]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void refreshNotifications()}
              loading={loading}
              icon={<RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
            >
              به‌روزرسانی
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={unreadCount === 0}
              onClick={() => void handleMarkAllRead()}
              icon={<CheckCheck className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
            >
              خوانده‌شدن همه
            </Button>
            <Button
              variant="danger"
              size="sm"
              disabled={readCount === 0}
              onClick={() => setConfirmClearOpen(true)}
              icon={<Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
            >
              حذف خوانده‌شده‌ها
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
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
              placeholder="جستجو در عنوان، متن یا گیرنده"
              aria-label="جستجو در اعلان‌ها"
              className="w-full h-9 pr-9 pl-3 rounded-lg border border-black/[0.12] bg-[#f6f6f7] text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd] focus:bg-white"
            />
          </div>

          <select
            value={eventFilter}
            onChange={(e) => {
              setEventFilter(e.target.value);
              setPage(1);
            }}
            aria-label="فیلتر نوع رویداد"
            className="h-9 px-3 rounded-lg border border-black/[0.12] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
          >
            <option value="all">همه رویدادها (۱۲ نوع)</option>
            {NOTIFICATION_EVENT_TYPES.map((evt) => (
              <option key={evt} value={evt}>
                {NOTIFICATION_EVENT_META[evt].label}
              </option>
            ))}
          </select>

          <select
            value={channelFilter}
            onChange={(e) => {
              setChannelFilter(e.target.value as 'all' | NotificationChannel);
              setPage(1);
            }}
            aria-label="فیلتر کانال ارسال"
            className="h-9 px-3 rounded-lg border border-black/[0.12] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
          >
            <option value="all">همه کانال‌ها</option>
            <option value="in_site">درون‌سایتی</option>
            <option value="sms">پیامک (SMS)</option>
            <option value="email">ایمیل</option>
            <option value="push">اعلان Push</option>
          </select>

          <select
            value={scopeFilter}
            onChange={(e) => {
              setScopeFilter(e.target.value as 'all' | 'user' | 'admin' | 'broadcast');
              setPage(1);
            }}
            aria-label="فیلتر محدوده اعلان"
            className="h-9 px-3 rounded-lg border border-black/[0.12] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
          >
            <option value="all">همه دامنه‌ها</option>
            <option value="user">اعلان‌های کاربر</option>
            <option value="admin">هشدارهای مدیریتی</option>
            <option value="broadcast">پیام‌های گروهی</option>
          </select>
        </div>
      </Card>

      <Card padding="none">
        {loading && notifications.length === 0 ? (
          <div className="p-5">
            <LoadingSkeleton rows={5} />
          </div>
        ) : pagedItems.length === 0 ? (
          <EmptyState
            title="اعلانی در این فیلتر یافت نشد"
            description="با ثبت سفارش، تغییر وضعیت، تغییر قیمت یا ارسال پیام از تب‌های دیگر، اعلان‌ها در این مرکز ثبت می‌شوند."
            icon={<Bell className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />}
          />
        ) : (
          <div className="divide-y divide-black/[0.06]">
            {pagedItems.map((item) => {
              const channels = resolveNotificationChannels(item);
              const tone = getEventTone(item.type);

              return (
                <article
                  key={item.id}
                  className={`px-5 py-4 transition-colors duration-150 flex flex-col sm:flex-row sm:items-start justify-between gap-4 ${
                    item.isRead ? 'bg-white' : 'bg-[#f8faff]'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${
                          item.isRead ? 'bg-[#cbd5e1]' : 'bg-[#0f49bd]'
                        }`}
                        aria-label={item.isRead ? 'خوانده‌شده' : 'خوانده‌نشده'}
                      />
                      <StatusTag tone={tone}>{getEventLabel(item.type)}</StatusTag>

                      {channels.map((ch) => {
                        const Icon = CHANNEL_ICON[ch] || Bell;
                        return (
                          <span
                            key={ch}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-black/[0.08] bg-[#f6f6f7] text-[11px] text-[#52565e]"
                          >
                            <Icon className="h-3 w-3 text-[#7c818c]" strokeWidth={1.5} aria-hidden="true" />
                            <span>{NOTIFICATION_CHANNEL_LABELS[ch]}</span>
                          </span>
                        );
                      })}

                      {item.audienceScope === 'broadcast' && (
                        <span className="text-[11px] font-medium text-[#9a4a06] bg-[#fffbeb] border border-[#fde68a] px-2 py-0.5 rounded-md">
                          ارسال گروهی
                        </span>
                      )}

                      <span className="text-[11px] text-[#7c818c] tabular-nums-fa">
                        {formatPersianDateTime(item.createdAt)}
                      </span>
                    </div>

                    <h3
                      className={`text-sm ${
                        item.isRead ? 'font-medium text-[#52565e]' : 'font-semibold text-[#111315]'
                      }`}
                    >
                      {item.title}
                    </h3>

                    {item.description && (
                      <p className="text-xs leading-5 text-[#52565e]">{item.description}</p>
                    )}

                    {(item.targetUserName || item.targetPhone || item.targetEmail) && (
                      <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px] text-[#7c818c]">
                        {item.targetUserName && (
                          <span>گیرنده: {item.targetUserName}</span>
                        )}
                        {item.targetPhone && (
                          <span className="font-mono tabular-nums-fa" dir="ltr">
                            {toPersianDigits(item.targetPhone)}
                          </span>
                        )}
                        {item.targetEmail && (
                          <span className="font-mono" dir="ltr">
                            {item.targetEmail}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {item.link && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void handleOpenLink(item)}
                        icon={<ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
                      >
                        مشاهده
                      </Button>
                    )}

                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void markAsRead(item.id, !item.isRead)}
                      aria-label={item.isRead ? 'علامت‌گذاری به‌عنوان خوانده‌نشده' : 'علامت‌گذاری به‌عنوان خوانده‌شده'}
                      icon={<Check className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
                    >
                      {item.isRead ? 'خوانده‌نشده' : 'خوانده شد'}
                    </Button>

                    <button
                      type="button"
                      onClick={() => {
                        void deleteNotification(item.id);
                        pushToast({ tone: 'info', title: 'اعلان حذف شد' });
                      }}
                      aria-label="حذف اعلان"
                      title="حذف اعلان"
                      className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-black/[0.08] text-[#52565e] hover:bg-[#fef3f2] hover:text-[#b42318] hover:border-[#fecaca] transition-colors duration-150"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {filtered.length > 0 && (
          <div className="px-5 pb-4">
            <Pagination
              page={currentPage}
              totalPages={totalPages}
              total={filtered.length}
              pageSize={PAGE_SIZE}
              onPageChange={setPage}
            />
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        onConfirm={() => void handleClearRead()}
        title="حذف اعلان‌های خوانده‌شده"
        description={`آیا از حذف ${toPersianDigits(readCount)} اعلان خوانده‌شده مطمئن هستید؟ این عملیات قابل بازگشت نیست.`}
        confirmLabel="حذف همه خوانده‌شده‌ها"
        loading={clearingRead}
      />
    </div>
  );
}
