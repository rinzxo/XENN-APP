import { API_BASE_URL } from './config';

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 400, code = 'API_ERROR') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export type CatalogProduct = {
  id: string;
  name: string;
  description: string | null;
  package_label: string | null;
  duration_label: string | null;
  logo_url: string | null;
  accent_color: string | null;
  price: number;
  display_order: number | null;
  stock_count: number;
  in_stock: boolean;
};

export type PlanCapabilities = {
  auto_create: boolean;
  nf_daily_limit?: number | null;
  methods: boolean;
  gift_passes?: number;
  developer?: boolean;
};

export type NfQuotaState = {
  used: number;
  limit: number | null;
  remaining: number | null;
};

export type GiftPassItem = {
  id: string;
  slot_index: number;
  code: string;
  duration_days: number;
  status: 'available' | 'claimed' | 'revoked';
  claimed_by_name: string | null;
  claimed_at: string | null;
};

export type ResellerPlan = {
  id: string;
  name: string;
  duration_days: number | null;
  price: number;
  promo_price: number | null;
  final_price: number;
  upgrade_price?: number | null;
  upgrade_credit?: number | null;
  capabilities?: PlanCapabilities;
};

export type ResellerStatus = {
  active: boolean;
  status: string;
  plan?: string | null;
  duration_days?: number | null;
  expires_at: string | null;
  capabilities?: PlanCapabilities;
  nf_quota?: NfQuotaState | null;
  trial: {
    expires_at: string;
    label?: string;
    used_today: number;
    limit: number;
    remaining: number;
  } | null;
  trial_claimed: boolean;
};

export type LibraryItem = {
  id: string;
  type: string;
  name: string;
  duration: string | null;
  logo: string | null;
  date: string;
  order_code: string;
  status: string;
  quantity: number;
};

export type ChannelLink = {
  id: string;
  title: string;
  url: string;
};

export type PromoPopup = {
  id: string;
  title: string;
  image_url: string;
  target_url: string | null;
  frequency: string;
  updated_at: string;
};

export type SupportContact = {
  id?: string;
  name: string;
  role?: string;
  telegram?: string;
  url?: string;
};

export type CustomerProfile = {
  display_name: string;
  icon_url: string;
  email: string | null;
  email_verified?: boolean;
  google: boolean;
  joined_at: string;
  customer_id: string;
  balance: number;
  reseller: ResellerStatus;
  library: LibraryItem[];
  creator_verified: boolean;
};

export type DramaEpisode = {
  episode: number;
  url: string;
};

export type DramaItem = {
  slug: string;
  name: string;
  cover: string;
  rating: string | number | null;
  total_episodes: number | null;
  genres: string[];
  short_desc: string;
  episodes?: DramaEpisode[];
};

export type BootstrapResponse = {
  ok: true;
  settings: Record<string, unknown>;
  catalog: CatalogProduct[];
  plans: ResellerPlan[];
  popups: PromoPopup[];
  channels: ChannelLink[];
  qris_configured: boolean;
  payment_open: boolean;
  trial_offer: { days: number; hours?: number | null; label?: string } | null;
  customer: CustomerProfile | null;
};

export type OrderPayload = {
  order_code: string;
  product_name_snapshot: string;
  price_snapshot: number;
  provider_amount: number | null;
  payment_status: string;
  qris_image: string | null;
  qris_url: string | null;
  expires_at: string | null;
  order_type: string;
  quantity: number;
  fulfillment_status: string | null;
};

export type CreateOrderResponse =
  | {
      ok: true;
      paid_with_balance: true;
      order_code: string;
      balance: number;
      library: LibraryItem[];
    }
  | {
      ok: true;
      paid_with_balance?: false;
      order: OrderPayload;
    };

export type CheckOrderResponse = {
  ok: true;
  status: string;
  order: OrderPayload | null;
  library: LibraryItem[];
};

export type LibraryDetail =
  | {
      kind: 'code';
      code: string | null;
      code_status: string | null;
    }
  | {
      kind: 'stock';
      stock_type: string | null;
      email: string | null;
      password: string | null;
      cookies: string | null;
      link: string | null;
      notes: string;
    };

