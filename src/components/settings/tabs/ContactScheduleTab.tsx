import { CalendarOff, Plus, Trash2 } from 'lucide-react';
import type {
  StoreContactSettings,
  StoreHolidayItem,
  StoreScheduleSettings,
} from '../../../types/admin';
import { SOCIAL_LINK_LABELS } from '../../../utils/storeSettings';
import { toEnglishDigits, toPersianDigits } from '../../../utils/formatters';
import { Input } from '../../ui/Input';
import { Textarea } from '../../ui/Textarea';
import { Button } from '../../ui/Button';
import { SwitchToggle } from '../../ui/SwitchToggle';

interface ContactScheduleTabProps {
  contact: StoreContactSettings;
  schedule: StoreScheduleSettings;
  errors: Record<string, string>;
  onContactChange: (next: StoreContactSettings) => void;
  onScheduleChange: (next: StoreScheduleSettings) => void;
}

export function ContactScheduleTab({
  contact,
  schedule,
  errors,
  onContactChange,
  onScheduleChange,
}: ContactScheduleTabProps) {
  const updateContact = <K extends keyof StoreContactSettings>(
    key: K,
    value: StoreContactSettings[K]
  ) => {
    onContactChange({ ...contact, [key]: value });
  };

  const updateSocial = (
    key: keyof StoreContactSettings['socialLinks'],
    value: string
  ) => {
    onContactChange({
      ...contact,
      socialLinks: {
        ...contact.socialLinks,
        [key]: value,
      },
    });
  };

  const updateSchedule = <K extends keyof StoreScheduleSettings>(
    key: K,
    value: StoreScheduleSettings[K]
  ) => {
    onScheduleChange({ ...schedule, [key]: value });
  };

  const addHoliday = () => {
    const nextItem: StoreHolidayItem = {
      id: `hol-${Date.now().toString(36)}`,
      dateJalali: '1405/01/01',
      title: '',
      isActive: true,
    };
    updateSchedule('holidays', [...schedule.holidays, nextItem]);
  };

  const updateHoliday = (index: number, patch: Partial<StoreHolidayItem>) => {
    updateSchedule(
      'holidays',
      schedule.holidays.map((item, idx) =>
        idx === index ? { ...item, ...patch } : item
      )
    );
  };

  const removeHoliday = (index: number) => {
    updateSchedule(
      'holidays',
      schedule.holidays.filter((_, idx) => idx !== index)
    );
  };

  return (
    <div className="space-y-6">
      {/* Contact Information */}
      <div className="space-y-4">
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-[#111315]">اطلاعات تماس و نشانی فروشگاه</h3>
          <p className="text-xs text-[#52565e]">
            شماره تماس اصلی به‌صورت خودکار با کلید پشتیبانی سایت همگام نگه داشته می‌شود
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input
            label="شماره تماس اصلی (همگام با supportPhone)"
            dir="ltr"
            value={contact.phone}
            onChange={(e) => updateContact('phone', toEnglishDigits(e.target.value))}
            placeholder="021-88990011"
            className="font-mono tabular-nums-fa"
          />

          <Input
            label="شماره تماس دوم / موبایل پشتیبانی"
            dir="ltr"
            value={contact.secondaryPhone}
            onChange={(e) => updateContact('secondaryPhone', toEnglishDigits(e.target.value))}
            placeholder="0912-8899011"
            className="font-mono tabular-nums-fa"
          />

          <Input
            label="ایمیل اصلی فروشگاه"
            type="email"
            dir="ltr"
            value={contact.email}
            onChange={(e) => updateContact('email', e.target.value)}
            placeholder="info@codenameamir.ir"
            error={errors['contact.email']}
            className="font-mono"
          />

          <Input
            label="ایمیل پشتیبانی مشتریان"
            type="email"
            dir="ltr"
            value={contact.supportEmail}
            onChange={(e) => updateContact('supportEmail', e.target.value)}
            placeholder="support@codenameamir.ir"
            error={errors['contact.supportEmail']}
            className="font-mono"
          />

          <Input
            label="کد پستی"
            dir="ltr"
            value={contact.postalCode}
            onChange={(e) => updateContact('postalCode', toEnglishDigits(e.target.value))}
            placeholder="1134813511"
            className="font-mono tabular-nums-fa"
          />

          <Input
            label="لینک نقشه فروشگاه (Google Maps / نشان / بلد)"
            dir="ltr"
            value={contact.mapUrl}
            onChange={(e) => updateContact('mapUrl', e.target.value)}
            placeholder="https://maps.google.com/?q=35.6976,51.4092"
            error={errors['contact.mapUrl']}
            className="font-mono"
          />

          <div className="md:col-span-2">
            <Textarea
              label="آدرس پستی کامل فروشگاه"
              rows={2}
              value={contact.addressFa}
              onChange={(e) => updateContact('addressFa', e.target.value)}
              placeholder="تهران، خیابان جمهوری..."
            />
          </div>
        </div>
      </div>

      {/* Social Links */}
      <div className="pt-4 border-t border-black/[0.06] space-y-4">
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-[#111315]">شبکه‌های اجتماعی</h3>
          <p className="text-xs text-[#52565e]">
            نشانی صفحات رسمی فروشگاه در ۸ شبکه اجتماعی و وب‌سایت
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {SOCIAL_LINK_LABELS.map((item) => (
            <Input
              key={item.key}
              label={item.label}
              dir="ltr"
              value={contact.socialLinks[item.key]}
              onChange={(e) => updateSocial(item.key, e.target.value)}
              placeholder={item.placeholder}
              error={errors[`contact.socialLinks.${item.key}`]}
              className="font-mono"
            />
          ))}
        </div>
      </div>

      {/* Working Hours & Holidays */}
      <div className="pt-4 border-t border-black/[0.06] space-y-4">
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-[#111315]">ساعات کاری و تقویم تعطیلات</h3>
          <p className="text-xs text-[#52565e]">
            برنامه فعالیت فروشگاه و روزهای تعطیل رسمی یا اختصاصی جهت نمایش اطلاعیه به خریداران
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input
            label="روزهای کاری"
            value={schedule.workingDaysFa}
            onChange={(e) => updateSchedule('workingDaysFa', e.target.value)}
            placeholder="شنبه تا پنجشنبه"
          />

          <Input
            label="ساعات کاری فروشگاه"
            value={schedule.workingHoursFa}
            onChange={(e) => updateSchedule('workingHoursFa', e.target.value)}
            placeholder="۱۰:۰۰ تا ۲۱:۰۰"
            className="tabular-nums-fa"
          />

          <div className="md:col-span-2">
            <Input
              label="ساعات پاسخگویی پشتیبانی تلفنی و تیکت"
              value={schedule.supportHoursFa}
              onChange={(e) => updateSchedule('supportHoursFa', e.target.value)}
              placeholder="شنبه تا پنجشنبه ۹:۳۰ تا ۲۰:۰۰"
              className="tabular-nums-fa"
            />
          </div>

          <div className="md:col-span-2">
            <Textarea
              label="متن یادداشت روزهای تعطیل"
              rows={2}
              value={schedule.holidayNotice}
              onChange={(e) => updateSchedule('holidayNotice', e.target.value)}
              placeholder="در روزهای تعطیل رسمی ارسال مرسولات در اولین روز کاری بعد انجام می‌شود."
            />
          </div>
        </div>

        {/* Holidays CRUD */}
        <div className="p-4 rounded-xl bg-[#f6f6f7] border border-black/[0.08] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarOff className="h-4 w-4 text-[#52565e]" strokeWidth={1.5} aria-hidden="true" />
              <span className="text-xs font-semibold text-[#111315]">
                فهرست روزهای تعطیل ({toPersianDigits(schedule.holidays.length)})
              </span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addHoliday}
              icon={<Plus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
            >
              افزودن روز تعطیل
            </Button>
          </div>

          {schedule.holidays.length === 0 ? (
            <p className="text-xs text-[#52565e] py-2">
              هیچ روز تعطیلی ثبت نشده است. برای افزودن تعطیلات تقویمی یا انبارگردانی دکمه بالا را بزنید.
            </p>
          ) : (
            <div className="space-y-2.5">
              {schedule.holidays.map((holiday, idx) => (
                <div
                  key={holiday.id}
                  className="grid grid-cols-1 md:grid-cols-12 items-start gap-3 p-3 rounded-lg bg-white border border-black/[0.08]"
                >
                  <div className="md:col-span-3">
                    <Input
                      label="تاریخ شمسی"
                      dir="ltr"
                      value={holiday.dateJalali}
                      onChange={(e) =>
                        updateHoliday(idx, { dateJalali: toEnglishDigits(e.target.value) })
                      }
                      placeholder="1405/01/01"
                      error={errors[`schedule.holidays.${idx}.dateJalali`]}
                      className="font-mono tabular-nums-fa"
                    />
                  </div>
                  <div className="md:col-span-6">
                    <Input
                      label="عنوان مناسبت یا توضیح تعطیلی"
                      value={holiday.title}
                      onChange={(e) => updateHoliday(idx, { title: e.target.value })}
                      placeholder="تعطیلات عید نوروز"
                      error={errors[`schedule.holidays.${idx}.title`]}
                    />
                  </div>
                  <div className="md:col-span-3 flex items-center justify-between gap-2 md:pt-6">
                    <SwitchToggle
                      id={`holiday-active-${holiday.id}`}
                      checked={holiday.isActive}
                      onChange={(checked) => updateHoliday(idx, { isActive: checked })}
                      label="فعال"
                    />
                    <button
                      type="button"
                      onClick={() => removeHoliday(idx)}
                      aria-label="حذف روز تعطیل"
                      className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-[#b42318] hover:bg-[#fef3f2] transition-colors duration-150 shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
