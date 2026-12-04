import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from './AuthContext';
import { adminApi } from '../services/adminApi';
import { isEndpointUnsupportedError } from '../services/apiClient';
import {
  createDefaultRobotsTxt,
  createDefaultSeoGlobalConfig,
  generateSitemapXml,
} from '../utils/seo';
import type {
  BrandItem,
  CategoryItem,
  CmsPost,
  Product,
  SeoGlobalConfig,
  SeoRedirectRule,
} from '../types/admin';

const SEO_CONFIG_STORAGE_KEY = 'ams_seo_config_v1';
const SEO_REDIRECTS_STORAGE_KEY = 'ams_seo_redirects_v1';
const SEO_SITEMAP_STORAGE_KEY = 'ams_seo_sitemap_v1';

const STORE_SETTING_KEY_SEO = 'seo_global_config';
const STORE_SETTING_KEY_REDIRECTS = 'seo_redirects';

function mergeSeoConfig(raw: unknown): SeoGlobalConfig {
  const defaults = createDefaultSeoGlobalConfig();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Record<string, unknown>;
  const rawOrg =
    obj.organization && typeof obj.organization === 'object'
      ? (obj.organization as Record<string, unknown>)
      : {};
  return {
    ...defaults,
    ...(typeof obj.siteTitleTemplate === 'string' && obj.siteTitleTemplate.trim()
      ? { siteTitleTemplate: obj.siteTitleTemplate }
      : {}),
    ...(typeof obj.defaultTitle === 'string' && obj.defaultTitle.trim()
      ? { defaultTitle: obj.defaultTitle }
      : {}),
    ...(typeof obj.defaultDescription === 'string' && obj.defaultDescription.trim()
      ? { defaultDescription: obj.defaultDescription }
      : {}),
    ...(typeof obj.canonicalBaseUrl === 'string' && obj.canonicalBaseUrl.trim()
      ? { canonicalBaseUrl: obj.canonicalBaseUrl }
      : {}),
    ...(typeof obj.defaultOgImage === 'string' ? { defaultOgImage: obj.defaultOgImage } : {}),
    ...(typeof obj.twitterHandle === 'string' ? { twitterHandle: obj.twitterHandle } : {}),
    ...(obj.twitterCardType === 'summary' || obj.twitterCardType === 'summary_large_image'
      ? { twitterCardType: obj.twitterCardType }
      : {}),
    ...(Array.isArray(obj.noindexPaths)
      ? { noindexPaths: obj.noindexPaths.map((p) => String(p).trim()).filter(Boolean) }
      : {}),
    ...(typeof obj.noindexAdminPanel === 'boolean'
      ? { noindexAdminPanel: obj.noindexAdminPanel }
      : {}),
    ...(typeof obj.googleSiteVerification === 'string'
      ? { googleSiteVerification: obj.googleSiteVerification }
      : {}),
    ...(typeof obj.bingSiteVerification === 'string'
      ? { bingSiteVerification: obj.bingSiteVerification }
      : {}),
    ...(typeof obj.ga4MeasurementId === 'string'
      ? { ga4MeasurementId: obj.ga4MeasurementId }
      : {}),
    ...(typeof obj.gtmContainerId === 'string' ? { gtmContainerId: obj.gtmContainerId } : {}),
    ...(typeof obj.clarityProjectId === 'string'
      ? { clarityProjectId: obj.clarityProjectId }
      : {}),
    ...(typeof obj.robotsTxt === 'string' && obj.robotsTxt.trim()
      ? { robotsTxt: obj.robotsTxt }
      : { robotsTxt: createDefaultRobotsTxt(defaults.canonicalBaseUrl) }),
    ...(typeof obj.updatedAt === 'string' ? { updatedAt: obj.updatedAt } : {}),
    organization: {
      ...defaults.organization,
      ...(typeof rawOrg.nameFa === 'string' ? { nameFa: rawOrg.nameFa } : {}),
      ...(typeof rawOrg.legalName === 'string' ? { legalName: rawOrg.legalName } : {}),
      ...(typeof rawOrg.url === 'string' ? { url: rawOrg.url } : {}),
      ...(typeof rawOrg.logoUrl === 'string' ? { logoUrl: rawOrg.logoUrl } : {}),
      ...(typeof rawOrg.phone === 'string' ? { phone: rawOrg.phone } : {}),
      ...(typeof rawOrg.email === 'string' ? { email: rawOrg.email } : {}),
      ...(typeof rawOrg.addressFa === 'string' ? { addressFa: rawOrg.addressFa } : {}),
      ...(typeof rawOrg.city === 'string' ? { city: rawOrg.city } : {}),
      ...(typeof rawOrg.countryCode === 'string' ? { countryCode: rawOrg.countryCode } : {}),
      ...(typeof rawOrg.postalCode === 'string' ? { postalCode: rawOrg.postalCode } : {}),
      ...(Array.isArray(rawOrg.sameAs)
        ? { sameAs: rawOrg.sameAs.map((s) => String(s).trim()).filter(Boolean) }
        : {}),
    },
  };
}