export type MethodMediaItem = {
  id: string;
  media_type: 'image' | 'video';
  url: string;
  mime_type: string;
  caption: string;
};

export type MethodItem = {
  id: string;
  title: string;
  link_url?: string;
  description: string;
  media: MethodMediaItem[];
};

export type MethodsResponse = {
  ok: true;
  watermark: string;
  methods: MethodItem[];
};

const RETRYABLE_ACTIONS = new Set([
  'bootstrap',
  'restock_feed',
  'support',
  'methods',
  'google_login',
]);

async function requestJsonOnce<T>(
  url: string,
  opts: {
    method?: 'GET' | 'POST';
    body?: unknown;
    token?: string | null;
    extraHeaders?: Record<string, string>;
    timeoutMs?: number;
  } = {},
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 25_000);
  try {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
      ...opts.extraHeaders,
    };

    const res = await fetch(url, {
      method: opts.method ?? 'POST',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: controller.signal,
    });

    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok || !data || data.ok === false) {
      const code = typeof data?.error === 'string' ? data.error : 'API_ERROR';
      const msg =
        (typeof data?.message === 'string' && data.message) ||
        (typeof data?.error === 'string' && data.error) ||
        `HTTP ${res.status}`;
      throw new ApiError(msg, res.status, code);
    }
    return data as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiError('Koneksi timeout. Periksa jaringan lalu coba lagi.', 408, 'TIMEOUT');
    }
    throw new ApiError('Gagal terhubung ke server. Periksa koneksi internet.', 0, 'NETWORK');
  } finally {
    clearTimeout(timer);
  }
}

async function requestJson<T>(
  url: string,
  opts: {
    method?: 'GET' | 'POST';
    body?: unknown;
    token?: string | null;
    extraHeaders?: Record<string, string>;
    timeoutMs?: number;
    retryable?: boolean;
  } = {},
): Promise<T> {
  const maxAttempts = opts.retryable ? 3 : 1;
  let lastErr: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await requestJsonOnce<T>(url, opts);
    } catch (err) {
      lastErr = err;
      const transient =
        err instanceof ApiError &&
        (err.status === 0 || err.status === 408 || err.status === 429 || err.status >= 500);
      if (!transient || attempt + 1 >= maxAttempts) throw err;
      // Jittered backoff spreads traffic bursts when thousands of clients retry concurrently
      const delayMs = 700 + attempt * 500 + Math.floor(Math.random() * 800);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw lastErr;
}

export async function customerAction<T>(
  action: string,
  body: Record<string, unknown> = {},
  token?: string | null,
): Promise<T> {
  return requestJson<T>(`${API_BASE_URL}/api/public/c/${encodeURIComponent(action)}`, {
    method: 'POST',
    body,
    token,
    retryable: RETRYABLE_ACTIONS.has(action),
  });
}

export type ClaudeReffItem = {
  id: string;
  url: string;
  source: string;
  note?: string;
  found_at: string;
  created_at: string;
};

export type AiCatalogModel = {
  id: string;
  object: 'model';
  created: number;
  owned_by: string;
  name: string;
  is_default: boolean;
  available: boolean;
  description?: string;
};

export type AiApiKeyItem = {
  id: string;
  key_prefix: string;
  name: string;
  is_active: boolean;
  used_today: number;
  created_at: string;
  last_used_at: string | null;
};

export type AiQuotaInfo = {
  daily_limit: number;
  used_today: number;
  remaining_today: number;
  rpm_limit: number;
  max_keys: number;
};

export type NfXenV2Country = {
  id: string;
  code: string;
  name: string;
  flag: string;
  available_count: number;
  in_stock: boolean;
};

export type NfXenV2Result = {
  id: string;
  country_code: string;
  country_name: string;
  country_flag: string;
  stock_type: 'link' | 'email_password' | 'cookies';
  email: string | null;
  password: string | null;
  cookies: string | null;
  link: string | null;
  notes: string;
};

