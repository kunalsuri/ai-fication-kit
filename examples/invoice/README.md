<!-- Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved. -->
# invoice

Writes invoices and the monthly export for the bookkeeper. Amounts are in cents. Needs Node 22 or newer, no packages.

```bash
node bin/invoice.js print data/orders.json
node bin/invoice.js export data/orders.json > export.csv
npm test
```

Customers are in `data/customers.json`. Coupon codes are in `src/discount.js`. All data here is invented.
