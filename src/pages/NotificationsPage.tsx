import { useEffect, useState } from 'react';
import { Bell, Mail, Radio, Send, Sliders, Users } from 'lucide-react';
import { useNotifications } from '../context/NotificationContext';
import { useRouter } from '../router';
import { toPersianDigits } from '../utils/formatters';
import { Card } from '../components/ui/Card';
import { NotificationCenterTab } from '../components/notifications/NotificationCenterTab';
import { SingleDispatchTab } from '../components/notifications/SingleDispatchTab';
import { BulkBroadcastTab } from '../components/notifications/BulkBroadcastTab';
import { NotificationPreferencesTab } from '../components/notifications/NotificationPreferencesTab';

type NotificationHubTab = 'center' | 'send' | 'broadcast' | 'preferences';

function resolveTab(raw: string | null): NotificationHubTab {
  if (raw === 'send' || raw === 'broadcast' || raw === 'preferences') return raw;
  return 'center';
}

export function NotificationsPage() {
  const { searchParams, navigate } = useRouter();
  const { notifications, unreadCount, dispatchLogs, pushSupport } = useNotifications();
  const [activeTab, setActiveTab] = useState<NotificationHubTab>(() =>
    resolveTab(searchParams.get('tab'))
  );

  useEffect(() => {
    setActiveTab(resolveTab(searchParams.get('tab')));
  }, [searchParams]);

  const setTab = (tab: NotificationHubTab) => {
    setActiveTab(tab);
    navigate(tab === 'center' ? '/notifications' : `/notifications?tab=${tab}`, {
      replace: true,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#111315]">مرکز اعلان‌ها و پیام‌رسانی</h1>
          <p className="mt-1 text-xs text-[#52565e]">
            مدیریت اعلان‌های درون‌سایتی، ارسال پیامک و ایمیل رویداد محور، اعلان Push مرورگر، پیام گروهی و ترجیحات کاربر
          </p>
        </div>

        <div
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#f1f2f4] border border-black/[0.06]"
          role="tablist"
          aria-label="بخش‌های مرکز اعلان‌ها"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'center'}
            onClick={() => setTab('center')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 ${
              activeTab === 'center'
                ? 'bg-white text-[#111315] shadow-[0_1px_2px_rgba(17,19,21,0.06)] font-semibold'
                : 'text-[#52565e] hover:text-[#111315]'
            }`}
          >
            <Bell className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            <span>صندوق اعلان‌ها ({toPersianDigits(unreadCount)})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'send'}
            onClick={() => setTab('send')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 ${
              activeTab === 'send'
                ? 'bg-white text-[#111315] shadow-[0_1px_2px_rgba(17,19,21,0.06)] font-semibold'
                : 'text-[#52565e] hover:text-[#111315]'
            }`}
          >
            <Send className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            <span>ارسال اعلان رویداد</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'broadcast'}
            onClick={() => setTab('broadcast')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 ${
              activeTab === 'broadcast'
                ? 'bg-white text-[#111315] shadow-[0_1px_2px_rgba(17,19,21,0.06)] font-semibold'
                : 'text-[#52565e] hover:text-[#111315]'
            }`}
          >
            <Users className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            <span>ارسال پیام گروهی</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'preferences'}
            onClick={() => setTab('preferences')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 ${
              activeTab === 'preferences'
                ? 'bg-white text-[#111315] shadow-[0_1px_2px_rgba(17,19,21,0.06)] font-semibold'
                : 'text-[#52565e] hover:text-[#111315]'
            }`}
          >
            <Sliders className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            <span>تنظیم ترجیحات</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card padding="md">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-[#52565e]">کل اعلان‌های ثبت‌شده</span>
            <Bell className="h-4 w-4 text-[#7c818c]" strokeWidth={1.5} aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-[#111315] tabular-nums-fa">
            {toPersianDigits(notifications.length)}
          </p>
        </Card>

        <Card padding="md">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-[#52565e]">اعلان‌های خوانده‌نشده</span>
            <Mail className="h-4 w-4 text-[#0f49bd]" strokeWidth={1.5} aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-[#0f49bd] tabular-nums-fa">
            {toPersianDigits(unreadCount)}
          </p>
        </Card>

        <Card padding="md">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-[#52565e]">گزارش‌های ارسال ثبت‌شده</span>
            <Send className="h-4 w-4 text-[#7c818c]" strokeWidth={1.5} aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-[#111315] tabular-nums-fa">
            {toPersianDigits(dispatchLogs.length)}
          </p>
        </Card>

        <Card padding="md">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-[#52565e]">وضعیت اعلان Push</span>
            <Radio className="h-4 w-4 text-[#7c818c]" strokeWidth={1.5} aria-hidden="true" />
          </div>
          <p className="mt-2 text-sm font-semibold text-[#111315]">
            {pushSupport.permission === 'granted'
              ? 'فعال در مرورگر'
              : pushSupport.isSupported
                ? 'آماده فعال‌سازی'
                : 'پشتیبانی نمی‌شود'}
          </p>
        </Card>
      </div>

      {activeTab === 'center' && <NotificationCenterTab />}
      {activeTab === 'send' && <SingleDispatchTab />}
      {activeTab === 'broadcast' && <BulkBroadcastTab />}
      {activeTab === 'preferences' && <NotificationPreferencesTab />}
    </div>
  );
}
