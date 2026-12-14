- Feature maintenance is server-enforced through validated site_settings flags; paid order status remains accessible so existing payments can settle.
- Jaspay uses the linked connector gateway only on the server with a 2% selling markup (`applyJaspayMarkup`), 5-minute catalog cache, Saldo Xensyisme payment (`jaspay_balance_create`), customer-scoped `jaspay_orders` lookups, and automatic one-time wallet refund (`jaspay_refund_order`) on failure.
- PPOB opens immediately with a five-minute, memory-only catalog shared by same-origin frames; purchase prices remain server-validated.
- PPOB images resolve through the central brand map and CDN pointers, with a store-image fallback for new providers or failed loads so cards never lose their image.
- Google Play subscriptions are verified through server routes and synchronized into existing memberships atomically; store encrypted tokens only server-side to prevent client entitlement grants or cross-customer restores.

- PPOB failure refunds run in a database trigger with a unique ledger entry; balance purchases lock the customer and request, while ambiguous provider responses remain processing to prevent double credits or duplicate delivery.
- Suntik Xen/NF V2 adapters are reseller-gated; only an adapter 502 allows the browser to call the owner's nftoken API directly (no cookies/session), since the site blocks server traffic; if both fail, the owner's site is embedded so its own hCaptcha/challenge runs on its domain.
- Free Nokos normalizes display-formatted phone numbers and drops invalid inventory rows individually, keeping the same length validation in requests and SMS matching so a bad provider row cannot break every country or expose another inbox.
- Public, visitor-independent reads (settings, catalog, plans, popups, PPOB price list, feature flags) go through `cached()` in `shared-cache.server.ts` (10–60s, single-flight); never cache per-customer data there, so traffic spikes share one database read.
