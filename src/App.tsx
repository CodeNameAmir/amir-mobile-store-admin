import { useEffect, useMemo } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { NotificationProvider } from './context/NotificationContext';
import { SeoProvider, useSeo } from './context/SeoContext';
import { ToastProvider } from './context/ToastContext';
import { RouterProvider, useRouter } from './router';
import { ProtectedRoute } from './components/layout/ProtectedRoute';
import { buildAdminBreadcrumbs } from './components/layout/AdminShell';
import { ToastContainer } from './components/ui/ToastContainer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { usePageSeo } from './hooks/usePageSeo';
import { matchRedirectRule } from './utils/seo';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { ProductsPage } from './pages/ProductsPage';
import { ProductEditorPage } from './pages/ProductEditorPage';
import { InventoryPage } from './pages/InventoryPage';
import { OrdersPage } from './pages/OrdersPage';
import { CustomersPage } from './pages/CustomersPage';
import { AuditLogsPage } from './pages/AuditLogsPage';
import { SettingsPage } from './pages/SettingsPage';
import { CatalogPage } from './pages/CatalogPage';
import { BrandDetailPage } from './pages/BrandDetailPage';
import { CouponsPage } from './pages/CouponsPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { ReturnsPage } from './pages/ReturnsPage';
import { ImeiRegistryPage } from './pages/ImeiRegistryPage';
import { SupportHubPage } from './pages/SupportHubPage';
import { ContentHubPage } from './pages/ContentHubPage';
import { HomeSlidesPage } from './pages/HomeSlidesPage';
import { ReportsPage } from './pages/ReportsPage';
import { BackInStockPage } from './pages/BackInStockPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { SeoCenterPage } from './pages/SeoCenterPage';
import { NotFoundPage } from './pages/NotFoundPage';

