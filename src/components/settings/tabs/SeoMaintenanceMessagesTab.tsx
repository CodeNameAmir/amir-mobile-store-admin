import { AlertTriangle, Globe, Layers, Megaphone, Wrench } from 'lucide-react';
import { Link } from '../../../router';
import { useSeo } from '../../../context/SeoContext';
import type {
  StoreMaintenanceSettings,
  StoreMessagesSettings,
} from '../../../types/admin';
import { toPersianDigits } from '../../../utils/formatters';
import { Input } from '../../ui/Input';
import { Textarea } from '../../ui/Textarea';
import { SwitchToggle } from '../../ui/SwitchToggle';

interface SeoMaintenanceMessagesTabProps {
  maintenance: StoreMaintenanceSettings;
  messages: StoreMessagesSettings;
  heroAutoplaySeconds: number;
  errors: Record<string, string>;
  onMaintenanceChange: (next: StoreMaintenanceSettings) => void;
  onMessagesChange: (next: StoreMessagesSettings) => void;
}

export function SeoMaintenanceMessagesTab({
  maintenance,
  messages,
  heroAutoplaySeconds,
  errors,
  onMaintenanceChange,
  onMessagesChange,
}: SeoMaintenanceMessagesTabProps) {
  const { seoConfig, redirects } = useSeo();

  const updateMaintenance = <K extends keyof StoreMaintenanceSettings>(
    key: K,
    value: StoreMaintenanceSettings[K]
  ) => {
    onMaintenanceChange({ ...maintenance, [key]: value });
  };

  const updateMessages = <K extends keyof StoreMessagesSettings>(
    key: K,
    value: StoreMessagesSettings[K]
  ) => {
    onMessagesChange({ ...messages, [key]: value });
  };

  const activeRedirectsCount = redirects.filter((r) => r.isActive).length;

  return (
    <div className="space-y-6">
      {/* Quick-Jump Summary Cards for SEO & Hero Slider */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl border border-black/[0.08] bg-[#f6f6f7] flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-[#52565e]" strokeWidth={1.5} aria-hidden="true" />
              <h3 className="text-xs font-semibold text-[#111315]">
                خلاصه سئوی عمومی فروشگاه (seoSettings)
              </h3>
            </div>
            <div className="space-y-1 text-xs text-[#52565e]">
              <p className="truncate">
                عنوان پیش‌فرض:{' '}
                <span className="font-medium text-[#111315]">
                  {seoConfig.defaultTitle || '—'}
                </span>
              </p>
              <p className="truncate">
                دامنه Canonical:{' '}
                <span className="font-mono text-[#111315]" dir="ltr">
                  {seoConfig.canonicalBaseUrl || '—'}
                </span>
              </p>
              <p className="tabular-nums-fa">
                ریدایرکت‌های فعال:{' '}
                <span className="font-medium text-[#111315]">
                  {toPersianDigits(activeRedirectsCount)} قانون
                </span>
                {' · '}
                عدم ایندکس پنل ادمین:{' '}
                <span className="font-medium text-[#111315]">
                  {seoConfig.noindexAdminPanel ? 'فعال' : 'غیرفعال'}
                </span>
              </p>
            </div>
          </div>

          <div>
            <Link
              to="/seo"
              className="h-8 px-3 rounded-lg border border-black/[0.1] bg-white hover:bg-[#f1f2f4] text-xs font-medium text-[#0f49bd] inline-flex items-center gap-1.5 transition-colors duration-150"
            >
              <Globe className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              <span>مدیریت کامل سئو در مرکز سئو</span>
            </Link>
          </div>
        </div>

        <div className="p-4 rounded-xl border border-black/[0.08] bg-[#f6f6f7] flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-[#52565e]" strokeWidth={1.5} aria-hidden="true" />
              <h3 className="text-xs font-semibold text-[#111315]">
                اسلایدر هیرو صفحه اصلی (homeSlides)
              </h3>
            </div>
            <div className="space-y-1 text-xs text-[#52565e]">
              <p className="tabular-nums-fa">
                سرعت تعویض خودکار فعلی:{' '}
                <span className="font-medium text-[#111315]">
                  هر {toPersianDigits(heroAutoplaySeconds)} ثانیه
                </span>
              </p>
              <p>
                تصاویر، دکمه‌ها، لینک هدف و ترتیب اسلایدهای صفحه نخست از صفحه اختصاصی اسلایدر مدیریت می‌شوند.
              </p>
            </div>
          </div>

          <div>
            <Link
              to="/home-slides"
              className="h-8 px-3 rounded-lg border border-black/[0.1] bg-white hover:bg-[#f1f2f4] text-xs font-medium text-[#0f49bd] inline-flex items-center gap-1.5 transition-colors duration-150"
            >
              <Layers className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              <span>انتقال به مدیریت اسلایدر اصلی</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Maintenance Mode */}
      <div className="pt-4 border-t border-black/[0.06] space-y-4">
        <div className="flex items-center gap-2">
          <Wrench className="h-4 w-4 text-[#52565e]" strokeWidth={1.5} aria-hidden="true" />
          <div>
            <h3 className="text-sm font-semibold text-[#111315]">حالت تعمیر و نگهداری (Maintenance Mode)</h3>
            <p className="text-xs text-[#52565e]">
              با فعال‌سازی این گزینه، صفحه ویترین برای بازدیدکنندگان متوقف و پیام نگهداری نمایش داده می‌شود
            </p>
          </div>
        </div>

        {maintenance.enabled && (
          <div className="p-3.5 rounded-xl bg-[#fef3f2] border border-[#fecaca] flex items-start gap-2.5 text-xs text-[#b42318]">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={1.5} aria-hidden="true" />
            <div>
              <p className="font-semibold">حالت تعمیر و نگهداری هم‌اکنون فعال است</p>
              <p className="mt-0.5 leading-5">
                مشتریان هنگام ورود به فروشگاه فقط عنوان و پیام تعمیر و نگهداری زیر را مشاهده می‌کنند.
              </p>
            </div>
          </div>
        )}

        <div className="p-4 rounded-xl border border-black/[0.08] bg-[#f6f6f7] space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3 rounded-lg bg-white border border-black/[0.06]">
              <SwitchToggle
                id="maintenance-enabled"
                checked={maintenance.enabled}
                onChange={(checked) => updateMaintenance('enabled', checked)}
                label="فعال‌سازی حالت تعمیر و نگهداری"
              />
            </div>
            <div className="p-3 rounded-lg bg-white border border-black/[0.06]">
              <SwitchToggle
                id="maintenance-admin-bypass"
                checked={maintenance.allowAdminBypass}
                onChange={(checked) => updateMaintenance('allowAdminBypass', checked)}
                label="اجازه مشاهده ویترین برای مدیران واردشده"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="عنوان صفحه تعمیر و نگهداری"
              value={maintenance.title}
              onChange={(e) => updateMaintenance('title', e.target.value)}
              error={errors['maintenance.title']}
            />
            <Input
              label="برچسب زمان تقریبی بازگشت"
              value={maintenance.expectedReturnLabel}
              onChange={(e) => updateMaintenance('expectedReturnLabel', e.target.value)}
              placeholder="بازگشت تا ساعاتی دیگر"
            />
            <div className="md:col-span-2">
              <Textarea
                label="پیام توضیحی برای بازدیدکنندگان"
                rows={2}
                value={maintenance.message}
                onChange={(e) => updateMaintenance('message', e.target.value)}
                error={errors['maintenance.message']}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Storefront General Messages & Notices */}
      <div className="pt-4 border-t border-black/[0.06] space-y-4">
        <div className="flex items-center gap-2">
          <Megaphone className="h-4 w-4 text-[#52565e]" strokeWidth={1.5} aria-hidden="true" />
          <div>
            <h3 className="text-sm font-semibold text-[#111315]">پیام‌ها، اطلاعیه‌ها و متون عمومی فروشگاه</h3>
            <p className="text-xs text-[#52565e]">
              متن نوار اطلاعیه بالای سایت به‌صورت خودکار با کلید <span className="font-mono text-[#111315]">announcementText</span> همگام می‌شود
            </p>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[#f6f6f7] border border-black/[0.08]">
          <SwitchToggle
            id="messages-announcement-active"
            checked={messages.announcementActive}
            onChange={(checked) => updateMessages('announcementActive', checked)}
            label="نمایش نوار اطلاعیه سراسری در بالای سایت"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <Input
              label="متن نوار اطلاعیه بالای سایت (همگام با announcementText)"
              value={messages.announcementText}
              onChange={(e) => updateMessages('announcementText', e.target.value)}
            />
          </div>

          <Input
            label="لینک نوار اطلاعیه بالای سایت"
            dir="ltr"
            value={messages.announcementLink}
            onChange={(e) => updateMessages('announcementLink', e.target.value)}
            error={errors['messages.announcementLink']}
            className="font-mono"
          />

          <Input
            label="متن نشان اعتماد بالای هدر (Top Security Badge)"
            value={messages.topSecurityBadgeText}
            onChange={(e) => updateMessages('topSecurityBadgeText', e.target.value)}
          />

          <div className="md:col-span-2">
            <Textarea
              label="پیام بنر تعطیلات رسمی (Holiday Banner)"
              rows={2}
              value={messages.holidayBannerMessage}
              onChange={(e) => updateMessages('holidayBannerMessage', e.target.value)}
            />
          </div>

          <Textarea
            label="تذکر داخل صفحه سبد خرید (Cart Notice)"
            rows={2}
            value={messages.cartNotice}
            onChange={(e) => updateMessages('cartNotice', e.target.value)}
          />

          <Textarea
            label="تذکر صفحه تسویه حساب (Checkout Notice)"
            rows={2}
            value={messages.checkoutNotice}
            onChange={(e) => updateMessages('checkoutNotice', e.target.value)}
          />

          <Textarea
            label="پیام سبد خرید خالی"
            rows={2}
            value={messages.emptyCartMessage}
            onChange={(e) => updateMessages('emptyCartMessage', e.target.value)}
          />

          <Textarea
            label="پیام ثبت موفق سفارش"
            rows={2}
            value={messages.orderSuccessMessage}
            onChange={(e) => updateMessages('orderSuccessMessage', e.target.value)}
          />

          <div className="md:col-span-2">
            <Textarea
              label="پیام محصول ناموجود (Out of Stock)"
              rows={2}
              value={messages.outOfStockMessage}
              onChange={(e) => updateMessages('outOfStockMessage', e.target.value)}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
