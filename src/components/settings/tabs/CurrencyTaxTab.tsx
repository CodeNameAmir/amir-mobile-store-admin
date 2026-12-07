import type {
  CurrencyCode,
  NumeralMode,
  PriceDisplayUnit,
  StoreCurrencyAndTaxSettings,
} from '../../../types/admin';
import { formatStorePricePreview } from '../../../utils/storeSettings';
import { toPersianDigits } from '../../../utils/formatters';
import { Input } from '../../ui/Input';
import { Select } from '../../ui/Select';
import { SwitchToggle } from '../../ui/SwitchToggle';

interface CurrencyTaxTabProps {
  currencyAndTax: StoreCurrencyAndTaxSettings;
  errors: Record<string, string>;
  onChange: (next: StoreCurrencyAndTaxSettings) => void;
}

const DEFAULT_SUFFIX_FOR_UNIT: Record<PriceDisplayUnit, string> = {
  toman: 'تومان',
  thousand_toman: 'هزار تومان',
  million_toman: 'میلیون تومان',
  rial: 'ریال',
};

export function CurrencyTaxTab({
  currencyAndTax,
  errors,
  onChange,
}: CurrencyTaxTabProps) {
  const updateField = <K extends keyof StoreCurrencyAndTaxSettings>(
    key: K,
    value: StoreCurrencyAndTaxSettings[K]
  ) => {
    onChange({ ...currencyAndTax, [key]: value });
  };

  const handleUnitChange = (nextUnit: PriceDisplayUnit) => {
    const prevDefaultSuffix = DEFAULT_SUFFIX_FOR_UNIT[currencyAndTax.priceDisplayUnit];
    const shouldSyncSuffix =
      !currencyAndTax.priceDisplaySuffix.trim() ||
      currencyAndTax.priceDisplaySuffix === prevDefaultSuffix;

    onChange({
      ...currencyAndTax,
      priceDisplayUnit: nextUnit,
      ...(nextUnit === 'rial' ? { currencyCode: 'IRR', currencyLabel: 'ریال' } : {}),
      ...(nextUnit !== 'rial' && currencyAndTax.currencyCode === 'IRR'
        ? { currencyCode: 'IRT', currencyLabel: 'تومان' }
        : {}),
      ...(shouldSyncSuffix ? { priceDisplaySuffix: DEFAULT_SUFFIX_FOR_UNIT[nextUnit] } : {}),
    });
  };

  const updateTax = <K extends keyof StoreCurrencyAndTaxSettings['tax']>(
    key: K,
    value: StoreCurrencyAndTaxSettings['tax'][K]
  ) => {
    onChange({
      ...currencyAndTax,
      tax: {
        ...currencyAndTax.tax,
        [key]: value,
      },
    });
  };

  const sampleBaseToman = 32_500_000;
  const samplePreview = formatStorePricePreview(sampleBaseToman, currencyAndTax);
  const sampleTaxAmountToman =
    currencyAndTax.tax.enabled && !currencyAndTax.tax.includedInPrices
      ? Math.round((sampleBaseToman * currencyAndTax.tax.ratePercent) / 100)
      : 0;
  const sampleFinalWithTax = formatStorePricePreview(
    sampleBaseToman + sampleTaxAmountToman,
    currencyAndTax
  );

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h3 className="text-sm font-semibold text-[#111315]">واحد پول، قالب نمایش قیمت و مالیات</h3>
        <p className="text-xs text-[#52565e]">
          تنظیم واحد پولی، نحوه نمایش ارقام و قوانین محاسبه مالیات بر ارزش افزوده در سبد خرید
        </p>
      </div>

      {/* Live Preview Box */}
      <div className="p-4 rounded-xl bg-[#f6f6f7] border border-black/[0.08] flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#111315]">پیش‌نمایش زنده نمایش قیمت در ویترین</p>
          <p className="mt-0.5 text-[11px] text-[#52565e]">
            مبلغ پایه نمونه: ۳۲٬۵۰۰٬۰۰۰ تومان · با تغییر واحد، پسوند یا نوع ارقام به‌صورت لحظه‌ای به‌روز می‌شود
          </p>
        </div>
        <div className="text-left space-y-1">
          <div className="text-base font-semibold text-[#0f49bd] tabular-nums-fa">
            {samplePreview}
          </div>
          {currencyAndTax.tax.enabled && (
            <div className="text-[11px] text-[#52565e] tabular-nums-fa">
              {currencyAndTax.tax.includedInPrices
                ? `شامل ${toPersianDigits(currencyAndTax.tax.ratePercent)}٪ ${currencyAndTax.tax.labelFa || 'مالیات'}`
                : `با احتساب ${toPersianDigits(currencyAndTax.tax.ratePercent)}٪ ${currencyAndTax.tax.labelFa || 'مالیات'}: ${sampleFinalWithTax}`}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <Select
          label="واحد پول پایه"
          value={currencyAndTax.currencyCode}
          onChange={(e) => {
            const code = e.target.value as CurrencyCode;
            onChange({
              ...currencyAndTax,
              currencyCode: code,
              currencyLabel: code === 'IRR' ? 'ریال' : 'تومان',
            });
          }}
          options={[
            { value: 'IRT', label: 'تومان ایران (IRT)' },
            { value: 'IRR', label: 'ریال ایران (IRR)' },
          ]}
        />

        <Input
          label="برچسب فارسی واحد پول"
          value={currencyAndTax.currencyLabel}
          onChange={(e) => updateField('currencyLabel', e.target.value)}
          placeholder="تومان"
        />

        <Select
          label="مقیاس نمایش قیمت"
          value={currencyAndTax.priceDisplayUnit}
          onChange={(e) => handleUnitChange(e.target.value as PriceDisplayUnit)}
          options={[
            { value: 'toman', label: 'تومان کامل (۳۲٬۵۰۰٬۰۰۰)' },
            { value: 'thousand_toman', label: 'هزار تومان (۳۲٬۵۰۰)' },
            { value: 'million_toman', label: 'میلیون تومان (۳۲٫۵)' },
            { value: 'rial', label: 'ریال (۳۲۵٬۰۰۰٬۰۰۰)' },
          ]}
        />

        <Input
          label="پسوند نمایشی قیمت"
          value={currencyAndTax.priceDisplaySuffix}
          onChange={(e) => updateField('priceDisplaySuffix', e.target.value)}
          placeholder="تومان"
        />

        <Select
          label="حالت پیش‌فرض ارقام"
          value={currencyAndTax.defaultNumeralMode}
          onChange={(e) => updateField('defaultNumeralMode', e.target.value as NumeralMode)}
          options={[
            { value: 'fa', label: 'ارقام فارسی (۰ تا ۹)' },
            { value: 'en', label: 'ارقام انگلیسی (0 تا 9)' },
          ]}
        />
      </div>

      {/* Tax Configuration */}
      <div className="pt-4 border-t border-black/[0.06] space-y-4">
        <div className="p-4 rounded-xl border border-black/[0.08] bg-[#f6f6f7] space-y-4">
          <SwitchToggle
            id="tax-enabled-switch"
            checked={currencyAndTax.tax.enabled}
            onChange={(checked) => updateTax('enabled', checked)}
            label="فعال‌سازی محاسبه مالیات بر سفارش‌ها"
            description="در صورت فعال بودن، مبلغ مالیات در فاکتور و ستون tax_amount سفارش ثبت می‌شود."
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="نرخ مالیات (درصد، ۰ تا ۵۰)"
              type="number"
              min={0}
              max={50}
              step={0.5}
              dir="ltr"
              disabled={!currencyAndTax.tax.enabled}
              value={currencyAndTax.tax.ratePercent}
              onChange={(e) => {
                const raw = Number(e.target.value);
                updateTax('ratePercent', Number.isFinite(raw) ? raw : 0);
              }}
              error={errors['currencyAndTax.tax.ratePercent']}
              className="font-mono tabular-nums-fa"
            />

            <Input
              label="عنوان نمایشی مالیات در فاکتور"
              disabled={!currencyAndTax.tax.enabled}
              value={currencyAndTax.tax.labelFa}
              onChange={(e) => updateTax('labelFa', e.target.value)}
              placeholder="مالیات بر ارزش افزوده"
              error={errors['currencyAndTax.tax.labelFa']}
            />
          </div>

          <SwitchToggle
            id="tax-included-switch"
            checked={currencyAndTax.tax.includedInPrices}
            disabled={!currencyAndTax.tax.enabled}
            onChange={(checked) => updateTax('includedInPrices', checked)}
            label="مالیات در قیمت درج‌شده کالاها لحاظ شده است"
            description="اگر غیرفعال باشد، مبلغ مالیات در صفحه تسویه‌حساب به جمع کل سفارش اضافه می‌گردد."
          />
        </div>
      </div>
    </div>
  );
}
