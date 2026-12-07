import { CreditCard, Truck } from 'lucide-react';
import { Link } from '../../../router';
import type {
  StoreCheckoutSettings,
  StorePaymentMethodConfig,
  StoreShippingMethodConfig,
} from '../../../types/admin';
import { toPersianDigits } from '../../../utils/formatters';
import { Input } from '../../ui/Input';
import { Select } from '../../ui/Select';
import { PriceInput } from '../../ui/PriceInput';
import { SwitchToggle } from '../../ui/SwitchToggle';

interface CheckoutShippingTabProps {
  checkout: StoreCheckoutSettings;
  errors: Record<string, string>;
  onChange: (next: StoreCheckoutSettings) => void;
}

export function CheckoutShippingTab({
  checkout,
  errors,
  onChange,
}: CheckoutShippingTabProps) {
  const updateField = <K extends keyof StoreCheckoutSettings>(
    key: K,
    value: StoreCheckoutSettings[K]
  ) => {
    onChange({ ...checkout, [key]: value });
  };

  const updatePaymentMethod = (
    index: number,
    patch: Partial<StorePaymentMethodConfig>
  ) => {
    updateField(
      'paymentMethods',
      checkout.paymentMethods.map((pm, idx) =>
        idx === index ? { ...pm, ...patch } : pm
      )
    );
  };

  const updateShippingMethod = (
    index: number,
    patch: Partial<StoreShippingMethodConfig>
  ) => {
    updateField(
      'shippingMethods',
      checkout.shippingMethods.map((sm, idx) =>
        idx === index ? { ...sm, ...patch } : sm
      )
    );
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h3 className="text-sm font-semibold text-[#111315]">قوانین سفارش، درگاه‌های پرداخت و روش‌های ارسال</h3>
        <p className="text-xs text-[#52565e]">
          تنظیم حداقل مبلغ سبد، آستانه ارسال رایگان، خرید مهمان و پیکربندی کارت‌های پرداخت و ارسال
        </p>
      </div>

      {/* Order Rules */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label
            htmlFor="checkout-min-order"
            className="block text-xs font-medium text-[#111315] mb-1.5"
          >
            حداقل مبلغ سفارش (تومان)
          </label>
          <PriceInput
            id="checkout-min-order"
            value={checkout.minOrderAmount}
            onChange={(val) => updateField('minOrderAmount', val ?? 0)}
            hint={
              checkout.minOrderAmount === 0
                ? '۰ = بدون محدودیت حداقل مبلغ سفارش'
                : undefined
            }
          />
          {errors['checkout.minOrderAmount'] && (
            <p className="mt-1 text-xs text-[#b42318]">{errors['checkout.minOrderAmount']}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="checkout-free-shipping"
            className="block text-xs font-medium text-[#111315] mb-1.5"
          >
            آستانه ارسال رایگان (تومان — همگام با freeShippingThreshold)
          </label>
          <PriceInput
            id="checkout-free-shipping"
            value={checkout.freeShippingThreshold}
            onChange={(val) => updateField('freeShippingThreshold', val ?? 0)}
            hint={
              checkout.freeShippingThreshold === 0
                ? 'ارسال رایگان برای همه سفارش‌ها فعال است'
                : undefined
            }
          />
          {errors['checkout.freeShippingThreshold'] && (
            <p className="mt-1 text-xs text-[#b42318]">
              {errors['checkout.freeShippingThreshold']}
            </p>
          )}
        </div>

        <div className="md:col-span-2 p-3.5 rounded-xl bg-[#f6f6f7] border border-black/[0.08]">
          <SwitchToggle
            id="allow-guest-checkout"
            checked={checkout.allowGuestCheckout}
            onChange={(checked) => updateField('allowGuestCheckout', checked)}
            label="امکان خرید مهمان (بدون الزام به ثبت‌نام یا ورود قبلی)"
            description="در صورت غیرفعال بودن، مشتریان پیش از ثبت سفارش به صفحه ورود یا ثبت‌نام هدایت می‌شوند."
          />
        </div>
      </div>

      {/* Payment Methods */}
      <div className="pt-4 border-t border-black/[0.06] space-y-3">
        <div className="flex items-center gap-2">
          <CreditCard className="h-4 w-4 text-[#52565e]" strokeWidth={1.5} aria-hidden="true" />
          <h4 className="text-xs font-semibold text-[#111315]">
            روش‌های پرداخت فروشگاه ({toPersianDigits(checkout.paymentMethods.length)})
          </h4>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {checkout.paymentMethods.map((pm, idx) => (
            <div
              key={pm.id}
              className="p-4 rounded-xl border border-black/[0.08] bg-[#f6f6f7] space-y-3"
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-black/[0.06]">
                <span className="text-[11px] font-mono text-[#52565e]" dir="ltr">
                  {pm.id}
                </span>
                <SwitchToggle
                  id={`pm-active-${pm.id}`}
                  checked={pm.isActive}
                  onChange={(checked) => updatePaymentMethod(idx, { isActive: checked })}
                  label={pm.isActive ? 'فعال' : 'غیرفعال'}
                />
              </div>

              <Input
                label="عنوان نمایشی"
                value={pm.label}
                onChange={(e) => updatePaymentMethod(idx, { label: e.target.value })}
                error={errors[`checkout.paymentMethods.${idx}.label`]}
              />

              <Input
                label="برچسب کوتاه (Badge)"
                value={pm.badgeText}
                onChange={(e) => updatePaymentMethod(idx, { badgeText: e.target.value })}
                placeholder="مثال: پیشنهادی"
              />

              <Input
                label="توضیحات کوتاه"
                value={pm.description}
                onChange={(e) => updatePaymentMethod(idx, { description: e.target.value })}
              />

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-[#111315] mb-1">
                    حداقل مبلغ (اختیاری)
                  </label>
                  <PriceInput
                    size="sm"
                    nullable
                    showWords={false}
                    value={pm.minAmount}
                    onChange={(val) => updatePaymentMethod(idx, { minAmount: val })}
                    placeholder="بدون حد"
                  />
                  {errors[`checkout.paymentMethods.${idx}.minAmount`] && (
                    <p className="mt-1 text-[11px] text-[#b42318]">
                      {errors[`checkout.paymentMethods.${idx}.minAmount`]}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#111315] mb-1">
                    حداکثر مبلغ (اختیاری)
                  </label>
                  <PriceInput
                    size="sm"
                    nullable
                    showWords={false}
                    value={pm.maxAmount}
                    onChange={(val) => updatePaymentMethod(idx, { maxAmount: val })}
                    placeholder="نامحدود"
                  />
                  {errors[`checkout.paymentMethods.${idx}.maxAmount`] && (
                    <p className="mt-1 text-[11px] text-[#b42318]">
                      {errors[`checkout.paymentMethods.${idx}.maxAmount`]}
                    </p>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Shipping Methods */}
      <div className="pt-4 border-t border-black/[0.06] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Truck className="h-4 w-4 text-[#52565e]" strokeWidth={1.5} aria-hidden="true" />
            <h4 className="text-xs font-semibold text-[#111315]">
              روش‌های ارسال ({toPersianDigits(checkout.shippingMethods.length)})
            </h4>
          </div>
          <Link
            to="/settings?tab=shipping"
            className="text-xs font-medium text-[#0f49bd] hover:underline"
          >
            مدیریت جزئیات و شهرهای تحت پوشش در تب روش‌های ارسال
          </Link>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {checkout.shippingMethods.map((sm, idx) => (
            <div
              key={sm.id}
              className="p-4 rounded-xl border border-black/[0.08] bg-[#f6f6f7] space-y-3"
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-black/[0.06]">
                <span className="text-[11px] font-mono text-[#52565e]" dir="ltr">
                  {sm.code}
                </span>
                <SwitchToggle
                  id={`sm-active-${sm.id}`}
                  checked={sm.isActive}
                  onChange={(checked) => updateShippingMethod(idx, { isActive: checked })}
                  label={sm.isActive ? 'فعال' : 'غیرفعال'}
                />
              </div>

              <Input
                label="عنوان روش ارسال"
                value={sm.label}
                onChange={(e) => updateShippingMethod(idx, { label: e.target.value })}
                error={errors[`checkout.shippingMethods.${idx}.label`]}
              />

              <Input
                label="توضیحات"
                value={sm.description}
                onChange={(e) => updateShippingMethod(idx, { description: e.target.value })}
              />

              <div className="grid grid-cols-2 gap-2.5">
                <Select
                  label="بازه ارسال"
                  value={sm.deliverySlot}
                  onChange={(e) =>
                    updateShippingMethod(idx, {
                      deliverySlot: e.target.value === 'express' ? 'express' : 'standard',
                    })
                  }
                  options={[
                    { value: 'express', label: 'اکسپرس (فوری)' },
                    { value: 'standard', label: 'عادی (استاندارد)' },
                  ]}
                />

                <Input
                  label="ترتیب نمایش"
                  type="number"
                  min={0}
                  dir="ltr"
                  value={sm.sortOrder}
                  onChange={(e) =>
                    updateShippingMethod(idx, {
                      sortOrder: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                    })
                  }
                  className="font-mono tabular-nums-fa"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-[#111315] mb-1">
                    هزینه پایه (تومان)
                  </label>
                  <PriceInput
                    size="sm"
                    showWords={false}
                    value={sm.baseCostToman}
                    onChange={(val) =>
                      updateShippingMethod(idx, { baseCostToman: val ?? 0 })
                    }
                  />
                  {errors[`checkout.shippingMethods.${idx}.baseCostToman`] && (
                    <p className="mt-1 text-[11px] text-[#b42318]">
                      {errors[`checkout.shippingMethods.${idx}.baseCostToman`]}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#111315] mb-1">
                    ارسال رایگان بالای
                  </label>
                  <PriceInput
                    size="sm"
                    nullable
                    showWords={false}
                    value={sm.freeAboveToman}
                    onChange={(val) =>
                      updateShippingMethod(idx, { freeAboveToman: val })
                    }
                    placeholder="سراسری"
                  />
                  {errors[`checkout.shippingMethods.${idx}.freeAboveToman`] && (
                    <p className="mt-1 text-[11px] text-[#b42318]">
                      {errors[`checkout.shippingMethods.${idx}.freeAboveToman`]}
                    </p>
                  )}
                </div>
              </div>

              <Input
                label="زمان تخمینی تحویل"
                value={sm.estimatedDays}
                onChange={(e) => updateShippingMethod(idx, { estimatedDays: e.target.value })}
                placeholder="۱ تا ۲ روز کاری"
              />

              <SwitchToggle
                id={`sm-tehran-${sm.id}`}
                checked={sm.tehranOnly}
                onChange={(checked) => updateShippingMethod(idx, { tehranOnly: checked })}
                label="فقط ویژه شهر تهران"
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
