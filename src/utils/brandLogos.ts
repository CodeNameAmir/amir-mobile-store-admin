export const BUILT_IN_BRAND_KEYS = [
  'apple',
  'samsung',
  'xiaomi',
  'huawei',
  'honor',
  'anker',
  'motorola',
  'nothing',
  'qcy',
  'romoss',
  'topomax',
  'musicapollo',
  'sony',
  'baseus',
  'ugreen',
  'google',
] as const;

export type BuiltInBrandKey = (typeof BUILT_IN_BRAND_KEYS)[number];

export type BrandLogoSourceStatus = 'custom' | 'builtin' | 'none';

const BUILT_IN_BRAND_KEY_SET = new Set<string>(BUILT_IN_BRAND_KEYS);

export function normalizeBrandLogoKey(value?: string | null): string {
  if (!value) return '';
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
}

export function resolveBuiltInBrandKey(
  name?: string | null,
  slug?: string | null
): BuiltInBrandKey | null {
  for (const candidate of [name, slug]) {
    const normalized = normalizeBrandLogoKey(candidate);
    if (normalized && BUILT_IN_BRAND_KEY_SET.has(normalized)) {
      return normalized as BuiltInBrandKey;
    }
  }
  return null;
}

export function hasBuiltInBrandLogo(name?: string | null, slug?: string | null): boolean {
  return resolveBuiltInBrandKey(name, slug) !== null;
}

export function getBrandLogoStatus(
  logoUrl?: string | null,
  name?: string | null,
  slug?: string | null
): BrandLogoSourceStatus {
  if (logoUrl && logoUrl.trim()) {
    return 'custom';
  }
  if (hasBuiltInBrandLogo(name, slug)) {
    return 'builtin';
  }
  return 'none';
}
