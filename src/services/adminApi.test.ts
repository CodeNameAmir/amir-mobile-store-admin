import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiError } from './apiClient';
import { adminApi } from './adminApi';
import { clearAllAdminCache, getCachedValue, setCachedValue } from './adminCache';

test('adminApi.updateProductStock falls back from /stock 404 to PATCH /products/:id and invalidates caches', async () => {
  clearAllAdminCache();
  setCachedValue('products:list::all:all:all:newest:1:5', { items: [], total: 0, totalPages: 1 });

  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method?: string; body?: BodyInit | null }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    calls.push({ url, method: init?.method, body: init?.body });

    if (url.endsWith('/api/admin/products/iphone-16/stock') && init?.method === 'PATCH') {
      return new Response(JSON.stringify({ error: 'Not Found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.endsWith('/api/admin/products/iphone-16') && init?.method === 'PATCH') {
      return new Response(
        JSON.stringify({
          product: { id: 'iphone-16', nameFa: 'آیفون ۱۶', stockCount: 14, inStock: true },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response('{}', { status: 500 });
  }) as typeof fetch;

  try {
    const res = await adminApi.updateProductStock('iphone-16', {
      stockCount: 14,
      inStock: true,
    });
    assert.equal(calls.length, 2);
    assert.match(calls[0].url, /\/api\/admin\/products\/iphone-16\/stock$/);
    assert.match(calls[1].url, /\/api\/admin\/products\/iphone-16$/);
    assert.equal(res.product?.stockCount, 14);
    assert.equal(getCachedValue('products:list::all:all:all:newest:1:5'), null);
  } finally {
    globalThis.fetch = originalFetch;
    clearAllAdminCache();
  }
});

test('adminApi.updateOrder strips # and falls back across 404 routes to orderId or /status and supports minimal ack', async () => {
  clearAllAdminCache();
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method?: string }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    calls.push({ url, method: init?.method });

    // Simulate backend only implementing PATCH /api/admin/orders/:id/status returning { ok: true }
    if (url.endsWith('/api/admin/orders/ord-uuid-99/status') && init?.method === 'PATCH') {
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Route not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    const res = await adminApi.updateOrder(
      '#AMIR-1042',
      { status: 'shipped', adminNote: 'ارسال شد' },
      'ord-uuid-99'
    );
    assert.equal(res.order, null);
    assert.deepEqual(
      calls.map((c) => `${c.method} ${new URL(c.url, 'http://localhost').pathname}`),
      [
        'PATCH /api/admin/orders/AMIR-1042',
        'PATCH /api/admin/orders/AMIR-1042/status',
        'PATCH /api/admin/orders/ord-uuid-99',
        'PATCH /api/admin/orders/ord-uuid-99/status',
      ]
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('adminApi.updateOrder stops immediately on non-404 errors (e.g., 400 validation error)', async () => {
  const originalFetch = globalThis.fetch;
  let count = 0;

  globalThis.fetch = (async () => {
    count += 1;
    return new Response(JSON.stringify({ error: 'وضعیت سفارش نامعتبر است' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    await assert.rejects(
      () => adminApi.updateOrder('AMIR-1042', { status: 'delivered' }, 'ord-uuid-99'),
      (err: unknown) => err instanceof ApiError && err.status === 400
    );
    assert.equal(count, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('adminApi.getProduct falls back to listProducts when GET /products/:id returns 404', async () => {
  const originalFetch = globalThis.fetch;
  const calls: string[] = [];

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input.toString();
    calls.push(url);
    const pathname = new URL(url, 'http://localhost').pathname;

    if (pathname === '/api/admin/products/galaxy-s25') {
      return new Response(JSON.stringify({ error: 'Not Found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (pathname === '/api/admin/products') {
      return new Response(
        JSON.stringify({
          products: [
            {
              id: 'galaxy-s25',
              slug: 'galaxy-s25',
              nameFa: 'گلکسی S25',
              nameEn: 'Samsung Galaxy S25',
              brand: 'Samsung',
              category: 'phones',
              price: 55000000,
              stockCount: 8,
              inStock: true,
            },
          ],
          total: 1,
          page: 1,
          pageSize: 50,
          totalPages: 1,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response('{}', { status: 500 });
  }) as typeof fetch;

  try {
    const res = await adminApi.getProduct('galaxy-s25');
    assert.equal(res.product.id, 'galaxy-s25');
    assert.equal(res.product.nameFa, 'گلکسی S25');
    assert.equal(calls.length, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('adminApi V3 catalog, attributes, variants, warehouse movements (including 409 Conflict), and roles send credentials: include', async () => {
  clearAllAdminCache();
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method?: string; credentials?: RequestCredentials; body?: string }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    const pathname = new URL(url, 'http://localhost').pathname;
    calls.push({
      url,
      method: init?.method || 'GET',
      credentials: init?.credentials,
      body: typeof init?.body === 'string' ? init.body : undefined,
    });

    if (pathname === '/api/admin/categories') {
      return new Response(
        JSON.stringify({ categories: [{ id: 'c1', label: 'موبایل', slug: 'phones', sortOrder: 1 }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (pathname === '/api/admin/brands' && init?.method === 'POST') {
      return new Response(
        JSON.stringify({ brand: { id: 'b1', name: 'Apple', labelFa: 'اپل', slug: 'apple' } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (pathname === '/api/admin/warranties' && init?.method === 'POST') {
      return new Response(
        JSON.stringify({ warranty: { id: 'w1', providerName: 'امیر سرویس', durationMonths: 18 } }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (pathname === '/api/admin/products/p1/attributes' && init?.method === 'PUT') {
      return new Response(
        JSON.stringify({ attributeValues: [{ attributeId: 'a1', valueText: 'AMOLED' }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (pathname === '/api/admin/products/p1/variants' && init?.method === 'POST') {
      return new Response(
        JSON.stringify({ variant: { id: 'v1', sku: 'APL-16-ZAA', priceToman: 90000000 } }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (pathname === '/api/admin/stock-movements' && init?.method === 'POST') {
      return new Response(
        JSON.stringify({ error: 'موجودی انبار پس از این خروج منفی می‌شود و امکان ثبت وجود ندارد.' }),
        { status: 409, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (pathname === '/api/admin/roles') {
      return new Response(
        JSON.stringify({ roles: [{ id: 'r1', name: 'admin', titleFa: 'مدیر کل', description: 'دسترسی کامل', isSystem: true }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response('{}', { status: 404 });
  }) as typeof fetch;

  try {
    const cats = await adminApi.listCategories();
    assert.equal(cats.categories.length, 1);

    const savedBrand = await adminApi.saveBrand({
      id: 'b1',
      name: 'Apple',
      labelFa: 'اپل',
      slug: 'apple',
      logoUrl: '',
      websiteUrl: '',
      sortOrder: 1,
      isFeatured: true,
      isActive: true,
    });
    assert.equal(savedBrand.brand.id, 'b1');

    const war = await adminApi.createWarranty({
      providerName: 'امیر سرویس',
      durationMonths: 18,
      coverageFa: 'کامل',
      termsUrl: '',
      isActive: true,
    });
    assert.equal(war.warranty.durationMonths, 18);

    const attrs = await adminApi.updateProductAttributes('p1', [
      { attributeId: 'a1', valueText: 'AMOLED' },
    ]);
    assert.equal(attrs.attributeValues[0].valueText, 'AMOLED');

    const variant = await adminApi.createProductVariant('p1', {
      sku: 'APL-16-ZAA',
      barcode: '',
      partNumber: 'ZA/A',
      colorNameFa: 'مشکی',
      colorNameEn: 'Black',
      colorHex: '#000000',
      storage: '256GB',
      ram: '8GB',
      simType: 'دو سیم‌کارت',
      warrantyId: 'w1',
      priceToman: 90000000,
      originalPriceToman: null,
      costPriceToman: 80000000,
      isPublished: true,
    });
    assert.equal(variant.variant.sku, 'APL-16-ZAA');

    await assert.rejects(
      () =>
        adminApi.createStockMovement({
          warehouseId: 'wh1',
          variantId: 'v1',
          movementType: 'order_sale',
          quantityChange: -99,
          idempotencyKey: 'key-123',
        }),
      (err: unknown) =>
        err instanceof ApiError &&
        err.status === 409 &&
        err.message === 'موجودی انبار پس از این خروج منفی می‌شود و امکان ثبت وجود ندارد.'
    );

    const roles = await adminApi.listRoles();
    assert.equal(roles.roles[0].titleFa, 'مدیر کل');

    assert.ok(calls.every((c) => c.credentials === 'include'));
  } finally {
    globalThis.fetch = originalFetch;
    clearAllAdminCache();
  }
});

test('adminApi.loginWithPassword supports username login with credentials: include and 400 email-field fallback', async () => {
  const originalFetch = globalThis.fetch;
  const requests: Array<{ body: Record<string, unknown>; credentials?: RequestCredentials }> = [];

  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
    requests.push({ body, credentials: init?.credentials });

    if (!body.email) {
      return new Response(JSON.stringify({ error: 'ایمیل الزامی است' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(
      JSON.stringify({
        authenticated: true,
        user: {
          id: 'u-1',
          email: 'amir.mohammad.salimi.helli@gmail.com',
          username: 'CodeNameAmir',
          fullName: 'امیر محمد سلیمی',
          role: 'admin',
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  try {
    const res = await adminApi.loginWithPassword({
      identifier: 'CodeNameAmir',
      username: 'CodeNameAmir',
      password: 'SecretPassword123',
    });
    assert.equal(res.authenticated, true);
    assert.equal(res.user?.username, 'CodeNameAmir');
    assert.equal(requests.length, 2);
    assert.equal(requests[0].body.username, 'CodeNameAmir');
    assert.equal(requests[1].body.email, 'CodeNameAmir');
    assert.ok(requests.every((r) => r.credentials === 'include'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('adminApi covers coupons, tickets, reviews, newsletter subscribers, and store_settings with credentials: include and route fallbacks', async () => {
  clearAllAdminCache();
  const originalFetch = globalThis.fetch;
  const calls: Array<{ pathname: string; method: string; credentials?: RequestCredentials }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    const pathname = new URL(url, 'http://localhost').pathname;
    const method = init?.method || 'GET';
    calls.push({ pathname, method, credentials: init?.credentials });

    if (pathname === '/api/admin/coupons' && method === 'GET') {
      return new Response(
        JSON.stringify({ coupons: [{ code: 'VIP10', discount_type: 'percent', discount_value: 10 }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (pathname === '/api/admin/coupons' && method === 'POST') {
      return new Response(
        JSON.stringify({ coupon: { code: 'SALE20', discount_type: 'percent', discount_value: 20 } }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (pathname === '/api/admin/tickets' && method === 'GET') {
      return new Response(JSON.stringify({ error: 'Not Found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (pathname === '/api/admin/support-tickets' && method === 'GET') {
      return new Response(
        JSON.stringify({
          supportTickets: [{ id: 't1', ticket_code: 'TKT-1', full_name: 'علی', status: 'open', message: 'سلام' }],
          total: 1,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (pathname === '/api/admin/tickets/t1' && method === 'PATCH') {
      return new Response(
        JSON.stringify({ ticket: { id: 't1', ticket_code: 'TKT-1', status: 'resolved', admin_reply: 'پاسخ' } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (pathname === '/api/admin/reviews' && method === 'GET') {
      return new Response(
        JSON.stringify({
          reviews: [{ id: 'r1', product_id: 'p1', author: 'زهرا', rating: 5, comment: 'خوب', is_approved: false }],
          total: 1,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (pathname === '/api/admin/reviews/r1' && method === 'PATCH') {
      return new Response(
        JSON.stringify({ review: { id: 'r1', product_id: 'p1', is_approved: true, verified: true } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (pathname === '/api/admin/newsletter' && method === 'GET') {
      return new Response(
        JSON.stringify({ subscribers: [{ id: 'n1', contact: 'user@site.ir' }], total: 1 }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (pathname === '/api/admin/store-settings' && method === 'PUT') {
      return new Response(
        JSON.stringify({ settings: [{ key: 'announcement_text', value: 'ارسال سریع' }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response('{}', { status: 404 });
  }) as typeof fetch;

  try {
    const coupons = await adminApi.listCoupons();
    assert.equal(coupons.coupons[0].code, 'VIP10');

    const createdCoupon = await adminApi.createCoupon({
      code: 'SALE20',
      discountType: 'percent',
      discountValue: 20,
      maxDiscount: null,
      minOrderAmount: 0,
      isActive: true,
      descriptionFa: '',
    });
    assert.equal(createdCoupon.coupon.code, 'SALE20');

    const tickets = await adminApi.listTickets({ status: 'open' });
    assert.equal(tickets.items[0].ticketCode, 'TKT-1');

    const updatedTicket = await adminApi.updateTicket('t1', {
      status: 'resolved',
      adminReply: 'پاسخ',
    });
    assert.equal(updatedTicket.ticket.status, 'resolved');

    const reviews = await adminApi.listReviews();
    assert.equal(reviews.items[0].isApproved, false);

    const updatedReview = await adminApi.updateReview('r1', { isApproved: true, verified: true });
    assert.equal(updatedReview.review.isApproved, true);

    const subs = await adminApi.listNewsletterSubscribers();
    assert.equal(subs.items[0].contact, 'user@site.ir');

    const savedSettings = await adminApi.saveStoreSettings([
      { key: 'announcement_text', value: 'ارسال سریع' },
    ]);
    assert.equal(savedSettings.settings[0].key, 'announcement_text');
    assert.ok(calls.every((c) => c.credentials === 'include'));
  } finally {
    globalThis.fetch = originalFetch;
    clearAllAdminCache();
  }
});

test('Phase 1 adminApi methods send X-Requested-With CSRF header and handle warehouse transfers, order cancel, and RBAC updates', async () => {
  clearAllAdminCache();
  const originalFetch = globalThis.fetch;
  const calls: Array<{ pathname: string; method: string; headers?: HeadersInit; query?: string }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    const parsed = new URL(url, 'http://localhost');
    const method = init?.method || 'GET';
    calls.push({ pathname: parsed.pathname, method, headers: init?.headers, query: parsed.search });

    if (parsed.pathname === '/api/admin/warehouse-transfers' && method === 'POST') {
      return new Response(
        JSON.stringify({
          outboundMovementId: 'mov-out-1',
          inboundMovementId: 'mov-in-1',
          fromBalanceAfter: 4,
          toBalanceAfter: 6,
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (parsed.pathname === '/api/admin/orders/AMIR-404/cancel' && method === 'POST') {
      return new Response(
        JSON.stringify({
          order: {
            order_code: 'AMIR-404',
            status: 'cancelled',
            cancellation_reason: 'درخواست مشتری',
            stock_restored: true,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (parsed.pathname === '/api/admin/roles/r1/permissions' && method === 'PUT') {
      return new Response(
        JSON.stringify({
          role: {
            id: 'r1',
            name: 'order_manager',
            title_fa: 'مدیر پردازش سفارش‌ها',
            permissions: ['orders.read', 'orders.update'],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (parsed.pathname === '/api/admin/customers/u1/status' && method === 'PATCH') {
      return new Response(
        JSON.stringify({
          customer: { id: 'u1', email: 'u@example.com', full_name: 'کاربر', is_blocked: true },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (parsed.pathname === '/api/admin/stats' && method === 'GET') {
      return new Response(
        JSON.stringify({
          metrics: { totalProducts: 10, totalOrders: 4, confirmedRevenue: 50000000 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response('{}', { status: 404 });
  }) as typeof fetch;

  try {
    const transfer = await adminApi.transferWarehouseStock({
      fromWarehouseId: 'wh-1',
      toWarehouseId: 'wh-2',
      variantId: 'var-1',
      quantity: 2,
      idempotencyKey: 'tr-1',
    });
    assert.equal(transfer.fromBalanceAfter, 4);

    const cancelled = await adminApi.cancelOrder('AMIR-404', {
      reason: 'درخواست مشتری',
      restoreStock: true,
    });
    assert.equal(cancelled.order?.status, 'cancelled');
    assert.equal(cancelled.order?.stockRestored, true);

    const updatedRole = await adminApi.updateRolePermissions('r1', ['orders.read', 'orders.update']);
    assert.deepEqual(updatedRole.role.permissions, ['orders.read', 'orders.update']);

    const blockedCustomer = await adminApi.updateCustomerStatus('u1', { isBlocked: true });
    assert.equal(blockedCustomer.customer.isBlocked, true);

    await adminApi.getDashboard({ lowStockThreshold: 3, granularity: 'weekly', dateFrom: '2026-11-01' });
    assert.match(calls[4].query || '', /granularity=weekly/);
    assert.match(calls[4].query || '', /dateFrom=2026-11-01/);

    const postCallHeaders = calls[0].headers as Record<string, string>;
    assert.equal(postCallHeaders['X-Requested-With'], 'XMLHttpRequest');
  } finally {
    globalThis.fetch = originalFetch;
    clearAllAdminCache();
  }
});

test('adminApi Homepage Hero Slider CRUD, reorder, and reset send credentials: include and parse slides', async () => {
  clearAllAdminCache();
  const originalFetch = globalThis.fetch;
  const calls: Array<{ pathname: string; method: string; credentials?: RequestCredentials; body?: string }> = [];

  const defaultSlides = [
    {
      id: 'slide-2',
      title: 'اسلاید دوم',
      badge: 'برچسب ۲',
      subtitle: 'توضیح ۲',
      ctaLabel: 'مشاهده',
      ctaHref: '/catalog',
      secondaryLabel: 'کاتالوگ',
      secondaryHref: '/catalog',
      image: '',
      captionTitle: 'کپشن ۲',
      captionSub: '',
      sortOrder: 2,
      isActive: true,
    },
    {
      id: 'slide-1',
      productId: 'prod-1',
      title: 'اسلاید اول',
      badge: 'برچسب ۱',
      subtitle: 'توضیح ۱',
      ctaLabel: 'خرید',
      ctaHref: '/product/p1',
      secondaryLabel: 'همه',
      secondaryHref: '/catalog',
      image: '',
      captionTitle: 'کپشن ۱',
      captionSub: '',
      sortOrder: 1,
      isActive: true,
    },
  ];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    const pathname = new URL(url, 'http://localhost').pathname;
    const method = init?.method || 'GET';
    const body = typeof init?.body === 'string' ? init.body : undefined;
    calls.push({ pathname, method, credentials: init?.credentials, body });

    if (pathname === '/api/admin/home-slides' && method === 'GET') {
      return new Response(JSON.stringify({ slides: defaultSlides }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (pathname === '/api/admin/home-slides' && method === 'POST') {
      const created = {
        id: 'slide-3',
        title: 'اسلاید سوم',
        badge: '',
        subtitle: '',
        ctaLabel: '',
        ctaHref: '',
        secondaryLabel: '',
        secondaryHref: '',
        image: '',
        captionTitle: '',
        captionSub: '',
        sortOrder: 3,
        isActive: true,
      };
      return new Response(JSON.stringify({ slide: created, slides: [...defaultSlides, created] }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (pathname === '/api/admin/home-slides/slide-1' && method === 'PATCH') {
      const updated = { ...defaultSlides[1], isActive: false };
      return new Response(JSON.stringify({ slide: updated, slides: [updated, defaultSlides[0]] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (pathname === '/api/admin/home-slides' && method === 'PUT') {
      const parsed = JSON.parse(body || '{}') as { slides?: unknown[] };
      return new Response(JSON.stringify({ slides: parsed.slides || [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (pathname === '/api/admin/home-slides/slide-3' && method === 'DELETE') {
      return new Response(JSON.stringify({ ok: true, id: 'slide-3', slides: defaultSlides }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (pathname === '/api/admin/home-slides/reset' && method === 'POST') {
      return new Response(JSON.stringify({ slides: defaultSlides }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response('{}', { status: 404 });
  }) as typeof fetch;

  try {
    const listed = await adminApi.listHomeSlides();
    assert.deepEqual(
      listed.slides.map((s) => s.id),
      ['slide-1', 'slide-2']
    );

    const created = await adminApi.createHomeSlide({ title: 'اسلاید سوم', sortOrder: 3 });
    assert.equal(created.slide.id, 'slide-3');
    assert.equal(created.slides.length, 3);

    const patched = await adminApi.updateHomeSlide('slide-1', { isActive: false });
    assert.equal(patched.slide.isActive, false);

    const reordered = await adminApi.replaceHomeSlides([
      { ...listed.slides[1], sortOrder: 1 },
      { ...listed.slides[0], sortOrder: 2 },
    ]);
    assert.deepEqual(
      reordered.slides.map((s) => s.id),
      ['slide-2', 'slide-1']
    );

    const deleted = await adminApi.deleteHomeSlide('slide-3');
    assert.equal(deleted.ok, true);
    assert.equal(deleted.id, 'slide-3');
    assert.equal(deleted.slides?.length, 2);

    const reset = await adminApi.resetHomeSlides();
    assert.equal(reset.slides.length, 2);

    assert.ok(calls.every((c) => c.credentials === 'include'));
  } finally {
    globalThis.fetch = originalFetch;
    clearAllAdminCache();
  }
});

test('adminApi cancelOrder fallback, createOrder, listQuestions fallback, and brands PATCH work across route variations', async () => {
  clearAllAdminCache();
  const originalFetch = globalThis.fetch;
  const calls: Array<{ pathname: string; method: string; body?: string }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    const pathname = new URL(url, 'http://localhost').pathname;
    const method = init?.method || 'GET';
    const body = typeof init?.body === 'string' ? init.body : undefined;
    calls.push({ pathname, method, body });

    // Simulate backend without /cancel endpoint, supporting PATCH /api/admin/orders/:code
    if (pathname === '/api/admin/orders/AMIR-777' && method === 'PATCH') {
      return new Response(
        JSON.stringify({
          order: {
            id: 'ord-777',
            order_code: 'AMIR-777',
            status: 'cancelled',
            cancellation_reason: 'انصراف خریدار',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Manual order fallback to POST /api/orders when /api/admin/orders is 404
    if (pathname === '/api/orders' && method === 'POST') {
      const parsed = JSON.parse(body || '{}') as Record<string, unknown>;
      return new Response(
        JSON.stringify({
          order: {
            id: 'ord-manual-1',
            orderCode: parsed.orderCode,
            customerName: parsed.customerName,
            customerPhone: parsed.customerPhone,
            totalAmount: parsed.totalAmount,
            status: parsed.status,
          },
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Q&A fallback route /api/admin/product-questions with nested products join
    if (pathname === '/api/admin/product-questions' && method === 'GET') {
      return new Response(
        JSON.stringify({
          productQuestions: [
            {
              id: 'q-99',
              product_id: 'iphone-16',
              products: { name_fa: 'آیفون ۱۶' },
              author_name: 'رضا',
              question_text: 'رجیستر شده است؟',
              answer_text: null,
              is_published: false,
              created_at: '2026-12-01T08:00:00Z',
            },
          ],
          total: 1,
          page: 1,
          pageSize: 15,
          totalPages: 1,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Review update verifying both booleans are present
    if (pathname === '/api/admin/reviews/rev-1' && method === 'PATCH') {
      const parsed = JSON.parse(body || '{}') as Record<string, unknown>;
      if (typeof parsed.isApproved !== 'boolean') {
        return new Response(
          JSON.stringify({ error: 'وضعیت تایید دیدگاه (isApproved) باید به‌صورت boolean ارسال شود.' }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          review: {
            id: 'rev-1',
            product_id: 'iphone-16',
            author: 'مریم',
            rating: 5,
            comment: 'عالی',
            is_approved: parsed.isApproved,
            verified: Boolean(parsed.verified),
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Brand update via PATCH /api/admin/brands/:id
    if (pathname === '/api/admin/brands/b-apple' && method === 'PATCH') {
      return new Response(
        JSON.stringify({
          brand: { id: 'b-apple', name: 'Apple', label_fa: 'اپل', slug: 'apple', sort_order: 1, is_featured: true, is_active: true },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response(JSON.stringify({ error: 'مسیر API درخواست‌شده در سرور یافت نشد.' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    const cancelled = await adminApi.cancelOrder(
      'AMIR-777',
      { reason: 'انصراف خریدار', restoreStock: true },
      'ord-777'
    );
    assert.equal(cancelled.order?.status, 'cancelled');
    assert.ok(calls.some((c) => c.pathname === '/api/admin/orders/AMIR-777' && c.method === 'PATCH'));

    const createdOrder = await adminApi.createOrder({
      orderCode: 'AMIR-M-100',
      customerName: 'سینا کریمی',
      customerPhone: '09120001122',
      city: 'تهران',
      shippingAddress: 'خیابان آزادی، پلاک ۱۰',
      deliverySlot: 'express',
      subtotal: 12_000_000,
      totalAmount: 12_000_000,
      status: 'paid',
      items: [
        {
          productId: 'p1',
          nameFa: 'گوشی تست',
          brand: 'Apple',
          colorName: 'مشکی',
          storageLabel: '128GB',
          warranty: '۱۸ ماهه',
          unitPrice: 12_000_000,
          qty: 1,
        },
      ],
    });
    assert.equal(createdOrder.order?.orderCode, 'AMIR-M-100');

    const qaList = await adminApi.listQuestions({ page: 1, pageSize: 15 });
    assert.equal(qaList.items.length, 1);
    assert.equal(qaList.items[0].productNameFa, 'آیفون ۱۶');
    assert.equal(qaList.items[0].question, 'رجیستر شده است؟');

    const reviewRes = await adminApi.updateReview('rev-1', { isApproved: false, verified: true });
    assert.equal(reviewRes.review.verified, true);
    assert.equal(reviewRes.review.isApproved, false);

    const savedBrand = await adminApi.saveBrand({
      id: 'b-apple',
      name: 'Apple',
      labelFa: 'اپل',
      slug: 'apple',
      sortOrder: 1,
      isFeatured: true,
      isActive: true,
    });
    assert.equal(savedBrand.brand.id, 'b-apple');
    assert.ok(calls.some((c) => c.pathname === '/api/admin/brands/b-apple' && c.method === 'PATCH'));
  } finally {
    globalThis.fetch = originalFetch;
    clearAllAdminCache();
  }
});

test('Phase 5 adminApi handles RBAC/status fallbacks, Q&A 500 fallback, bulk price fallback, coupon email, and back-in-stock endpoints', async () => {
  clearAllAdminCache();
  const originalFetch = globalThis.fetch;
  const calls: Array<{ pathname: string; method: string; body?: string }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    const pathname = new URL(url, 'http://localhost').pathname;
    const method = init?.method || 'GET';
    const body = typeof init?.body === 'string' ? init.body : undefined;
    calls.push({ pathname, method, body });

    // Customer RBAC role assignment fallback from PUT /roles to PATCH /roles
    if (pathname === '/api/admin/customers/u-9/roles' && method === 'PUT') {
      return new Response(JSON.stringify({ error: 'Not Found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (pathname === '/api/admin/customers/u-9/roles' && method === 'PATCH') {
      return new Response(
        JSON.stringify({ roles: [{ id: 'r-sales', name: 'sales_manager', title_fa: 'مدیر فروش' }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Q&A 500 on /questions falls back to /product-questions
    if (pathname === '/api/admin/questions' && method === 'GET') {
      return new Response(JSON.stringify({ error: 'خطای داخلی سرور رخ داد.' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (pathname === '/api/admin/product-questions' && method === 'GET') {
      return new Response(
        JSON.stringify({
          items: [{ id: 'qa-1', product_id: 'p1', author_name: 'مریم', question: 'موجوده؟', is_published: false }],
          total: 1,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Bulk product endpoint missing -> sequential getProduct + updateProduct fallback
    if (pathname === '/api/admin/products/bulk' && method === 'POST') {
      return new Response(JSON.stringify({ error: 'Not Found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (pathname === '/api/admin/products/p1' && method === 'GET') {
      return new Response(
        JSON.stringify({ product: { id: 'p1', nameFa: 'گوشی تست', price: 10_000_000, originalPrice: 12_000_000 } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (pathname === '/api/admin/products/p1' && method === 'PATCH') {
      const parsed = JSON.parse(body || '{}') as Record<string, unknown>;
      return new Response(
        JSON.stringify({ product: { id: 'p1', nameFa: 'گوشی تست', price: parsed.price } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Send coupon email
    if (pathname === '/api/admin/coupons/VIP15/send-email' && method === 'POST') {
      return new Response(
        JSON.stringify({ sentCount: 2, failedCount: 0, provider: 'resend' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Back-in-stock list, notify, and delete
    if (pathname === '/api/admin/back-in-stock' && method === 'GET') {
      return new Response(
        JSON.stringify({
          subscriptions: [
            { id: 'bis-1', product_id: 'p1', email: 'user@example.com', status: 'pending', channel: 'email' },
          ],
          total: 1,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (pathname === '/api/admin/back-in-stock/notify' && method === 'POST') {
      return new Response(
        JSON.stringify({ notifiedCount: 1, failedCount: 0 }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (pathname === '/api/admin/back-in-stock/bis-1' && method === 'DELETE') {
      return new Response(JSON.stringify({ deleted: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response('{}', { status: 404 });
  }) as typeof fetch;

  try {
    const rbacRes = await adminApi.assignCustomerRoles('u-9', ['r-sales']);
    assert.equal(rbacRes.roles?.[0].name, 'sales_manager');

    const qaRes = await adminApi.listQuestions();
    assert.equal(qaRes.items[0].id, 'qa-1');

    const bulkRes = await adminApi.bulkUpdateProducts({
      productIds: ['p1'],
      action: 'adjust_price_fixed',
      amountDeltaToman: 500_000,
    });
    assert.equal(bulkRes.updatedCount, 1);
    const bulkPatchCall = calls.find((c) => c.pathname === '/api/admin/products/p1' && c.method === 'PATCH');
    assert.ok(bulkPatchCall);
    assert.equal(JSON.parse(bulkPatchCall.body || '{}').price, 10_500_000);

    const emailRes = await adminApi.sendCouponEmail('VIP15', {
      recipientMode: 'targeted',
      subject: 'هدیه ویژه شما',
      message: 'کد تخفیف ۱۵ درصدی',
    });
    assert.equal(emailRes.sentCount, 2);

    const bisList = await adminApi.listBackInStockSubscriptions();
    assert.equal(bisList.items[0].id, 'bis-1');

    const notifyRes = await adminApi.notifyBackInStock({ subscriptionIds: ['bis-1'] });
    assert.equal(notifyRes.notifiedCount, 1);

    const delRes = await adminApi.deleteBackInStockSubscription('bis-1');
    assert.equal(delRes.deleted, true);
  } finally {
    globalThis.fetch = originalFetch;
    clearAllAdminCache();
  }
});

test('adminApi notification center CRUD, preferences, dispatch, bulk broadcast, logs, and push-subscribe', async () => {
  clearAllAdminCache();
  const originalFetch = globalThis.fetch;
  const calls: Array<{ pathname: string; method: string; query: string; body?: string }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    const parsed = new URL(url, 'http://localhost');
    const method = init?.method || 'GET';
    const body = typeof init?.body === 'string' ? init.body : undefined;
    calls.push({ pathname: parsed.pathname, method, query: parsed.search, body });

    if (parsed.pathname === '/api/admin/notifications' && method === 'GET') {
      return new Response(
        JSON.stringify({
          notifications: [
            {
              id: 'notif-1',
              event_type: 'order_created',
              channel: 'in_site',
              channels: ['in_site', 'sms'],
              title: 'ثبت سفارش جدید',
              description: 'سفارش #AMIR-901 ثبت شد',
              audience_scope: 'user',
              is_read: false,
              created_at: '2026-12-04T10:00:00Z',
            },
          ],
          total: 1,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (parsed.pathname === '/api/admin/notifications/notif-1/read' && method === 'PATCH') {
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (parsed.pathname === '/api/admin/notifications/read-all' && method === 'PATCH') {
      return new Response(JSON.stringify({ ok: true, updatedCount: 3 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (parsed.pathname === '/api/admin/notifications/notif-1' && method === 'DELETE') {
      return new Response(JSON.stringify({ deleted: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (parsed.pathname === '/api/admin/notifications/clear-read' && method === 'DELETE') {
      return new Response(JSON.stringify({ ok: true, deletedCount: 2 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (parsed.pathname === '/api/admin/notifications/preferences' && method === 'GET') {
      return new Response(
        JSON.stringify({
          preferences: {
            enabled: true,
            channels: { inSite: true, sms: true, email: false, push: true },
            quiet_hours_enabled: true,
            quiet_hours_start: '23:30',
            quiet_hours_end: '07:30',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (parsed.pathname === '/api/admin/notifications/preferences' && method === 'PUT') {
      const payload = JSON.parse(body || '{}') as Record<string, unknown>;
      return new Response(JSON.stringify({ preferences: payload }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (parsed.pathname === '/api/admin/notifications/dispatch' && method === 'POST') {
      return new Response(
        JSON.stringify({
          notification: {
            id: 'notif-2',
            event_type: 'payment_success',
            channel: 'sms',
            channels: ['in_site', 'sms'],
            title: 'پرداخت موفق',
            is_read: false,
            created_at: '2026-12-04T10:15:00Z',
          },
          sent_count: 2,
          failed_count: 0,
          channel_results: [
            { channel: 'in_site', attempted: 1, sent: 1, failed: 0 },
            { channel: 'sms', attempted: 1, sent: 1, failed: 0 },
          ],
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (parsed.pathname === '/api/admin/notifications/broadcast' && method === 'POST') {
      return new Response(
        JSON.stringify({
          sent_count: 18,
          failed_count: 1,
          channel_results: [
            { channel: 'in_site', attempted: 10, sent: 10, failed: 0 },
            { channel: 'email', attempted: 9, sent: 8, failed: 1 },
          ],
          message: 'ارسال گروهی انجام شد',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (parsed.pathname === '/api/admin/notifications/logs' && method === 'GET') {
      return new Response(
        JSON.stringify({
          logs: [
            {
              id: 'log-1',
              event_type: 'special_discount',
              channels: ['in_site', 'email'],
              audience_mode: 'all_customers',
              title: 'جشنواره تخفیف',
              message: '۲۰ درصد تخفیف',
              recipient_count: 10,
              sent_count: 18,
              failed_count: 1,
              created_at: '2026-12-04T10:20:00Z',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (parsed.pathname === '/api/admin/notifications/push-subscribe' && method === 'POST') {
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response('{}', { status: 404 });
  }) as typeof fetch;

  try {
    const listed = await adminApi.listAdminNotifications({ scope: 'user', unreadOnly: true });
    assert.equal(listed.notifications.length, 1);
    assert.equal(listed.notifications[0].type, 'order_created');
    assert.deepEqual(listed.notifications[0].channels, ['in_site', 'sms']);

    const readRes = await adminApi.markNotificationRead('notif-1', true);
    assert.equal(readRes.ok, true);

    const readAllRes = await adminApi.markAllNotificationsRead('user');
    assert.equal(readAllRes.updatedCount, 3);

    const delRes = await adminApi.deleteNotification('notif-1');
    assert.equal(delRes.deleted, true);

    const clearRes = await adminApi.clearReadNotifications('user');
    assert.equal(clearRes.deletedCount, 2);

    const prefs = await adminApi.getNotificationPreferences();
    assert.equal(prefs.preferences.channels.email, false);
    assert.equal(prefs.preferences.quietHoursEnabled, true);
    assert.equal(prefs.preferences.quietHoursStart, '23:30');

    const updatedPrefs = await adminApi.updateNotificationPreferences({
      ...prefs.preferences,
      channels: { ...prefs.preferences.channels, email: true },
    });
    assert.equal(updatedPrefs.preferences.channels.email, true);

    const dispatched = await adminApi.dispatchNotification({
      eventType: 'payment_success',
      channels: ['in_site', 'sms'],
      title: 'پرداخت موفق',
      message: 'پرداخت سفارش انجام شد',
      recipientPhone: '09123456789',
    });
    assert.equal(dispatched.sentCount, 2);
    assert.equal(dispatched.notification?.id, 'notif-2');

    const broadcast = await adminApi.sendBulkBroadcast({
      eventType: 'special_discount',
      channels: ['in_site', 'email'],
      audienceMode: 'all_customers',
      title: 'جشنواره تخفیف',
      message: '۲۰ درصد تخفیف',
    });
    assert.equal(broadcast.sentCount, 18);
    assert.equal(broadcast.failedCount, 1);

    const logs = await adminApi.listNotificationLogs();
    assert.equal(logs.logs.length, 1);
    assert.equal(logs.logs[0].audienceMode, 'all_customers');

    const pushRes = await adminApi.registerPushSubscription({
      endpoint: 'https://push.example.ir/sub/123',
      keys: { p256dh: 'abc', auth: 'def' },
    });
    assert.equal(pushRes.ok, true);
    assert.ok(calls.some((c) => c.pathname === '/api/admin/notifications/broadcast'));
  } finally {
    globalThis.fetch = originalFetch;
    clearAllAdminCache();
  }
});

test('adminApi Section 26 General Store Settings, Reset, and Promotional Banners CRUD work with credentials: include', async () => {
  clearAllAdminCache();
  const originalFetch = globalThis.fetch;
  const calls: Array<{ pathname: string; method: string; credentials?: RequestCredentials; body?: string }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    const pathname = new URL(url, 'http://localhost').pathname;
    const method = init?.method || 'GET';
    const body = typeof init?.body === 'string' ? init.body : undefined;
    calls.push({ pathname, method, credentials: init?.credentials, body });

    if (pathname === '/api/admin/settings' && method === 'GET') {
      return new Response(
        JSON.stringify({
          settings: {
            identity: { storeName: 'فروشگاه موبایل امیر' },
            contact: { phone: '021-88990011' },
            checkout: { freeShippingThreshold: 5_000_000 },
            messages: { announcementText: 'ارسال رایگان' },
          },
          providerStatus: {
            email: { resendConfigured: true, fromAddress: 'noreply@codenameamir.ir', usingTestSender: false },
            sms: { smsConfigured: false, provider: 'disabled', sender: null },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (pathname === '/api/admin/settings' && method === 'PUT') {
      return new Response('{}', { status: 405 });
    }

    if (pathname === '/api/admin/settings' && method === 'PATCH') {
      const parsedBody = body ? JSON.parse(body) : {};
      return new Response(
        JSON.stringify({
          settings: parsedBody,
          providerStatus: {
            email: { resendConfigured: true, fromAddress: 'noreply@codenameamir.ir', usingTestSender: false },
            sms: { smsConfigured: true, provider: 'kavenegar', sender: '10008663' },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (pathname === '/api/admin/settings/reset' && method === 'POST') {
      return new Response(
        JSON.stringify({
          settings: {
            identity: { storeName: 'فروشگاه موبایل امیر' },
            contact: { phone: '021-88990011' },
            checkout: { freeShippingThreshold: 5_000_000 },
            messages: { announcementText: 'متن پیش‌فرض' },
          },
          providerStatus: {
            email: { resendConfigured: false, fromAddress: 'noreply@codenameamir.ir', usingTestSender: true },
            sms: { smsConfigured: false, provider: 'disabled', sender: null },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (pathname === '/api/admin/banners' && method === 'GET') {
      return new Response(
        JSON.stringify({
          banners: [
            {
              id: 'b-1',
              title: 'بنر ویژه',
              imageUrl: '/b1.webp',
              linkUrl: '/catalog',
              placement: 'top_bar',
              sortOrder: 1,
              isActive: true,
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (pathname === '/api/admin/banners' && method === 'POST') {
      const b = body ? JSON.parse(body) : {};
      const created = { id: 'b-2', ...b };
      return new Response(JSON.stringify({ banner: created, banners: [created] }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (pathname === '/api/admin/banners/b-2' && method === 'PATCH') {
      const updated = {
        id: 'b-2',
        title: 'بنر ویرایش‌شده',
        imageUrl: '/b2.webp',
        linkUrl: '/catalog',
        placement: 'home_middle',
        sortOrder: 2,
        isActive: false,
      };
      return new Response(JSON.stringify({ banner: updated, banners: [updated] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (pathname === '/api/admin/banners/b-2' && method === 'DELETE') {
      return new Response(JSON.stringify({ ok: true, id: 'b-2', banners: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response('{}', { status: 404 });
  }) as typeof fetch;

  try {
    const initial = await adminApi.getGeneralStoreSettings();
    assert.equal(initial.settings.identity.storeName, 'فروشگاه موبایل امیر');
    assert.equal(initial.providerStatus.email.resendConfigured, true);

    const updatedPayload = {
      ...initial.settings,
      contact: { ...initial.settings.contact, phone: '021-22334455' },
      checkout: { ...initial.settings.checkout, freeShippingThreshold: 9_000_000 },
      messages: { ...initial.settings.messages, announcementText: 'فروش ویژه تابستان' },
    };
    const saved = await adminApi.updateGeneralStoreSettings(updatedPayload);
    assert.equal(saved.settings.supportPhone, '021-22334455');
    assert.equal(saved.settings.freeShippingThreshold, 9_000_000);
    assert.equal(saved.settings.announcementText, 'فروش ویژه تابستان');
    assert.equal(saved.providerStatus.sms.provider, 'kavenegar');

    const putCall = calls.find((c) => c.pathname === '/api/admin/settings' && c.method === 'PUT');
    const parsedPutBody = putCall?.body ? JSON.parse(putCall.body) : {};
    assert.equal(parsedPutBody.supportPhone, '021-22334455');
    assert.equal(parsedPutBody.freeShippingThreshold, 9_000_000);
    assert.equal(parsedPutBody.announcementText, 'فروش ویژه تابستان');

    const resetRes = await adminApi.resetGeneralStoreSettings();
    assert.equal(resetRes.settings.supportPhone, '021-88990011');

    const bannersList = await adminApi.listStoreBanners();
    assert.equal(bannersList.banners.length, 1);
    assert.equal(bannersList.banners[0].placement, 'top_bar');

    const createdBanner = await adminApi.createStoreBanner({
      title: 'بنر جدید',
      subtitle: '',
      imageUrl: '/b2.webp',
      linkUrl: '/catalog',
      ctaLabel: 'مشاهده',
      placement: 'home_middle',
      sortOrder: 2,
      isActive: true,
      badgeText: 'جدید',
    });
    assert.equal(createdBanner.banner.id, 'b-2');

    const updatedBanner = await adminApi.updateStoreBanner('b-2', { isActive: false });
    assert.equal(updatedBanner.banner.isActive, false);

    const deletedBanner = await adminApi.deleteStoreBanner('b-2');
    assert.equal(deletedBanner.ok, true);
    assert.equal(deletedBanner.banners?.length, 0);

    assert.ok(calls.every((c) => c.credentials === 'include'));
  } finally {
    globalThis.fetch = originalFetch;
    clearAllAdminCache();
  }
});

test('adminApi.updateCustomerRole and assignCustomerRoles verify DB persistence and support route fallbacks', async () => {
  clearAllAdminCache();
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    const pathname = new URL(url, 'http://localhost').pathname;
    const method = init?.method || 'GET';

    // Simulate missing PATCH /customers/:id/role -> fallback to PUT /customers/:id/role
    if (pathname === '/api/admin/customers/u-1/role' && method === 'PATCH') {
      return new Response(
        JSON.stringify({ error: 'مسیر API درخواست‌شده در سرور یافت نشد.' }),
        { status: 404, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (pathname === '/api/admin/customers/u-1/role' && method === 'PUT') {
      return new Response(
        JSON.stringify({
          customer: {
            id: 'u-1',
            email: 'user@example.com',
            full_name: 'کاربر آزمایشی',
            role: 'admin',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // RBAC assignment succeeds with persisted roles
    if (pathname === '/api/admin/customers/u-1/roles' && method === 'PUT') {
      return new Response(
        JSON.stringify({
          customer: {
            id: 'u-1',
            email: 'user@example.com',
            full_name: 'کاربر آزمایشی',
            role: 'admin',
            roles: [{ id: 'r-admin', name: 'super_admin', title_fa: 'مدیر ارشد سامانه' }],
          },
          roles: [{ id: 'r-admin', name: 'super_admin', title_fa: 'مدیر ارشد سامانه' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // RBAC assignment fails to persist in DB (returns 200 empty roles)
    if (pathname === '/api/admin/customers/u-2/roles' && method === 'PUT') {
      return new Response(
        JSON.stringify({
          customer: { id: 'u-2', email: 'u2@example.com', full_name: 'کاربر ۲', role: 'customer', roles: [] },
          roles: [],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response('{}', { status: 404 });
  }) as typeof fetch;

  try {
    const promoted = await adminApi.updateCustomerRole('u-1', 'admin');
    assert.equal(promoted.customer.role, 'admin');

    const assigned = await adminApi.assignCustomerRoles('u-1', ['r-admin']);
    assert.equal(assigned.roles?.length, 1);
    assert.equal(assigned.customer?.role, 'admin');

    await assert.rejects(
      () => adminApi.assignCustomerRoles('u-2', ['r-admin']),
      (err: unknown) => err instanceof ApiError && err.status === 422
    );
  } finally {
    globalThis.fetch = originalFetch;
    clearAllAdminCache();
  }
});

test('adminApi.getTicket, updateTicket, and replyToTicket handle ticket email notifications', async () => {
  clearAllAdminCache();
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    const pathname = new URL(url, 'http://localhost').pathname;
    const method = init?.method || 'GET';

    if (pathname === '/api/admin/tickets/t-9' && method === 'GET') {
      return new Response(
        JSON.stringify({
          ticket: {
            id: 't-9',
            ticket_code: 'TKT-900',
            full_name: 'سارا احمدی',
            email: 'sara@example.com',
            phone: '09120001122',
            status: 'open',
            message: 'نیاز به پیگیری دارم',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (pathname === '/api/admin/tickets/t-9' && method === 'PATCH') {
      return new Response(
        JSON.stringify({
          ticket: {
            id: 't-9',
            ticket_code: 'TKT-900',
            email: 'sara@example.com',
            status: 'in_progress',
          },
          notifications: {
            statusChangedDispatched: true,
            replyDispatched: false,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (pathname === '/api/admin/tickets/t-9/reply' && method === 'POST') {
      return new Response(
        JSON.stringify({
          ticket: {
            id: 't-9',
            ticket_code: 'TKT-900',
            email: 'sara@example.com',
            status: 'resolved',
            admin_reply: 'بسته ارسال شد.',
          },
          notifications: {
            statusChangedDispatched: true,
            replyDispatched: true,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response('{}', { status: 404 });
  }) as typeof fetch;

  try {
    const detail = await adminApi.getTicket('t-9');
    assert.equal(detail.ticket.email, 'sara@example.com');

    const updated = await adminApi.updateTicket('t-9', { status: 'in_progress' });
    assert.equal(updated.ticket.status, 'in_progress');
    assert.equal(updated.notifications.statusChangedDispatched, true);
    assert.equal(updated.notifications.replyDispatched, false);

    const replied = await adminApi.replyToTicket('t-9', {
      adminReply: 'بسته ارسال شد.',
      status: 'resolved',
    });
    assert.equal(replied.ticket.status, 'resolved');
    assert.equal(replied.ticket.adminReply, 'بسته ارسال شد.');
    assert.equal(replied.notifications.replyDispatched, true);
  } finally {
    globalThis.fetch = originalFetch;
    clearAllAdminCache();
  }
});

test('adminApi.assignCustomerRoles enforces read-after-write DB persistence across role swaps, clears, and shadowed routes', async () => {
  clearAllAdminCache();
  const originalFetch = globalThis.fetch;

  let u3DbRoles: Array<{ id: string; name: string; title_fa: string }> = [
    { id: 'r-old', name: 'editor', title_fa: 'ویرایشگر' },
  ];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    const pathname = new URL(url, 'http://localhost').pathname;
    const method = init?.method || 'GET';

    // u-stale: PUT echoes ['r-new'], but DB GET still returns ['r-old']
    if (pathname === '/api/admin/customers/u-stale/roles' && method === 'PUT') {
      return new Response(
        JSON.stringify({
          customer: {
            id: 'u-stale',
            email: 'stale@example.com',
            full_name: 'کاربر آزمایشی',
            role: 'customer',
            roles: [{ id: 'r-new', name: 'warehouse', title_fa: 'انباردار' }],
          },
          roles: [{ id: 'r-new', name: 'warehouse', title_fa: 'انباردار' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (pathname === '/api/admin/customers/u-stale' && method === 'GET') {
      return new Response(
        JSON.stringify({
          customer: {
            id: 'u-stale',
            email: 'stale@example.com',
            full_name: 'کاربر آزمایشی',
            role: 'customer',
            roles: [{ id: 'r-old', name: 'editor', title_fa: 'ویرایشگر' }],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // u-clear-fail: clearing to [] returns stale ['r-old']
    if (pathname === '/api/admin/customers/u-clear-fail/roles' && method === 'PUT') {
      return new Response(
        JSON.stringify({
          customer: {
            id: 'u-clear-fail',
            email: 'clearfail@example.com',
            full_name: 'کاربر پاک‌نشده',
            role: 'customer',
            roles: [{ id: 'r-old', name: 'editor', title_fa: 'ویرایشگر' }],
          },
          roles: [{ id: 'r-old', name: 'editor', title_fa: 'ویرایشگر' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // u-shadowed: PUT echoes ['r-new'], but shadowed GET /customers/:id omits `roles`
    if (pathname === '/api/admin/customers/u-shadowed/roles' && method === 'PUT') {
      return new Response(
        JSON.stringify({
          customer: {
            id: 'u-shadowed',
            email: 'shadowed@example.com',
            full_name: 'کاربر سایه',
            role: 'customer',
            roles: [{ id: 'r-new', name: 'warehouse', title_fa: 'انباردار' }],
          },
          roles: [{ id: 'r-new', name: 'warehouse', title_fa: 'انباردار' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (pathname === '/api/admin/customers/u-shadowed' && method === 'GET') {
      return new Response(
        JSON.stringify({
          customer: {
            id: 'u-shadowed',
            email: 'shadowed@example.com',
            full_name: 'کاربر سایه',
            role: 'customer',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // u-real: actually updates DB state on PUT and reflects it in GET
    if (pathname === '/api/admin/customers/u-real/roles' && method === 'PUT') {
      const parsed = JSON.parse(String(init?.body || '{}')) as { roleIds?: string[] };
      u3DbRoles = (parsed.roleIds ?? []).includes('r-new')
        ? [{ id: 'r-new', name: 'warehouse', title_fa: 'انباردار' }]
        : [];
      return new Response(
        JSON.stringify({
          customer: {
            id: 'u-real',
            email: 'real@example.com',
            full_name: 'کاربر واقعی',
            role: 'customer',
            roles: u3DbRoles,
          },
          roles: u3DbRoles,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (pathname === '/api/admin/customers/u-real' && method === 'GET') {
      return new Response(
        JSON.stringify({
          customer: {
            id: 'u-real',
            email: 'real@example.com',
            full_name: 'کاربر واقعی',
            role: 'customer',
            roles: u3DbRoles,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response('{}', { status: 404 });
  }) as typeof fetch;

  try {
    await assert.rejects(
      () => adminApi.assignCustomerRoles('u-stale', ['r-new']),
      (err: unknown) => err instanceof ApiError && err.status === 422
    );

    await assert.rejects(
      () => adminApi.assignCustomerRoles('u-clear-fail', []),
      (err: unknown) => err instanceof ApiError && err.status === 422
    );

    await assert.rejects(
      () => adminApi.assignCustomerRoles('u-shadowed', ['r-new']),
      (err: unknown) => err instanceof ApiError && err.status === 422
    );

    const swapped = await adminApi.assignCustomerRoles('u-real', ['r-new']);
    assert.deepEqual(
      swapped.roles?.map((r) => r.id),
      ['r-new']
    );

    const cleared = await adminApi.assignCustomerRoles('u-real', []);
    assert.deepEqual(cleared.roles, []);
  } finally {
    globalThis.fetch = originalFetch;
    clearAllAdminCache();
  }
});

test('adminApi forwards replyTo and replyToEmail across coupon, notification, broadcast, and ticket email endpoints', async () => {
  clearAllAdminCache();
  const originalFetch = globalThis.fetch;
  const capturedBodies: Record<string, Record<string, unknown>> = {};

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    const pathname = new URL(url, 'http://localhost').pathname;
    const method = init?.method || 'GET';

    if (init?.body && method === 'POST') {
      capturedBodies[pathname] = JSON.parse(String(init.body)) as Record<string, unknown>;
    }

    if (pathname === '/api/admin/coupons/AMIR10/send-email' && method === 'POST') {
      return new Response(JSON.stringify({ sentCount: 1, failedCount: 0 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (pathname === '/api/admin/notifications/dispatch' && method === 'POST') {
      return new Response(
        JSON.stringify({
          ok: true,
          eventType: 'order_shipped',
          channels: [{ channel: 'email', attempted: 1, sent: 1, failed: 0 }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (pathname === '/api/admin/notifications/broadcast' && method === 'POST') {
      return new Response(
        JSON.stringify({
          ok: true,
          eventType: 'special_discount',
          channels: [{ channel: 'email', attempted: 2, sent: 2, failed: 0 }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (pathname === '/api/admin/tickets/t-42/reply' && method === 'POST') {
      return new Response(
        JSON.stringify({
          ticket: {
            id: 't-42',
            ticket_code: 'TKT-42',
            email: 'ali@example.com',
            status: 'resolved',
            admin_reply: 'پاسخ ثبت شد.',
          },
          notifications: {
            statusChangedDispatched: true,
            replyDispatched: true,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response('{}', { status: 404 });
  }) as typeof fetch;

  try {
    await adminApi.sendCouponEmail('AMIR10', {
      recipientMode: 'custom',
      recipientEmails: ['buyer@example.com'],
      subject: 'کد تخفیف شما',
      message: 'از کد AMIR10 استفاده کنید.',
      replyTo: 'support@amirmobile.ir',
      replyToEmail: 'support@amirmobile.ir',
    });
    assert.equal(capturedBodies['/api/admin/coupons/AMIR10/send-email']?.replyTo, 'support@amirmobile.ir');
    assert.equal(
      capturedBodies['/api/admin/coupons/AMIR10/send-email']?.replyToEmail,
      'support@amirmobile.ir'
    );

    await adminApi.dispatchNotification({
      eventType: 'order_shipped',
      channels: ['email'],
      title: 'اطلاع‌رسانی سفارش',
      message: 'سفارش شما ارسال شد.',
      recipientEmail: 'buyer@example.com',
      replyTo: 'orders@amirmobile.ir',
      replyToEmail: 'orders@amirmobile.ir',
    });
    assert.equal(
      capturedBodies['/api/admin/notifications/dispatch']?.replyTo,
      'orders@amirmobile.ir'
    );
    assert.equal(
      capturedBodies['/api/admin/notifications/dispatch']?.replyToEmail,
      'orders@amirmobile.ir'
    );

    await adminApi.sendBulkBroadcast({
      eventType: 'special_discount',
      channels: ['email'],
      audienceMode: 'custom_contacts',
      customEmails: ['a@example.com', 'b@example.com'],
      title: 'فروش ویژه',
      message: 'تخفیف‌های آخر هفته شروع شد.',
      replyTo: 'campaign@amirmobile.ir',
      replyToEmail: 'campaign@amirmobile.ir',
    });
    assert.equal(
      capturedBodies['/api/admin/notifications/broadcast']?.replyTo,
      'campaign@amirmobile.ir'
    );
    assert.equal(
      capturedBodies['/api/admin/notifications/broadcast']?.replyToEmail,
      'campaign@amirmobile.ir'
    );

    await adminApi.replyToTicket('t-42', {
      adminReply: 'پاسخ ثبت شد.',
      status: 'resolved',
      replyTo: 'tickets@amirmobile.ir',
      replyToEmail: 'tickets@amirmobile.ir',
    });
    assert.equal(
      capturedBodies['/api/admin/tickets/t-42/reply']?.replyTo,
      'tickets@amirmobile.ir'
    );
    assert.equal(
      capturedBodies['/api/admin/tickets/t-42/reply']?.replyToEmail,
      'tickets@amirmobile.ir'
    );
  } finally {
    globalThis.fetch = originalFetch;
    clearAllAdminCache();
  }
});

test('adminApi listOrders and createOrder send and parse shippingCarrier, paymentMethod, and taxAmount', async () => {
  clearAllAdminCache();
  const originalFetch = globalThis.fetch;
  const requests: Array<{ url: string; method: string; body?: string }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    const parsedUrl = new URL(url, 'http://localhost');
    const method = init?.method || 'GET';
    const body = typeof init?.body === 'string' ? init.body : undefined;
    requests.push({ url: `${parsedUrl.pathname}${parsedUrl.search}`, method, body });

    if (parsedUrl.pathname === '/api/admin/orders' && method === 'GET') {
      return new Response(
        JSON.stringify({
          orders: [
            {
              id: 'ord-1',
              orderCode: 'AMIR-CARRIER-1',
              customerName: 'مهدی رضایی',
              customerPhone: '09123334455',
              city: 'شیراز',
              shippingAddress: 'خیابان زند',
              postalCode: '7134567890',
              deliverySlot: 'standard',
              shippingCarrier: 'tipax',
              shippingMethod: 'tipax',
              paymentMethod: 'snappay_demo',
              paymentStatus: 'paid',
              taxAmount: 220_000,
              subtotal: 25_000_000,
              totalAmount: 25_220_000,
              status: 'preparing',
              items: [],
              createdAt: '۱۴۰۵/۰۱/۰۵',
            },
          ],
          total: 1,
          page: 1,
          pageSize: 12,
          totalPages: 1,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (parsedUrl.pathname === '/api/admin/orders' && method === 'POST') {
      const parsedBody = JSON.parse(body || '{}') as Record<string, unknown>;
      return new Response(
        JSON.stringify({
          order: {
            id: 'ord-new-1',
            ...parsedBody,
          },
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response(JSON.stringify({ error: 'Not Found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    const listRes = await adminApi.listOrders({
      shippingCarrier: 'tipax',
      paymentMethod: 'snappay_demo',
      page: 1,
      pageSize: 12,
    });
    assert.ok(
      requests.some(
        (r) =>
          r.method === 'GET' &&
          r.url.includes('shippingCarrier=tipax') &&
          r.url.includes('paymentMethod=snappay_demo')
      )
    );
    assert.equal(listRes.items[0].shippingCarrier, 'tipax');
    assert.equal(listRes.items[0].paymentMethod, 'snappay_demo');
    assert.equal(listRes.items[0].taxAmount, 220_000);

    const createRes = await adminApi.createOrder({
      orderCode: 'AMIR-M-901',
      customerName: 'نگار کریمی',
      customerPhone: '09128889900',
      city: 'تهران',
      shippingAddress: 'خیابان شریعتی، پلاک ۲۰',
      deliverySlot: 'express',
      shippingCarrier: 'tehran_courier',
      shippingMethod: 'tehran_courier',
      paymentMethod: 'cod_demo',
      taxAmount: 100_000,
      subtotal: 10_000_000,
      totalAmount: 10_100_000,
      status: 'paid',
      paymentStatus: 'unpaid',
      items: [
        {
          productId: 'p-1',
          nameFa: 'گوشی موبایل',
          brand: 'Apple',
          colorName: 'مشکی',
          storageLabel: '128GB',
          warranty: '۱۸ ماهه',
          unitPrice: 10_000_000,
          qty: 1,
        },
      ],
    });
    const postReq = requests.find((r) => r.method === 'POST');
    assert.ok(postReq?.body);
    const sent = JSON.parse(postReq.body) as Record<string, unknown>;
    assert.equal(sent.shippingCarrier, 'tehran_courier');
    assert.equal(sent.paymentMethod, 'cod_demo');
    assert.equal(sent.taxAmount, 100_000);
    assert.equal(createRes.order.shippingCarrier, 'tehran_courier');
    assert.equal(createRes.order.paymentMethod, 'cod_demo');
    assert.equal(createRes.order.taxAmount, 100_000);
  } finally {
    globalThis.fetch = originalFetch;
    clearAllAdminCache();
  }
});

test('adminApi.createStockMovement omits null or blank optional fields and preserves valid payload fields', async () => {
  clearAllAdminCache();
  const originalFetch = globalThis.fetch;
  const bodies: Array<Record<string, unknown>> = [];

  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    if (typeof init?.body === 'string') {
      bodies.push(JSON.parse(init.body) as Record<string, unknown>);
    }
    return new Response(
      JSON.stringify({
        movement: {
          id: 'mov-1',
          warehouseId: 'wh-1',
          variantId: 'var-1',
          movementType: 'opening_balance',
          quantityChange: 5,
          balanceAfter: 5,
          createdAt: '2026-12-09T10:00:00Z',
        },
      }),
      { status: 201, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  try {
    const res = await adminApi.createStockMovement({
      warehouseId: ' wh-1 ',
      variantId: ' var-1 ',
      movementType: 'opening_balance',
      quantityChange: 5.9,
      shelfLocation: null,
      minStockAlert: null,
      referenceType: '   ',
      referenceId: null,
      noteFa: ' موجودی اولیه ',
      idempotencyKey: ' key-1 ',
    });

    assert.equal(res.movement?.id, 'mov-1');
    assert.equal(bodies.length, 1);
    const sent = bodies[0];
    assert.equal(sent.warehouseId, 'wh-1');
    assert.equal(sent.variantId, 'var-1');
    assert.equal(sent.quantityChange, 5);
    assert.equal(sent.noteFa, 'موجودی اولیه');
    assert.equal(sent.idempotencyKey, 'key-1');
    assert.equal('shelfLocation' in sent, false);
    assert.equal('minStockAlert' in sent, false);
    assert.equal('referenceType' in sent, false);
    assert.equal('referenceId' in sent, false);
  } finally {
    globalThis.fetch = originalFetch;
    clearAllAdminCache();
  }
});

test('adminApi.listOrders sends limit alongside pageSize and parses limit-based pagination on page 2', async () => {
  clearAllAdminCache();
  const originalFetch = globalThis.fetch;
  const requests: string[] = [];

  const sampleOrders = Array.from({ length: 18 }, (_, idx) => ({
    id: `ord-${idx + 1}`,
    orderCode: `AMS-${1001 + idx}`,
    customerName: `مشتری ${idx + 1}`,
    customerPhone: '09120000000',
    city: 'تهران',
    shippingAddress: 'خیابان ولیعصر',
    postalCode: '1234567890',
    deliverySlot: 'express',
    totalAmount: 1_000_000,
    status: 'paid',
    items: [],
    createdAt: '2026-12-09T10:00:00Z',
  }));

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input.toString();
    const parsedUrl = new URL(url, 'http://localhost');
    requests.push(`${parsedUrl.pathname}${parsedUrl.search}`);

    if (parsedUrl.pathname === '/api/admin/orders') {
      const page = Number(parsedUrl.searchParams.get('page') || 1);
      const limit = Number(parsedUrl.searchParams.get('limit') || 50);
      const offset = (page - 1) * limit;
      return new Response(
        JSON.stringify({
          orders: sampleOrders.slice(offset, offset + limit),
          total: sampleOrders.length,
          page,
          limit,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response(JSON.stringify({ error: 'Not Found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    const page1 = await adminApi.listOrders({ page: 1, pageSize: 12 });
    const page2 = await adminApi.listOrders({ page: 2, pageSize: 12 });

    assert.ok(requests[0].includes('page=1'));
    assert.ok(requests[0].includes('pageSize=12'));
    assert.ok(requests[0].includes('limit=12'));

    assert.equal(page1.items.length, 12);
    assert.equal(page1.total, 18);
    assert.equal(page1.pageSize, 12);
    assert.equal(page1.totalPages, 2);

    assert.equal(page2.items.length, 6);
    assert.equal(page2.items[0].orderCode, 'AMS-1013');
    assert.equal(page2.items[5].orderCode, 'AMS-1018');
    assert.equal(page2.page, 2);
    assert.equal(page2.pageSize, 12);
    assert.equal(page2.totalPages, 2);
  } finally {
    globalThis.fetch = originalFetch;
    clearAllAdminCache();
  }
});

