import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NOTIFICATION_CHANNELS,
  NOTIFICATION_EVENT_META,
  NOTIFICATION_EVENT_TYPES,
  buildOrderEventMessage,
  buildPriceDropEventMessage,
  calculateSmsSegments,
  createDefaultNotificationPreferences,
  filterChannelsByPreferences,
  isChannelAllowedForEvent,
  isValidIranianMobile,
  normalizeIranianMobile,
} from './notifications';

test('NOTIFICATION_EVENT_TYPES and NOTIFICATION_EVENT_META cover all 12 event types', () => {
  assert.equal(NOTIFICATION_EVENT_TYPES.length, 12);
  assert.deepEqual(NOTIFICATION_CHANNELS, ['in_site', 'sms', 'email', 'push']);

  for (const eventType of NOTIFICATION_EVENT_TYPES) {
    const meta = NOTIFICATION_EVENT_META[eventType];
    assert.ok(meta, `missing metadata for ${eventType}`);
    assert.equal(meta.type, eventType);
    assert.ok(meta.label.length > 0);
    assert.ok(meta.defaultTitle.length > 0);
    assert.ok(meta.defaultMessage.length > 0);
    assert.ok(meta.defaultLink.startsWith('/'));
  }
});

test('notification preferences gating checks global toggle, channel toggle, and event matrix', () => {
  const prefs = createDefaultNotificationPreferences();
  assert.equal(prefs.enabled, true);
  assert.equal(isChannelAllowedForEvent(prefs, 'order_created', 'sms'), true);
  assert.equal(isChannelAllowedForEvent(prefs, 'review_submitted', 'sms'), false);
  assert.equal(isChannelAllowedForEvent(prefs, 'review_submitted', 'push'), false);
  assert.equal(isChannelAllowedForEvent(prefs, 'review_submitted', 'in_site'), true);

  assert.deepEqual(
    filterChannelsByPreferences(prefs, 'review_submitted', ['in_site', 'sms', 'email', 'push']),
    ['in_site', 'email']
  );

  // Disable channel globally
  prefs.channels.email = false;
  assert.deepEqual(
    filterChannelsByPreferences(prefs, 'order_created', ['in_site', 'sms', 'email', 'push']),
    ['in_site', 'sms', 'push']
  );

  // Disable notifications globally
  prefs.enabled = false;
  assert.deepEqual(
    filterChannelsByPreferences(prefs, 'order_created', ['in_site', 'sms', 'email', 'push']),
    []
  );
});

test('normalizeIranianMobile and isValidIranianMobile handle Persian digits and country prefixes', () => {
  assert.equal(normalizeIranianMobile('۰۹۱۲۳۴۵۶۷۸۹'), '09123456789');
  assert.equal(normalizeIranianMobile('+98 912-345-6789'), '09123456789');
  assert.equal(normalizeIranianMobile('00989123456789'), '09123456789');
  assert.equal(normalizeIranianMobile('989123456789'), '09123456789');
  assert.equal(normalizeIranianMobile('9123456789'), '09123456789');

  assert.equal(isValidIranianMobile('۰۹۱۲۳۴۵۶۷۸۹'), true);
  assert.equal(isValidIranianMobile('+989351112233'), true);
  assert.equal(isValidIranianMobile('02188776655'), false);
  assert.equal(isValidIranianMobile('09123'), false);
});

test('calculateSmsSegments accurately computes GSM ASCII vs Persian Unicode segment counts', () => {
  assert.deepEqual(calculateSmsSegments(''), {
    length: 0,
    isUnicode: false,
    perPart: 160,
    parts: 0,
  });

  const asciiSingle = calculateSmsSegments('a'.repeat(160));
  assert.equal(asciiSingle.isUnicode, false);
  assert.equal(asciiSingle.parts, 1);

  const asciiMulti = calculateSmsSegments('a'.repeat(161));
  assert.equal(asciiMulti.isUnicode, false);
  assert.equal(asciiMulti.perPart, 153);
  assert.equal(asciiMulti.parts, 2);

  const persianSingle = calculateSmsSegments('سلام امیر'.repeat(7));
  assert.equal(persianSingle.isUnicode, true);
  assert.equal(persianSingle.perPart, 70);
  assert.equal(persianSingle.parts, 1);

  const persianMulti = calculateSmsSegments('س'.repeat(71));
  assert.equal(persianMulti.isUnicode, true);
  assert.equal(persianMulti.perPart, 67);
  assert.equal(persianMulti.parts, 2);
});

test('buildOrderEventMessage maps shipped, delivered, and status changes with tracking code', () => {
  const shipped = buildOrderEventMessage({
    orderCode: '#AMIR-501',
    customerName: 'علی رضایی',
    status: 'shipped',
    trackingCode: 'TRK-9988',
  });
  assert.equal(shipped.eventType, 'order_shipped');
  assert.match(shipped.title, /AMIR-501/);
  assert.match(shipped.message, /TRK-9988/);
  assert.match(shipped.message, /علی رضایی/);

  const delivered = buildOrderEventMessage({
    orderCode: 'AMIR-502',
    status: 'delivered',
  });
  assert.equal(delivered.eventType, 'order_delivered');
  assert.match(delivered.title, /AMIR-502/);

  const processing = buildOrderEventMessage({
    orderCode: 'AMIR-503',
    status: 'processing',
  });
  assert.equal(processing.eventType, 'order_status_changed');
  assert.match(processing.message, /AMIR-503/);
});

test('buildPriceDropEventMessage calculates discount percentage and formats message', () => {
  const res = buildPriceDropEventMessage({
    productName: 'آیفون ۱۶ پرو',
    oldPrice: 100_000_000,
    newPrice: 85_000_000,
  });
  assert.equal(res.discountPercent, 15);
  assert.match(res.title, /آیفون ۱۶ پرو/);
  assert.match(res.message, /کاهش یافت/);
});
