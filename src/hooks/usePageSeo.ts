import { useEffect } from 'react';
import { useSeo } from '../context/SeoContext';
import {
  buildBreadcrumbSchema,
  buildCanonicalUrl,
  buildOrganizationSchema,
  buildWebsiteSchema,
  formatTitleWithTemplate,
  type BreadcrumbItem,
} from '../utils/seo';

export interface PageSeoInput {
  title: string;
  description?: string;
  canonicalPath?: string;
  canonicalUrl?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  ogType?: 'website' | 'product' | 'article' | 'profile';
  twitterTitle?: string;
  twitterDescription?: string;
  noIndex?: boolean;
  breadcrumbs?: BreadcrumbItem[];
  schemas?: Array<Record<string, unknown>>;
}

function upsertMeta(selectorAttr: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined') return;
  const clean = content.trim();
  const existing = document.head.querySelector(`meta[${selectorAttr}="${key}"]`);
  if (!clean) {
    if (existing) existing.remove();
    return;
  }
  if (existing) {
    existing.setAttribute('content', clean);
    return;
  }
  const el = document.createElement('meta');
  el.setAttribute(selectorAttr, key);
  el.setAttribute('content', clean);
  document.head.appendChild(el);
}

function upsertLink(rel: string, href: string): void {
  if (typeof document === 'undefined') return;
  const existing = document.head.querySelector(`link[rel="${rel}"]`);
  if (!href.trim()) {
    if (existing) existing.remove();
    return;
  }
  if (existing) {
    existing.setAttribute('href', href.trim());
    return;
  }
  const el = document.createElement('link');
  el.setAttribute('rel', rel);
  el.setAttribute('href', href.trim());
  document.head.appendChild(el);
}

function injectTrackingScript(id: string, src: string | null, inlineCode?: string): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById(id)) return;
  const script = document.createElement('script');
  script.id = id;
  if (src) {
    script.async = true;
    script.src = src;
  }
  if (inlineCode) {
    script.textContent = inlineCode;
  }
  document.head.appendChild(script);
}