const ROUTE_SEO_META: Record<string, { title: string; description: string; noIndex?: boolean }> = {
  '/login': {
    title: 'ورود به پنل مدیریت فروشگاه موبایل امیر',
    description: 'احراز هویت مدیران و دسترسی امن به پنل مدیریت فروشگاه موبایل امیر.',
    noIndex: true,
  },
  '/': {
    title: 'داشبورد مدیریت فروشگاه موبایل امیر',
    description: 'نمای کلی فروش، سفارش‌ها، وضعیت انبار و گزارش عملکرد فروشگاه موبایل امیر.',
  },
  '/products': {
    title: 'مدیریت محصولات و قیمت گوشی موبایل',
    description: 'مدیریت کاتالوگ گوشی‌های موبایل، قیمت‌گذاری، موجودی، تصاویر و تنظیمات سئوی محصولات.',
  },
  '/catalog': {
    title: 'دسته‌بندی‌ها، برندها و مشخصات فنی',
    description: 'مدیریت دسته‌بندی‌های فروشگاه، برندها، گارانتی و ویژگی‌های فنی گوشی موبایل.',
  },
  '/brands': {
    title: 'مدیریت برندهای گوشی موبایل',
    description: 'مدیریت برندها، صفحات اختصاصی برند و تنظیمات سئوی برندهای فروشگاه موبایل امیر.',
  },
  '/seo': {
    title: 'مرکز سئو و بهینه‌سازی موتورهای جستجو',
    description: 'مدیریت متاتگ‌ها، Sitemap.xml، Robots.txt، داده‌های ساختاریافته Schema، سرچ کنسول و Core Web Vitals.',
  },
  '/content': {
    title: 'مدیریت محتوا، مقالات وبلاگ و بنرها',
    description: 'انتشار مقالات تخصصی، راهنمای خرید موبایل، پرسش‌های متداول و بنرهای تبلیغاتی.',
  },
  '/home-slides': {
    title: 'مدیریت اسلایدر صفحه اصلی',
    description: 'تنظیم اسلایدهای صفحه نخست، تصاویر بنر و لینک‌های هدف فروشگاه موبایل امیر.',
  },
  '/inventory': {
    title: 'مدیریت انبار و موجودی لحظه‌ای',
    description: 'کنترل موجودی انبارها، ثبت حواله و انتقال کالا بین شعب.',
  },
  '/imei': {
    title: 'رجیستری IMEI و شماره سریال دستگاه‌ها',
    description: 'ثبت، رهگیری و تخصیص شناسه IMEI گوشی‌های موبایل به سفارش‌ها.',
  },
  '/orders': {
    title: 'مدیریت سفارش‌ها و ارسال مرسولات',
    description: 'پردازش سفارش مشتریان، ثبت کد رهگیری مرسوله و تغییر وضعیت ارسال.',
  },
  '/payments': {
    title: 'مدیریت پرداخت‌ها و استرداد وجه',
    description: 'بررسی تراکنش‌های بانکی شاپرک، مغایرت‌گیری و ثبت استرداد.',
  },
  '/returns': {
    title: 'مرجوعی کالا (RMA)',
    description: 'بررسی درخواست‌های مرجوعی، تایید سلامت کالا و بازگشت موجودی.',
  },
  '/coupons': {
    title: 'کدهای تخفیف و کمپین‌های فروش',
    description: 'ایجاد و مدیریت کدهای تخفیف، محدودیت استفاده و اطلاع‌رسانی مشتریان.',
  },
  '/back-in-stock': {
    title: 'اطلاع‌رسانی موجودی کالا',
    description: 'مدیریت صف مشتریان منتظر موجود شدن گوشی‌های ناموجود.',
  },
  '/customers': {
    title: 'مشتریان و مدیریت سطوح دسترسی',
    description: 'مشاهده پرونده مشتریان، نقش‌های کاربری و مجوزهای مدیران.',
  },
  '/support': {
    title: 'پشتیبانی، نظرات کاربران و پرسش و پاسخ',
    description: 'پاسخگویی به تیکت‌ها، تایید دیدگاه‌های مشتریان و داده‌های Review Schema.',
  },
  '/reports': {
    title: 'گزارش‌های تحلیلی فروش و درآمد',
    description: 'تحلیل عملکرد فروش، دسته‌بندی‌های پرفروش و خروجی گزارش‌های مدیریتی.',
  },
  '/audit-logs': {
    title: 'گزارش رویدادها و امنیت سامانه',
    description: 'ردیابی تغییرات حساس، ورودها و فعالیت‌های مدیران سیستم.',
    noIndex: true,
  },
  '/settings': {
    title: 'تنظیمات فروشگاه، ارسال و امنیت',
    description: 'پیکربندی تنظیمات عمومی فروشگاه، روش‌های ارسال و امنیت حساب.',
    noIndex: true,
  },
  '/notifications': {
    title: 'مرکز اعلان‌ها و پیام‌رسانی',
    description: 'مشاهده و ارسال اعلان‌های سیستمی و پوش نوتیفیکیشن.',
    noIndex: true,
  },
};

function DefaultRouteSeo({
  pathname,
  isNotFound,
}: {
  pathname: string;
  isNotFound: boolean;
}) {
  const meta = isNotFound
    ? {
        title: 'صفحه مورد نظر یافت نشد (۴۰۴)',
        description: 'مسیر درخواستی یافت نشد یا به آدرس جدید منتقل شده است.',
        noIndex: true,
      }
    : ROUTE_SEO_META[pathname] ||
      (pathname.startsWith('/support') ||
      pathname === '/tickets' ||
      pathname === '/qa' ||
      pathname === '/reviews' ||
      pathname === '/newsletter'
        ? ROUTE_SEO_META['/support']
        : pathname === '/stock-notifications'
          ? ROUTE_SEO_META['/back-in-stock']
          : pathname === '/hero-slider'
            ? ROUTE_SEO_META['/home-slides']
            : {
                title: 'فروشگاه موبایل امیر',
                description: 'پنل مدیریت فروشگاه موبایل امیر و سئوی تخصصی کاتالوگ موبایل.',
              });

  const breadcrumbs = useMemo(() => buildAdminBreadcrumbs(pathname), [pathname]);

  usePageSeo({
    title: meta.title,
    description: meta.description,
    canonicalPath: pathname,
    noIndex: meta.noIndex,
    breadcrumbs,
  });

  return null;
}

