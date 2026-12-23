// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { discountPercent } from '../src/discount.js';

test('customer discount', () => {
  assert.equal(discountPercent({ discount: 8 }), 8);
});

test('coupon', () => {
  assert.equal(discountPercent({}, 'SPRING10'), 10);
});
