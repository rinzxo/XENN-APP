
create extension if not exists pgcrypto with schema extensions;

create type public.app_role as enum ('admin','super_admin');
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;
create policy "own roles readable" on public.user_roles for select to authenticated using (user_id = auth.uid());

create or replace function public.has_role(_user_id uuid, _role app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
create or replace function public.is_admin(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role in ('admin','super_admin'))
$$;

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  recovery_hash text unique,
  display_name text not null default '',
  icon_url text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  package_label text not null default '',
  duration_label text not null default '',
  logo_url text not null default '',
  accent_color text not null default '#FFFFFF',
  price integer not null check (price > 0),
  is_active boolean not null default true,
  display_order integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.product_stock (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id),
  stock_type text not null check (stock_type in ('email_password','cookies')),
  email_or_username text,
  enc_password text,
  enc_cookies text,
  label text not null default '',
  notes text not null default '',
  status text not null default 'available' check (status in ('available','reserved','sold','archived')),
  reserved_order_id uuid,
  reserved_until timestamptz,
  sold_order_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.product_stock(product_id, status);

create table public.reseller_plans (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  duration_days integer, -- null = lifetime
  price integer not null check (price > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.reseller_memberships (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id),
  plan_id uuid references public.reseller_plans(id),
  plan_name_snapshot text not null,
  duration_days integer,
  source text not null default 'code',
  access_code_id uuid,
  status text not null default 'active' check (status in ('active','revoked','expired')),
  starts_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  revoked_by uuid,
  revoke_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.reseller_memberships(customer_id);

create table public.reseller_status_history (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references public.reseller_memberships(id),
  action text not null,
  reason text,
  admin_id uuid,
  created_at timestamptz not null default now()
);

create table public.access_codes (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique,
  masked_code text not null,
  enc_code text,
  plan_id uuid not null references public.reseller_plans(id),
  status text not null default 'unused' check (status in ('unused','used','expired','cancelled')),
  expires_at timestamptz,
  note text not null default '',
  used_by_customer_id uuid references public.customers(id),
  used_at timestamptz,
  created_by_admin_id uuid,
  purchased_order_id uuid,
  batch_id uuid,
  created_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_code text not null unique,
  customer_id uuid not null references public.customers(id),
  order_type text not null check (order_type in ('product','reseller_access')),
  product_id uuid references public.products(id),
  plan_id uuid references public.reseller_plans(id),
  product_name_snapshot text not null,
  duration_snapshot text not null default '',
  logo_snapshot text not null default '',
  price_snapshot integer not null,
  provider_amount integer,
  payment_status text not null default 'pending' check (payment_status in ('pending','paid','expired','failed')),
  fulfillment_status text not null default 'pending' check (fulfillment_status in ('pending','delivered','failed','cancelled')),
  reserved_stock_id uuid,
  provider text not null default 'klikqris',
  provider_order_id text,
  provider_signature text,
  qris_image text,
  qris_url text,
  expires_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.orders(customer_id);
create index on public.orders(created_at);

create table public.payment_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id),
  provider text not null default 'klikqris',
  source text not null,
  event_status text,
  signature_valid boolean,
  payload_safe jsonb,
  received_at timestamptz not null default now(),
  processed_at timestamptz
);

create table public.library_items (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id),
  order_id uuid not null unique references public.orders(id),
  item_type text not null check (item_type in ('product','reseller_access')),
  product_id uuid references public.products(id),
  product_stock_id uuid references public.product_stock(id),
  access_code_id uuid references public.access_codes(id),
  product_name_snapshot text not null,
  duration_snapshot text not null default '',
  logo_snapshot text not null default '',
  delivered_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index on public.library_items(customer_id);

create table public.popups (
  id uuid primary key default gen_random_uuid(),
  title text not null default '',
  image_url text not null default '',
  target_url text not null default '',
  is_active boolean not null default true,
  display_order integer not null default 0,
  frequency text not null default 'session' check (frequency in ('session','daily','always_once_per_visit')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.channel_links (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  url text not null,
  is_active boolean not null default true,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.site_settings (
  setting_key text primary key,
  setting_value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid
);

create table public.price_history (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id),
  old_price integer not null,
  new_price integer not null,
  changed_by uuid,
  created_at timestamptz not null default now()
);

create table public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid,
  admin_email text,
  action text not null,
  entity_type text,
  entity_id text,
  safe_metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index on public.admin_audit_logs(created_at);

create table public.rate_limits (
  bucket text primary key,
  window_start timestamptz not null default now(),
  hits integer not null default 0
);

-- grants: all app tables are server-only (service_role); no anon/authenticated access
do $$
declare t text;
begin
  foreach t in array array['customers','products','product_stock','reseller_plans','reseller_memberships','reseller_status_history','access_codes','orders','payment_events','library_items','popups','channel_links','site_settings','price_history','admin_audit_logs','rate_limits']
  loop
    execute format('grant all on public.%I to service_role', t);
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

insert into public.site_settings(setting_key, setting_value) values
 ('site_name', '"XENSYISME"'),
 ('welcome_text', '"Temukan berbagai aplikasi premium pilihan. Nikmati pengalaman digital eksklusif di XENSYISME."'),
 ('maintenance', '{"enabled": false, "message": "Website sedang dalam perbaikan. Silahkan kembali beberapa saat lagi."}'),
 ('popup_frequency', '"session"'),
 ('reservation_minutes', '65'),
 ('order_expiry_minutes', '60'),
 ('tutorial', '{"title": "Tutorial Login Via Saluran WhatsApp Lengkap", "url": ""}'),
 ('buy_code_contact_url', '""');

-- rate limit helper
create or replace function public.hit_rate_limit(_bucket text, _max integer, _window_seconds integer)
returns boolean language plpgsql security definer set search_path = public as $$
declare r public.rate_limits;
begin
  insert into public.rate_limits(bucket, window_start, hits) values (_bucket, now(), 0)
  on conflict (bucket) do nothing;
  select * into r from public.rate_limits where bucket = _bucket for update;
  if r.window_start < now() - make_interval(secs => _window_seconds) then
    update public.rate_limits set window_start = now(), hits = 1 where bucket = _bucket;
    return true;
  end if;
  if r.hits >= _max then return false; end if;
  update public.rate_limits set hits = hits + 1 where bucket = _bucket;
  return true;
end $$;

-- release stale reservations
create or replace function public.release_stale_reservations()
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.orders o set payment_status = 'expired', fulfillment_status = 'cancelled', updated_at = now()
  where o.payment_status = 'pending' and o.expires_at is not null and o.expires_at < now() - interval '10 minutes';
  update public.product_stock s set status = 'available', reserved_order_id = null, reserved_until = null, updated_at = now()
  where s.status = 'reserved' and (
    s.reserved_until < now() and not exists (select 1 from public.orders o where o.id = s.reserved_order_id and o.payment_status = 'paid')
  );
end $$;

-- atomic product order creation with stock reservation
create or replace function public.create_product_order(_customer uuid, _product uuid, _order_code text, _reserve_minutes integer)
returns uuid language plpgsql security definer set search_path = public as $$
declare p public.products; s_id uuid; o_id uuid;
begin
  perform public.release_stale_reservations();
  select * into p from public.products where id = _product and archived_at is null;
  if not found then raise exception 'PRODUCT_NOT_FOUND'; end if;
  if not p.is_active then raise exception 'PRODUCT_INACTIVE'; end if;
  if not exists (select 1 from public.reseller_memberships m where m.customer_id = _customer and m.status = 'active' and (m.expires_at is null or m.expires_at > now())) then
    raise exception 'NOT_RESELLER';
  end if;
  select id into s_id from public.product_stock where product_id = _product and status = 'available' order by created_at limit 1 for update skip locked;
  if s_id is null then raise exception 'OUT_OF_STOCK'; end if;
  insert into public.orders(order_code, customer_id, order_type, product_id, product_name_snapshot, duration_snapshot, logo_snapshot, price_snapshot, reserved_stock_id, expires_at)
  values (_order_code, _customer, 'product', p.id, p.name || case when p.package_label <> '' then ' (' || p.package_label || ')' else '' end, p.duration_label, p.logo_url, p.price, s_id, now() + make_interval(mins => _reserve_minutes))
  returning id into o_id;
  update public.product_stock set status = 'reserved', reserved_order_id = o_id, reserved_until = now() + make_interval(mins => _reserve_minutes), updated_at = now() where id = s_id;
  return o_id;
end $$;

-- idempotent fulfillment for product orders
create or replace function public.finalize_paid_order(_order uuid, _provider_amount integer)
returns text language plpgsql security definer set search_path = public as $$
declare o public.orders; s public.product_stock;
begin
  select * into o from public.orders where id = _order for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  if o.payment_status = 'paid' then return 'already'; end if;
  update public.orders set payment_status = 'paid', paid_at = now(), updated_at = now(), provider_amount = coalesce(_provider_amount, provider_amount) where id = o.id;
  if o.order_type = 'product' then
    select * into s from public.product_stock where id = o.reserved_stock_id for update;
    if s.id is null or s.status = 'sold' or s.status = 'archived' or (s.status = 'reserved' and s.reserved_order_id <> o.id) then
      -- try to allocate another available stock
      select * into s from public.product_stock where product_id = o.product_id and status = 'available' order by created_at limit 1 for update skip locked;
    end if;
    if s.id is null then
      update public.orders set fulfillment_status = 'failed', updated_at = now() where id = o.id;
      return 'paid_no_stock';
    end if;
    update public.product_stock set status = 'sold', sold_order_id = o.id, reserved_order_id = o.id, reserved_until = null, updated_at = now() where id = s.id;
    insert into public.library_items(customer_id, order_id, item_type, product_id, product_stock_id, product_name_snapshot, duration_snapshot, logo_snapshot)
    values (o.customer_id, o.id, 'product', o.product_id, s.id, o.product_name_snapshot, o.duration_snapshot, o.logo_snapshot)
    on conflict (order_id) do nothing;
    update public.orders set fulfillment_status = 'delivered', reserved_stock_id = s.id, updated_at = now() where id = o.id;
  end if;
  return 'paid';
end $$;

create or replace function public.expire_order(_order uuid, _status text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.orders set payment_status = _status, fulfillment_status = 'cancelled', updated_at = now() where id = _order and payment_status = 'pending';
  update public.product_stock set status = 'available', reserved_order_id = null, reserved_until = null, updated_at = now()
  where reserved_order_id = _order and status = 'reserved';
end $$;

-- atomic code redemption
create or replace function public.redeem_access_code(_customer uuid, _code_hash text)
returns json language plpgsql security definer set search_path = public as $$
declare c public.access_codes; pl public.reseller_plans; cur public.reseller_memberships; base timestamptz; exp timestamptz; m_id uuid;
begin
  select * into c from public.access_codes where code_hash = _code_hash for update;
  if not found then return json_build_object('ok', false, 'error', 'INVALID'); end if;
  if c.status = 'used' then return json_build_object('ok', false, 'error', 'USED'); end if;
  if c.status = 'cancelled' then return json_build_object('ok', false, 'error', 'CANCELLED'); end if;
  if c.status = 'expired' or (c.expires_at is not null and c.expires_at < now()) then
    update public.access_codes set status = 'expired' where id = c.id;
    return json_build_object('ok', false, 'error', 'EXPIRED');
  end if;
  select * into pl from public.reseller_plans where id = c.plan_id;
  update public.reseller_memberships set status = 'expired', updated_at = now() where customer_id = _customer and status = 'active' and expires_at is not null and expires_at < now();
  select * into cur from public.reseller_memberships where customer_id = _customer and status = 'active' order by expires_at desc nulls first limit 1;
  base := greatest(now(), coalesce(cur.expires_at, now()));
  if pl.duration_days is null or (cur.id is not null and cur.expires_at is null) then exp := null;
  else exp := base + make_interval(days => pl.duration_days); end if;
  insert into public.reseller_memberships(customer_id, plan_id, plan_name_snapshot, duration_days, source, access_code_id, status, starts_at, expires_at)
  values (_customer, pl.id, pl.name, pl.duration_days, 'code', c.id, 'active', now(), exp) returning id into m_id;
  if cur.id is not null then
    update public.reseller_memberships set status = 'expired', updated_at = now() where id = cur.id;
  end if;
  insert into public.reseller_status_history(membership_id, action) values (m_id, 'activated');
  update public.access_codes set status = 'used', used_by_customer_id = _customer, used_at = now() where id = c.id;
  return json_build_object('ok', true, 'plan', pl.name, 'expires_at', exp);
end $$;

-- reseller-access order fulfillment: attaches a pre-generated code
create or replace function public.finalize_reseller_order(_order uuid, _provider_amount integer, _code_hash text, _masked text, _enc text)
returns text language plpgsql security definer set search_path = public as $$
declare o public.orders; c_id uuid;
begin
  select * into o from public.orders where id = _order for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  if o.payment_status = 'paid' then return 'already'; end if;
  update public.orders set payment_status = 'paid', paid_at = now(), updated_at = now(), provider_amount = coalesce(_provider_amount, provider_amount) where id = o.id;
  insert into public.access_codes(code_hash, masked_code, enc_code, plan_id, purchased_order_id, note)
  values (_code_hash, _masked, _enc, o.plan_id, o.id, 'Dibeli via QRIS') returning id into c_id;
  insert into public.library_items(customer_id, order_id, item_type, access_code_id, product_name_snapshot, duration_snapshot, logo_snapshot)
  values (o.customer_id, o.id, 'reseller_access', c_id, o.product_name_snapshot, o.duration_snapshot, '')
  on conflict (order_id) do nothing;
  update public.orders set fulfillment_status = 'delivered', updated_at = now() where id = o.id;
  return 'paid';
end $$;

revoke execute on function public.hit_rate_limit(text,integer,integer), public.release_stale_reservations(), public.create_product_order(uuid,uuid,text,integer), public.finalize_paid_order(uuid,integer), public.expire_order(uuid,text), public.redeem_access_code(uuid,text), public.finalize_reseller_order(uuid,integer,text,text,text) from public, anon, authenticated;
grant execute on function public.hit_rate_limit(text,integer,integer), public.release_stale_reservations(), public.create_product_order(uuid,uuid,text,integer), public.finalize_paid_order(uuid,integer), public.expire_order(uuid,text), public.redeem_access_code(uuid,text), public.finalize_reseller_order(uuid,integer,text,text,text) to service_role;

-- storage policies for admin uploads (bucket created separately)
create policy "media public read" on storage.objects for select using (bucket_id = 'media');
create policy "media admin insert" on storage.objects for insert to authenticated with check (bucket_id = 'media' and public.is_admin(auth.uid()));
create policy "media admin update" on storage.objects for update to authenticated using (bucket_id = 'media' and public.is_admin(auth.uid()));
create policy "media admin delete" on storage.objects for delete to authenticated using (bucket_id = 'media' and public.is_admin(auth.uid()));
