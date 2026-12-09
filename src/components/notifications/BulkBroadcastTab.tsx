import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Bell, Mail, MessageSquareText, Radio, Search, Users } from 'lucide-react';
import { useNotifications } from '../../context/NotificationContext';
import { useToast } from '../../context/ToastContext';
import { adminApi } from '../../services/adminApi';
import type {
  AdminCustomerSummary,
  BroadcastAudienceMode,
  NotificationChannel,
  NotificationDispatchResult,
  NotificationEventType,
} from '../../types/admin';
import { formatPersianDateTime, isValidEmail, toPersianDigits } from '../../utils/formatters';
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
import { EmptyState } from '../ui/StateViews';
import { StatusTag } from '../ui/StatusBadge';

const AUDIENCE_MODES: Array<{
  mode: BroadcastAudienceMode;
  label: string;
  description: string;
}> = [
  {
    mode: 'selected_users',
    label: 'کاربران انتخابی',
    description: 'انتخاب دستی از فهرست مشتریان فروشگاه',
  },
  {
    mode: 'custom_contacts',
    label: 'مخاطبین دلخواه',
    description: 'ورود فهرست ایمیل یا شماره موبایل به صورت گروهی',
  },
  {
    mode: 'newsletter',
    label: 'مشترکین خبرنامه',
    description: 'کاربران عضو خبرنامه و اطلاعیه‌های تخفیف',
  },
  {
    mode: 'all_customers',
    label: 'همه مشتریان',
    description: 'ارسال سراسری برای تمام حساب‌های کاربری ثبت‌شده',
  },
];

