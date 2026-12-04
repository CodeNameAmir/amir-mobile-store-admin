import { useEffect, useState } from 'react';
import { Award } from 'lucide-react';
import { resolveBuiltInBrandKey, type BuiltInBrandKey } from '../../utils/brandLogos';

function renderBuiltInSvg(key: BuiltInBrandKey, size: 'sm' | 'md' | 'lg') {
  const iconSquare = size === 'lg' ? 'w-7 h-7' : 'w-5 h-5';
  const wordmarkSize = size === 'lg' ? 'w-20 h-6' : 'w-11 h-4';

  switch (key) {
    case 'apple':
      return (
        <svg viewBox="0 0 24 24" className={`${iconSquare} text-[#11161E]`} fill="currentColor" aria-hidden="true">
          <path d="M16.365 12.64c-.022-2.29 1.87-3.39 1.955-3.44-1.066-1.56-2.725-1.774-3.314-1.799-1.41-.143-2.753.83-3.467.83-.715 0-1.82-.81-2.99-.788-1.538.023-2.956.895-3.748 2.273-1.6 2.776-.409 6.889 1.15 9.14.763 1.102 1.67 2.34 2.86 2.295 1.15-.046 1.584-.743 2.974-.743 1.39 0 1.78.743 2.994.72 1.235-.022 2.017-1.123 2.774-2.228.875-1.278 1.236-2.515 1.257-2.58-.028-.012-2.415-.927-2.445-3.68zM14.086 5.915c.633-.768 1.06-1.834.943-2.9-.912.037-2.017.607-2.671 1.375-.587.678-1.101 1.763-.963 2.804 1.018.08 2.057-.511 2.691-1.279z" />
        </svg>
      );
    case 'samsung':
      return (
        <svg viewBox="0 0 96 24" className={`${wordmarkSize} text-[#1428A0]`} fill="currentColor" aria-hidden="true">
          <text
            x="48"
            y="16.5"
            textAnchor="middle"
            fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
            fontWeight="800"
            fontSize="13.5"
            letterSpacing="1.1"
          >
            SAMSUNG
          </text>
        </svg>
      );
    case 'xiaomi':
      return (
        <svg viewBox="0 0 32 32" className={iconSquare} aria-hidden="true">
          <rect x="2" y="2" width="28" height="28" rx="8" fill="#FF6900" />
          <path
            d="M8.5 21.5v-8.8c0-.7.5-1.2 1.2-1.2h6.8c2.2 0 3.3 1.1 3.3 3.3v6.7h-2.5v-6.2c0-1-.4-1.5-1.4-1.5h-4.9v7.7H8.5zm5 0v-5.3h2.4v5.3h-2.4zm7.7 0v-10h2.5v10h-2.5z"
            fill="#FFFFFF"
          />
        </svg>
      );
    case 'huawei':
      return (
        <svg viewBox="0 0 32 32" className={`${iconSquare} text-[#CF0A2C]`} fill="currentColor" aria-hidden="true">
          <path d="M16 4.2c1.2 3.2 1.4 6.6.4 9.5-.2.5-.6.5-.8 0-1-2.9-.8-6.3.4-9.5z" />
          <path d="M9.6 6.1c2.2 2.6 3.5 5.6 3.4 8.7 0 .5-.4.7-.7.2-1.9-2.4-2.8-5.5-2.7-8.9z" />
          <path d="M22.4 6.1c.1 3.4-.8 6.5-2.7 8.9-.3.5-.7.3-.7-.2-.1-3.1 1.2-6.1 3.4-8.7z" />
          <path d="M5.2 10.6c2.9 1.6 5.2 4 6.1 7 .2.5-.2.8-.6.4-2.6-1.6-4.5-4.3-5.5-7.4z" />
          <path d="M26.8 10.6c-1 3.1-2.9 5.8-5.5 7.4-.4.4-.8.1-.6-.4.9-3 3.2-5.4 6.1-7z" />
          <path d="M3.6 17c3.2.4 6.1 1.8 8 4.2.3.4 0 .8-.5.6-3-.6-5.7-2.4-7.5-4.8z" />
          <path d="M28.4 17c-1.8 2.4-4.5 4.2-7.5 4.8-.5.2-.8-.2-.5-.6 1.9-2.4 4.8-3.8 8-4.2z" />
          <path d="M6.4 23.1c2.7-.6 5.4-.1 7.6 1.3.4.3.2.8-.3.8-2.6.2-5.3-.5-7.3-2.1z" />
          <path d="M25.6 23.1c-2 1.6-4.7 2.3-7.3 2.1-.5 0-.7-.5-.3-.8 2.2-1.4 4.9-1.9 7.6-1.3z" />
        </svg>
      );
    case 'honor':
      return (
        <svg viewBox="0 0 88 24" className={`${wordmarkSize} text-[#11161E]`} fill="currentColor" aria-hidden="true">
          <text
            x="44"
            y="16.5"
            textAnchor="middle"
            fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
            fontWeight="700"
            fontSize="14.5"
            letterSpacing="2.2"
          >
            HONOR
          </text>
        </svg>
      );
    case 'anker':
      return (
        <svg viewBox="0 0 88 26" className={wordmarkSize} aria-hidden="true">
          <path d="M9.5 20.5L15 5.5l5.5 15h-2.8l-1-3h-3.5l-1 3H9.5zm4.4-5.4h2.2L15 11.4l-1.1 3.7z" fill="#00A9E0" />
          <path d="M25 19.5V6.5h2.5l6 8.3V6.5H36v13h-2.5l-6-8.3v8.3H25z" fill="#11161E" />
          <path d="M40.5 19.5V6.5H43v5.4l5.3-5.4h3.2l-5.7 5.6 6 7.4h-3.3l-4.5-5.7-1 1v4.7h-2.5z" fill="#11161E" />
          <path d="M55 19.5V6.5h9v2.3h-6.5v3h5.7v2.3h-5.7v3.1h6.7v2.3H55z" fill="#11161E" />
          <path
            d="M68 19.5V6.5h5.5c2.8 0 4.6 1.5 4.6 4 0 1.8-.9 3.1-2.5 3.6l2.9 5.4h-2.9l-2.6-5H70.5v5H68zm2.5-7.2h2.7c1.4 0 2.3-.7 2.3-1.8s-.9-1.7-2.3-1.7h-2.7v3.5z"
            fill="#11161E"
          />
        </svg>
      );
    case 'motorola':
      return (
        <svg viewBox="0 0 32 32" className={`${iconSquare} text-[#11161E]`} aria-hidden="true">
          <circle cx="16" cy="16" r="13.5" fill="none" stroke="currentColor" strokeWidth="2.1" />
          <path d="M8.5 22.8L12.6 8.8l3.4 9.2 3.4-9.2 4.1 14h-2.3l-2-7.1-3.2 8-3.2-8-2 7.1H8.5z" fill="currentColor" />
        </svg>
      );
    case 'nothing':
      return (
        <svg viewBox="0 0 92 24" className={`${wordmarkSize} text-[#11161E]`} fill="currentColor" aria-hidden="true">
          <circle cx="10" cy="12" r="1.4" />
          <circle cx="14" cy="12" r="1.4" />
          <circle cx="18" cy="8" r="1.4" />
          <circle cx="18" cy="16" r="1.4" />
          <text
            x="54"
            y="15.8"
            textAnchor="middle"
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            fontWeight="700"
            fontSize="12"
            letterSpacing="1.6"
          >
            NOTHING
          </text>
        </svg>
      );
    case 'qcy':
      return (
        <svg viewBox="0 0 76 26" className={`${wordmarkSize} text-[#11161E]`} fill="currentColor" aria-hidden="true">
          <circle cx="21" cy="13" r="6.8" fill="none" stroke="currentColor" strokeWidth="2.5" />
          <path d="M23.5 15.2l3.8 3.8" stroke="#1453D6" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M40.5 7.2a6.4 6.4 0 1 0 0 11.6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          <path
            d="M47 6.8l5 6.8 5-6.8M52 13.6v6.2"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'romoss':
      return (
        <svg viewBox="0 0 88 24" className={wordmarkSize} aria-hidden="true">
          <circle cx="12" cy="12" r="7.5" fill="none" stroke="#E53935" strokeWidth="2" />
          <path d="M13 7l-3.5 5.5h3L11 17l4-5.5h-3L13 7z" fill="#E53935" />
          <text
            x="54"
            y="16"
            textAnchor="middle"
            fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
            fontWeight="800"
            fontSize="12.5"
            letterSpacing="1.1"
            fill="#11161E"
          >
            ROMOSS
          </text>
        </svg>
      );
    case 'topomax':
      return (
        <svg viewBox="0 0 88 24" className={wordmarkSize} aria-hidden="true">
          <path d="M7 6h10l-3 12H10.5L12.6 9H7V6z" fill="#1453D6" />
          <text
            x="53"
            y="16"
            textAnchor="middle"
            fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
            fontWeight="700"
            fontSize="11.5"
            letterSpacing="0.8"
            fill="#11161E"
          >
            TOPOMAX
          </text>
        </svg>
      );
    case 'musicapollo':
      return (
        <svg viewBox="0 0 88 24" className={`${wordmarkSize} text-[#11161E]`} aria-hidden="true">
          <rect x="6" y="10" width="2.2" height="5" rx="1" fill="#1453D6" />
          <rect x="10.2" y="6.5" width="2.2" height="12" rx="1" fill="#1453D6" />
          <rect x="14.4" y="8.5" width="2.2" height="8" rx="1" fill="#1453D6" />
          <text
            x="53"
            y="15.8"
            textAnchor="middle"
            fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
            fontWeight="700"
            fontSize="11.5"
            letterSpacing="0.7"
            fill="currentColor"
          >
            APOLLO
          </text>
        </svg>
      );
    case 'sony':
      return (
        <svg viewBox="0 0 80 24" className={`${wordmarkSize} text-[#11161E]`} fill="currentColor" aria-hidden="true">
          <text
            x="40"
            y="16.5"
            textAnchor="middle"
            fontFamily="Georgia, serif"
            fontWeight="700"
            fontSize="15"
            letterSpacing="2.4"
          >
            SONY
          </text>
        </svg>
      );
    case 'baseus':
      return (
        <svg viewBox="0 0 88 24" className={`${wordmarkSize} text-[#11161E]`} fill="currentColor" aria-hidden="true">
          <text
            x="44"
            y="16.2"
            textAnchor="middle"
            fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
            fontWeight="800"
            fontSize="14"
            letterSpacing="0.9"
          >
            Baseus
          </text>
        </svg>
      );
    case 'ugreen':
      return (
        <svg viewBox="0 0 88 24" className={`${wordmarkSize} text-[#067647]`} fill="currentColor" aria-hidden="true">
          <text
            x="44"
            y="16.2"
            textAnchor="middle"
            fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
            fontWeight="800"
            fontSize="13.5"
            letterSpacing="1.2"
          >
            UGREEN
          </text>
        </svg>
      );
    case 'google':
      return (
        <svg viewBox="0 0 24 24" className={iconSquare} aria-hidden="true">
          <path
            d="M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.9h5.5c-.2 1.2-.9 2.3-2 3v2.5h3.2c1.9-1.7 3.1-4.3 3.1-7.4z"
            fill="#4285F4"
          />
          <path
            d="M12 22c2.7 0 5-0.9 6.7-2.4l-3.2-2.5c-.9.6-2.1 1-3.5 1-2.7 0-4.9-1.8-5.7-4.2H3v2.6C4.7 19.8 8.1 22 12 22z"
            fill="#34A853"
          />
          <path
            d="M6.3 13.9c-.2-.6-.3-1.2-.3-1.9s.1-1.3.3-1.9V7.5H3C2.4 8.8 2 10.4 2 12s.4 3.2 1 4.5l3.3-2.6z"
            fill="#FBBC05"
          />
          <path
            d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.9-2.9C17 2.9 14.7 2 12 2 8.1 2 4.7 4.2 3 7.5l3.3 2.6c.8-2.4 3-4.2 5.7-4.2z"
            fill="#EA4335"
          />
        </svg>
      );
  }
}

interface BrandLogoThumbProps {
  src?: string | null;
  name: string;
  slug?: string | null;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-14 h-9 px-1.5',
  md: 'w-16 h-10 px-2',
  lg: 'w-24 h-12 px-2.5',
};

export function BrandLogoThumb({ src, name, slug, size = 'sm' }: BrandLogoThumbProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const trimmedSrc = src?.trim() || '';
  const sizeClass = SIZE_CLASSES[size];

  if (trimmedSrc && !failed) {
    return (
      <div
        className={`${sizeClass} rounded-lg bg-[#f8f9fb] border border-black/[0.08] flex items-center justify-center overflow-hidden p-1 shrink-0`}
      >
        <img
          src={trimmedSrc}
          alt={name || 'لوگوی برند'}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="max-h-full max-w-full object-contain"
        />
      </div>
    );
  }

  const builtInKey = resolveBuiltInBrandKey(name, slug);
  if (builtInKey) {
    return (
      <div
        className={`${sizeClass} rounded-lg bg-[#f8f9fb] border border-black/[0.08] flex items-center justify-center overflow-hidden shrink-0`}
        title="لوگوی پیش‌فرض فروشگاه"
      >
        {renderBuiltInSvg(builtInKey, size)}
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-lg bg-[#f1f2f4] border border-black/[0.08] text-[#52565e] flex items-center justify-center shrink-0 font-mono font-medium text-xs`}
    >
      {name.trim().slice(0, 2).toUpperCase() || (
        <Award className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
      )}
    </div>
  );
}
