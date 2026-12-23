// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.

export const RATES = { normal: 19, reduced: 7, none: 0 };

export function lineTax(net, kind) {
  var rate = RATES[kind || 'normal'];
  if (rate === undefined) throw new Error('unknown tax kind: ' + kind);
  return Math.floor((net * rate) / 100);
}
