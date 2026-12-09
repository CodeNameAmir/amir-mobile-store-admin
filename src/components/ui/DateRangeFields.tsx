import { Calendar } from 'lucide-react';
import {
  DATE_RANGE_PRESET_OPTIONS,
  formatGregorianKeyToJalali,
  type DateRangePreset,
} from '../../utils/dateRangeFilters';

interface DateRangeFieldsProps {
  preset: DateRangePreset;
  dateFrom: string;
  dateTo: string;
  onPresetChange: (nextPreset: DateRangePreset) => void;
  onDateFromChange: (nextFrom: string) => void;
  onDateToChange: (nextTo: string) => void;
  showCustomInputs?: boolean;
  compact?: boolean;
}

export function DateRangeFields({
  preset,
  dateFrom,
  dateTo,
  onPresetChange,
  onDateFromChange,
  onDateToChange,
  showCustomInputs = true,
  compact = false,
}: DateRangeFieldsProps) {
  const fromJalali = formatGregorianKeyToJalali(dateFrom);
  const toJalali = formatGregorianKeyToJalali(dateTo);

  return (
    <div className="flex flex-wrap items-start gap-2">
      <div className="relative">
        <Calendar
          className="pointer-events-none absolute right-2.5 top-2.5 h-3.5 w-3.5 text-[#7c818c]"
          strokeWidth={1.5}
          aria-hidden="true"
        />
        <select
          aria-label="فیلتر بازه زمانی"
          value={preset}
          onChange={(e) => onPresetChange(e.target.value as DateRangePreset)}
          className="h-9 pr-8 pl-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
        >
          {DATE_RANGE_PRESET_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {showCustomInputs && (preset === 'custom' || dateFrom || dateTo) && (
        <div className={`flex flex-wrap items-start gap-2 ${compact ? '' : 'flex-1 min-w-[260px]'}`}>
          <div className="flex flex-col">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-[#52565e] whitespace-nowrap">از:</span>
              <input
                type="date"
                aria-label="از تاریخ"
                value={dateFrom}
                onChange={(e) => {
                  onDateFromChange(e.target.value);
                  if (preset !== 'custom') onPresetChange('custom');
                }}
                className="h-9 px-2.5 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
            </div>
            {fromJalali && (
              <span className="mt-0.5 text-[10px] text-[#52565e] tabular-nums-fa">
                معادل {fromJalali}
              </span>
            )}
          </div>

          <div className="flex flex-col">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-[#52565e] whitespace-nowrap">تا:</span>
              <input
                type="date"
                aria-label="تا تاریخ"
                value={dateTo}
                onChange={(e) => {
                  onDateToChange(e.target.value);
                  if (preset !== 'custom') onPresetChange('custom');
                }}
                className="h-9 px-2.5 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
            </div>
            {toJalali && (
              <span className="mt-0.5 text-[10px] text-[#52565e] tabular-nums-fa">
                معادل {toJalali}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
