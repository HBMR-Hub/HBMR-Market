-- HBMR Market: admin-as-seller, editable fee copy, free listing review, and paid listing promotions.
-- Run once in Supabase SQL Editor AFTER migration_pricing_discounts.sql.
-- Safe to re-run: columns/settings/indexes are guarded and functions/views are replaced.

begin;

-- ---------------------------------------------------------------------
-- New listing promotion columns and payment purpose fields
-- ---------------------------------------------------------------------
alter table public.listings
  add column if not exists boosted_until timestamptz,
  add column if not exists featured_until timestamptz;

alter table public.payments
  add column if not exists purpose text not null default 'publish',
  add column if not exists promotion_type text,
  add column if not exists promotion_days integer;

-- A free listing / promotion still enters the admin review queue, but has no transfer receipt.
alter table public.payments alter column method drop not null;
alter table public.payments alter column receipt_path drop not null;

alter table public.payments drop constraint if exists payments_method_check;
alter table public.payments
  add constraint payments_method_check
  check (method is null or method in ('telebirr','bank'));

alter table public.payments drop constraint if exists payments_receipt_rule;
alter table public.payments
  add constraint payments_receipt_rule
  check (
    (amount = 0 and method is null and receipt_path is null)
    or
    (amount > 0 and method is not null and receipt_path is not null)
  );

alter table public.payments drop constraint if exists payments_purpose_check;
alter table public.payments
  add constraint payments_purpose_check
  check (purpose in ('publish','promotion'));

alter table public.payments drop constraint if exists payments_promotion_fields_check;
alter table public.payments
  add constraint payments_promotion_fields_check
  check (
    (purpose = 'publish' and promotion_type is null and promotion_days is null)
    or
    (purpose = 'promotion' and promotion_type is not null and promotion_type in ('boost','featured') and promotion_days is not null and promotion_days between 1 and 365)
  );

create unique index if not exists payments_one_pending_promotion_idx
  on public.payments(listing_id, promotion_type)
  where purpose = 'promotion' and status = 'pending';

create index if not exists listings_boosted_until_idx on public.listings(boosted_until desc);
create index if not exists listings_featured_until_idx on public.listings(featured_until desc);
create index if not exists listings_published_category_idx on public.listings(category_id) where status = 'published';
create index if not exists payments_purpose_status_idx on public.payments(purpose, status, created_at desc);

-- ---------------------------------------------------------------------
-- Default pricing, promotion, and editable marketing copy settings
-- ---------------------------------------------------------------------
insert into public.settings(key, value) values
  ('boost_enabled','false'),
  ('boost_fee','25'),
  ('boost_days','7'),
  ('featured_enabled','false'),
  ('featured_fee','50'),
  ('featured_days','7'),
  ('copy_home_heading','እቃ አለዎት? ዛሬ ይሽጡ!'),
  ('copy_home_body','ይመዝገቡ፣ እቃዎን ይለጥፉ፣ በ {{fee}} ብር ብቻ ለሺዎች ያሳዩ።'),
  ('copy_auth_intro','ለሻጮች እና አድሚን'),
  ('copy_auth_fee','በ {{fee}} ብር ዝርዝርዎን ያትሙ'),
  ('copy_howto_fee_title','{{fee}} ብር ይክፈሉ'),
  ('copy_howto_fee_body','በቴሌብር ወይም ባንክ ከፍለው ደረሰኙን ይስቀሉ።'),
  ('copy_seller_fee_step','{{fee}} ብር በቴሌብር/ባንክ ይክፈሉ'),
  ('copy_add_continue','አስቀምጥ እና ወደ ክፍያ ቀጥል →'),
  ('copy_payment_title','የማሳተሚያ ክፍያ'),
  ('copy_payment_step','① {{fee}} ብር ይክፈሉ'),
  ('copy_payment_help','ከታች ካሉት አካውንቶች ወደ አንዱ ይላኩ፤ ቁጥሩን ለመቅዳት 📋 ይጫኑ።'),
  ('copy_payment_button','ደረሰኝ ላክ ({{fee}} ብር)'),
  ('copy_reject_placeholder','ለምሳሌ፦ መጠኑ {{fee}} ብር አይደለም / ደረሰኙ አይነበብም'),
  ('copy_free_title','ነፃ ማሳተም'),
  ('copy_free_body','የማስጫኛ ክፍያ ነፃ ነው። እቃዎ ከመታተሙ በፊት አድሚን ያረጋግጠዋል።'),
  ('copy_free_button','ነፃ ማስጫን ለአድሚን ላክ')
on conflict (key) do nothing;

-- Ensure an existing authenticated admin account also has a seller profile row.
-- The admin keeps admin privileges and can create listings under their own user id.
insert into public.profiles(id, full_name, phone, city, status)
select
  u.id,
  coalesce(u.raw_user_meta_data ->> 'full_name', ''),
  coalesce(u.raw_user_meta_data ->> 'phone', ''),
  coalesce(u.raw_user_meta_data ->> 'city', ''),
  'active'
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict (id) do nothing;

