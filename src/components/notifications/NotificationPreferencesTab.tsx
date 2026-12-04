import { useEffect, useState, type FormEvent } from 'react';
import { BellRing, Clock, Radio, RotateCcw, Save } from 'lucide-react';
import { useNotifications } from '../../context/NotificationContext';
import { useToast } from '../../context/ToastContext';
import { showBrowserPushNotification } from '../../services/pushNotifications';
import type {
  NotificationChannel,
  NotificationEventType,
  NotificationPreferences,
} from '../../types/admin';
import {
  createDefaultNotificationPreferences,
  NOTIFICATION_CHANNEL_LABELS,
  NOTIFICATION_CHANNELS,
  NOTIFICATION_EVENT_META,
  NOTIFICATION_EVENT_TYPES,
} from '../../utils/notifications';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { StatusTag } from '../ui/StatusBadge';
import { SwitchToggle } from '../ui/SwitchToggle';

function channelToConfigKey(channel: NotificationChannel): 'inSite' | 'sms' | 'email' | 'push' {
  return channel === 'in_site' ? 'inSite' : channel;
}

export function NotificationPreferencesTab() {
  const { pushToast } = useToast();
  const {
    preferences,
    updatePreferences,
    pushSupport,
    enableBrowserPush,
  } = useNotifications();

  const [draft, setDraft] = useState<NotificationPreferences>(preferences);
  const [saving, setSaving] = useState(false);
  const [enablingPush, setEnablingPush] = useState(false);

  useEffect(() => {
    setDraft(preferences);
  }, [preferences]);

  const handleToggleMasterChannel = (channel: NotificationChannel, checked: boolean) => {
    const key = channelToConfigKey(channel);
    setDraft((prev) => ({
      ...prev,
      channels: {
        ...prev.channels,
        [key]: checked,
      },
    }));
  };

  const handleToggleEventChannel = (
    eventType: NotificationEventType,
    channel: NotificationChannel,
    checked: boolean
  ) => {
    const key = channelToConfigKey(channel);
    setDraft((prev) => ({
      ...prev,
      events: {
        ...prev.events,
        [eventType]: {
          ...prev.events[eventType],
          [key]: checked,
        },
      },
    }));
  };

  const handleEnablePush = async () => {
    setEnablingPush(true);
    try {
      const outcome = await enableBrowserPush();
      if (outcome.subscribed) {
        setDraft((prev) => ({
          ...prev,
          browserPushSubscribed: true,
          channels: { ...prev.channels, push: true },
        }));
        pushToast({
          tone: 'success',
          title: 'اعلان Push مرورگر فعال شد',
        });
      } else if (outcome.permission === 'denied') {
        pushToast({
          tone: 'warning',
          title: 'دسترسی اعلان مرورگر مسدود است',
          description: 'از تنظیمات مرورگر مجوز Notifications را برای این سایت فعال کنید.',
        });
      } else if (outcome.permission === 'unsupported') {
        pushToast({
          tone: 'info',
          title: 'مرورگر از Web Push پشتیبانی نمی‌کند',
        });
      }
    } finally {
      setEnablingPush(false);
    }
  };

  const handleTestPush = async () => {
    const res = await showBrowserPushNotification({
      title: 'تست اعلان Push فروشگاه موبایل امیر',
      body: 'دریافت اعلان لحظه‌ای مرورگر با موفقیت تایید شد.',
      link: '/notifications',
      tag: 'test-push-notification',
    });
    if (res.delivered) {
      pushToast({ tone: 'success', title: 'اعلان آزمایشی Push نمایش داده شد' });
    } else {
      pushToast({
        tone: 'warning',
        title: 'نمایش اعلان Push امکان‌پذیر نشد',
        description: 'ابتدا مجوز Push مرورگر را فعال کنید.',
      });
    }
  };

  const handleResetDefaults = () => {
    const defaults = createDefaultNotificationPreferences();
    setDraft({
      ...defaults,
      browserPushSubscribed: draft.browserPushSubscribed,
    });
    pushToast({
      tone: 'info',
      title: 'تنظیمات پیش‌فرض بارگذاری شد (برای ثبت نهایی ذخیره کنید)',
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updatePreferences(draft);
      pushToast({
        tone: 'success',
        title: 'ترجیحات دریافت اعلان ذخیره شد',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'خطا در ذخیره ترجیحات اعلان',
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  const pushPermissionLabel =
    pushSupport.permission === 'granted'
      ? 'مجوز فعال'
      : pushSupport.permission === 'denied'
        ? 'مسدود در مرورگر'
        : pushSupport.permission === 'default'
          ? 'در انتظار تایید کاربر'
          : 'بدون پشتیبانی';

  const pushPermissionTone =
    pushSupport.permission === 'granted'
      ? 'success'
      : pushSupport.permission === 'denied'
        ? 'danger'
        : pushSupport.permission === 'default'
          ? 'warning'
          : 'neutral';

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card padding="lg" className="space-y-4">
          <div className="flex items-center gap-2">
            <BellRing className="h-4 w-4 text-[#52565e]" strokeWidth={1.5} aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#111315]">تنظیمات کلی کانال‌های دریافت اعلان</h2>
          </div>

          <SwitchToggle
            id="pref-master-enabled"
            checked={draft.enabled}
            onChange={(checked) => setDraft((prev) => ({ ...prev, enabled: checked }))}
            label="فعال بودن دریافت اعلان‌ها"
            description="در صورت غیرفعال شدن، ارسال خودکار اعلان‌ها متوقف می‌شود."
          />

          <div className="pt-2 border-t border-black/[0.06] space-y-2">
            {NOTIFICATION_CHANNELS.map((ch) => {
              const key = channelToConfigKey(ch);
              return (
                <SwitchToggle
                  key={ch}
                  id={`pref-ch-${ch}`}
                  checked={draft.channels[key]}
                  disabled={!draft.enabled}
                  onChange={(checked) => handleToggleMasterChannel(ch, checked)}
                  label={`کانال ${NOTIFICATION_CHANNEL_LABELS[ch]}`}
                />
              );
            })}
          </div>
        </Card>

        <div className="space-y-6">
          <Card padding="lg" className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Radio className="h-4 w-4 text-[#52565e]" strokeWidth={1.5} aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[#111315]">اعلان Push مرورگر (در صورت پشتیبانی)</h2>
              </div>
              <StatusTag tone={pushPermissionTone}>{pushPermissionLabel}</StatusTag>
            </div>

            <p className="text-xs leading-5 text-[#52565e]">
              {pushSupport.isSupported
                ? 'مرورگر شما از Web Notification پشتیبانی می‌کند و در صورت تایید مجوز، اعلان‌های فوری حتی بدون تمرکز روی تب مرورگر نمایش داده می‌شوند.'
                : pushSupport.unsupportedReason || 'مرورگر یا محیط فعلی از اعلان Push پشتیبانی نمی‌کند.'}
            </p>

            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#7c818c]">
              <span className="px-2 py-0.5 rounded bg-[#f6f6f7] border border-black/[0.06]">
                Notification API: {pushSupport.notificationApiSupported ? 'پشتیبانی‌شده' : 'ناموجود'}
              </span>
              <span className="px-2 py-0.5 rounded bg-[#f6f6f7] border border-black/[0.06]">
                Service Worker: {pushSupport.serviceWorkerSupported ? 'پشتیبانی‌شده' : 'ناموجود'}
              </span>
              <span className="px-2 py-0.5 rounded bg-[#f6f6f7] border border-black/[0.06]">
                PushManager: {pushSupport.pushManagerSupported ? 'پشتیبانی‌شده' : 'ناموجود'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {pushSupport.isSupported && pushSupport.permission !== 'granted' && (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  loading={enablingPush}
                  disabled={pushSupport.permission === 'denied'}
                  onClick={() => void handleEnablePush()}
                >
                  فعال‌سازی اعلان Push
                </Button>
              )}
              {pushSupport.permission === 'granted' && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleTestPush()}
                >
                  ارسال اعلان آزمایشی Push
                </Button>
              )}
            </div>
          </Card>

          <Card padding="lg" className="space-y-4">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#52565e]" strokeWidth={1.5} aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[#111315]">ساعات سکوت (عدم مزاحمت)</h2>
            </div>

            <SwitchToggle
              id="pref-quiet-enabled"
              checked={draft.quietHoursEnabled}
              onChange={(checked) =>
                setDraft((prev) => ({ ...prev, quietHoursEnabled: checked }))
              }
              label="فعال‌سازی ساعات سکوت شبانه"
              description="جلوگیری از ارسال پیامک و Push تبلیغاتی در بازه استراحت"
            />

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="quiet-start" className="block text-xs font-medium text-[#111315] mb-1">
                  شروع سکوت
                </label>
                <input
                  id="quiet-start"
                  type="time"
                  dir="ltr"
                  disabled={!draft.quietHoursEnabled}
                  value={draft.quietHoursStart}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, quietHoursStart: e.target.value }))
                  }
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] text-xs font-mono text-[#111315] disabled:opacity-50"
                />
              </div>
              <div>
                <label htmlFor="quiet-end" className="block text-xs font-medium text-[#111315] mb-1">
                  پایان سکوت
                </label>
                <input
                  id="quiet-end"
                  type="time"
                  dir="ltr"
                  disabled={!draft.quietHoursEnabled}
                  value={draft.quietHoursEnd}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, quietHoursEnd: e.target.value }))
                  }
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] text-xs font-mono text-[#111315] disabled:opacity-50"
                />
              </div>
            </div>
          </Card>
        </div>
      </div>

      <Card padding="none">
        <div className="px-5 py-4 border-b border-black/[0.08] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#111315]">
              ماتریس ترجیحات رویدادهای اعلان (۱۲ رویداد × ۴ کانال)
            </h2>
            <p className="mt-0.5 text-xs text-[#52565e]">
              برای هر رویداد مشخص کنید اعلان از چه کانال‌هایی دریافت شود.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleResetDefaults}
              icon={<RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
            >
              بازگردانی پیش‌فرض
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={saving}
              icon={<Save className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
            >
              ذخیره ترجیحات
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-black/[0.08] bg-[#f6f6f7] text-[11px] font-medium text-[#52565e]">
                <th className="py-3 px-4">نوع رویداد</th>
                {NOTIFICATION_CHANNELS.map((ch) => (
                  <th key={ch} className="py-3 px-4 text-center whitespace-nowrap">
                    {NOTIFICATION_CHANNEL_LABELS[ch]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.06] text-xs">
              {NOTIFICATION_EVENT_TYPES.map((eventType) => {
                const meta = NOTIFICATION_EVENT_META[eventType];
                const config = draft.events[eventType];
                return (
                  <tr key={eventType} className="hover:bg-[#f7f8fa]">
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#111315]">{meta.label}</p>
                      <p className="text-[11px] text-[#7c818c] mt-0.5">{meta.description}</p>
                    </td>
                    {NOTIFICATION_CHANNELS.map((ch) => {
                      const key = channelToConfigKey(ch);
                      const checked = Boolean(config?.[key]);
                      const disabled = !draft.enabled || !draft.channels[key];
                      return (
                        <td key={ch} className="py-3 px-4 text-center">
                          <input
                            type="checkbox"
                            aria-label={`${meta.label} - ${NOTIFICATION_CHANNEL_LABELS[ch]}`}
                            checked={checked}
                            disabled={disabled}
                            onChange={(e) =>
                              handleToggleEventChannel(eventType, ch, e.target.checked)
                            }
                            className="h-4 w-4 rounded border-black/[0.2] accent-[#0f49bd] cursor-pointer disabled:opacity-40"
                          />
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </form>
  );
}
