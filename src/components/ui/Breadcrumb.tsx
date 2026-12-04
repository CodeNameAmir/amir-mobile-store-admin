import { ChevronLeft, Home } from 'lucide-react';
import { Link } from '../../router';
import type { BreadcrumbItem } from '../../utils/seo';

interface BreadcrumbProps {
  items: BreadcrumbItem[];
  className?: string;
}

export function Breadcrumb({ items, className = '' }: BreadcrumbProps) {
  if (!items || items.length === 0) return null;

  return (
    <nav
      aria-label="مسیر صفحه"
      className={`ams-no-print flex items-center flex-wrap gap-1.5 text-xs text-[#7c818c] ${className}`}
    >
      <ol className="flex items-center flex-wrap gap-1.5">
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          const isFirst = idx === 0;
          return (
            <li key={`${item.label}-${idx}`} className="flex items-center gap-1.5">
              {idx > 0 && (
                <ChevronLeft
                  className="h-3.5 w-3.5 text-[#7c818c]/70 shrink-0"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              )}
              {isLast || !item.to ? (
                <span
                  aria-current={isLast ? 'page' : undefined}
                  className={`inline-flex items-center gap-1 ${
                    isLast ? 'font-medium text-[#111315]' : 'text-[#52565e]'
                  }`}
                >
                  {isFirst && <Home className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />}
                  <span>{item.label}</span>
                </span>
              ) : (
                <Link
                  to={item.to}
                  className="inline-flex items-center gap-1 text-[#52565e] hover:text-[#0f49bd] transition-colors duration-150"
                >
                  {isFirst && <Home className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />}
                  <span>{item.label}</span>
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