-- A compact grouped count query avoids transferring thousands of listing rows to the browser.
create or replace function public.category_counts()
returns table(category_id text, listing_count bigint)
language sql
stable
security invoker
set search_path = public
as $$
  select l.category_id, count(*)::bigint
  from public.listings l
  where l.status = 'published'
  group by l.category_id;
$$;
grant execute on function public.category_counts() to anon, authenticated;

-- ---------------------------------------------------------------------
-- Public listing view: compute active promotions at query time so expired
-- promotions automatically stop affecting search/home ordering.
-- ---------------------------------------------------------------------
create or replace view public.listings_public
with (security_invoker = true) as
select
  l.*,
  (l.boosted_until is not null and l.boosted_until > now()) as is_boosted,
  (l.featured_until is not null and l.featured_until > now()) as is_featured
from public.listings l
where l.status = 'published';

grant select on public.listings_public to anon, authenticated;

-- ---------------------------------------------------------------------
-- Publishing fee: even when the final fee is zero, create a pending row
-- and require admin approval before publishing the listing.
-- ---------------------------------------------------------------------
create or replace function public.submit_payment(
  p_listing uuid,
  p_method text,
  p_paid_to text,
  p_payer text,
  p_ref text,
  p_receipt text
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  l record;
  pr record;
  base_fee numeric := 50;
  fee numeric := 50;
  promo_enabled boolean := false;
  promo_type text := 'percent';
  promo_value numeric := 0;
  promo_start date;
  promo_end date;
  pid uuid;
begin
  select * into l from public.listings
   where id = p_listing and seller_id = auth.uid();
  if not found then raise exception 'ዝርዝሩ አልተገኘም'; end if;

  select * into pr from public.profiles where id = auth.uid();
  if not found or pr.status <> 'active' then raise exception 'መለያዎ ታግዷል'; end if;
  if l.status not in ('draft','rejected') then
    raise exception 'ይህ ዝርዝር ክፍያ አያስፈልገውም';
  end if;

  select coalesce(nullif((select value from public.settings where key = 'publish_fee'), '')::numeric, 50)
    into base_fee;
  fee := greatest(0, coalesce(base_fee, 50));

  select coalesce((select value = 'true' from public.settings where key = 'promo_enabled'), false)
    into promo_enabled;
  select coalesce((select value from public.settings where key = 'promo_type'), 'percent')
    into promo_type;
  select coalesce(nullif((select value from public.settings where key = 'promo_value'), '')::numeric, 0)
    into promo_value;
  select nullif((select value from public.settings where key = 'promo_start'), '')::date
    into promo_start;
  select nullif((select value from public.settings where key = 'promo_end'), '')::date
    into promo_end;

  if coalesce(promo_enabled, false)
     and (promo_start is null or current_date >= promo_start)
     and (promo_end is null or current_date <= promo_end) then
    if promo_type = 'fixed' then
      fee := greatest(0, fee - greatest(0, coalesce(promo_value, 0)));
    else
      fee := greatest(0, fee * (1 - least(100, greatest(0, coalesce(promo_value, 0))) / 100));
    end if;
  end if;

  if fee <= 0 then
    insert into public.payments(
      listing_id, listing_title, seller_id, seller_name, seller_phone,
      amount, method, paid_to, payer_account, reference, receipt_path, purpose
    ) values (
      l.id, l.title, auth.uid(), pr.full_name, pr.phone,
      0, null, null, null, null, null, 'publish'
    ) returning id into pid;
  else
    if p_method is null or p_method not in ('telebirr','bank') then
      raise exception 'የክፍያ አይነት የተሳሳተ ነው';
    end if;
    if coalesce(trim(p_paid_to), '') = '' or coalesce(trim(p_payer), '') = '' then
      raise exception 'የከፈሉበትን አካውንት እና ቁጥር ያስገቡ';
    end if;
    if p_receipt is null or p_receipt not like (auth.uid()::text || '/%') then
      raise exception 'ደረሰኝ ያስፈልጋል';
    end if;
    insert into public.payments(
      listing_id, listing_title, seller_id, seller_name, seller_phone,
      amount, method, paid_to, payer_account, reference, receipt_path, purpose
    ) values (
      l.id, l.title, auth.uid(), pr.full_name, pr.phone,
      fee, p_method, p_paid_to, p_payer, p_ref, p_receipt, 'publish'
    ) returning id into pid;
  end if;

  update public.listings set status = 'pending' where id = l.id;
  return pid;
end;
$$;

-- ---------------------------------------------------------------------
-- Paid / free promotion request. The listing remains published while the
-- promotion request waits for admin review.
-- ---------------------------------------------------------------------
create or replace function public.submit_promotion_payment(
  p_listing uuid,
  p_type text,
  p_method text,
  p_paid_to text,
  p_payer text,
  p_ref text,
  p_receipt text
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  l record;
  pr record;
  enabled boolean := false;
  fee numeric := 0;
  days_count integer := 7;
  pid uuid;
begin
  if p_type not in ('boost','featured') then raise exception 'የቅድሚያ አይነቱ የተሳሳተ ነው'; end if;

  select * into l from public.listings
   where id = p_listing and seller_id = auth.uid() and status = 'published';
  if not found then raise exception 'የታተመ የእርስዎ እቃ አልተገኘም'; end if;

  select * into pr from public.profiles where id = auth.uid();
  if not found or pr.status <> 'active' then raise exception 'መለያዎ ታግዷል'; end if;

  select coalesce((select value = 'true' from public.settings where key = p_type || '_enabled'), false)
    into enabled;
  if not coalesce(enabled, false) then raise exception 'ይህ የቅድሚያ አገልግሎት አሁን አይገኝም'; end if;

  select coalesce(nullif((select value from public.settings where key = p_type || '_fee'), '')::numeric, 0)
    into fee;
  select greatest(1, least(365, coalesce(nullif((select value from public.settings where key = p_type || '_days'), '')::integer, 7)))
    into days_count;

  if exists (
    select 1 from public.payments
    where listing_id = l.id and purpose = 'promotion'
      and promotion_type = p_type and status = 'pending'
  ) then raise exception 'ይህ እቃ ላይ ተመሳሳይ የቅድሚያ ጥያቄ አስቀድሞ ተልኳል'; end if;

  if fee <= 0 then
    insert into public.payments(
      listing_id, listing_title, seller_id, seller_name, seller_phone,
      amount, method, paid_to, payer_account, reference, receipt_path,
      purpose, promotion_type, promotion_days
    ) values (
      l.id, l.title, auth.uid(), pr.full_name, pr.phone,
      0, null, null, null, null, null,
      'promotion', p_type, days_count
    ) returning id into pid;
  else
    if p_method is null or p_method not in ('telebirr','bank') then
      raise exception 'የክፍያ አይነት የተሳሳተ ነው';
    end if;
    if coalesce(trim(p_paid_to), '') = '' or coalesce(trim(p_payer), '') = '' then
      raise exception 'የከፈሉበትን አካውንት እና ቁጥር ያስገቡ';
    end if;
    if p_receipt is null or p_receipt not like (auth.uid()::text || '/%') then
      raise exception 'ደረሰኝ ያስፈልጋል';
    end if;
    insert into public.payments(
      listing_id, listing_title, seller_id, seller_name, seller_phone,
      amount, method, paid_to, payer_account, reference, receipt_path,
      purpose, promotion_type, promotion_days
    ) values (
      l.id, l.title, auth.uid(), pr.full_name, pr.phone,
      fee, p_method, p_paid_to, p_payer, p_ref, p_receipt,
      'promotion', p_type, days_count
    ) returning id into pid;
  end if;

  return pid;
end;
$$;

-- ---------------------------------------------------------------------
-- Admin review: publish fee requests publish listings; promotion requests
-- activate the relevant ranking / homepage placement for the configured days.
-- ---------------------------------------------------------------------
create or replace function public.review_payment(p_payment uuid, p_accept boolean, p_note text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  pay record;
  until_at timestamptz;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;

  select * into pay from public.payments where id = p_payment;
  if not found then raise exception 'ክፍያው አልተገኘም'; end if;
  if pay.status <> 'pending' then raise exception 'ይህ ጥያቄ ቀድሞ ተገምግሟል'; end if;
  if not p_accept and coalesce(trim(p_note), '') = '' then
    raise exception 'ውድቅ ለማድረግ ምክንያት ይጻፉ';
  end if;

  update public.payments
     set status = case when p_accept then 'accepted' else 'rejected' end,
         admin_note = p_note,
         reviewed_at = now()
   where id = p_payment;

  if pay.listing_id is not null then
    if pay.purpose = 'promotion' then
      if p_accept then
        if pay.promotion_type = 'boost' then
          select greatest(coalesce(boosted_until, now()), now()) + make_interval(days => greatest(1, coalesce(pay.promotion_days, 7)))
            into until_at from public.listings where id = pay.listing_id;
          update public.listings set boosted_until = until_at where id = pay.listing_id;
        elsif pay.promotion_type = 'featured' then
          select greatest(coalesce(featured_until, now()), now()) + make_interval(days => greatest(1, coalesce(pay.promotion_days, 7)))
            into until_at from public.listings where id = pay.listing_id;
          update public.listings set featured_until = until_at where id = pay.listing_id;
        end if;
      end if;
    else
      if p_accept then
        update public.listings set status = 'published', published_at = now() where id = pay.listing_id;
      else
        update public.listings set status = 'rejected' where id = pay.listing_id;
      end if;
    end if;
  end if;
end;
$$;

revoke all on function public.submit_payment(uuid,text,text,text,text,text) from public, anon;
revoke all on function public.submit_promotion_payment(uuid,text,text,text,text,text,text) from public, anon;
revoke all on function public.review_payment(uuid,boolean,text) from public, anon;
grant execute on function public.submit_payment(uuid,text,text,text,text,text) to authenticated;
grant execute on function public.submit_promotion_payment(uuid,text,text,text,text,text,text) to authenticated;
grant execute on function public.review_payment(uuid,boolean,text) to authenticated;

notify pgrst, 'reload schema';

commit;
