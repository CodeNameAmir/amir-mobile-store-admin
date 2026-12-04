import { useMemo, useState, type ReactNode } from 'react';
import { useRouter } from '../../router';
import { ErrorBoundary } from '../ErrorBoundary';
import { Breadcrumb } from '../ui/Breadcrumb';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import type { BreadcrumbItem } from '../../utils/seo';

export function buildAdminBreadcrumbs(pathname: string): BreadcrumbItem[] {
  if (pathname === '/') {
    return [{ label: 'پیشخوان مدیریت' }];
  }

  const root: BreadcrumbItem = { label: 'پیشخوان', to: '/' };

  if (pathname === '/products') {
    return [root, { label: 'محصولات' }];
  }
  if (pathname === '/products/new') {
    return [root, { label: 'محصولات', to: '/products' }, { label: 'افزودن محصول جدید' }];
  }
  if (pathname === '/products/edit' || /^\/products\/[^/]+\/edit$/.test(pathname)) {
    return [root, { label: 'محصولات', to: '/products' }, { label: 'ویرایش محصول و سئو' }];
  }
  if (pathname === '/brands') {
    return [root, { label: 'کاتالوگ و برندها' }];
  }
  const brandMatch = pathname.match(/^\/brands\/([^/]+)$/);
  if (brandMatch) {
    return [
      root,
      { label: 'برندها', to: '/brands' },
      { label: decodeURIComponent(brandMatch[1]) },
    ];
  }
  if (pathname === '/catalog') {
    return [root, { label: 'کاتالوگ، دسته‌بندی و مشخصات پایه' }];
  }
  if (pathname === '/seo') {
    return [root, { label: 'مرکز سئو و بهینه‌سازی موتورهای جستجو' }];
  }
  if (pathname === '/inventory') return [root, { label: 'انبار و موجودی' }];
  if (pathname === '/imei') return [root, { label: 'رجیستری IMEI و سریال' }];
  if (pathname === '/orders') return [root, { label: 'سفارش‌ها' }];
  if (pathname === '/payments') return [root, { label: 'پرداخت‌ها و استرداد' }];
  if (pathname === '/returns') return [root, { label: 'مرجوعی کالا (RMA)' }];
  if (pathname === '/coupons') return [root, { label: 'کدهای تخفیف' }];
  if (pathname === '/back-in-stock' || pathname === '/stock-notifications') {
    return [root, { label: 'اطلاع‌رسانی موجودی' }];
  }
  if (pathname === '/customers') return [root, { label: 'مشتریان و دسترسی‌ها' }];
  if (
    pathname === '/support' ||
    pathname === '/tickets' ||
    pathname === '/qa' ||
    pathname === '/reviews' ||
    pathname === '/newsletter'
  ) {
    return [root, { label: 'پشتیبانی، نظرات و پرسش‌ها' }];
  }
  if (pathname === '/home-slides' || pathname === '/hero-slider') {
    return [root, { label: 'اسلایدر صفحه اصلی' }];
  }
  if (pathname === '/content') return [root, { label: 'مدیریت محتوا و وبلاگ' }];
  if (pathname === '/reports') return [root, { label: 'گزارش‌ها و تحلیل فروش' }];
  if (pathname === '/audit-logs') return [root, { label: 'گزارش رویدادها' }];
  if (pathname === '/settings') return [root, { label: 'تنظیمات فروشگاه و امنیت' }];
  if (pathname === '/notifications') return [root, { label: 'مرکز اعلان‌ها و پیام‌رسانی' }];

  return [root, { label: 'صفحه یافت نشد' }];
}

export function AdminShell({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { pathname, navigate } = useRouter();
  const breadcrumbs = useMemo(() => buildAdminBreadcrumbs(pathname), [pathname]);

  return (
    <div className="min-h-screen flex bg-[#f6f6f7] text-[#111315]">
      <Sidebar
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <Header onOpenMobileMenu={() => setMobileOpen(true)} />
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-6 ams-enter">
          <Breadcrumb items={breadcrumbs} className="mb-4" />
          <ErrorBoundary
            resetKey={pathname}
            onGoToLogin={() => navigate('/login', { replace: true })}
          >
            {children}
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}
