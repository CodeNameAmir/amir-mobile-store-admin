import { useEffect, useState } from 'react';
import type {
  ShippingMethod,
  StorePaymentMethodConfig,
  StoreShippingMethodConfig,
} from '../types/admin';
import { adminApi } from '../services/adminApi';
import { fetchWithDedupe, getCachedValue } from '../services/adminCache';
import { createDefaultStoreSettings } from '../utils/storeSettings';

export interface StoreCheckoutMethodsState {
  shippingMethods: StoreShippingMethodConfig[];
  paymentMethods: StorePaymentMethodConfig[];
}

const CACHE_KEY = 'store-settings:checkout-methods';

function mergeShippingMethods(
  fromSettings: StoreShippingMethodConfig[],
  fromShippingEndpoint: ShippingMethod[]
): StoreShippingMethodConfig[] {
  const byCode = new Map<string, StoreShippingMethodConfig>();
  for (const sm of fromSettings) {
    const key = sm.code.trim().toLowerCase();
    if (key) byCode.set(key, sm);
  }
  for (const sm of fromShippingEndpoint) {
    const key = sm.code.trim().toLowerCase();
    if (!key || byCode.has(key)) continue;
    const isStandardCarrier =
      key.includes('tipax') || key.includes('pishtaz') || key.includes('post');
    byCode.set(key, {
      id: sm.id,
      code: sm.code,
      label: sm.nameFa,
      description: sm.descriptionFa || '',
      deliverySlot: sm.isExpress && !isStandardCarrier ? 'express' : 'standard',
      baseCostToman: sm.baseCostToman,
      freeAboveToman: sm.freeAboveToman ?? null,
      estimatedDays: sm.estimatedDays || '',
      tehranOnly:
        sm.supportedCities.length > 0 &&
        sm.supportedCities.every((c) => c.includes('تهران') || c.toLowerCase().includes('tehran')),
      isActive: sm.isActive,
      sortOrder: sm.sortOrder,
    });
  }
  return Array.from(byCode.values()).sort((a, b) => a.sortOrder - b.sortOrder);
}

export function useStoreCheckoutMethods(enabled = true): StoreCheckoutMethodsState {
  const defaults = createDefaultStoreSettings().checkout;
  const [state, setState] = useState<StoreCheckoutMethodsState>(() => {
    const cached = getCachedValue<StoreCheckoutMethodsState>(CACHE_KEY);
    if (cached) return cached.data;
    return {
      shippingMethods: defaults.shippingMethods,
      paymentMethods: defaults.paymentMethods,
    };
  });

  useEffect(() => {
    if (!enabled) return;
    const cached = getCachedValue<StoreCheckoutMethodsState>(CACHE_KEY);
    if (cached?.isFresh) {
      setState(cached.data);
      return;
    }

    let active = true;
    void fetchWithDedupe<StoreCheckoutMethodsState>(CACHE_KEY, async () => {
      const [settingsRes, shippingRes] = await Promise.allSettled([
        adminApi.getGeneralStoreSettings(),
        adminApi.listShippingMethods(),
      ]);

      const settingsCheckout =
        settingsRes.status === 'fulfilled'
          ? settingsRes.value.settings.checkout
          : defaults;

      const endpointMethods =
        shippingRes.status === 'fulfilled'
          ? shippingRes.value.shippingMethods
          : [];

      return {
        shippingMethods: mergeShippingMethods(
          settingsCheckout.shippingMethods,
          endpointMethods
        ),
        paymentMethods: settingsCheckout.paymentMethods,
      };
    })
      .then((resolved) => {
        if (active) setState(resolved);
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  return state;
}
