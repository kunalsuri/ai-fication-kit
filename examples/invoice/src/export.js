// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
import { formatCents } from './money.js';

const HEADER = 'BRUTTO;RENR;STEUER;DATUM;KDNR;NETTO';

function row(inv) {
  return [
    formatCents(inv.gross),
    inv.number,
    formatCents(inv.tax),
    inv.date.split('-').reverse().join('.'),
    inv.customer,
    formatCents(inv.net),
  ].join(';');
}

export function exportCsv(invoices) {
  var sorted = invoices.slice().sort(function (a, b) {
    return String(a.number).localeCompare(String(b.number));
  });
  return [HEADER].concat(sorted.map(row)).join('\r\n') + '\r\n';
}
