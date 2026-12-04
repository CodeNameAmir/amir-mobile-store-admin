import { AuthProvider, useAuth } from './context/AuthContext';
import { NotificationProvider } from './context/NotificationContext';
import { ToastProvider } from './context/ToastContext';
import { RouterProvider, useRouter } from './router';
import { ProtectedRoute } from './components/layout/ProtectedRoute';
import { ToastContainer } from './components/ui/ToastContainer';
import { ErrorBoundary } from './components/ErrorBoundary';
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
import { NotFoundPage } from './pages/NotFoundPage';

function AppRoutes() {
  const { pathname, searchParams, navigate } = useRouter();
  const { refreshSession } = useAuth();

  let screen = <DashboardPage />;
  if (pathname === '/login') {
    screen = <LoginPage />;
  } else {
    let content = pathname === '/' ? <DashboardPage /> : <NotFoundPage />;
    const productEditMatch = pathname.match(/^\/products\/([^/]+)\/edit$/);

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
    } else if (pathname === '/catalog' || pathname === '/brands') {
      content = <CatalogPage />;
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
    }
    screen = <ProtectedRoute>{content}</ProtectedRoute>;
  }

  return (
    <ErrorBoundary
      resetKey={pathname}
      onReset={() => void refreshSession()}
      onGoToLogin={() => navigate('/login', { replace: true })}
    >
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
            <NotificationProvider>
              <AppRoutes />
              <ToastContainer />
            </NotificationProvider>
          </AuthProvider>
        </ToastProvider>
      </RouterProvider>
    </ErrorBoundary>
  );
}