function normalizeRedirectsList(raw: unknown): SeoRedirectRule[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item, idx): SeoRedirectRule | null => {
      if (!item || typeof item !== 'object') return null;
      const obj = item as Record<string, unknown>;
      const fromPath = String(obj.fromPath || '').trim();
      const toPath = String(obj.toPath || '').trim();
      if (!fromPath || !toPath) return null;
      return {
        id: String(obj.id || `redir-${idx + 1}`),
        fromPath: fromPath.startsWith('/') ? fromPath : `/${fromPath}`,
        toPath: toPath.startsWith('/') || /^https?:\/\//i.test(toPath) ? toPath : `/${toPath}`,
        statusCode: obj.statusCode === 302 ? 302 : 301,
        isActive: obj.isActive !== false,
        ...(typeof obj.note === 'string' && obj.note ? { note: obj.note } : {}),
        ...(typeof obj.createdAt === 'string' ? { createdAt: obj.createdAt } : {}),
      };
    })
    .filter((r): r is SeoRedirectRule => r !== null);
}

function readLocalJson<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeLocalJson(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export interface SitemapSyncResult {
  sitemapXml: string;
  urlCount: number;
}

interface SeoContextValue {
  seoConfig: SeoGlobalConfig;
  redirects: SeoRedirectRule[];
  sitemapXml: string;
  loading: boolean;
  saving: boolean;
  lastSyncedAt: string | null;
  refreshSeoSettings: () => Promise<void>;
  updateSeoConfig: (
    next: SeoGlobalConfig | ((prev: SeoGlobalConfig) => SeoGlobalConfig)
  ) => Promise<void>;
  saveRedirects: (rules: SeoRedirectRule[]) => Promise<void>;
  generateAndSyncSitemap: () => Promise<SitemapSyncResult>;
}

const SeoContext = createContext<SeoContextValue | null>(null);

export function SeoProvider({ children }: { children: ReactNode }) {
  const { status, isAdmin, user } = useAuth();
  const isAuthenticated = status === 'authenticated' && isAdmin;

  const [seoConfig, setSeoConfig] = useState<SeoGlobalConfig>(() =>
    mergeSeoConfig(readLocalJson(SEO_CONFIG_STORAGE_KEY))
  );
  const [redirects, setRedirects] = useState<SeoRedirectRule[]>(() =>
    normalizeRedirectsList(readLocalJson(SEO_REDIRECTS_STORAGE_KEY))
  );
  const [sitemapXml, setSitemapXml] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem(SEO_SITEMAP_STORAGE_KEY);
      if (saved && saved.includes('<urlset')) return saved;
    }
    return generateSitemapXml({ baseUrl: createDefaultSeoGlobalConfig().canonicalBaseUrl });
  });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const syncArtifactsSilently = useCallback(
    async (payload: {
      robotsTxt?: string;
      sitemapXml?: string;
      redirects?: SeoRedirectRule[];
    }) => {
      try {
        await adminApi.syncLocalSeoArtifacts(payload);
        setLastSyncedAt(new Date().toISOString());
      } catch {
        // Non-blocking sync to local Express runtime
      }
    },
    []
  );

  const refreshSeoSettings = useCallback(async () => {
    if (!isAuthenticated || user?.role !== 'admin') return;
    setLoading(true);
    try {
      const res = await adminApi.listStoreSettings();
      const map = new Map(res.settings.map((s) => [s.key, s.value]));
      const remoteConfig = map.get(STORE_SETTING_KEY_SEO);
      const remoteRedirects = map.get(STORE_SETTING_KEY_REDIRECTS);

      if (remoteConfig) {
        const merged = mergeSeoConfig(remoteConfig);
        setSeoConfig(merged);
        writeLocalJson(SEO_CONFIG_STORAGE_KEY, merged);
        void syncArtifactsSilently({ robotsTxt: merged.robotsTxt });
      }
      if (remoteRedirects) {
        const normalized = normalizeRedirectsList(remoteRedirects);
        setRedirects(normalized);
        writeLocalJson(SEO_REDIRECTS_STORAGE_KEY, normalized);
        void syncArtifactsSilently({ redirects: normalized });
      }
    } catch {
      // Fall back silently to cached localStorage config
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, syncArtifactsSilently, user?.role]);

  useEffect(() => {
    if (isAuthenticated && user?.role === 'admin') {
      void refreshSeoSettings();
    }
  }, [isAuthenticated, refreshSeoSettings, user?.role]);

  const persistStoreSettingsSafe = useCallback(
    async (settings: Array<{ key: string; value: unknown }>) => {
      if (!isAuthenticated || user?.role !== 'admin') return;
      try {
        await adminApi.saveStoreSettings(settings);
      } catch (err) {
        if (!isEndpointUnsupportedError(err)) {
          throw err;
        }
      }
    },
    [isAuthenticated, user?.role]
  );

  const updateSeoConfig = useCallback(
    async (next: SeoGlobalConfig | ((prev: SeoGlobalConfig) => SeoGlobalConfig)) => {
      setSaving(true);
      try {
        const resolved = mergeSeoConfig(typeof next === 'function' ? next(seoConfig) : next);
        resolved.updatedAt = new Date().toISOString();
        setSeoConfig(resolved);
        writeLocalJson(SEO_CONFIG_STORAGE_KEY, resolved);
        await persistStoreSettingsSafe([{ key: STORE_SETTING_KEY_SEO, value: resolved }]);
        await syncArtifactsSilently({ robotsTxt: resolved.robotsTxt });
      } finally {
        setSaving(false);
      }
    },
    [persistStoreSettingsSafe, seoConfig, syncArtifactsSilently]
  );

  const saveRedirects = useCallback(
    async (rules: SeoRedirectRule[]) => {
      setSaving(true);
      try {
        const normalized = normalizeRedirectsList(rules);
        setRedirects(normalized);
        writeLocalJson(SEO_REDIRECTS_STORAGE_KEY, normalized);
        await persistStoreSettingsSafe([{ key: STORE_SETTING_KEY_REDIRECTS, value: normalized }]);
        await syncArtifactsSilently({ redirects: normalized });
      } finally {
        setSaving(false);
      }
    },
    [persistStoreSettingsSafe, syncArtifactsSilently]
  );

  const generateAndSyncSitemap = useCallback(async (): Promise<SitemapSyncResult> => {
    setSaving(true);
    try {
      const [productsRes, categoriesRes, brandsRes, postsRes] = await Promise.allSettled([
        adminApi.listProducts({ page: 1, pageSize: 200 }),
        adminApi.listCategories(),
        adminApi.listBrands(),
        adminApi.listCmsPosts(),
      ]);

      const products: Product[] =
        productsRes.status === 'fulfilled' ? productsRes.value.items : [];
      const categories: CategoryItem[] =
        categoriesRes.status === 'fulfilled' ? categoriesRes.value.categories : [];
      const brands: BrandItem[] =
        brandsRes.status === 'fulfilled' ? brandsRes.value.brands : [];
      const posts: CmsPost[] = postsRes.status === 'fulfilled' ? postsRes.value.posts : [];

      const xml = generateSitemapXml({
        baseUrl: seoConfig.canonicalBaseUrl,
        products,
        categories,
        brands,
        posts,
        noindexPaths: seoConfig.noindexPaths,
      });

      setSitemapXml(xml);
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(SEO_SITEMAP_STORAGE_KEY, xml);
        } catch {
          // Ignore storage quota
        }
      }
      await syncArtifactsSilently({ sitemapXml: xml });
      const urlCount = (xml.match(/<url>/g) || []).length;
      return { sitemapXml: xml, urlCount };
    } finally {
      setSaving(false);
    }
  }, [seoConfig.canonicalBaseUrl, seoConfig.noindexPaths, syncArtifactsSilently]);

  const value = useMemo<SeoContextValue>(
    () => ({
      seoConfig,
      redirects,
      sitemapXml,
      loading,
      saving,
      lastSyncedAt,
      refreshSeoSettings,
      updateSeoConfig,
      saveRedirects,
      generateAndSyncSitemap,
    }),
    [
      generateAndSyncSitemap,
      lastSyncedAt,
      loading,
      redirects,
      refreshSeoSettings,
      saveRedirects,
      saving,
      seoConfig,
      sitemapXml,
      updateSeoConfig,
    ]
  );

  return <SeoContext.Provider value={value}>{children}</SeoContext.Provider>;
}

export function useSeo(): SeoContextValue {
  const ctx = useContext(SeoContext);
  if (!ctx) {
    throw new Error('useSeo must be used within SeoProvider');
  }
  return ctx;
}
