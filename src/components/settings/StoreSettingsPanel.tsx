import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Bell,
  Coins,
  CreditCard,
  Globe,
  LayoutTemplate,
  Phone,
  RefreshCw,
  RotateCcw,
  Save,
  Store,
} from 'lucide-react';
import { useRouter } from '../../router';
import { adminApi } from '../../services/adminApi';
import { ApiError, isEndpointUnsupportedError } from '../../services/apiClient';
import { useToast } from '../../context/ToastContext';
import type {
  StoreBannerItem,
  StoreProviderStatus,
  StoreSettings,
} from '../../types/admin';
import {
  createDefaultStoreProviderStatus,
  createDefaultStoreSettings,
  syncDerivedRootFields,
  validateStoreSettings,
  type StoreSettingsTabKey,
} from '../../utils/storeSettings';
import { toPersianDigits } from '../../utils/formatters';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { EndpointUnsupportedState, ErrorState, LoadingSkeleton } from '../ui/StateViews';
import { IdentityBrandingTab } from './tabs/IdentityBrandingTab';
import { ContactScheduleTab } from './tabs/ContactScheduleTab';
import { CurrencyTaxTab } from './tabs/CurrencyTaxTab';
import { CheckoutShippingTab } from './tabs/CheckoutShippingTab';
import { NotificationsGatewayTab } from './tabs/NotificationsGatewayTab';
import { HomepageBannersMenusFooterTab } from './tabs/HomepageBannersMenusFooterTab';
import { SeoMaintenanceMessagesTab } from './tabs/SeoMaintenanceMessagesTab';

interface SubTabDef {
  key: StoreSettingsTabKey;
  label: string;
  icon: typeof Store;
}

const STORE_SETTINGS_TABS: SubTabDef[] = [
  { key: 'identity', label: 'هویت و برندینگ', icon: Store },
  { key: 'contact', label: 'تماس، شبکه‌ها و ساعات کاری', icon: Phone },
  { key: 'currency', label: 'واحد پول و مالیات', icon: Coins },
  { key: 'checkout', label: 'پرداخت و ارسال', icon: CreditCard },
  { key: 'notifications', label: 'پیامک و ایمیل', icon: Bell },
  { key: 'storefront', label: 'صفحه اصلی، بنرها و فوتر', icon: LayoutTemplate },
  { key: 'seo_maintenance', label: 'سئو، تعمیر و پیام‌ها', icon: Globe },
];

function resolveInitialSection(sectionParam: string | null): StoreSettingsTabKey {
  const validKeys = new Set<StoreSettingsTabKey>(
    STORE_SETTINGS_TABS.map((t) => t.key)
  );
  if (sectionParam && validKeys.has(sectionParam as StoreSettingsTabKey)) {
    return sectionParam as StoreSettingsTabKey;
  }
  return 'identity';
}

