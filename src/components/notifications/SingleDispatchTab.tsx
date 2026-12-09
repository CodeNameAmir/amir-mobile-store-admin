import { useEffect, useState, type FormEvent } from 'react';
import { Bell, Mail, MessageSquareText, Radio, Send } from 'lucide-react';
import { useNotifications } from '../../context/NotificationContext';
import { useToast } from '../../context/ToastContext';
import { adminApi } from '../../services/adminApi';
import type {
  AdminCustomerSummary,
  NotificationChannel,
  NotificationDispatchResult,
  NotificationEventType,
} from '../../types/admin';
import { isValidEmail, toPersianDigits } from '../../utils/formatters';
import {
  calculateSmsSegments,
  isValidIranianMobile,
  normalizeIranianMobile,
  NOTIFICATION_CHANNEL_LABELS,
  NOTIFICATION_CHANNELS,
  NOTIFICATION_EVENT_META,
  NOTIFICATION_EVENT_TYPES,
} from '../../utils/notifications';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { StatusTag } from '../ui/StatusBadge';

export function SingleDispatchTab() {
  const { pushToast } = useToast();
  const { dispatchEventNotification, pushSupport, enableBrowserPush } = useNotifications();

  const [eventType, setEventType] = useState<NotificationEventType>('order_created');
  const [channels, setChannels] = useState<NotificationChannel[]>(['in_site', 'email']);
  const [title, setTitle] = useState(NOTIFICATION_EVENT_META.order_created.defaultTitle);
  const [message, setMessage] = useState(NOTIFICATION_EVENT_META.order_created.defaultMessage);
  const [link, setLink] = useState(NOTIFICATION_EVENT_META.order_created.defaultLink);

  const [customers, setCustomers] = useState<AdminCustomerSummary[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [replyTo, setReplyTo] = useState('');
  const [respectPreferences, setRespectPreferences] = useState(false);

  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<NotificationDispatchResult | null>(null);

  useEffect(() => {
    void adminApi
      .listCustomers({ page: 1, pageSize: 50 })
      .then((res) => setCustomers(res.items))
      .catch(() => undefined);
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
          setReplyTo((prev) => prev || candidate);
        }
      })
      .catch(() => undefined);
  }, []);

  const handleSelectEventType = (nextType: NotificationEventType) => {
    setEventType(nextType);
    const meta = NOTIFICATION_EVENT_META[nextType];
    setTitle(meta.defaultTitle);
    setMessage(meta.defaultMessage);
    setLink(meta.defaultLink);
  };

  const handleSelectCustomer = (customerId: string) => {
    setSelectedCustomerId(customerId);
    const found = customers.find((c) => c.id === customerId);
    if (found) {
      setRecipientEmail(found.email || '');
      setRecipientPhone(found.phone || '');
    }
  };

  const toggleChannel = (channel: NotificationChannel) => {
    setChannels((prev) =>
      prev.includes(channel) ? prev.filter((item) => item !== channel) : [...prev, channel]
    );
  };

  const smsMetrics = calculateSmsSegments(message);
  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (channels.length === 0) {
      setError('حداقل یک کانال ارسال (درون‌سایتی، پیامک، ایمیل یا Push) را انتخاب کنید.');
      return;
    }
    if (!title.trim() || !message.trim()) {
      setError('عنوان و متن اعلان الزامی است.');
      return;
    }
    if (channels.includes('sms')) {
      if (!recipientPhone.trim() || !isValidIranianMobile(recipientPhone)) {
        setError('برای ارسال پیامک، یک شماره موبایل معتبر ایرانی (مانند 09123456789) وارد کنید.');
        return;
      }
    }
    const cleanReplyTo = replyTo.trim();
    if (channels.includes('email')) {
      const email = recipientEmail.trim();
      if (!email || !isValidEmail(email)) {
        setError('برای ارسال ایمیل، یک نشانی ایمیل معتبر وارد کنید.');
        return;
      }
      if (cleanReplyTo && !isValidEmail(cleanReplyTo)) {
        setError('نشانی ایمیل پاسخ (Reply-To) معتبر نیست.');
        return;
      }
    }

    setSending(true);
    try {
      const res = await dispatchEventNotification(
        {
          eventType,
          channels,
          title: title.trim(),
          message: message.trim(),
          link: link.trim() || undefined,
          targetUserId: selectedCustomer?.id || undefined,
          targetUserName: selectedCustomer?.fullName || undefined,
          recipientEmail: recipientEmail.trim() || undefined,
          recipientPhone: recipientPhone.trim()
            ? normalizeIranianMobile(recipientPhone)
            : undefined,
          ...(channels.includes('email') && cleanReplyTo
            ? { replyTo: cleanReplyTo, replyToEmail: cleanReplyTo }
            : {}),
        },
        {
          respectPreferences,
          silentToast: true,
          audienceScope: 'user',
        }
      );
      setLastResult(res);
      pushToast({
        tone: 'success',
        title: 'اعلان ارسال و ثبت شد',
        description: res.message,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ارسال اعلان با خطا مواجه شد.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
      <Card padding="lg" className="lg:col-span-2">
        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <h2 className="text-sm font-semibold text-[#111315]">
              ارسال اعلان رویداد محور (پیامک، ایمیل، درون‌سایتی و Push)
            </h2>
            <p className="mt-1 text-xs text-[#52565e]">
              الگوی هر یک از ۱۲ رویداد فروشگاه را انتخاب کنید و از طریق کانال‌های دلخواه برای کاربر ارسال کنید.
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-[#fef3f2] border border-[#fecaca] text-xs text-[#b42318]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="disp-event" className="block text-xs font-medium text-[#111315] mb-1.5">
                نوع رویداد اعلان
              </label>
              <select
                id="disp-event"
                value={eventType}
                onChange={(e) => handleSelectEventType(e.target.value as NotificationEventType)}
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              >
                {NOTIFICATION_EVENT_TYPES.map((evt) => (
                  <option key={evt} value={evt}>
                    {NOTIFICATION_EVENT_META[evt].label}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-[#7c818c]">
                {NOTIFICATION_EVENT_META[eventType].description}
              </p>
            </div>

            <div>
              <label htmlFor="disp-customer" className="block text-xs font-medium text-[#111315] mb-1.5">
                انتخاب سریع مشتری (اختیاری)
              </label>
              <select
                id="disp-customer"
                value={selectedCustomerId}
                onChange={(e) => handleSelectCustomer(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              >
                <option value="">ورود دستی مشخصات گیرنده</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName} ({c.phone || c.email})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-[#111315] mb-2">کانال‌های ارسال</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {NOTIFICATION_CHANNELS.map((ch) => {
                const checked = channels.includes(ch);
                const Icon =
                  ch === 'in_site'
                    ? Bell
                    : ch === 'sms'
                      ? MessageSquareText
                      : ch === 'email'
                        ? Mail
                        : Radio;
                return (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => toggleChannel(ch)}
                    aria-pressed={checked}
                    className={`flex items-center justify-center gap-2 h-10 px-3 rounded-lg border text-xs font-medium transition-colors duration-150 ${
                      checked
                        ? 'bg-[#eef3fc] border-[#0f49bd] text-[#0f49bd]'
                        : 'bg-white border-black/[0.12] text-[#52565e] hover:bg-[#f6f6f7]'
                    }`}
                  >
                    <Icon className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                    <span>{NOTIFICATION_CHANNEL_LABELS[ch]}</span>
                  </button>
                );
              })}
            </div>

            {channels.includes('push') && pushSupport.permission !== 'granted' && (
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-[#fffbeb] border border-[#fde68a] text-[11px] text-[#9a4a06]">
                <span>
                  {pushSupport.isSupported
                    ? 'برای دریافت فوری اعلان Push در این مرورگر، مجوز نمایش اعلان را تایید کنید.'
                    : pushSupport.unsupportedReason || 'مرورگر فعلی از Push پشتیبانی نمی‌کند.'}
                </span>
                {pushSupport.isSupported && pushSupport.permission !== 'denied' && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void enableBrowserPush()}
                  >
                    فعال‌سازی Push مرورگر
                  </Button>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="disp-phone" className="block text-xs font-medium text-[#111315] mb-1.5">
                شماره موبایل گیرنده {channels.includes('sms') ? '(الزامی برای پیامک)' : '(اختیاری)'}
              </label>
              <input
                id="disp-phone"
                type="tel"
                dir="ltr"
                value={recipientPhone}
                onChange={(e) => setRecipientPhone(e.target.value)}
                placeholder="09123456789"
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] text-xs font-mono text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
            </div>

            <div>
              <label htmlFor="disp-email" className="block text-xs font-medium text-[#111315] mb-1.5">
                ایمیل گیرنده {channels.includes('email') ? '(الزامی برای ایمیل)' : '(اختیاری)'}
              </label>
              <input
                id="disp-email"
                type="email"
                dir="ltr"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                placeholder="customer@example.com"
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] text-xs font-mono text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
            </div>
          </div>

          {channels.includes('email') && (
            <div>
              <label htmlFor="disp-reply-to" className="block text-xs font-medium text-[#111315] mb-1.5">
                ایمیل پاسخ (Reply-To)
              </label>
              <input
                id="disp-reply-to"
                type="email"
                dir="ltr"
                value={replyTo}
                onChange={(e) => setReplyTo(e.target.value)}
                placeholder="support@codenameamir.ir"
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] text-xs font-mono text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
              <p className="mt-1 text-[11px] text-[#7c818c]">
                پاسخ دریافتی کاربر به این ایمیل مستقیماً به این نشانی ارسال می‌شود.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="disp-title" className="block text-xs font-medium text-[#111315] mb-1.5">
                عنوان اعلان
              </label>
              <input
                id="disp-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
            </div>

            <div>
              <label htmlFor="disp-link" className="block text-xs font-medium text-[#111315] mb-1.5">
                مسیر لینک مرتبط (اختیاری)
              </label>
              <input
                id="disp-link"
                type="text"
                dir="ltr"
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder="/orders"
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] text-xs font-mono text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label htmlFor="disp-message" className="text-xs font-medium text-[#111315]">
                متن پیام
              </label>
              <span className="text-[11px] text-[#7c818c] tabular-nums-fa">
                {toPersianDigits(smsMetrics.length)} کاراکتر ({toPersianDigits(smsMetrics.parts)} بخش پیامک)
              </span>
            </div>
            <textarea
              id="disp-message"
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full p-3 rounded-lg border border-black/[0.14] text-xs leading-5 text-[#111315] focus:outline-none focus:border-[#0f49bd]"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-[#52565e] cursor-pointer">
            <input
              type="checkbox"
              checked={respectPreferences}
              onChange={(e) => setRespectPreferences(e.target.checked)}
              className="h-4 w-4 rounded border-black/[0.2] accent-[#0f49bd]"
            />
            <span>اعمال فیلتر ترجیحات دریافت اعلان پیش از ارسال</span>
          </label>

          <div className="pt-1">
            <Button
              type="submit"
              variant="primary"
              loading={sending}
              icon={<Send className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />}
            >
              ارسال اعلان
            </Button>
          </div>
        </form>
      </Card>

      <div className="space-y-4">
        <Card padding="md">
          <h3 className="text-xs font-semibold text-[#111315] mb-3">پیش‌نمایش اعلان</h3>
          <div className="p-3.5 rounded-xl border border-black/[0.08] bg-[#f6f6f7] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <StatusTag tone={NOTIFICATION_EVENT_META[eventType].tone}>
                {NOTIFICATION_EVENT_META[eventType].label}
              </StatusTag>
              <span className="text-[11px] text-[#7c818c]">اکنون</span>
            </div>
            <p className="text-xs font-semibold text-[#111315]">{title || 'بدون عنوان'}</p>
            <p className="text-xs leading-5 text-[#52565e]">
              {message || 'متن پیام در این بخش نمایش داده می‌شود.'}
            </p>
          </div>
        </Card>

        {lastResult && (
          <Card padding="md">
            <h3 className="text-xs font-semibold text-[#111315] mb-3">نتیجه آخرین ارسال</h3>
            <div className="space-y-2">
              {lastResult.channelResults.map((chRes) => (
                <div
                  key={chRes.channel}
                  className="p-2.5 rounded-lg border border-black/[0.08] bg-white text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[#111315]">
                      {NOTIFICATION_CHANNEL_LABELS[chRes.channel]}
                    </span>
                    <StatusTag tone={chRes.sent > 0 ? 'success' : 'warning'}>
                      {chRes.sent > 0 ? 'ارسال شد' : 'در انتظار / ناموفق'}
                    </StatusTag>
                  </div>
                  {chRes.note && <p className="text-[11px] text-[#52565e]">{chRes.note}</p>}
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
