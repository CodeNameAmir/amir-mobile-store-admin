import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getBrandLogoStatus,
  hasBuiltInBrandLogo,
  normalizeBrandLogoKey,
  resolveBuiltInBrandKey,
} from './brandLogos';

test('normalizeBrandLogoKey normalizes spacing, hyphens, and case', () => {
  assert.equal(normalizeBrandLogoKey('Music Apollo'), 'musicapollo');
  assert.equal(normalizeBrandLogoKey('music-apollo'), 'musicapollo');
  assert.equal(normalizeBrandLogoKey('  QCY '), 'qcy');
  assert.equal(normalizeBrandLogoKey(''), '');
});

test('resolveBuiltInBrandKey matches storefront built-in brand logos by name or slug', () => {
  assert.equal(resolveBuiltInBrandKey('Apple'), 'apple');
  assert.equal(resolveBuiltInBrandKey('Samsung', 'samsung'), 'samsung');
  assert.equal(resolveBuiltInBrandKey('Xiaomi'), 'xiaomi');
  assert.equal(resolveBuiltInBrandKey('Huawei'), 'huawei');
  assert.equal(resolveBuiltInBrandKey('Anker'), 'anker');
  assert.equal(resolveBuiltInBrandKey('Music Apollo', 'music-apollo'), 'musicapollo');
  assert.equal(resolveBuiltInBrandKey('Nothing', 'nothing'), 'nothing');
  assert.equal(resolveBuiltInBrandKey('QCY', 'qcy'), 'qcy');
  assert.equal(resolveBuiltInBrandKey('Sony', 'sony'), 'sony');
  assert.equal(resolveBuiltInBrandKey('Unknown Brand', 'music-apollo'), 'musicapollo');
  assert.equal(resolveBuiltInBrandKey('Custom Local Brand', 'custom-local'), null);
  assert.equal(hasBuiltInBrandLogo('Huawei'), true);
  assert.equal(hasBuiltInBrandLogo('Custom Local Brand'), false);
});

test('getBrandLogoStatus distinguishes custom URL, built-in storefront logo, and none', () => {
  assert.equal(getBrandLogoStatus('https://cdn.example.com/apple.png', 'Apple', 'apple'), 'custom');
  assert.equal(getBrandLogoStatus('', 'Apple', 'apple'), 'builtin');
  assert.equal(getBrandLogoStatus('   ', 'Music Apollo', 'music-apollo'), 'builtin');
  assert.equal(getBrandLogoStatus('', 'Custom Local Brand', 'custom-local'), 'none');
});