export function usePageSeo(input: PageSeoInput): void {
  const { seoConfig } = useSeo();

  const serializedBreadcrumbs = JSON.stringify(input.breadcrumbs || []);
  const serializedSchemas = JSON.stringify(input.schemas || []);

  useEffect(() => {
    if (typeof document === 'undefined') return;

    const fullTitle = formatTitleWithTemplate(
      input.title || seoConfig.defaultTitle,
      seoConfig.siteTitleTemplate
    );
    document.title = fullTitle;

    const description = (input.description || seoConfig.defaultDescription).trim();
    const canonical =
      input.canonicalUrl?.trim() ||
      buildCanonicalUrl(
        input.canonicalPath ||
          (typeof window !== 'undefined' ? window.location.pathname : '/'),
        seoConfig.canonicalBaseUrl
      );

    const ogTitle = (input.ogTitle || fullTitle).trim();
    const ogDescription = (input.ogDescription || description).trim();
    const ogImage = (input.ogImage || seoConfig.defaultOgImage).trim();
    const twitterTitle = (input.twitterTitle || ogTitle).trim();
    const twitterDescription = (input.twitterDescription || ogDescription).trim();

    const currentPath =
      input.canonicalPath ||
      (typeof window !== 'undefined' ? window.location.pathname : '/');
    const normalizedPath = currentPath.toLowerCase();
    const matchesNoindexList = seoConfig.noindexPaths.some((p) => {
      const cleanP = p.trim().toLowerCase();
      return cleanP && (normalizedPath === cleanP || normalizedPath.startsWith(`${cleanP}/`));
    });
    const shouldNoIndex = Boolean(
      input.noIndex || seoConfig.noindexAdminPanel || matchesNoindexList
    );

    upsertMeta('name', 'description', description);
    upsertMeta('name', 'robots', shouldNoIndex ? 'noindex, nofollow' : 'index, follow');
    upsertLink('canonical', canonical);

    // Open Graph
    upsertMeta('property', 'og:site_name', seoConfig.organization.nameFa || 'فروشگاه موبایل امیر');
    upsertMeta('property', 'og:locale', 'fa_IR');
    upsertMeta('property', 'og:type', input.ogType || 'website');
    upsertMeta('property', 'og:title', ogTitle);
    upsertMeta('property', 'og:description', ogDescription);
    upsertMeta('property', 'og:url', canonical);
    if (ogImage) {
      upsertMeta('property', 'og:image', ogImage);
    }

    // Twitter Card
    upsertMeta('name', 'twitter:card', seoConfig.twitterCardType || 'summary_large_image');
    if (seoConfig.twitterHandle.trim()) {
      upsertMeta('name', 'twitter:site', seoConfig.twitterHandle.trim());
    }
    upsertMeta('name', 'twitter:title', twitterTitle);
    upsertMeta('name', 'twitter:description', twitterDescription);
    if (ogImage) {
      upsertMeta('name', 'twitter:image', ogImage);
    }

    // Search Console & Bing Verification
    upsertMeta('name', 'google-site-verification', seoConfig.googleSiteVerification || '');
    upsertMeta('name', 'msvalidate.01', seoConfig.bingSiteVerification || '');

    // Structured Data (JSON-LD)
    const oldSchemas = document.head.querySelectorAll('script[data-ams-schema="true"]');
    oldSchemas.forEach((node) => node.remove());

    const schemaBlocks: Array<Record<string, unknown>> = [
      buildOrganizationSchema(seoConfig.organization),
      buildWebsiteSchema(seoConfig),
    ];

    const parsedBreadcrumbs = JSON.parse(serializedBreadcrumbs) as BreadcrumbItem[];
    if (parsedBreadcrumbs.length > 0) {
      schemaBlocks.push(buildBreadcrumbSchema(parsedBreadcrumbs, seoConfig.canonicalBaseUrl));
    }

    const parsedExtraSchemas = JSON.parse(serializedSchemas) as Array<Record<string, unknown>>;
    for (const s of parsedExtraSchemas) {
      if (s && typeof s === 'object') {
        schemaBlocks.push(s);
      }
    }

    for (const block of schemaBlocks) {
      const script = document.createElement('script');
      script.type = 'application/ld+json';
      script.setAttribute('data-ams-schema', 'true');
      script.textContent = JSON.stringify(block);
      document.head.appendChild(script);
    }
  }, [
    input.canonicalPath,
    input.canonicalUrl,
    input.description,
    input.noIndex,
    input.ogDescription,
    input.ogImage,
    input.ogTitle,
    input.ogType,
    input.title,
    input.twitterDescription,
    input.twitterTitle,
    seoConfig,
    serializedBreadcrumbs,
    serializedSchemas,
  ]);

  // Analytics & Tag Manager scripts (injected idempotently when valid IDs are configured)
  useEffect(() => {
    const ga4 = (seoConfig.ga4MeasurementId || '').trim();
    if (/^G-[A-Z0-9]{4,}$/i.test(ga4)) {
      injectTrackingScript(
        `ams-ga4-src-${ga4}`,
        `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4)}`
      );
      injectTrackingScript(
        `ams-ga4-init-${ga4}`,
        null,
        `window.dataLayer = window.dataLayer || []; function gtag(){dataLayer.push(arguments);} gtag('js', new Date()); gtag('config', '${ga4}');`
      );
    }

    const gtm = (seoConfig.gtmContainerId || '').trim();
    if (/^GTM-[A-Z0-9]{4,}$/i.test(gtm)) {
      injectTrackingScript(
        `ams-gtm-${gtm}`,
        null,
        `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${gtm}');`
      );
    }

    const clarity = (seoConfig.clarityProjectId || '').trim();
    if (/^[a-z0-9]{6,}$/i.test(clarity)) {
      injectTrackingScript(
        `ams-clarity-${clarity}`,
        null,
        `(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window, document, "clarity", "script", "${clarity}");`
      );
    }
  }, [seoConfig.clarityProjectId, seoConfig.ga4MeasurementId, seoConfig.gtmContainerId]);
}
