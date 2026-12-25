-- =====================================================================
-- HBMR ማርኬት — Supabase schema
-- Supabase > SQL Editor ውስጥ ሙሉውን paste አድርገው Run ያድርጉ (አንድ ጊዜ)
-- =====================================================================

-- ---------- settings ----------
create table if not exists public.settings (key text primary key, value text);
insert into public.settings(key,value) values
 ('publish_fee','50'),('contact_phone',''),('contact_email',''),
 ('adsense_client',''),('adsense_slot_home',''),('adsense_slot_item','')
on conflict (key) do nothing;

-- ---------- admins ----------
create table if not exists public.admins (user_id uuid primary key references auth.users(id) on delete cascade);
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- ---------- profiles (every registered user is a seller) ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text not null default '',
  shop_name text, city text,
  telebirr_number text, bank_name text, bank_account text,   -- ሻጩ ለፐብሊሽ ክፍያ የሚጠቀምባቸው ቁጥሮች
  status text not null default 'active' check (status in ('active','suspended')),
  created_at timestamptz default now()
);
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, full_name, phone, city)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name',''), coalesce(new.raw_user_meta_data->>'phone',''), new.raw_user_meta_data->>'city')
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.guard_profile() returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated','anon') and not public.is_admin() and new.status is distinct from old.status then raise exception 'status can only be changed by admin'; end if;
  return new;
end $$;
drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard before update on public.profiles for each row execute function public.guard_profile();

-- ---------- categories ----------
create table if not exists public.categories (
  id text primary key, name_am text not null, name_en text, icon text default '🛍️',
  sort int default 0, active boolean default true
);

-- ---------- listings ----------
create table if not exists public.listings (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles(id) on delete cascade,
  seller_name text,
  title text not null,
  category_id text references public.categories(id) on update cascade on delete set null,
  custom_category text,                       -- ከዝርዝሩ ውጪ ከሆነ ሻጩ የጻፈው ምድብ
  condition text not null default 'new' check (condition in ('new','used')),
  price numeric(12,2) not null check (price >= 0),
  negotiable boolean default false,
  description text,
  phone text not null,
  city text,
  images text[] default '{}',
  status text not null default 'draft' check (status in ('draft','pending','published','rejected','sold','hidden')),
  views int default 0,
  created_at timestamptz default now(),
  published_at timestamptz,
  updated_at timestamptz default now()
);
create index if not exists listings_status_idx on public.listings(status, published_at desc);
create index if not exists listings_seller_idx on public.listings(seller_id);

create or replace function public.guard_listing() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  -- SECURITY DEFINER functions (submit_payment, review_payment, inc_view) run as the table owner: let them through
  if current_user not in ('authenticated','anon') then return new; end if;
  if public.is_admin() then return new; end if;
  if tg_op = 'INSERT' then
    if new.status <> 'draft' then raise exception 'new listings must start as draft'; end if;
    return new;
  end if;
  if new.seller_id <> old.seller_id then raise exception 'cannot change owner'; end if;
  if new.status <> old.status then
    if not ((old.status,new.status) in (('published','sold'),('published','hidden'),('hidden','published'),('sold','published'),('rejected','draft'))) then
      raise exception 'status change % -> % not allowed', old.status, new.status;
    end if;
  end if;
  new.views := old.views; new.published_at := old.published_at;
  return new;
end $$;
drop trigger if exists listings_guard on public.listings;
create trigger listings_guard before insert or update on public.listings for each row execute function public.guard_listing();

-- ---------- platform payment accounts (ሻጮች ክፍያ የሚልኩበት) ----------
create table if not exists public.pay_accounts (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('telebirr','bank')),
  label text not null,                -- e.g. "Telebirr" / "Commercial Bank of Ethiopia"
  number text not null, holder text,
  active boolean default true, sort int default 0
);

-- ---------- payments (publish fees) ----------
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid references public.listings(id) on delete set null,
  listing_title text,
  seller_id uuid not null references public.profiles(id) on delete cascade,
  seller_name text, seller_phone text,
  amount numeric(12,2) not null,
  method text not null check (method in ('telebirr','bank')),
  paid_to text,                       -- የተከፈለበት የድርጅት አካውንት
  payer_account text,                 -- ሻጩ የከፈለበት ቁጥር
  reference text,
  receipt_path text not null,
  status text not null default 'pending' check (status in ('pending','accepted','rejected')),
  admin_note text, reviewed_at timestamptz,
  created_at timestamptz default now()
);
create index if not exists payments_status_idx on public.payments(status, created_at desc);

