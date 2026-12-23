#!/usr/bin/env node
// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
import { readFileSync } from 'node:fs';
import { exportCsv } from '../src/export.js';
import { createInvoice, renderInvoice } from '../src/invoice.js';

const customers = JSON.parse(readFileSync(new URL('../data/customers.json', import.meta.url), 'utf8'));

function findCustomer(id) {
  for (var i = 0; i < customers.length; i++) {
    if (customers[i].id == id) return customers[i];
  }
  throw new Error('unknown customer ' + id);
}

const [command, file] = process.argv.slice(2);

if ((command !== 'print' && command !== 'export') || !file) {
  console.error('usage: invoice print|export <orders.json>');
  process.exit(2);
}

const orders = JSON.parse(readFileSync(file, 'utf8'));
const invoices = orders.map((order) => createInvoice(order, findCustomer(order.customer)));

if (command === 'export') {
  process.stdout.write(exportCsv(invoices));
} else {
  for (const inv of invoices) console.log(renderInvoice(inv, findCustomer(inv.customer)) + '\n');
}
