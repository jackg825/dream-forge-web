import test from 'node:test';
import assert from 'node:assert/strict';
import { getPostAuthDestination } from '../src/lib/auth-return.ts';
import { projectStages } from '../src/lib/project-history.ts';
import { formatOrderAmount } from '../src/lib/order-amount.ts';

test('sign-in resumes a deep link with query, hash and existing escaping intact', () => {
  for (const target of ['/dashboard/orders/details?id=42', '/viewer?id=a%2Fb#model-files', '/generate?mode=cloud&id=123']) {
    assert.equal(getPostAuthDestination('?' + new URLSearchParams({ returnTo: target })), target);
  }
});

test('sign-in ignores external or malformed redirects and sign-in loops', () => {
  for (const target of ['', '/auth/', 'https://example.com', '//example.com', '/\\example.com', '/..//example.com', '/\n/example.com']) {
    assert.equal(getPostAuthDestination('?' + new URLSearchParams({ returnTo: target })), '/dashboard');
  }
});

test('reviewable drafts and views stay separate from running jobs', () => {
  const matching = (filter) => Object.keys(projectStages).filter((key) => projectStages[key].filter === filter);
  assert.deepEqual(matching('pending'), ['draft', 'images-ready', 'mesh-ready']);
  assert.deepEqual(matching('processing'), ['batch-queued', 'batch-processing', 'generating-images', 'generating-mesh', 'generating-texture']);
  assert.deepEqual(matching('completed'), ['completed']);
  assert.deepEqual(matching('failed'), ['failed']);
});

test('orders display the currency on the stored order for either locale', () => {
  for (const locale of ['en', 'zh-TW']) {
    for (const currency of ['USD', 'CNY', 'TWD']) {
      assert.equal(formatOrderAmount(3810, currency, locale), (38.10).toLocaleString(locale, { style: 'currency', currency }));
    }
  }
});