function AppRoutes() {
  const { pathname, searchParams, navigate } = useRouter();
  const { refreshSession } = useAuth();
  const { redirects } = useSeo();

  useEffect(() => {
    const matched = matchRedirectRule(pathname, redirects);
    if (matched) {
      if (/^https?:\/\//i.test(matched.toPath)) {
        window.location.replace(matched.toPath);
      } else {
        navigate(matched.toPath, { replace: true });
      }
    }
  }, [navigate, pathname, redirects]);

  const productEditMatch = pathname.match(/^\/products\/([^/]+)\/edit$/);
  const brandDetailMatch = pathname.match(/^\/brands\/([^/]+)$/);
  const handlesOwnSeo = Boolean(
    brandDetailMatch ||
      pathname === '/products/new' ||
      pathname === '/products/edit' ||
      productEditMatch
  );

  let isNotFound = false;
  let screen = <DashboardPage />;
  if (pathname === '/login') {
    screen = <LoginPage />;
  } else {
    let content = <NotFoundPage />;
    if (pathname === '/') {
      content = <DashboardPage />;
    } else if (pathname === '/products') {
      content = <ProductsPage />;
    } else if (pathname === '/products/new') {
      content = <ProductEditorPage mode="create" />;
    } else if (pathname === '/products/edit') {
      content = (
        <ProductEditorPage mode="edit" productId={searchParams.get('id') || ''} />
      );
    } else if (productEditMatch) {
      content = (
        <ProductEditorPage
          mode="edit"
          productId={decodeURIComponent(productEditMatch[1])}
        />
      );
    } else if (brandDetailMatch) {
      content = <BrandDetailPage slug={decodeURIComponent(brandDetailMatch[1])} />;
    } else if (pathname === '/catalog' || pathname === '/brands') {
      content = <CatalogPage />;
    } else if (pathname === '/seo') {
      content = <SeoCenterPage />;
    } else if (pathname === '/inventory') {
      content = <InventoryPage />;
    } else if (pathname === '/imei') {
      content = <ImeiRegistryPage />;
    } else if (pathname === '/orders') {
      content = <OrdersPage />;
    } else if (pathname === '/payments') {
      content = <PaymentsPage />;
    } else if (pathname === '/returns') {
      content = <ReturnsPage />;
    } else if (pathname === '/coupons') {
      content = <CouponsPage />;
    } else if (pathname === '/back-in-stock' || pathname === '/stock-notifications') {
      content = <BackInStockPage />;
    } else if (pathname === '/customers') {
      content = <CustomersPage />;
    } else if (
      pathname === '/support' ||
      pathname === '/tickets' ||
      pathname === '/qa' ||
      pathname === '/reviews' ||
      pathname === '/newsletter'
    ) {
      content = <SupportHubPage />;
    } else if (pathname === '/home-slides' || pathname === '/hero-slider') {
      content = <HomeSlidesPage />;
    } else if (pathname === '/content') {
      content = <ContentHubPage />;
    } else if (pathname === '/reports') {
      content = <ReportsPage />;
    } else if (pathname === '/audit-logs') {
      content = <AuditLogsPage />;
    } else if (pathname === '/settings') {
      content = <SettingsPage />;
    } else if (pathname === '/notifications') {
      content = <NotificationsPage />;
    } else {
      isNotFound = true;
    }
    screen = <ProtectedRoute>{content}</ProtectedRoute>;
  }

  return (
    <ErrorBoundary
      resetKey={pathname}
      onReset={() => void refreshSession()}
      onGoToLogin={() => navigate('/login', { replace: true })}
    >
      {!handlesOwnSeo && <DefaultRouteSeo pathname={pathname} isNotFound={isNotFound} />}
      {screen}
    </ErrorBoundary>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <RouterProvider>
        <ToastProvider>
          <AuthProvider>
            <SeoProvider>
              <NotificationProvider>
                <AppRoutes />
                <ToastContainer />
              </NotificationProvider>
            </SeoProvider>
          </AuthProvider>
        </ToastProvider>
      </RouterProvider>
    </ErrorBoundary>
  );
}
