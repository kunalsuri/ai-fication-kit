// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
import { applyDiscount, discountPercent } from './discount.js';
import { formatCents } from './money.js';
import { lineTax } from './tax.js';

export function createInvoice(order, customer) {
  if (!order.lines || !order.lines.length) throw new Error('empty order');
  var percent = discountPercent(customer, order.coupon);
  var net = 0;
  var tax = 0;
  var lines = order.lines.map(function (line) {
    var amount = applyDiscount(line.price * line.quantity, percent);
    var t = lineTax(amount, line.tax);
    net += amount;
    tax += t;
    return { text: line.text, quantity: line.quantity, net: amount, tax: t };
  });
  return {
    number: order.number,
    date: order.date,
    customer: customer.id,
    lines: lines,
    net: net,
    tax: tax,
    gross: net + tax,
  };
}

// used by the print command
export function renderInvoice(invoice, customer) {
  var out = ['Invoice ' + invoice.number + '   ' + invoice.date, customer.name, customer.city, ''];
  invoice.lines.forEach(function (l) {
    out.push(l.quantity + ' x ' + l.text + '   ' + formatCents(l.net));
  });
  out.push('', 'Net    ' + formatCents(invoice.net));
  out.push('Tax    ' + formatCents(invoice.tax));
  out.push('Total  ' + formatCents(invoice.gross) + ' EUR');
  return out.join('\n');
}
