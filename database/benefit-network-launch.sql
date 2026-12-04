grant select on public.benefit_categories, public.benefit_offers to anon;
grant select (id,name,category_id,city,address,phone,whatsapp,maps_url,logo_path,status)
  on public.benefit_partners to anon;
create policy benefit_public_categories on public.benefit_categories for select to anon, authenticated using (true);
create policy benefit_public_partners on public.benefit_partners for select to anon, authenticated using (status = 'verified');
create policy benefit_public_offers on public.benefit_offers for select to anon, authenticated using (
  active and starts_on <= (now() at time zone 'Asia/Karachi')::date
  and (ends_on is null or ends_on >= (now() at time zone 'Asia/Karachi')::date)
  and exists (select 1 from public.benefit_partners p where p.id = partner_id and p.status = 'verified')
);
create policy benefit_verified_partner_logos on storage.objects for select to anon, authenticated using (
  bucket_id = 'benefit-partner-logos'
  and exists (select 1 from public.benefit_partners p where p.logo_path = name and p.status = 'verified')
);

create table public.benefit_partner_verifiers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  partner_id bigint not null references public.benefit_partners(id)
);
alter table public.benefit_partner_verifiers enable row level security;
revoke all on public.benefit_partner_verifiers from public, anon, authenticated;
grant select, insert, update, delete on public.benefit_partner_verifiers to authenticated;
create policy benefit_verifiers_admin on public.benefit_partner_verifiers for all to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));

create function public.verify_benefit_card(card_code text)
returns table(donor_name text, membership_id text, status text, valid_until date, level text)
language sql stable security definer set search_path = ''
as $$
  select m.donor_name, m.membership_id,
    case when not m.active then 'Inactive'
         when m.valid_until < (now() at time zone 'Asia/Karachi')::date then 'Expired'
         else 'Active' end,
    m.valid_until, l.name
  from public.benefit_memberships m
  left join public.benefit_levels l on l.id = m.level_id
  where (
    case when card_code ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
      then m.verification_token = card_code::uuid else false end
  ) or (
    card_code ~ '^SG-[0-9]{6}$' and m.membership_id = card_code and (
      public.is_admin() or exists (
        select 1 from public.benefit_partner_verifiers v
        join public.benefit_partners p on p.id = v.partner_id
        where v.user_id = auth.uid() and p.status = 'verified'
      )
    )
  );
$$;
revoke all on function public.verify_benefit_card(text) from public;
grant execute on function public.verify_benefit_card(text) to anon, authenticated;

create function public.submit_benefit_application(form jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  mobile text := regexp_replace(coalesce(form->>'phone', ''), '[^0-9+]', '', 'g');
  category bigint;
begin
  if octet_length(form::text) > 12000 or mobile !~ '^\+?[0-9]{7,15}$'
    or coalesce(form->>'category_id','') !~ '^[0-9]{1,9}$' then
    raise exception 'Enter a valid phone number and category.';
  end if;
  category := (form->>'category_id')::bigint;
  if not exists(select 1 from public.benefit_categories c where c.id = category and c.parent_id is not null)
    or exists(select 1 from unnest(array['institution_name','representative','address','discount','benefits']) k
       where length(trim(coalesce(form->>k, ''))) not between 1 and 2000) then
    raise exception 'Complete all required fields.';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('benefit_application:' || mobile, 0));
  if exists(select 1 from public.benefit_applications a where a.phone = mobile and a.submitted_at > now() - interval '1 day') then
    raise exception 'An application for this phone number was already received today.';
  end if;
  insert into public.benefit_applications
  (institution_name, representative, category_id, address, phone, whatsapp, email, website, discount, benefits, message)
  values (trim(form->>'institution_name'), trim(form->>'representative'), category, trim(form->>'address'),
   mobile, form->>'whatsapp', form->>'email', form->>'website', trim(form->>'discount'), trim(form->>'benefits'), form->>'message');
end;
$$;
revoke all on function public.submit_benefit_application(jsonb) from public;
grant execute on function public.submit_benefit_application(jsonb) to anon, authenticated;
