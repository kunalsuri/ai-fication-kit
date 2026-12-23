// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.

const COUPONS = {
  WELCOME5: 5,
  SPRING10: 10,
  FAIR15: 15,
};

export function discountPercent(customer, code) {
  var percent = 0;
  if (code && COUPONS[code]) percent += COUPONS[code];
  if (customer && customer.discount && !percent) percent += customer.discount;
  return percent;
}

export function applyDiscount(cents, percent) {
  if (!percent) return cents;
  return Math.round((cents * (100 - percent)) / 100);
}
