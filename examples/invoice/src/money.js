// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.

export function formatCents(cents) {
  var sign = cents < 0 ? '-' : '';
  var abs = Math.abs(cents);
  return sign + Math.floor(abs / 100) + ',' + String(abs % 100).padStart(2, '0');
}

export function parsePrice(text) {
  var parts = String(text).trim().replace(',', '.').split('.');
  var euros = parseInt(parts[0], 10);
  var rest = parseInt(((parts[1] || '') + '00').slice(0, 2), 10);
  if (isNaN(euros) || isNaN(rest)) throw new Error('bad price: ' + text);
  return euros * 100 + rest;
}
