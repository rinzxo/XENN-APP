<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Architecture rules
- Jaspay account options are built in a shared browser/server helper using the live catalog's supported modes; keep own-account credentials separate from new-account passwords to prevent incorrect provider payloads.
- Free Nokos Xen checks reseller membership on every adapter call, caches FreeNumber public feeds, and filters by inventory number; only an adapter 502 permits credential-free browser fallback to the public CORS API, never on 403, with no SMS storage or provider iframe.
- Developer API validation sends a real read-only GET to the existing reseller balance endpoint; never simulate a purchase or expose the key in results, so testing cannot deduct balance or allocate stock.
- Brand image/video assets use CDN pointers; the raw customer HTML references their stable asset URLs and React views import the pointers to avoid expiring external video links.
- Serve customer HTML at `/`; preserve its home/catalog/navigation. Add PPOB via same-origin iframe; scope `storefront.css` to additions and profile.
- Customers are anonymous: a random token (hashed in `customers.token_hash`) is the identity; all customer data access goes through `src/lib/customer-api.server.ts` using the service role.
- All app tables are server-only (RLS on, no anon/authenticated grants); admin access goes through `src/lib/admin.functions.ts`, which checks `is_admin` before using the service role.
- Stock passwords/cookies and purchased access codes are AES-GCM encrypted with `STOCK_ENCRYPTION_KEY`; access codes are stored as peppered hashes.
- Stock reservation, payment finalisation and code redemption run in locking SQL functions so a stock or code can never be used twice.
- Uploaded images live in the private `media` bucket and are served via `/api/public/media/*` (public buckets are blocked in this workspace).
- Call `createServerFn(...)` directly in each export, never through a wrapper factory: the compiler only turns direct calls into server RPCs, otherwise the handler runs in the browser.
- New QRIS orders use Kasera through its linked connector in `kasera.server.ts`; verify live IDR amounts by provider reads, retaining PayinAja status checks for legacy orders.
- Bulk orders keep one Library item per order and all stock allocations in `order_stock_items`; locking SQL reserves/fulfills the entire quantity and TXT downloads verify customer ownership and payment.
- Release Kasera reservations only after a provider-confirmed terminal status, never from a local expiry timer, to avoid selling stock during delayed confirmation.
- Customer AI/support is an isolated same-origin TanStack iframe route using AI Elements, preserving the original HTML styling; chat threads are memory-only and navigate by thread URL.
- Telegram CS contacts use a dedicated validated site_settings key, managed through admin-checked server functions; only active contacts are exposed and chat never reads purchased credentials.
- AI chat uses the Gateway Responses SDK server-side with full active-thread history and no provider conversation storage; complaints are deterministically handed to the CS menu.
- Customer tools run in same-origin leaf-route iframes to preserve the raw storefront; NF conversion calls the selected third-party service directly from the browser only with explicit consent, without persisting cookies or tokens.
- Reseller API lives at `/api/public/v1/*` (`reseller-api.server.ts`): hashed per-customer `XENSY_` API keys (also AES-GCM encrypted so the owner can re-view them in the Developer menu), membership re-checked on every request via `reseller-rules.ts`, and balance purchases/top-ups run in locking SQL (`balance_purchase`, `finalize_topup`) so saldo and stock can't be double-spent.
- Generator Email tool reads inboxes server-side via `/api/public/temp-mail` (reseller-gated, link host-validated) and renders email HTML only in a script-less sandboxed iframe, since the site has no CORS and mail content is untrusted.
- EmailQu tool reads inboxes and Outlook combos server-side via `/api/public/emailqu` (reseller-gated, address host-validated, combos never stored or logged) and renders mail HTML only in a script-less sandboxed iframe.
- AI Generate Gambar uses the Gateway image model server-side via `/api/public/ai-image` (reseller-gated, rate-limited, images returned inline and never stored); unofficial third-party app backends are not used.

- Restock notifications are derived from `add_stock` admin audit rows (product name in metadata) via the public `restock_feed` action; storefront polls and toasts unseen ones.
- Phone push uses the Firebase Messaging connector: devices register via the `push_register` customer action into server-only `push_tokens`; `addStock` calls `pushToAll` (push.server.ts), which prunes stale tokens and never throws so stock saves are not blocked.
- NF XEN renders only the owner's hCaptcha widget in our UI for the customer to solve manually; `/api/public/nf-xen` (reseller-gated, rate-limited) forwards that single token to the owner's generator and returns only Netflix links, never automating the challenge or returning account details.
- Access is subscription-only: paid `reseller_access` orders become memberships in locking `finalize_subscription_order` (no access codes); trial memberships (`source='trial'`) are claimed via `claim_trial` (one per customer and per IP hash per campaign) and never pass `membershipState`, so features/API stay subscription-only; the trial product/daily-limit rule lives inside `create_bulk_product_order` so it can't be bypassed client-side.
- Customer login is email+password on the `/masuk` route (signup verified by email code, reset via server `reset_request` gated by a signed captcha); the session token is exchanged server-side in `google_login` (name kept for compatibility) to link/rotate the customer token, and owner emails get lifetime membership — the raw storefront never touches auth directly.
- Customer avatars upload to `media/avatars/*` through the `update_avatar` action (data URL ≤2MB or https link); admin gifts use `giftSubscription`, extending any active expiry (0 days = lifetime).
- ID/EN strings use `public/i18n.js`. PPOB calls the H2H provider server-side (MD5-signed, provider name never shown in UI); SQL locks sync and paid fulfillment to prevent quota abuse and duplicate purchases.
- Referral uses customer-token auth and server-only balances; paid subscription settlement and Play expiry advances create deduplicated rewards, while locking SQL prevents double withdrawals and creator trials.
- Referral access never depends on membership; require customer identity, and keep paid-feature/API gates separate so free accounts can invite and apply safely.
- Stock links use enc_link with the existing AES-GCM key and are exposed only by admin-checked reveal or paid, owner-scoped Library/TXT/API reads; validate HTTPS to prevent executable links.
- Developer catalog reads are live and paginated with SQL stock aggregation; normalize image URLs for external consumers so new products and large inventories propagate without key rotation.
- Show the canonical published API address in Developer while keeping internal requests same-origin, so preview hosts are never copied into reseller integrations.
- Bottom navigation resolves drag destinations on pointer release and keeps decorative children noninteractive, so quick taps remain reliable.

- Stock totals shown in admin and storefront come from SQL aggregation (`product_stock_summary` / `available_stock_counts`), never from counting API-fetched rows, because the data API returns at most 1000 rows per request.

- Auto Create uses same-origin frames; NF V2 sends manual hCaptcha/country to comdev, whitelists SSE links, and never stores credentials or tokens.
- Internal tool fetches send the storefront customer session via customer-session.ts; never attach these headers to external provider requests, because preview cookies may be unavailable and customer tokens must not leak.
- Developer API excludes Jaspay and every Auto Create namespace before provider calls or wallet writes; storefront services remain separate.
