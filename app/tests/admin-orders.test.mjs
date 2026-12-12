import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isTrackingUrl,
  nextStatuses,
  priceInCents,
  samePricing,
} from '../src/components/admin/orders/workflow.ts';
import { DEFAULT_PRICING, ORDER_STATUS_TRANSITIONS } from '../../functions/src/domain/order/types.ts';

test('the order editor offers only transitions accepted by the server', () => {
  assert.deepEqual(nextStatuses, ORDER_STATUS_TRANSITIONS);
});

test('tracking links follow the server’s HTTP(S) and length rules', () => {
  for (const value of ['https://tracking.example.test/path?id=22', 'http://example.test']) {
    assert.equal(isTrackingUrl(value), true);
  }
  for (const value of ['', '/relative', 'mailto:abc', 'javascript:void(0)', 'https://' + 'a'.repeat(2048)]) {
    assert.equal(isTrackingUrl(value), false);
  }
});

test('prices preserve cents, including explicit 0, while incomplete edits stay unsavable', () => {
  for (const [input, expected] of [['0', 0], ['0.10', 10], ['5.9', 590], ['12.35', 1235], ['1000000.00', 100000000]]) {
    assert.equal(priceInCents(input), expected);
  }
  for (const input of ['', ' ', '1.', '0.001', '1e4', '51abc', '-1', '1000000.01']) {
    assert.equal(priceInCents(input), null);
  }
});

test('a price changed by another admin blocks replacement, even for hidden materials', () => {
  const refreshed = structuredClone(DEFAULT_PRICING);
  assert.ok(samePricing(DEFAULT_PRICING, refreshed));
  refreshed.resin['10x10x10'] += 1;
  assert.equal(samePricing(DEFAULT_PRICING, refreshed), false);
  delete refreshed.resin;
  assert.equal(samePricing(DEFAULT_PRICING, refreshed), false);
});
