import { Mail, MessageSquare } from 'lucide-react';
import type {
  SmsProviderType,
  StoreNotificationsSettings,
  StoreProviderStatus,
} from '../../../types/admin';
import { Input } from '../../ui/Input';
import { Select } from '../../ui/Select';
import { Textarea } from '../../ui/Textarea';
import { SwitchToggle } from '../../ui/SwitchToggle';

interface NotificationsGatewayTabProps {
  notifications: StoreNotificationsSettings;
  providerStatus: StoreProviderStatus;
  storeName: string;
  errors: Record<string, string>;
  onChange: (next: StoreNotificationsSettings) => void;
}

const SMS_PROVIDER_LABELS: Record<string, string> = {
  kavenegar: 'کاوه‌نگار (Kavenegar)',
  smsir: 'اس‌ام‌اس آی‌آر (SMS.ir)',
  webhook: 'وب‌هوک اختصاصی (Webhook)',
  disabled: 'غیرفعال',
};

export function NotificationsGatewayTab({
  notifications,
  providerStatus,
  storeName,
  errors,
  onChange,
}: NotificationsGatewayTabProps) {
  const updateSms = <K extends keyof StoreNotificationsSettings['sms']>(
    key: K,
    value: StoreNotificationsSettings['sms'][K]
  ) => {
    onChange({
      ...notifications,
      sms: {
        ...notifications.sms,
        [key]: value,
      },
    });
  };

  const updateEmail = <K extends keyof StoreNotificationsSettings['email']>(
    key: K,
    value: StoreNotificationsSettings['email'][K]
  ) => {
    onChange({
      ...notifications,
      email: {
        ...notifications.email,
        [key]: value,
      },
    });
  };

  const previewOrderPlacedSms = notifications.sms.orderPlacedTemplate
    .replace(/\{orderCode\}/g, 'AMIR-1405')
    .replace(/\{storeName\}/g, storeName || 'فروشگاه موبایل امیر');

  const previewStatusChangedSms = notifications.sms.statusChangedTemplate
    .replace(/\{orderCode\}/g, 'AMIR-1405')
    .replace(/\{status\}/g, 'تحویل به پیک');

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h3 className="text-sm font-semibold text-[#111315]">تنظیمات درگاه پیامک و ایمیل فروشگاه</h3>
        <p className="text-xs text-[#52565e]">
          مدیریت رویدادها و قالب پیام‌های تراکنشی. کلیدهای محرمانه API تنها در سرور نگهداری می‌شوند و هرگز در پنل نمایش داده نمی‌شوند.
        </p>
      </div>

      {/* Read-only Provider Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl border border-black/[0.08] bg-[#f6f6f7] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-[#52565e]" strokeWidth={1.5} aria-hidden="true" />
              <h4 className="text-xs font-semibold text-[#111315]">وضعیت سرویس‌دهنده پیامک (فقط خواندنی)</h4>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#111315]">
              <span
                className={`h-2 w-2 rounded-full ${
                  providerStatus.sms.smsConfigured ? 'bg-[#166534]' : 'bg-[#7c818c]'
                }`}
                aria-hidden="true"
              />
              {providerStatus.sms.smsConfigured ? 'متصل و پیکربندی‌شده' : 'پیکربندی نشده در سرور'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="p-2.5 rounded-lg bg-white border border-black/[0.06]">
              <span className="block text-[11px] text-[#52565e]">سرویس‌دهنده فعال سرور</span>
              <span className="mt-0.5 block font-medium text-[#111315]">
                {SMS_PROVIDER_LABELS[providerStatus.sms.provider] || providerStatus.sms.provider}
              </span>
            </div>
            <div className="p-2.5 rounded-lg bg-white border border-black/[0.06]">
              <span className="block text-[11px] text-[#52565e]">شماره خط پیش‌فرض</span>
              <span className="mt-0.5 block font-mono font-medium text-[#111315] tabular-nums-fa" dir="ltr">
                {providerStatus.sms.sender || '—'}
              </span>
            </div>
          </div>
        </div>

        <div className="p-4 rounded-xl border border-black/[0.08] bg-[#f6f6f7] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-[#52565e]" strokeWidth={1.5} aria-hidden="true" />
              <h4 className="text-xs font-semibold text-[#111315]">وضعیت سرویس‌دهنده ایمیل (فقط خواندنی)</h4>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#111315]">
              <span
                className={`h-2 w-2 rounded-full ${
                  providerStatus.email.resendConfigured ? 'bg-[#166534]' : 'bg-[#7c818c]'
                }`}
                aria-hidden="true"
              />
              {providerStatus.email.resendConfigured ? 'Resend متصل است' : 'کلید Resend تنظیم نشده'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="p-2.5 rounded-lg bg-white border border-black/[0.06]">
              <span className="block text-[11px] text-[#52565e]">آدرس فرستنده سرور</span>
              <span className="mt-0.5 block font-mono text-[11px] font-medium text-[#111315] truncate" dir="ltr">
                {providerStatus.email.fromAddress || '—'}
              </span>
            </div>
            <div className="p-2.5 rounded-lg bg-white border border-black/[0.06]">
              <span className="block text-[11px] text-[#52565e]">وضعیت دامنه ارسال</span>
              <span className="mt-0.5 block font-medium text-[#111315]">
                {providerStatus.email.usingTestSender ? 'فرستنده آزمایشی (Sandbox)' : 'دامنه اختصاصی تاییدشده'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* SMS Settings */}
      <div className="pt-4 border-t border-black/[0.06] space-y-4">
        <div className="p-4 rounded-xl border border-black/[0.08] bg-[#f6f6f7] space-y-4">
          <SwitchToggle
            id="sms-enabled-toggle"
            checked={notifications.sms.enabled}
            onChange={(checked) => updateSms('enabled', checked)}
            label="فعال‌سازی ارسال پیامک‌های خودکار فروشگاه"
            description="ارسال پیامک اطلاع‌رسانی در رویدادهای ثبت سفارش، پرداخت، تغییر وضعیت و شارژ موجودی"
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Select
              label="سرویس‌دهنده پیامک"
              value={notifications.sms.provider}
              onChange={(e) => updateSms('provider', e.target.value as SmsProviderType)}
              options={[
                { value: 'kavenegar', label: 'کاوه‌نگار (Kavenegar)' },
                { value: 'smsir', label: 'اس‌ام‌اس آی‌آر (SMS.ir)' },
                { value: 'webhook', label: 'وب‌هوک اختصاصی (Webhook)' },
                { value: 'disabled', label: 'غیرفعال' },
              ]}
            />

            <Input
              label="شماره خط ارسال‌کننده"
              dir="ltr"
              value={notifications.sms.senderNumber}
              onChange={(e) => updateSms('senderNumber', e.target.value)}
              placeholder="10008663"
              className="font-mono tabular-nums-fa"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-black/[0.06]">
            <div className="p-3 rounded-lg bg-white border border-black/[0.06]">
              <SwitchToggle
                id="sms-order-placed"
                checked={notifications.sms.sendOnOrderPlaced}
                onChange={(checked) => updateSms('sendOnOrderPlaced', checked)}
                label="ارسال هنگام ثبت سفارش جدید"
              />
            </div>
            <div className="p-3 rounded-lg bg-white border border-black/[0.06]">
              <SwitchToggle
                id="sms-payment-result"
                checked={notifications.sms.sendOnPaymentResult}
                onChange={(checked) => updateSms('sendOnPaymentResult', checked)}
                label="ارسال پس از نتیجه پرداخت آنلاین"
              />
            </div>
            <div className="p-3 rounded-lg bg-white border border-black/[0.06]">
              <SwitchToggle
                id="sms-status-changed"
                checked={notifications.sms.sendOnStatusChanged}
                onChange={(checked) => updateSms('sendOnStatusChanged', checked)}
                label="ارسال هنگام تغییر وضعیت سفارش"
              />
            </div>
            <div className="p-3 rounded-lg bg-white border border-black/[0.06]">
              <SwitchToggle
                id="sms-back-in-stock"
                checked={notifications.sms.sendOnBackInStock}
                onChange={(checked) => updateSms('sendOnBackInStock', checked)}
                label="ارسال هنگام موجود شدن کالا (Back in Stock)"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Textarea
                label="قالب پیامک ثبت سفارش"
                rows={3}
                value={notifications.sms.orderPlacedTemplate}
                onChange={(e) => updateSms('orderPlacedTemplate', e.target.value)}
                hint="متغیرهای مجاز: {orderCode} و {storeName}"
              />
              <p className="text-[11px] text-[#52565e] p-2 rounded-md bg-white border border-black/[0.06]">
                پیش‌نمایش: {previewOrderPlacedSms}
              </p>
            </div>

            <div className="space-y-1.5">
              <Textarea
                label="قالب پیامک تغییر وضعیت سفارش"
                rows={3}
                value={notifications.sms.statusChangedTemplate}
                onChange={(e) => updateSms('statusChangedTemplate', e.target.value)}
                hint="متغیرهای مجاز: {orderCode} و {status}"
              />
              <p className="text-[11px] text-[#52565e] p-2 rounded-md bg-white border border-black/[0.06]">
                پیش‌نمایش: {previewStatusChangedSms}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Email Settings */}
      <div className="pt-4 border-t border-black/[0.06] space-y-4">
        <div className="p-4 rounded-xl border border-black/[0.08] bg-[#f6f6f7] space-y-4">
          <SwitchToggle
            id="email-enabled-toggle"
            checked={notifications.email.enabled}
            onChange={(checked) => updateEmail('enabled', checked)}
            label="فعال‌سازی ارسال ایمیل‌های تراکنشی"
            description="ارسال فاکتور و اعلان وضعیت سفارش به نشانی ایمیل مشتریان"
          />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Input
              label="نام نمایشی فرستنده"
              value={notifications.email.senderName}
              onChange={(e) => updateEmail('senderName', e.target.value)}
              placeholder="فروشگاه موبایل امیر"
            />

            <Input
              label="ایمیل فرستنده (From Email)"
              type="email"
              dir="ltr"
              value={notifications.email.fromEmail}
              onChange={(e) => updateEmail('fromEmail', e.target.value)}
              placeholder="noreply@codenameamir.ir"
              hint="نشانی دامنه تاییدشده در سرویس ایمیل برای ارسال به مشتریان"
              error={errors['notifications.email.fromEmail']}
              className="font-mono"
            />

            <Input
              label="ایمیل پاسخ (Reply-To)"
              type="email"
              dir="ltr"
              value={notifications.email.replyToEmail}
              onChange={(e) => updateEmail('replyToEmail', e.target.value)}
              placeholder="support@codenameamir.ir"
              error={errors['notifications.email.replyToEmail']}
              className="font-mono"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-black/[0.06]">
            <div className="p-3 rounded-lg bg-white border border-black/[0.06]">
              <SwitchToggle
                id="email-order-placed"
                checked={notifications.email.sendOnOrderPlaced}
                onChange={(checked) => updateEmail('sendOnOrderPlaced', checked)}
                label="ارسال ایمیل هنگام ثبت سفارش"
              />
            </div>
            <div className="p-3 rounded-lg bg-white border border-black/[0.06]">
              <SwitchToggle
                id="email-payment-result"
                checked={notifications.email.sendOnPaymentResult}
                onChange={(checked) => updateEmail('sendOnPaymentResult', checked)}
                label="ارسال ایمیل نتیجه پرداخت"
              />
            </div>
            <div className="p-3 rounded-lg bg-white border border-black/[0.06]">
              <SwitchToggle
                id="email-status-changed"
                checked={notifications.email.sendOnStatusChanged}
                onChange={(checked) => updateEmail('sendOnStatusChanged', checked)}
                label="ارسال ایمیل تغییر وضعیت سفارش"
              />
            </div>
            <div className="p-3 rounded-lg bg-white border border-black/[0.06]">
              <SwitchToggle
                id="email-welcome"
                checked={notifications.email.sendOnWelcome}
                onChange={(checked) => updateEmail('sendOnWelcome', checked)}
                label="ارسال ایمیل خوش‌آمدگویی هنگام ثبت‌نام"
              />
            </div>
            <div className="p-3 rounded-lg bg-white border border-black/[0.06]">
              <SwitchToggle
                id="email-ticket-created"
                checked={notifications.email.sendOnTicketCreated}
                onChange={(checked) => updateEmail('sendOnTicketCreated', checked)}
                label="ارسال ایمیل تایید هنگام ثبت تیکت پشتیبانی"
              />
            </div>
            <div className="p-3 rounded-lg bg-white border border-black/[0.06]">
              <SwitchToggle
                id="email-ticket-status-changed"
                checked={notifications.email.sendOnTicketStatusChanged}
                onChange={(checked) => updateEmail('sendOnTicketStatusChanged', checked)}
                label="ارسال ایمیل اطلاع‌رسانی تغییر وضعیت تیکت"
              />
            </div>
            <div className="p-3 rounded-lg bg-white border border-black/[0.06] md:col-span-2">
              <SwitchToggle
                id="email-ticket-reply"
                checked={notifications.email.sendOnTicketReply}
                onChange={(checked) => updateEmail('sendOnTicketReply', checked)}
                label="ارسال ایمیل هنگام ثبت پاسخ کارشناس روی تیکت"
              />
            </div>
          </div>

          <Textarea
            label="امضای انتهای ایمیل‌ها (Footer Signature)"
            rows={2}
            value={notifications.email.footerSignature}
            onChange={(e) => updateEmail('footerSignature', e.target.value)}
            placeholder="با احترام، تیم پشتیبانی فروشگاه موبایل امیر"
          />
        </div>
      </div>
    </div>
  );
}
