-- HBMR Market: configurable publish fee, discount campaign and free publishing
-- Run this once in Supabase SQL Editor AFTER the current schema.sql.

insert into public.settings(key, value) values
  ('promo_enabled','false'),
  ('promo_type','percent'),
  ('promo_value','0'),
  ('promo_start',''),
  ('promo_end','')
on conflict (key) do nothing;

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
  v text;
begin
  select * into l from public.listings
   where id = p_listing and seller_id = auth.uid();
  if not found then raise exception 'ዝርዝሩ አልተገኘም'; end if;

  select * into pr from public.profiles where id = auth.uid();
  if not found or pr.status <> 'active' then raise exception 'መለያዎ ታግዷል'; end if;
  if l.status not in ('draft','rejected','pending') then
    raise exception 'ይህ ዝርዝር ክፍያ አያስፈልገውም';
  end if;

  select value into v from public.settings where key = 'publish_fee';
  if coalesce(v,'') <> '' then base_fee := greatest(0, v::numeric); end if;
  fee := base_fee;

  select coalesce(value,'false') = 'true' into promo_enabled
    from public.settings where key = 'promo_enabled';
  select coalesce(value,'percent') into promo_type
    from public.settings where key = 'promo_type';
  select coalesce(nullif(value,''),'0')::numeric into promo_value
    from public.settings where key = 'promo_value';
  select nullif(value,'')::date into promo_start
    from public.settings where key = 'promo_start';
  select nullif(value,'')::date into promo_end
    from public.settings where key = 'promo_end';

  if coalesce(promo_enabled,false)
     and (promo_start is null or current_date >= promo_start)
     and (promo_end is null or current_date <= promo_end) then
    if promo_type = 'fixed' then
      fee := greatest(0, base_fee - greatest(0, coalesce(promo_value,0)));
    else
      fee := greatest(0, base_fee * (1 - least(100, greatest(0, coalesce(promo_value,0))) / 100));
    end if;
  end if;

  -- A free listing is published directly; no transfer, account or receipt is required.
  if fee <= 0 then
    update public.listings
       set status = 'published', published_at = now()
     where id = l.id;
    return null;
  end if;

  if p_method is null or p_method not in ('telebirr','bank') then raise exception 'የክፍያ አይነት የተሳሳተ ነው'; end if;
  if p_receipt is null or p_receipt not like (auth.uid()::text || '/%') then
    raise exception 'ደረሰኝ ያስፈልጋል';
  end if;

  insert into public.payments(
    listing_id, listing_title, seller_id, seller_name, seller_phone,
    amount, method, paid_to, payer_account, reference, receipt_path
  ) values (
    l.id, l.title, auth.uid(), pr.full_name, pr.phone,
    fee, p_method, p_paid_to, p_payer, p_ref, p_receipt
  ) returning id into pid;

  update public.listings set status = 'pending' where id = l.id;
  return pid;
end;
$$;

grant execute on function public.submit_payment(uuid,text,text,text,text,text) to authenticated;
