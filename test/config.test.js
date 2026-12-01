import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG, isConfigured, normalizeConfig } from '../src/config.js';

test('normalizeConfig applies the defaults and cleans the MPRN', () => {
  const config = normalizeConfig({ mprn: ' 10123 456789 ', email: ' a@b.ie ', password: 'x' });
  assert.equal(config.mprn, '10123456789');
  assert.equal(config.email, 'a@b.ie');
  assert.equal(config.sync_interval_hours, DEFAULT_CONFIG.sync_interval_hours);
  assert.equal(config.high_consumption_kwh, 0);
});

test('normalizeConfig rejects nonsense numbers', () => {
  const config = normalizeConfig({ sync_interval_hours: 'abc', high_consumption_kwh: -3 });
  assert.equal(config.sync_interval_hours, 6);
  assert.equal(config.high_consumption_kwh, 0);
});

test('isConfigured needs an 11-digit MPRN, an e-mail and a password', () => {
  assert.equal(isConfigured(normalizeConfig()), false);
  assert.equal(isConfigured(normalizeConfig({ mprn: '123', email: 'a', password: 'b' })), false);
  assert.equal(
    isConfigured(normalizeConfig({ mprn: '10123456789', email: 'a@b.ie', password: 'b' })),
    true,
  );
});