export function BulkBroadcastTab() {
  const { pushToast } = useToast();
  const { sendBulkBroadcast, dispatchLogs } = useNotifications();

  const [audienceMode, setAudienceMode] = useState<BroadcastAudienceMode>('selected_users');
  const [eventType, setEventType] = useState<NotificationEventType>('special_discount');
  const [channels, setChannels] = useState<NotificationChannel[]>(['in_site', 'email']);
  const [title, setTitle] = useState(NOTIFICATION_EVENT_META.special_discount.defaultTitle);
  const [message, setMessage] = useState(NOTIFICATION_EVENT_META.special_discount.defaultMessage);
  const [link, setLink] = useState('/coupons');

  const [customers, setCustomers] = useState<AdminCustomerSummary[]>([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [customContactsText, setCustomContactsText] = useState('');
  const [replyTo, setReplyTo] = useState('');
  const [confirmMassBroadcast, setConfirmMassBroadcast] = useState(false);

  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<NotificationDispatchResult | null>(null);
  const submitLockRef = useRef(false);

  useEffect(() => {
    void adminApi
      .listCustomers({ page: 1, pageSize: 100 })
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

  const parsedContacts = useMemo(() => {
    const tokens = customContactsText
      .split(/[\n,;،\s]+/)
      .map((item) => item.trim())
      .filter(Boolean);
    const emails: string[] = [];
    const phones: string[] = [];
    for (const token of tokens) {
      if (token.includes('@')) {
        if (!emails.includes(token)) emails.push(token);
      } else if (isValidIranianMobile(token)) {
        const normalized = normalizeIranianMobile(token);
        if (!phones.includes(normalized)) phones.push(normalized);
      }
    }
    return { emails, phones };
  }, [customContactsText]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.fullName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
    );
  }, [customers, customerSearch]);

  const toggleChannel = (channel: NotificationChannel) => {
    setChannels((prev) =>
      prev.includes(channel) ? prev.filter((item) => item !== channel) : [...prev, channel]
    );
  };

  const toggleUserSelection = (id: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectEventType = (nextType: NotificationEventType) => {
    setEventType(nextType);
    const meta = NOTIFICATION_EVENT_META[nextType];
    setTitle(meta.defaultTitle);
    setMessage(meta.defaultMessage);
    setLink(meta.defaultLink);
  };

  const smsMetrics = calculateSmsSegments(message);

  const selectedUsersList = useMemo(
    () => customers.filter((c) => selectedUserIds.includes(c.id)),
    [customers, selectedUserIds]
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current) return;
    setError(null);

    if (channels.length === 0) {
      setError('حداقل یک کانال ارسال را انتخاب کنید.');
      return;
    }
    if (!title.trim() || !message.trim()) {
      setError('عنوان و متن پیام گروهی الزامی است.');
      return;
    }
    if (audienceMode === 'selected_users' && selectedUserIds.length === 0) {
      setError('حداقل یک کاربر را از فهرست انتخاب کنید.');
      return;
    }
    if (
      audienceMode === 'custom_contacts' &&
      parsedContacts.emails.length === 0 &&
      parsedContacts.phones.length === 0
    ) {
      setError('حداقل یک ایمیل یا شماره موبایل معتبر ایرانی وارد کنید.');
      return;
    }
    if (
      (audienceMode === 'all_customers' || audienceMode === 'newsletter') &&
      !confirmMassBroadcast
    ) {
      setError('برای ارسال همگانی به همه مشتریان یا مشترکین خبرنامه، تیک تایید ارسال همگانی را فعال کنید.');
      return;
    }

    const cleanReplyTo = replyTo.trim();
    if (channels.includes('email') && cleanReplyTo && !isValidEmail(cleanReplyTo)) {
      setError('نشانی ایمیل پاسخ (Reply-To) معتبر نیست.');
      return;
    }

    submitLockRef.current = true;
    setSending(true);
    try {
      const res = await sendBulkBroadcast({
        eventType,
        channels,
        audienceMode,
        recipientUserIds: audienceMode === 'selected_users' ? selectedUserIds : undefined,
        customEmails: audienceMode === 'custom_contacts' ? parsedContacts.emails : undefined,
        customPhones: audienceMode === 'custom_contacts' ? parsedContacts.phones : undefined,
        title: title.trim(),
        message: message.trim(),
        link: link.trim() || undefined,
        ...(channels.includes('email') && cleanReplyTo
          ? { replyTo: cleanReplyTo, replyToEmail: cleanReplyTo }
          : {}),
      });
      setLastResult(res);
      pushToast({
        tone: 'success',
        title: 'ارسال پیام گروهی انجام شد',
        description: res.message,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ارسال پیام گروهی با خطا مواجه شد.');
    } finally {
      submitLockRef.current = false;
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <Card padding="lg" className="lg:col-span-2">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <h2 className="text-sm font-semibold text-[#111315]">ارسال پیام گروهی به کاربران</h2>
              <p className="mt-1 text-xs text-[#52565e]">
                اطلاعیه‌های کمپین تخفیف، کاهش قیمت یا پیام‌های عمومی را به‌صورت هم‌زمان در کانال‌های دلخواه منتشر کنید.
              </p>
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-[#fef3f2] border border-[#fecaca] text-xs text-[#b42318]">
                {error}
              </div>
            )}

            <div>
              <p className="text-xs font-medium text-[#111315] mb-2">محدوده مخاطبان</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {AUDIENCE_MODES.map((item) => {
                  const active = audienceMode === item.mode;
                  return (
                    <button
                      key={item.mode}
                      type="button"
                      onClick={() => {
                        setAudienceMode(item.mode);
                        setConfirmMassBroadcast(false);
                        setError(null);
                      }}
                      className={`text-right p-3 rounded-xl border transition-colors duration-150 ${
                        active
                          ? 'bg-[#eef3fc] border-[#0f49bd]'
                          : 'bg-white border-black/[0.1] hover:bg-[#f6f6f7]'
                      }`}
                    >
                      <span
                        className={`block text-xs font-semibold ${
                          active ? 'text-[#0f49bd]' : 'text-[#111315]'
                        }`}
                      >
                        {item.label}
                      </span>
                      <span className="block mt-0.5 text-[11px] text-[#52565e]">
                        {item.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {audienceMode === 'selected_users' && (
              <div className="p-3.5 rounded-xl border border-black/[0.08] bg-[#f6f6f7] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#111315]">
                    انتخاب کاربران ({toPersianDigits(selectedUserIds.length)} نفر)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedUserIds(filteredCustomers.map((c) => c.id))}
                      className="text-[11px] text-[#0f49bd] hover:underline"
                    >
                      انتخاب همه نمایش‌داده‌شده
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedUserIds([])}
                      className="text-[11px] text-[#52565e] hover:underline"
                    >
                      پاک‌سازی
                    </button>
                  </div>
                </div>

                <div className="relative">
                  <Search
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#7c818c]"
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    placeholder="جستجو نام، موبایل یا ایمیل مشتری"
                    className="w-full h-8 pr-8 pl-3 rounded-lg border border-black/[0.12] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                  />
                </div>

                <div className="max-h-48 overflow-y-auto divide-y divide-black/[0.06] rounded-lg border border-black/[0.08] bg-white">
                  {filteredCustomers.length === 0 ? (
                    <p className="p-3 text-xs text-[#7c818c]">کاربری با این مشخصات یافت نشد.</p>
                  ) : (
                    filteredCustomers.map((c) => (
                      <label
                        key={c.id}
                        className="flex items-center justify-between gap-3 px-3 py-2 text-xs cursor-pointer hover:bg-[#f6f6f7]"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={selectedUserIds.includes(c.id)}
                            onChange={() => toggleUserSelection(c.id)}
                            className="h-4 w-4 rounded border-black/[0.2] accent-[#0f49bd]"
                          />
                          <span className="font-medium text-[#111315] truncate">{c.fullName}</span>
                        </div>
                        <span className="text-[11px] font-mono text-[#7c818c]" dir="ltr">
                          {c.phone || c.email}
                        </span>
                      </label>
                    ))
                  )}
                </div>
              </div>
            )}

            {audienceMode === 'custom_contacts' && (
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label htmlFor="bulk-contacts" className="text-xs font-medium text-[#111315]">
                    فهرست ایمیل‌ها و شماره‌های موبایل (با خط جدید یا ویرگول جدا کنید)
                  </label>
                  <span className="text-[11px] text-[#52565e] tabular-nums-fa">
                    {toPersianDigits(parsedContacts.emails.length)} ایمیل /{' '}
                    {toPersianDigits(parsedContacts.phones.length)} موبایل معتبر
                  </span>
                </div>
                <textarea
                  id="bulk-contacts"
                  rows={3}
                  dir="ltr"
                  value={customContactsText}
                  onChange={(e) => setCustomContactsText(e.target.value)}
                  placeholder={'09123456789\nali@example.com'}
                  className="w-full p-3 rounded-lg border border-black/[0.14] text-xs font-mono text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="bulk-event" className="block text-xs font-medium text-[#111315] mb-1.5">
                  دسته‌بندی پیام
                </label>
                <select
                  id="bulk-event"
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
              </div>

              <div>
                <label htmlFor="bulk-link" className="block text-xs font-medium text-[#111315] mb-1.5">
                  لینک مقصد در فروشگاه یا پنل (اختیاری)
                </label>
                <input
                  id="bulk-link"
                  type="text"
                  dir="ltr"
                  value={link}
                  onChange={(e) => setLink(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] text-xs font-mono text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                />
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-[#111315] mb-2">کانال‌های ارسال گروهی</p>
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
            </div>

            {channels.includes('email') && (
              <div>
                <label htmlFor="bulk-reply-to" className="block text-xs font-medium text-[#111315] mb-1.5">
                  ایمیل پاسخ (Reply-To)
                </label>
                <input
                  id="bulk-reply-to"
                  type="email"
                  dir="ltr"
                  value={replyTo}
                  onChange={(e) => setReplyTo(e.target.value)}
                  placeholder="support@codenameamir.ir"
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] text-xs font-mono text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                />
                <p className="mt-1 text-[11px] text-[#7c818c]">
                  در صورت پاسخ مخاطبان به ایمیل گروهی، پیام به این نشانی هدایت می‌شود.
                </p>
              </div>
            )}

            <div>
              <label htmlFor="bulk-title" className="block text-xs font-medium text-[#111315] mb-1.5">
                عنوان پیام گروهی
              </label>
              <input
                id="bulk-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label htmlFor="bulk-message" className="text-xs font-medium text-[#111315]">
                  متن پیام
                </label>
                <span className="text-[11px] text-[#7c818c] tabular-nums-fa">
                  {toPersianDigits(smsMetrics.length)} کاراکتر ({toPersianDigits(smsMetrics.parts)} بخش پیامک)
                </span>
              </div>
              <textarea
                id="bulk-message"
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full p-3 rounded-lg border border-black/[0.14] text-xs leading-5 text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
            </div>

            {(audienceMode === 'all_customers' || audienceMode === 'newsletter') && (
              <div className="p-3.5 rounded-xl bg-[#fffbeb] border border-[#fde68a] space-y-2">
                <p className="text-xs font-medium text-[#92400e]">
                  {audienceMode === 'all_customers'
                    ? 'هشدار ارسال همگانی: این پیام برای تمام مشتریان ثبت‌نام‌شده فروشگاه ارسال می‌شود.'
                    : 'هشدار ارسال خبرنامه: این پیام برای تمام مشترکین خبرنامه فروشگاه ارسال می‌شود.'}
                </p>
                <label className="flex items-center gap-2 text-xs text-[#111315] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmMassBroadcast}
                    onChange={(e) => setConfirmMassBroadcast(e.target.checked)}
                    className="h-4 w-4 rounded border-black/[0.2] accent-[#0f49bd]"
                  />
                  <span>تایید می‌کنم این پیام به‌صورت همگانی ارسال شود</span>
                </label>
              </div>
            )}

            <Button
              type="submit"
              variant="primary"
              loading={sending}
              icon={<Users className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />}
            >
              ارسال پیام گروهی
            </Button>
          </form>
        </Card>

        <div className="space-y-4">
          <Card padding="md">
            <h3 className="text-xs font-semibold text-[#111315] mb-3">خلاصه پیکربندی کمپین</h3>
            <dl className="space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#52565e]">گروه هدف</dt>
                <dd className="font-medium text-[#111315]">
                  {AUDIENCE_MODES.find((m) => m.mode === audienceMode)?.label}
                </dd>
              </div>
              {audienceMode === 'selected_users' && (
                <div className="flex items-start justify-between gap-2">
                  <dt className="text-[#52565e] shrink-0">تعداد انتخاب</dt>
                  <dd className="font-medium text-[#111315] text-left tabular-nums-fa">
                    {selectedUsersList.length > 0
                      ? `${toPersianDigits(selectedUsersList.length)} کاربر (${selectedUsersList
                          .slice(0, 3)
                          .map((u) => u.fullName || u.email)
                          .join('، ')}${selectedUsersList.length > 3 ? ' و ...' : ''})`
                      : '۰ کاربر'}
                  </dd>
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#52565e]">نوع رویداد</dt>
                <dd className="font-medium text-[#111315]">
                  {NOTIFICATION_EVENT_META[eventType].label}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#52565e]">تعداد کانال</dt>
                <dd className="font-medium text-[#111315] tabular-nums-fa">
                  {toPersianDigits(channels.length)} کانال
                </dd>
              </div>
            </dl>
          </Card>

          {lastResult && (
            <Card padding="md">
              <h3 className="text-xs font-semibold text-[#111315] mb-3">گزارش آخرین ارسال گروهی</h3>
              <div className="space-y-2">
                {lastResult.channelResults.map((chRes) => (
                  <div
                    key={chRes.channel}
                    className="p-2.5 rounded-lg border border-black/[0.08] bg-[#f6f6f7] text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#111315]">
                        {NOTIFICATION_CHANNEL_LABELS[chRes.channel]}
                      </span>
                      <span className="text-[11px] font-medium text-[#166534] tabular-nums-fa">
                        {toPersianDigits(chRes.sent)} موفق
                      </span>
                    </div>
                    {chRes.note && <p className="text-[11px] text-[#52565e]">{chRes.note}</p>}
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>

      <Card padding="none">
        <div className="px-5 py-4 border-b border-black/[0.08]">
          <h3 className="text-sm font-semibold text-[#111315]">تاریخچه ارسال‌های ثبت‌شده</h3>
          <p className="mt-0.5 text-xs text-[#52565e]">
            گزارش پیام‌های گروهی و رویدادی ارسال‌شده از طریق کانال‌های مختلف
          </p>
        </div>

        {dispatchLogs.length === 0 ? (
          <EmptyState
            title="هنوز سابقه ارسالی ثبت نشده است"
            description="پس از ارسال اولین پیام تکی یا گروهی، خلاصه آمار تحویل آن در این جدول نمایش داده می‌شود."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="border-b border-black/[0.08] bg-[#f6f6f7] text-[11px] font-medium text-[#52565e]">
                  <th className="py-3 px-4">عنوان و رویداد</th>
                  <th className="py-3 px-4">مخاطب</th>
                  <th className="py-3 px-4">کانال‌ها</th>
                  <th className="py-3 px-4">آمار ارسال</th>
                  <th className="py-3 px-4">زمان ثبت</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.06] text-xs">
                {dispatchLogs.slice(0, 15).map((log) => (
                  <tr key={log.id} className="hover:bg-[#f7f8fa]">
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#111315]">{log.title}</p>
                      <p className="text-[11px] text-[#7c818c] mt-0.5 line-clamp-1">{log.message}</p>
                    </td>
                    <td className="py-3 px-4 text-[#52565e]">
                      {log.audienceMode === 'single'
                        ? 'تکی'
                        : AUDIENCE_MODES.find((m) => m.mode === log.audienceMode)?.label ||
                          log.audienceMode}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap gap-1">
                        {log.channels.map((ch) => (
                          <span
                            key={ch}
                            className="px-2 py-0.5 rounded bg-[#f1f2f4] text-[11px] text-[#52565e]"
                          >
                            {NOTIFICATION_CHANNEL_LABELS[ch]}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-4 tabular-nums-fa">
                      <StatusTag tone={log.failedCount > 0 ? 'warning' : 'success'}>
                        {toPersianDigits(log.sentCount)} موفق
                        {log.failedCount > 0 ? ` / ${toPersianDigits(log.failedCount)} ناموفق` : ''}
                      </StatusTag>
                    </td>
                    <td className="py-3 px-4 text-[#52565e] tabular-nums-fa">
                      {formatPersianDateTime(log.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
