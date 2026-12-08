import { useState } from 'react';
import type { DashboardGranularity, RevenueSeriesPoint } from '../../types/admin';
import { formatPersianNumber, formatToman, toPersianDigits } from '../../utils/formatters';
import { computeNiceChartScale } from '../../utils/salesAnalytics';
import { EmptyState } from '../ui/StateViews';

export const GRANULARITY_LABELS: Record<DashboardGranularity, string> = {
  daily: 'روزانه',
  weekly: 'هفتگی',
  monthly: 'ماهانه',
  annual: 'سالانه',
};

function formatCompactTomanTick(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '۰';
  if (value >= 1_000_000_000) {
    const num = Math.round((value / 1_000_000_000) * 10) / 10;
    const text = Number.isInteger(num) ? String(num) : String(num).replace('.', '٫');
    return `${toPersianDigits(text)} م‌ت`;
  }
  if (value >= 1_000_000) {
    const num = Math.round((value / 1_000_000) * 10) / 10;
    const text = Number.isInteger(num) ? String(num) : String(num).replace('.', '٫');
    return `${toPersianDigits(text)} م`;
  }
  if (value >= 1_000) {
    return `${toPersianDigits(Math.round(value / 1_000))} ه`;
  }
  return toPersianDigits(Math.round(value));
}

interface SalesRevenueChartProps {
  data?: RevenueSeriesPoint[] | null;
  granularity: DashboardGranularity;
  onGranularityChange?: (next: DashboardGranularity) => void;
  title?: string;
  subtitle?: string;
}