export function StoreSettingsPanel() {
  const { searchParams } = useRouter();
  const { pushToast } = useToast();

  const [activeTab, setActiveTab] = useState<StoreSettingsTabKey>(() =>
    resolveInitialSection(searchParams.get('section'))
  );

  const [settings, setSettings] = useState<StoreSettings>(() =>
    createDefaultStoreSettings()
  );
  const [providerStatus, setProviderStatus] = useState<StoreProviderStatus>(() =>
    createDefaultStoreProviderStatus()
  );
  const [banners, setBanners] = useState<StoreBannerItem[]>([]);
  const [bannersLoading, setBannersLoading] = useState(false);
  const [bannersUnsupported, setBannersUnsupported] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [unsupported, setUnsupported] = useState(false);

  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
  const [tabErrors, setTabErrors] = useState<Record<StoreSettingsTabKey, number>>({
    identity: 0,
    contact: 0,
    currency: 0,
    checkout: 0,
    notifications: 0,
    storefront: 0,
    seo_maintenance: 0,
  });

  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    const param = searchParams.get('section');
    if (param) {
      setActiveTab(resolveInitialSection(param));
    }
  }, [searchParams]);

  const loadBanners = useCallback(async () => {
    setBannersLoading(true);
    setBannersUnsupported(false);
    try {
      const res = await adminApi.listStoreBanners();
      setBanners(res.banners);
    } catch (err) {
      if (isEndpointUnsupportedError(err)) {
        setBannersUnsupported(true);
      }
    } finally {
      setBannersLoading(false);
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    setUnsupported(false);
    try {
      const res = await adminApi.getGeneralStoreSettings();
      setSettings(syncDerivedRootFields(res.settings));
      setProviderStatus(res.providerStatus);
      setDirty(false);
      setValidationErrors({});
      setTabErrors({
        identity: 0,
        contact: 0,
        currency: 0,
        checkout: 0,
        notifications: 0,
        storefront: 0,
        seo_maintenance: 0,
      });
      void loadBanners();
    } catch (err) {
      if (isEndpointUnsupportedError(err)) {
        setUnsupported(true);
      } else {
        setError(
          err instanceof ApiError
            ? err.message
            : 'خطا در دریافت تنظیمات عمومی فروشگاه.'
        );
      }
    } finally {
      setLoading(false);
    }
  }, [loadBanners]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const updateSettingsSection = useCallback(
    <K extends keyof StoreSettings>(key: K, value: StoreSettings[K]) => {
      setSettings((prev) => syncDerivedRootFields({ ...prev, [key]: value }));
      setDirty(true);
    },
    []
  );

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const synced = syncDerivedRootFields(settings);
    const { errors, tabErrors: nextTabErrors } = validateStoreSettings(synced);
    setValidationErrors(errors);
    setTabErrors(nextTabErrors);

    const totalErrors = Object.keys(errors).length;
    if (totalErrors > 0) {
      if (nextTabErrors[activeTab] === 0) {
        const firstTabWithError = STORE_SETTINGS_TABS.find(
          (t) => nextTabErrors[t.key] > 0
        );
        if (firstTabWithError) {
          setActiveTab(firstTabWithError.key);
        }
      }
      pushToast({
        tone: 'error',
        title: 'لطفاً خطاهای فرم را اصلاح کنید',
        description: `${toPersianDigits(totalErrors)} مورد نیاز به بررسی یا اصلاح دارد.`,
      });
      return;
    }

    setSaving(true);
    try {
      const res = await adminApi.updateGeneralStoreSettings(synced);
      setSettings(syncDerivedRootFields(res.settings));
      setProviderStatus(res.providerStatus);
      setDirty(false);
      pushToast({
        tone: 'success',
        title: 'تنظیمات عمومی فروشگاه ذخیره شد',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'خطا در ذخیره تنظیمات فروشگاه',
        description: err instanceof ApiError ? err.message : 'لطفاً دوباره تلاش کنید.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmReset = async () => {
    setResetting(true);
    try {
      const res = await adminApi.resetGeneralStoreSettings();
      setSettings(syncDerivedRootFields(res.settings));
      setProviderStatus(res.providerStatus);
      setDirty(false);
      setValidationErrors({});
      setTabErrors({
        identity: 0,
        contact: 0,
        currency: 0,
        checkout: 0,
        notifications: 0,
        storefront: 0,
        seo_maintenance: 0,
      });
      setResetDialogOpen(false);
      pushToast({
        tone: 'success',
        title: 'تنظیمات فروشگاه به مقادیر پیش‌فرض بازنشانی شد',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'خطا در بازنشانی تنظیمات',
        description: err instanceof ApiError ? err.message : 'لطفاً دوباره تلاش کنید.',
      });
    } finally {
      setResetting(false);
    }
  };

  if (loading) {
    return (
      <Card padding="lg">
        <LoadingSkeleton rows={6} />
      </Card>
    );
  }

  if (unsupported) {
    return (
      <Card padding="lg">
        <EndpointUnsupportedState
          title="اندپوینت تنظیمات عمومی فروشگاه در سرور فعال نشده است"
          description="بخش ۲۶ تنظیمات جامع فروشگاه آماده اتصال است، اما مسیر GET /api/admin/settings هنوز در بک‌اند پیاده‌سازی نشده است."
          endpointHint="GET /api/admin/settings"
          onRetry={() => void loadAll()}
        />
      </Card>
    );
  }

  if (error) {
    return (
      <Card padding="lg">
        <ErrorState message={error} onRetry={() => void loadAll()} />
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {settings.maintenance.enabled && (
        <div className="p-3.5 rounded-xl bg-[#fef3f2] border border-[#fecaca] flex flex-wrap items-center justify-between gap-3 text-xs text-[#b42318]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
            <span>
              هشدار: حالت تعمیر و نگهداری (Maintenance Mode) فروشگاه هم‌اکنون فعال است و ویترین در دسترس مشتریان عادی نیست.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('seo_maintenance')}
            className="text-xs font-semibold underline hover:no-underline"
          >
            مشاهده تنظیمات تعمیر و نگهداری
          </button>
        </div>
      )}

      <Card padding="lg">
        <form onSubmit={handleSave} className="space-y-6">
          {/* Header & Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-black/[0.06]">
            <div className="flex items-center gap-2.5">
              <Store className="h-4 w-4 text-[#52565e]" strokeWidth={1.5} aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold text-[#111315]">
                  تنظیمات عمومی فروشگاه
                </h2>
                <p className="mt-0.5 text-xs text-[#52565e]">
                  مدیریت یکپارچه هویت، تماس، واحد پول و مالیات، پرداخت و ارسال، پیامک و ایمیل، چیدمان صفحه اصلی و پیام‌ها
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {dirty && (
                <span className="text-[11px] font-medium text-[#b45309] ml-1">
                  تغییرات ذخیره‌نشده
                </span>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void loadAll()}
                icon={<RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
              >
                بارگذاری مجدد
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setResetDialogOpen(true)}
                icon={<RotateCcw className="h-3.5 w-3.5 text-[#b42318]" strokeWidth={1.5} aria-hidden="true" />}
              >
                بازنشانی به پیش‌فرض
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                loading={saving}
                icon={<Save className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
              >
                ذخیره تنظیمات
              </Button>
            </div>
          </div>

          {/* 7 Sub-Tabs */}
          <div
            className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#f1f2f4] border border-black/[0.06]"
            role="tablist"
            aria-label="زیربخش‌های تنظیمات عمومی فروشگاه"
          >
            {STORE_SETTINGS_TABS.map((tab) => {
              const Icon = tab.icon;
              const isSelected = activeTab === tab.key;
              const errCount = tabErrors[tab.key] || 0;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveTab(tab.key)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'bg-white text-[#111315] shadow-[0_1px_2px_rgba(17,19,21,0.06)] font-semibold'
                      : 'text-[#52565e] hover:text-[#111315]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  <span>{tab.label}</span>
                  {errCount > 0 && (
                    <span className="text-[10px] font-mono text-[#b42318] tabular-nums-fa">
                      ({toPersianDigits(errCount)})
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Active Sub-Tab Body */}
          <div>
            {activeTab === 'identity' && (
              <IdentityBrandingTab
                identity={settings.identity}
                errors={validationErrors}
                onChange={(next) => updateSettingsSection('identity', next)}
              />
            )}

            {activeTab === 'contact' && (
              <ContactScheduleTab
                contact={settings.contact}
                schedule={settings.schedule}
                errors={validationErrors}
                onContactChange={(next) => updateSettingsSection('contact', next)}
                onScheduleChange={(next) => updateSettingsSection('schedule', next)}
              />
            )}

            {activeTab === 'currency' && (
              <CurrencyTaxTab
                currencyAndTax={settings.currencyAndTax}
                errors={validationErrors}
                onChange={(next) => updateSettingsSection('currencyAndTax', next)}
              />
            )}

            {activeTab === 'checkout' && (
              <CheckoutShippingTab
                checkout={settings.checkout}
                errors={validationErrors}
                onChange={(next) => updateSettingsSection('checkout', next)}
              />
            )}

            {activeTab === 'notifications' && (
              <NotificationsGatewayTab
                notifications={settings.notifications}
                providerStatus={providerStatus}
                storeName={settings.identity.storeName}
                errors={validationErrors}
                onChange={(next) => updateSettingsSection('notifications', next)}
              />
            )}

            {activeTab === 'storefront' && (
              <HomepageBannersMenusFooterTab
                homepage={settings.homepage}
                menus={settings.menus}
                footer={settings.footer}
                banners={banners}
                bannersLoading={bannersLoading}
                bannersUnsupported={bannersUnsupported}
                errors={validationErrors}
                onHomepageChange={(next) => updateSettingsSection('homepage', next)}
                onMenusChange={(next) => updateSettingsSection('menus', next)}
                onFooterChange={(next) => updateSettingsSection('footer', next)}
                onBannersChange={setBanners}
              />
            )}

            {activeTab === 'seo_maintenance' && (
              <SeoMaintenanceMessagesTab
                maintenance={settings.maintenance}
                messages={settings.messages}
                heroAutoplaySeconds={settings.homepage.heroAutoplaySeconds}
                errors={validationErrors}
                onMaintenanceChange={(next) => updateSettingsSection('maintenance', next)}
                onMessagesChange={(next) => updateSettingsSection('messages', next)}
              />
            )}
          </div>

          {/* Bottom Save Bar */}
          <div className="pt-4 border-t border-black/[0.06] flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] text-[#52565e] tabular-nums-fa">
              فیلدهای همگام: تلفن پشتیبانی (<span className="font-mono" dir="ltr">{settings.supportPhone || '—'}</span>) · ارسال رایگان (<span className="font-mono">{toPersianDigits(settings.freeShippingThreshold ?? settings.checkout.freeShippingThreshold)}</span> تومان)
            </span>
            <Button
              type="submit"
              variant="primary"
              loading={saving}
              icon={<Save className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />}
            >
              ذخیره تنظیمات فروشگاه
            </Button>
          </div>
        </form>
      </Card>

      {/* Two-step In-Page Reset Confirmation */}
      <ConfirmDialog
        open={resetDialogOpen}
        onClose={() => !resetting && setResetDialogOpen(false)}
        onConfirm={() => void handleConfirmReset()}
        loading={resetting}
        title="بازنشانی تنظیمات عمومی فروشگاه"
        description="تمامی تنظیمات هویت، تماس، ساعت کاری، مالیات، پرداخت، پیامک، منوها و پیام‌های فروشگاه به مقادیر پیش‌فرض کارخانه بازگردانده می‌شوند. آیا از ادامه مطمئن هستید؟"
        confirmLabel="تایید و بازنشانی"
        tone="danger"
      />
    </div>
  );
}