-- ---------- ads ----------
create table if not exists public.ads (
  id uuid primary key default gen_random_uuid(),
  title text not null, kind text not null default 'image' check (kind in ('image','video')),
  media_url text not null, link_url text, headline text, subline text,
  placement text not null default 'hero' check (placement in ('hero','banner')),
  active boolean default true, starts_on date, ends_on date, created_at timestamptz default now()
);

-- ---------- inquiries & reports ----------
create table if not exists public.inquiries (
  id uuid primary key default gen_random_uuid(), name text, phone text, message text,
  handled boolean default false, created_at timestamptz default now()
);
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid references public.listings(id) on delete cascade, listing_title text,
  reason text, handled boolean default false, created_at timestamptz default now()
);

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table public.settings     enable row level security;
alter table public.admins       enable row level security;
alter table public.profiles     enable row level security;
alter table public.categories   enable row level security;
alter table public.listings     enable row level security;
alter table public.pay_accounts enable row level security;
alter table public.payments     enable row level security;
alter table public.ads          enable row level security;
alter table public.inquiries    enable row level security;
alter table public.reports      enable row level security;

do $$ declare r record; begin
  for r in select policyname, tablename from pg_policies where schemaname='public' loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

create policy settings_read   on public.settings   for select using (true);
create policy settings_admin  on public.settings   for all using (public.is_admin()) with check (public.is_admin());
create policy admins_self     on public.admins     for select using (user_id = auth.uid());
create policy profiles_own_r  on public.profiles   for select using (id = auth.uid() or public.is_admin());
create policy profiles_own_u  on public.profiles   for update using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());
create policy profiles_admin  on public.profiles   for delete using (public.is_admin());
create policy cat_read        on public.categories for select using (active or public.is_admin());
create policy cat_admin       on public.categories for all using (public.is_admin()) with check (public.is_admin());
create policy list_public     on public.listings   for select using (status = 'published');
create policy list_own_r      on public.listings   for select using (seller_id = auth.uid());
create policy list_own_i      on public.listings   for insert with check (seller_id = auth.uid() and exists (select 1 from public.profiles p where p.id = auth.uid() and p.status = 'active'));
create policy list_own_u      on public.listings   for update using (seller_id = auth.uid()) with check (seller_id = auth.uid());
create policy list_own_d      on public.listings   for delete using (seller_id = auth.uid());
create policy list_admin      on public.listings   for all using (public.is_admin()) with check (public.is_admin());
create policy acct_read       on public.pay_accounts for select using (active or public.is_admin());
create policy acct_admin      on public.pay_accounts for all using (public.is_admin()) with check (public.is_admin());
create policy pay_own_r       on public.payments   for select using (seller_id = auth.uid());
create policy pay_admin       on public.payments   for all using (public.is_admin()) with check (public.is_admin());
create policy ads_public      on public.ads        for select using (active and (starts_on is null or starts_on <= current_date) and (ends_on is null or ends_on >= current_date));
create policy ads_admin       on public.ads        for all using (public.is_admin()) with check (public.is_admin());
create policy inq_admin       on public.inquiries  for all using (public.is_admin()) with check (public.is_admin());
create policy rep_admin       on public.reports    for all using (public.is_admin()) with check (public.is_admin());