export type NfConvertV3Response = {
  ok: true;
  rawCookie?: string;
  token: string | null;
  links: { pc: string | null; android: string | null; tv: string | null };
};

export const api = {
  bootstrap: (token?: string | null) => customerAction<BootstrapResponse>('bootstrap', {}, token),
  restockFeed: () =>
    customerAction<{ ok: true; items: { id: string; at: string; name: string }[] }>('restock_feed'),
  supportContacts: () =>
    customerAction<{ ok: true; contacts: SupportContact[] }>('support'),
  initGuest: (displayName: string) =>
    customerAction<{ ok: true; token: string; recovery_code: string }>('init', {
      display_name: displayName,
      icon_url: '',
    }),
  recover: (recoveryCode: string) =>
    customerAction<{ ok: true; token: string; recovery_code: string }>('recover', {
      recovery_code: recoveryCode,
    }),
  exchangeSupabaseLogin: (
    accessToken: string,
    existingToken?: string | null,
    referralCode?: string,
  ) =>
    customerAction<{ ok: true; token: string; is_new: boolean; referral_bonus: number }>(
      'google_login',
      {
        access_token: accessToken,
        ...(referralCode ? { referral_code: referralCode } : {}),
      },
      existingToken,
    ),
  logout: (token?: string | null) => customerAction<{ ok: true }>('logout', {}, token),
  updateProfile: (displayName: string, token: string) =>
    customerAction<{ ok: true }>('update_profile', { display_name: displayName }, token),
  updateAvatar: (payload: { image?: string; url?: string }, token: string) =>
    customerAction<{ ok: true; icon_url: string }>('update_avatar', payload, token),
  newRecovery: (token: string) =>
    customerAction<{ ok: true; recovery_code: string }>('new_recovery', {}, token),
  claimTrial: (token: string) =>
    customerAction<{
      ok: true;
      days: number;
      hours?: number | null;
      label?: string;
      reseller: ResellerStatus;
    }>('claim_trial', {}, token),
  createFreeAccount: (productId: string, token: string) =>
    customerAction<{
      ok: true;
      item: LibraryItem;
      detail: LibraryDetail;
      library: LibraryItem[];
    }>('create_free_account', { product_id: productId }, token),
  createOrder: (
    params: {
      type: 'product' | 'reseller_access';
      id: string;
      quantity?: number;
      payment_method?: 'qris' | 'balance';
    },
    token: string,
  ) => customerAction<CreateOrderResponse>('create_order', params, token),
  checkOrder: (orderCode: string, token: string) =>
    customerAction<CheckOrderResponse>('check_order', { order_code: orderCode }, token),
  libraryDetail: (id: string, token: string) =>
    customerAction<{ ok: true; detail: LibraryDetail }>('library_detail', { id }, token),
  libraryDownload: (id: string, token: string) =>
    customerAction<{ ok: true; filename: string; content: string }>(
      'library_download',
      { id },
      token,
    ),
  registerPush: (pushToken: string, token?: string | null) =>
    customerAction<{ ok: true }>('push_register', { token: pushToken }, token),
  confirmEmailVerify: (accessToken: string, token: string) =>
    customerAction<{ ok: true; email_verified: boolean }>(
      'confirm_email_verify',
      { access_token: accessToken },
      token,
    ),
  methods: (token: string) => customerAction<MethodsResponse>('methods', {}, token),
  giftPasses: (token: string) =>
    customerAction<{ ok: true; passes: GiftPassItem[] }>('gift_passes', {}, token),
  claimGiftPass: (code: string, token: string) =>
    customerAction<{ ok: true; days: number; expires_at: string | null; reseller: ResellerStatus }>(
      'claim_gift_pass',
      { code },
      token,
    ),
  wallet: (token: string) =>
    customerAction<{
      ok: true;
      balance: number;
      total_topup: number;
      total_spent: number;
      api_key: {
        key: string | null;
        key_prefix: string;
        created_at: string;
        last_used_at: string | null;
      } | null;
    }>('wallet', {}, token),
  createApiKey: (token: string) =>
    customerAction<{ ok: true; api_key: string }>('create_api_key', {}, token),
  topup: (amount: number, token: string) =>
    customerAction<{ ok: true; order: OrderPayload }>('topup', { amount }, token),
  /** Real read-only GET /api/public/v1/balance test — never exposes key or deducts balance. */
  testResellerApiKey: async (apiKey: string) => {
    const start = Date.now();
    const res = await fetch(`${API_BASE_URL}/api/public/v1/balance`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'x-api-key': apiKey,
        Accept: 'application/json',
      },
    });
    const text = await res.text();
    let json: unknown = text;
    try {
      json = JSON.parse(text);
    } catch {
      // Keep raw text fallback.
    }
    return { status: res.status, ok: res.ok, ms: Date.now() - start, data: json };
  },
  referral: <T = Record<string, unknown>>(
    action: string,
    body: Record<string, unknown> = {},
    token?: string | null,
  ) => requestJson<T>(`${API_BASE_URL}/api/public/referral`, { body: { action, ...body }, token }),
  ppob: <T = Record<string, unknown>>(
    body: Record<string, unknown>,
    token?: string | null,
  ) => requestJson<T>(`${API_BASE_URL}/api/public/ppob`, { body, token }),
  jaspayGet: <T = Record<string, unknown>>(query = '', token?: string | null) =>
    requestJson<T>(`${API_BASE_URL}/api/public/jaspay${query}`, {
      method: 'GET',
      token,
      extraHeaders: token ? { 'x-customer-token': token } : undefined,
    }),
  jaspayPost: <T = Record<string, unknown>>(body: Record<string, unknown>, token?: string | null) =>
    requestJson<T>(`${API_BASE_URL}/api/public/jaspay`, {
      method: 'POST',
      body,
      token,
      extraHeaders: token ? { 'x-customer-token': token } : undefined,
    }),
  supportChat: async (
    messages: { role: 'user' | 'assistant'; content: string }[],
    token?: string | null,
  ): Promise<{ reply: string; handoff: boolean }> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45_000);
    try {
      const res = await fetch(`${API_BASE_URL}/api/public/support-chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ messages }),
        signal: controller.signal,
      });
      const raw = await res.text();
      if (!res.ok) {
        let msg = `HTTP ${res.status}`;
        try {
          const parsed = JSON.parse(raw) as { error?: string };
          if (parsed.error) msg = parsed.error;
        } catch {
          // ignore
        }
        throw new ApiError(msg, res.status);
      }
      let reply = '';
      let handoff = false;
      for (const line of raw.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const ev = JSON.parse(trimmed) as { type?: string; text?: string; message?: string };
          if (ev.type === 'text' && ev.text) reply += ev.text;
          else if (ev.type === 'support') handoff = true;
          else if (ev.type === 'error' && ev.message && !reply) {
            reply = ev.message;
            handoff = true;
          }
        } catch {
          // ignore non-JSON chunk
        }
      }
      return {
        reply: reply.trim() || 'Jawaban AI belum berhasil dimuat. Silakan hubungi CS Admin.',
        handoff,
      };
    } catch (err) {
      if (err instanceof ApiError) throw err;
      throw new ApiError('Gagal terhubung ke layanan AI. Silakan hubungi CS Admin.', 0, 'NETWORK');
    } finally {
      clearTimeout(timer);
    }
  },
  freeNokos: <T = Record<string, unknown>>(body: Record<string, unknown>, token?: string | null) =>
    requestJson<T>(`${API_BASE_URL}/api/public/free-nokos`, { body, token, timeoutMs: 30_000 }),
  amXenStatus: (token?: string | null) =>
    requestJson<{
      ok: true;
      subscribed: boolean;
      quota: { used: number; limit: number | null; remaining: number | null };
    }>(`${API_BASE_URL}/api/public/am-xen`, { method: 'GET', token, timeoutMs: 20_000 }),
  amXenAction: <T = Record<string, unknown>>(
    body: { mode: 'auto' } | { mode: 'send'; email: string } | { mode: 'verify'; email: string; link: string },
    token?: string | null,
  ) =>
    requestJson<T>(`${API_BASE_URL}/api/public/am-xen`, {
      method: 'POST',
      body,
      token,
      timeoutMs: 60_000,
    }),
  claudeReff: (token?: string | null, method: 'GET' | 'POST' = 'GET') =>
    requestJson<{ ok: true; watching: boolean; checked_at: string; links: ClaudeReffItem[] }>(
      `${API_BASE_URL}/api/public/claude-reff`,
      { method, token, timeoutMs: 20_000 },
    ),
  aiModels: (refresh = false) =>
    requestJson<{
      object: 'list';
      data: AiCatalogModel[];
      service_status: 'online' | 'degraded';
      default_model: string;
      total: number;
    }>(`${API_BASE_URL}/api/v1/models${refresh ? '?refresh=1' : ''}`, { method: 'GET', timeoutMs: 20_000 }),
  aiKeysAction: <T = Record<string, unknown>>(
    body:
      | { action: 'list' }
      | { action: 'create'; name?: string }
      | { action: 'revoke'; id: string }
      | { action: 'regenerate'; id: string }
      | { action: 'test_chat'; model: string; message: string },
    token?: string | null,
  ) =>
    requestJson<T>(`${API_BASE_URL}/api/public/ai-keys`, {
      method: 'POST',
      body,
      token,
      timeoutMs: body.action === 'test_chat' ? 65_000 : 20_000,
    }),
  nfXenV2Countries: (token?: string | null) =>
    requestJson<{ ok: true; countries: NfXenV2Country[]; quota?: NfQuotaState }>(
      `${API_BASE_URL}/api/public/nfxen-v2`,
      { method: 'GET', token, timeoutMs: 20_000 },
    ),
  nfXenV2Create: (countryId: string, token?: string | null) =>
    requestJson<{ ok: boolean; code?: string; error?: string; result?: NfXenV2Result; quota?: NfQuotaState }>(
      `${API_BASE_URL}/api/public/nfxen-v2`,
      { method: 'POST', body: { country_id: countryId }, token, timeoutMs: 25_000 },
    ),
  nfConvertV3: (
    body:
      | { mode: 'convert'; cookie: string }
      | { mode: 'netscape'; netscape: string }
      | { mode: 'netscape_convert'; netscape: string },
    token?: string | null,
  ) =>
    requestJson<NfConvertV3Response>(`${API_BASE_URL}/api/public/nf-convert-v3`, {
      method: 'POST',
      body,
      token,
      timeoutMs: 30_000,
    }),
  drama: <T = Record<string, unknown>>(body: Record<string, unknown>, token?: string | null) =>
    requestJson<T>(`${API_BASE_URL}/api/public/drama`, { body, token, timeoutMs: 30_000 }),
  suntikXenServices: (token?: string | null) =>
    requestJson<{
      services: { id: number; label: string; category?: string; available?: boolean }[];
    }>(`${API_BASE_URL}/api/public/suntik-xen`, { method: 'GET', token }),
  suntikXenOrder: (serviceId: number, link: string, token?: string | null) =>
    requestJson<{ result: { success?: boolean; message?: string; steps?: string[] } }>(
      `${API_BASE_URL}/api/public/suntik-xen`,
      {
        method: 'POST',
        body: { serviceId, link },
        token,
        timeoutMs: 95_000,
      },
    ),
  aiImage: async (prompt: string, ratio: 'square' | 'portrait' | 'landscape', token: string) => {
    const form = new FormData();
    form.append('prompt', prompt);
    form.append('ratio', ratio);
    const res = await fetch(`${API_BASE_URL}/api/public/ai-image`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
    const data = (await res.json().catch(() => ({}))) as { image?: string; error?: string };
    if (!res.ok || !data.image) {
      throw new ApiError(data.error || `HTTP ${res.status}`, res.status);
    }
    return data.image;
  },
};
