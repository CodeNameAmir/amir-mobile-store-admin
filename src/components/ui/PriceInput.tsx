import type { ChangeEvent } from 'react';
import {
  formatPersianNumber,
  formatTomanWords,
  toEnglishDigits,
} from '../../utils/formatters';

interface PriceInputProps {
  id?: string;
  value: number | null | undefined;
  onChange: (value: number | null) => void;
  nullable?: boolean;
  allowNegative?: boolean;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  size?: 'sm' | 'md';
  showWords?: boolean;
  hint?: string;
  ariaLabel?: string;
  unitLabel?: string;
}

function parseFormattedPrice(
  rawValue: string,
  allowNegative: boolean,
  nullable: boolean
): number | null {
  const english = toEnglishDigits(rawValue).trim();
  if (!english) {
    return nullable ? null : 0;
  }

  const isNeg = allowNegative && english.startsWith('-');
  const digitsOnly = english.replace(/\D/g, '');

  if (!digitsOnly) {
    return nullable ? null : 0;
  }

  const parsed = Number.parseInt(digitsOnly, 10);
  if (!Number.isFinite(parsed)) {
    return nullable ? null : 0;
  }

  const clamped = Math.min(9_999_999_999_999, Math.max(0, parsed));
  return isNeg && clamped > 0 ? -clamped : clamped;
}

export function PriceInput({
  id,
  value,
  onChange,
  nullable = false,
  allowNegative = false,
  placeholder,
  disabled = false,
  className = '',
  size = 'md',
  showWords = true,
  hint,
  ariaLabel,
  unitLabel = 'تومان',
}: PriceInputProps) {
  const hasNumericValue =
    value !== null && value !== undefined && Number.isFinite(value);

  const displayValue = (() => {
    if (!hasNumericValue) return '';
    if (value === 0 && nullable) return '۰';
    return formatPersianNumber(value);
  })();

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (nullable && !raw.trim()) {
      onChange(null);
      return;
    }
    const next = parseFormattedPrice(raw, allowNegative, nullable);
    onChange(next);
  };

  const wordsText = (() => {
    if (!showWords) return '';
    if (!hasNumericValue || value === null || value === undefined) {
      return '';
    }
    return formatTomanWords(value, Boolean(unitLabel));
  })();

  const sizeClasses =
    size === 'sm'
      ? 'h-8 pl-11 pr-2.5 text-xs'
      : 'h-9 pl-12 pr-3 text-xs';

  return (
    <div>
      <div className="relative">
        <input
          id={id}
          type="text"
          inputMode={allowNegative ? 'text' : 'numeric'}
          dir="ltr"
          disabled={disabled}
          aria-label={ariaLabel}
          value={displayValue}
          onChange={handleChange}
          placeholder={placeholder ?? '۰'}
          className={`w-full rounded-lg border border-black/[0.14] bg-white font-semibold text-[#111315] tabular-nums-fa focus:outline-none focus:border-[#0f49bd] disabled:bg-[#f6f6f7] disabled:text-[#7c818c] ${sizeClasses} ${className}`}
        />
        {unitLabel && (
          <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[10px] font-medium text-[#7c818c]">
            {unitLabel}
          </span>
        )}
      </div>

      {(wordsText || hint) && (
        <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] leading-relaxed">
          {wordsText ? (
            <span className="text-[#52565e]">{wordsText}</span>
          ) : (
            <span />
          )}
          {hint && <span className="text-[#0f49bd] tabular-nums-fa">{hint}</span>}
        </div>
      )}
    </div>
  );
}