-- =====================================================================
-- Functions (RPC)
-- =====================================================================
-- ሻጭ ክፍያውን ያስገባል → ዝርዝሩ "pending" ይሆናል
create or replace function public.submit_payment(p_listing uuid, p_method text, p_paid_to text, p_payer text, p_ref text, p_receipt text)
returns uuid language plpgsql security definer set search_path = public as $$
declare l record; pr record; fee numeric; pid uuid;
begin
  select * into l from public.listings where id = p_listing and seller_id = auth.uid();
  if not found then raise exception 'ዝርዝሩ አልተገኘም'; end if;
  select * into pr from public.profiles where id = auth.uid();
  if pr.status <> 'active' then raise exception 'መለያዎ ታግዷል'; end if;
  if l.status not in ('draft','rejected','pending') then raise exception 'ይህ ዝርዝር ክፍያ አያስፈልገውም'; end if;
  if p_method not in ('telebirr','bank') then raise exception 'የክፍያ አይነት የተሳሳተ ነው'; end if;
  if p_receipt is null or p_receipt not like (auth.uid()::text || '/%') then raise exception 'ደረሰኝ ያስፈልጋል'; end if;
  select coalesce(nullif(value,'')::numeric, 50) into fee from public.settings where key = 'publish_fee';
  insert into public.payments(listing_id, listing_title, seller_id, seller_name, seller_phone, amount, method, paid_to, payer_account, reference, receipt_path)
  values (l.id, l.title, auth.uid(), pr.full_name, pr.phone, coalesce(fee,50), p_method, p_paid_to, p_payer, p_ref, p_receipt) returning id into pid;
  update public.listings set status = 'pending' where id = l.id;
  return pid;
end $$;

-- አድሚን ክፍያውን ይቀበላል / ውድቅ ያደርጋል
create or replace function public.review_payment(p_payment uuid, p_accept boolean, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare pay record;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  select * into pay from public.payments where id = p_payment;
  if not found then raise exception 'ክፍያው አልተገኘም'; end if;
  if not p_accept and coalesce(trim(p_note),'') = '' then raise exception 'ውድቅ ለማድረግ ምክንያት ይጻፉ'; end if;
  update public.payments set status = case when p_accept then 'accepted' else 'rejected' end, admin_note = p_note, reviewed_at = now() where id = p_payment;
  if pay.listing_id is not null then
    if p_accept then update public.listings set status = 'published', published_at = now() where id = pay.listing_id;
    else update public.listings set status = 'rejected' where id = pay.listing_id; end if;
  end if;
end $$;

create or replace function public.inc_view(p_id uuid) returns void
language sql security definer set search_path = public as $$
  update public.listings set views = views + 1 where id = p_id and status = 'published';
$$;

create or replace function public.report_listing(p_listing uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare t text;
begin
  select title into t from public.listings where id = p_listing;
  insert into public.reports(listing_id, listing_title, reason) values (p_listing, t, left(coalesce(p_reason,''), 500));
end $$;

create or replace function public.send_inquiry(p_name text, p_phone text, p_message text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(trim(p_phone),'') = '' then raise exception 'ስልክ ያስፈልጋል'; end if;
  insert into public.inquiries(name, phone, message) values (left(p_name,120), left(p_phone,40), left(p_message,1000));
end $$;

grant execute on function public.inc_view(uuid), public.report_listing(uuid,text), public.send_inquiry(text,text,text) to anon, authenticated;
grant execute on function public.submit_payment(uuid,text,text,text,text,text), public.review_payment(uuid,boolean,text) to authenticated;

-- =====================================================================
-- Storage
-- =====================================================================
insert into storage.buckets (id, name, public) values ('listings','listings',true) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('ads','ads',true)           on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('receipts','receipts',false) on conflict (id) do nothing;

do $$ declare r record; begin
  for r in select policyname from pg_policies where schemaname='storage' and tablename='objects' and policyname like 'hbmr_%' loop
    execute format('drop policy %I on storage.objects', r.policyname);
  end loop;
end $$;

create policy hbmr_listings_read  on storage.objects for select using (bucket_id = 'listings');
create policy hbmr_listings_ins   on storage.objects for insert to authenticated with check (bucket_id = 'listings' and (storage.foldername(name))[1] = auth.uid()::text);
create policy hbmr_listings_del   on storage.objects for delete to authenticated using (bucket_id = 'listings' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
create policy hbmr_ads_read       on storage.objects for select using (bucket_id = 'ads');
create policy hbmr_ads_admin      on storage.objects for all to authenticated using (bucket_id = 'ads' and public.is_admin()) with check (bucket_id = 'ads' and public.is_admin());
create policy hbmr_receipts_ins   on storage.objects for insert to authenticated with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);
create policy hbmr_receipts_read  on storage.objects for select to authenticated using (bucket_id = 'receipts' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
create policy hbmr_receipts_admin on storage.objects for delete to authenticated using (bucket_id = 'receipts' and public.is_admin());