export function SalesRevenueChart({
  data,
  granularity,
  onGranularityChange,
  title,
  subtitle,
}: SalesRevenueChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const safeData = Array.isArray(data) ? data : [];

  const totalPeriodRevenue = safeData.reduce(
    (sum, pt) => sum + (Number.isFinite(pt.revenue) ? Math.max(0, pt.revenue) : 0),
    0
  );
  const totalPeriodOrders = safeData.reduce(
    (sum, pt) => sum + (Number.isFinite(pt.ordersCount) ? Math.max(0, pt.ordersCount) : 0),
    0
  );

  const width = 720;
  const height = 244;
  const padRight = 24;
  const padLeft = 66;
  const padTop = 20;
  const padBottom = 40;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const baselineY = padTop + plotH;

  const rawMaxRev = Math.max(
    ...safeData.map((d) => (Number.isFinite(d.revenue) ? Math.max(0, d.revenue) : 0)),
    0
  );
  const scale = computeNiceChartScale(rawMaxRev, 4);
  const maxRev = scale.max;

  const isBarMode = granularity === 'monthly' || granularity === 'annual';

  let defaultActiveIdx = safeData.length - 1;
  for (let i = safeData.length - 1; i >= 0; i -= 1) {
    const pt = safeData[i];
    if ((pt?.revenue ?? 0) > 0 || (pt?.ordersCount ?? 0) > 0) {
      defaultActiveIdx = i;
      break;
    }
  }

  const safeActiveIdx =
    safeData.length === 0
      ? -1
      : hoveredIdx !== null && hoveredIdx < safeData.length
        ? hoveredIdx
        : defaultActiveIdx;
  const activeRaw = safeActiveIdx >= 0 ? safeData[safeActiveIdx] : null;

  // Decide x-axis label thinning cleanly without overlap
  const labelStep = safeData.length > 10 ? 2 : 1;

  return (
    <div className="space-y-4">
      {(title || onGranularityChange) && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {title && (
            <div>
              <h2 className="text-sm font-semibold text-[#111315]">{title}</h2>
              {subtitle && <p className="mt-0.5 text-xs text-[#52565e]">{subtitle}</p>}
            </div>
          )}

          {onGranularityChange && (
            <div
              role="group"
              aria-label="بازه نمایش نمودار فروش"
              className="flex items-center gap-1 p-1 rounded-lg bg-[#f1f2f4] border border-black/[0.06]"
            >
              {(['daily', 'weekly', 'monthly', 'annual'] as DashboardGranularity[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  aria-pressed={granularity === g}
                  onClick={() => {
                    setHoveredIdx(null);
                    onGranularityChange(g);
                  }}
                  className={`px-2.5 h-7 rounded-md text-xs transition-colors duration-150 ${
                    granularity === g
                      ? 'bg-white text-[#111315] shadow-[0_1px_2px_rgba(17,19,21,0.06)] font-semibold'
                      : 'text-[#52565e] hover:text-[#111315] font-medium'
                  }`}
                >
                  {GRANULARITY_LABELS[g]}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {safeData.length === 0 ? (
        <EmptyState
          title="داده‌ای برای نمودار روند فروش ثبت نشده است"
          description="با ثبت سفارش‌های تاییدشده جدید، نمودار فروش به‌صورت خودکار ترسیم می‌شود."
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-[#f6f6f7] border border-black/[0.06] text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <div className="flex items-center gap-2 text-[#52565e]">
                <span className="h-2 w-2 rounded-full bg-[#0f49bd]" aria-hidden="true" />
                <span>نقطه انتخابی ({GRANULARITY_LABELS[granularity]}):</span>
                <span className="font-semibold text-[#111315]">
                  {activeRaw?.label || '—'}
                </span>
              </div>
              {activeRaw && (
                <div className="flex items-center gap-3 tabular-nums-fa">
                  <span className="font-semibold text-[#0f49bd]">
                    {formatToman(activeRaw.revenue)}
                  </span>
                  <span className="text-[#52565e]">
                    {formatPersianNumber(activeRaw.ordersCount)} سفارش
                  </span>
                </div>
              )}
            </div>

            <div className="text-[11px] text-[#52565e] tabular-nums-fa">
              جمع بازه نمودار:{' '}
              <span className="font-semibold text-[#111315]">
                {formatToman(totalPeriodRevenue)}
              </span>
              <span className="mx-1.5 text-[#9aa0ab]" aria-hidden="true">·</span>
              <span>{formatPersianNumber(totalPeriodOrders)} سفارش</span>
            </div>
          </div>

          <div className="w-full overflow-x-auto pb-1">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-full min-w-[460px] aspect-[720/244] block"
              preserveAspectRatio="xMidYMid meet"
              role="img"
              aria-label={`نمودار فروش ${GRANULARITY_LABELS[granularity]}`}
            >
              {/* Horizontal Grid + Y Axis Labels (left side) */}
              {scale.ticks.map((tickVal) => {
                const ratio = maxRev > 0 ? tickVal / maxRev : 0;
                const y = padTop + plotH * (1 - ratio);
                return (
                  <g key={tickVal}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={width - padRight}
                      y2={y}
                      stroke="#111315"
                      strokeOpacity={tickVal === 0 ? '0.14' : '0.07'}
                      strokeDasharray={tickVal === 0 ? undefined : '3 4'}
                    />
                    <text
                      x={padLeft - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      className="text-[10px] fill-[#7c818c] tabular-nums-fa"
                    >
                      {formatCompactTomanTick(tickVal)}
                    </text>
                  </g>
                );
              })}

              {isBarMode ? (
                /* Column Bar Chart for Monthly & Annual */
                (() => {
                  const slotW = plotW / Math.max(1, safeData.length);
                  const barW = Math.min(44, Math.max(14, slotW * 0.54));

                  return safeData.map((pt, idx) => {
                    const rev = Number.isFinite(pt.revenue) ? Math.max(0, pt.revenue) : 0;
                    const rawH = maxRev > 0 ? (rev / maxRev) * plotH : 0;
                    const barH = rev > 0 ? Math.max(4, rawH) : 2;
                    const cx = padLeft + idx * slotW + slotW / 2;
                    const x = cx - barW / 2;
                    const y = baselineY - barH;
                    const isSelected = safeActiveIdx === idx;
                    const showLabel =
                      safeData.length <= 12 ||
                      idx % labelStep === 0 ||
                      idx === safeData.length - 1 ||
                      isSelected;

                    return (
                      <g key={`${pt.label}-${idx}`}>
                        <rect
                          x={padLeft + idx * slotW}
                          y={padTop}
                          width={slotW}
                          height={plotH + padBottom}
                          fill="transparent"
                          className="cursor-pointer"
                          tabIndex={0}
                          aria-label={`${pt.label}: ${formatToman(rev)}`}
                          onMouseEnter={() => setHoveredIdx(idx)}
                          onFocus={() => setHoveredIdx(idx)}
                          onClick={() => setHoveredIdx(idx)}
                        />
                        <rect
                          x={x}
                          y={y}
                          width={barW}
                          height={barH}
                          rx={4}
                          fill={rev === 0 ? '#e5e7eb' : '#0f49bd'}
                          fillOpacity={rev === 0 ? 0.9 : isSelected ? 1 : 0.42}
                          className="pointer-events-none transition-opacity duration-150"
                        />
                        {isSelected && rev > 0 && (
                          <text
                            x={cx}
                            y={Math.max(12, y - 6)}
                            textAnchor="middle"
                            className="text-[10px] font-semibold fill-[#0f49bd] tabular-nums-fa pointer-events-none"
                          >
                            {formatCompactTomanTick(rev)}
                          </text>
                        )}
                        {showLabel && (
                          <text
                            x={cx}
                            y={baselineY + 22}
                            textAnchor="middle"
                            className={`text-[10px] ${
                              isSelected ? 'fill-[#111315] font-semibold' : 'fill-[#7c818c]'
                            }`}
                          >
                            {pt.label}
                          </text>
                        )}
                      </g>
                    );
                  });
                })()
              ) : (
                /* Line + Area Chart for Daily & Weekly */
                (() => {
                  const points = safeData.map((point, idx) => {
                    const rev = Number.isFinite(point.revenue) ? Math.max(0, point.revenue) : 0;
                    const x =
                      safeData.length === 1
                        ? padLeft + plotW / 2
                        : padLeft + (idx / (safeData.length - 1)) * plotW;
                    const y = baselineY - (maxRev > 0 ? (rev / maxRev) * plotH : 0);
                    return {
                      x,
                      y,
                      label: point.label || '—',
                      revenue: rev,
                      ordersCount: Number.isFinite(point.ordersCount) ? point.ordersCount : 0,
                    };
                  });

                  const linePath = points
                    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
                    .join(' ');
                  const areaPath =
                    points.length > 0
                      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${baselineY.toFixed(1)} L ${points[0].x.toFixed(1)} ${baselineY.toFixed(1)} Z`
                      : '';
                  const activePoint = safeActiveIdx >= 0 ? points[safeActiveIdx] : null;

                  return (
                    <>
                      {activePoint && (
                        <line
                          x1={activePoint.x}
                          y1={padTop}
                          x2={activePoint.x}
                          y2={baselineY}
                          stroke="#0f49bd"
                          strokeOpacity="0.24"
                          strokeWidth="1"
                        />
                      )}
                      {areaPath && <path d={areaPath} fill="#0f49bd" fillOpacity="0.06" />}
                      {linePath && (
                        <path
                          d={linePath}
                          fill="none"
                          stroke="#0f49bd"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      )}
                      {points.map((pt, idx) => {
                        const isSelected = safeActiveIdx === idx;
                        const showLabel =
                          points.length <= 8 ||
                          idx % labelStep === 0 ||
                          idx === points.length - 1 ||
                          isSelected;
                        return (
                          <g key={`${pt.label}-${idx}`}>
                            <circle
                              cx={pt.x}
                              cy={pt.y}
                              r={16}
                              fill="transparent"
                              className="cursor-pointer"
                              tabIndex={0}
                              aria-label={`${pt.label}: ${formatToman(pt.revenue)}`}
                              onMouseEnter={() => setHoveredIdx(idx)}
                              onFocus={() => setHoveredIdx(idx)}
                              onClick={() => setHoveredIdx(idx)}
                            />
                            <circle
                              cx={pt.x}
                              cy={pt.y}
                              r={isSelected ? 5 : 3.5}
                              fill={isSelected ? '#0f49bd' : '#ffffff'}
                              stroke="#0f49bd"
                              strokeWidth={isSelected ? 2 : 1.75}
                              className="pointer-events-none transition-colors duration-150"
                            />
                            {isSelected && pt.revenue > 0 && (
                              <text
                                x={pt.x}
                                y={Math.max(12, pt.y - 10)}
                                textAnchor="middle"
                                className="text-[10px] font-semibold fill-[#0f49bd] tabular-nums-fa pointer-events-none"
                              >
                                {formatCompactTomanTick(pt.revenue)}
                              </text>
                            )}
                            {showLabel && (
                              <text
                                x={pt.x}
                                y={baselineY + 22}
                                textAnchor="middle"
                                className={`text-[10px] ${
                                  isSelected ? 'fill-[#111315] font-semibold' : 'fill-[#7c818c]'
                                }`}
                              >
                                {pt.label}
                              </text>
                            )}
                          </g>
                        );
                      })}
                    </>
                  );
                })()
              )}
            </svg>
          </div>
        </>
      )}
    </div>
  );
}
