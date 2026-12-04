create table public.benefit_categories (
  id bigint generated always as identity primary key,
  parent_id bigint references public.benefit_categories(id),
  name text not null check (length(trim(name)) > 0),
  sort_order integer not null default 0,
  unique nulls not distinct (parent_id, name)
);

create table public.benefit_applications (
  id bigint generated always as identity primary key,
  institution_name text not null,
  representative text not null,
  category_id bigint not null references public.benefit_categories(id),
  address text not null,
  phone text not null,
  whatsapp text,
  email text,
  website text,
  discount text not null,
  benefits text not null,
  message text,
  status text not null default 'pending' check (status in ('pending', 'contacted', 'approved', 'declined')),
  submitted_at timestamptz not null default now()
);

create table public.benefit_partners (
  id bigint generated always as identity primary key,
  name text not null,
  category_id bigint not null references public.benefit_categories(id),
  city text not null,
  address text not null,
  phone text not null,
  whatsapp text,
  maps_url text,
  logo_path text,
  status text not null default 'draft' check (status in ('draft', 'verified', 'inactive')),
  agreement_date date,
  check (status <> 'verified' or agreement_date is not null)
);

create table public.benefit_offers (
  id bigint generated always as identity primary key,
  partner_id bigint not null references public.benefit_partners(id),
  discount text not null,
  services text not null,
  terms text not null,
  starts_on date not null default current_date,
  ends_on date,
  active boolean not null default false,
  check (ends_on is null or ends_on >= starts_on)
);

create table public.benefit_levels (
  id bigint generated always as identity primary key,
  name text not null unique,
  eligibility_notes text,
  active boolean not null default false
);

create sequence public.benefit_member_number_seq;
create table public.benefit_memberships (
  id bigint generated always as identity primary key,
  membership_id text not null unique default
    ('SG-' || to_char(nextval('public.benefit_member_number_seq'), 'FM000000')),
  donor_name text not null check (length(trim(donor_name)) > 0),
  level_id bigint references public.benefit_levels(id),
  valid_until date not null,
  active boolean not null default false,
  verification_token uuid not null unique default gen_random_uuid(),
  issued_at timestamptz not null default now()
);
revoke all on sequence public.benefit_member_number_seq from public, anon, authenticated;
grant usage on sequence public.benefit_member_number_seq to authenticated;

do $$
declare name text;
begin
  foreach name in array array['benefit_categories','benefit_applications','benefit_partners','benefit_offers','benefit_levels','benefit_memberships'] loop
    execute format('alter table public.%I enable row level security', name);
    execute format('revoke all on public.%I from public, anon, authenticated', name);
    execute format('grant select, insert, update, delete on public.%I to authenticated', name);
    execute format('create policy benefit_admin_only on public.%I for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()))', name);
  end loop;
end $$;

insert into public.benefit_levels (name) values ('Silver Donor'), ('Gold Donor'), ('Platinum Donor');
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('benefit-partner-logos', 'benefit-partner-logos', false, 2097152, array['image/png','image/jpeg','image/webp']);
create policy benefit_logos_admin on storage.objects for all to authenticated
using (bucket_id = 'benefit-partner-logos' and (select public.is_admin()))
with check (bucket_id = 'benefit-partner-logos' and (select public.is_admin()));

insert into public.benefit_categories (name, sort_order) values
('Health & Medical', 1),
('Education', 2),
('Business & Shopping', 3),
('Hotels & Food Services', 4),
('Wedding & Event Services', 5),
('Transport & Travel', 6),
('Fitness & Sports', 7),
('Legal & Professional Services', 8),
('Home & Construction Services', 9),
('Beauty & Personal Care', 10),
('Other Services', 11);

insert into public.benefit_categories (parent_id, name, sort_order)
select parent.id, seed.name, seed.position
from (values
  ('Health & Medical', 'Hospitals & Healthcare Centers', 1),
  ('Health & Medical', 'Doctors & Specialist Clinics', 2),
  ('Health & Medical', 'Dental Clinics', 3),
  ('Health & Medical', 'Eye Hospitals & Clinics', 4),
  ('Health & Medical', 'Maternity & Child Healthcare Centers', 5),
  ('Health & Medical', 'Physiotherapy Centers', 6),
  ('Health & Medical', 'Medical Laboratories', 7),
  ('Health & Medical', 'Diagnostic Centers', 8),
  ('Health & Medical', 'Ultrasound, X-Ray, CT Scan & MRI Centers', 9),
  ('Health & Medical', 'Medical Stores & Pharmacies', 10),
  ('Health & Medical', 'Surgical Stores', 11),
  ('Health & Medical', 'Optical Shops', 12),
  ('Education', 'Schools', 1),
  ('Education', 'Colleges', 2),
  ('Education', 'Universities', 3),
  ('Education', 'Private Educational Institutions', 4),
  ('Education', 'Academies & Tuition Centers', 5),
  ('Education', 'Computer Institutes', 6),
  ('Education', 'IT Training Centers', 7),
  ('Education', 'English Language Centers', 8),
  ('Education', 'Technical & Vocational Institutes', 9),
  ('Education', 'Professional Training Institutes', 10),
  ('Education', 'Religious Madaris', 11),
  ('Education', 'Quran Academies', 12),
  ('Business & Shopping', 'Grocery Stores & Supermarkets', 1),
  ('Business & Shopping', 'Garments & Clothing Stores', 2),
  ('Business & Shopping', 'Shoes & Footwear Shops', 3),
  ('Business & Shopping', 'Cosmetics Shops', 4),
  ('Business & Shopping', 'Furniture Stores', 5),
  ('Business & Shopping', 'Electronics & Home Appliances', 6),
  ('Business & Shopping', 'Hardware & Building Materials', 7),
  ('Business & Shopping', 'Mobile & Accessories Shops', 8),
  ('Business & Shopping', 'General Retail Stores', 9),
  ('Hotels & Food Services', 'Hotels', 1),
  ('Hotels & Food Services', 'Restaurants', 2),
  ('Hotels & Food Services', 'Fast Food Restaurants', 3),
  ('Hotels & Food Services', 'Bakeries', 4),
  ('Hotels & Food Services', 'Sweets & Confectionery Shops', 5),
  ('Hotels & Food Services', 'Catering Services', 6),
  ('Hotels & Food Services', 'Event Food Services', 7),
  ('Wedding & Event Services', 'Marriage Halls', 1),
  ('Wedding & Event Services', 'Marriage Marquees', 2),
  ('Wedding & Event Services', 'Banquet Halls', 3),
  ('Wedding & Event Services', 'Event Management Companies', 4),
  ('Wedding & Event Services', 'Photography & Videography', 5),
  ('Wedding & Event Services', 'Wedding Decoration Services', 6),
  ('Wedding & Event Services', 'Flower Decoration Services', 7),
  ('Transport & Travel', 'Travel Agencies', 1),
  ('Transport & Travel', 'Rent a Car Services', 2),
  ('Transport & Travel', 'Taxi Services', 3),
  ('Transport & Travel', 'Bus & Transport Services', 4),
  ('Transport & Travel', 'Transportation Companies', 5),
  ('Fitness & Sports', 'Gyms & Fitness Clubs', 1),
  ('Fitness & Sports', 'Sports Clubs', 2),
  ('Fitness & Sports', 'Swimming Pools', 3),
  ('Fitness & Sports', 'Martial Arts Academies', 4),
  ('Fitness & Sports', 'Sports Shops', 5),
  ('Legal & Professional Services', 'Lawyers & Legal Advisors', 1),
  ('Legal & Professional Services', 'Accountants', 2),
  ('Legal & Professional Services', 'Tax Consultants', 3),
  ('Legal & Professional Services', 'Architects', 4),
  ('Legal & Professional Services', 'Engineers', 5),
  ('Legal & Professional Services', 'Property Consultants', 6),
  ('Legal & Professional Services', 'Professional Consultants', 7),
  ('Home & Construction Services', 'Electricians', 1),
  ('Home & Construction Services', 'Plumbers', 2),
  ('Home & Construction Services', 'Carpenters', 3),
  ('Home & Construction Services', 'Painters', 4),
  ('Home & Construction Services', 'Masons & Contractors', 5),
  ('Home & Construction Services', 'Solar System Providers', 6),
  ('Home & Construction Services', 'AC & Refrigerator Repair Services', 7),
  ('Home & Construction Services', 'Construction Material Providers', 8),
  ('Beauty & Personal Care', 'Beauty Parlours', 1),
  ('Beauty & Personal Care', 'Hair Salons', 2),
  ('Beauty & Personal Care', 'Barbershops', 3),
  ('Beauty & Personal Care', 'Skin Care Clinics', 4),
  ('Beauty & Personal Care', 'Spa & Wellness Centers', 5),
  ('Other Services', 'Banks & Financial Institutions', 1),
  ('Other Services', 'Insurance Companies', 2),
  ('Other Services', 'Mobile & Telecommunication Services', 3),
  ('Other Services', 'Printing & Photocopy Centers', 4),
  ('Other Services', 'Veterinary Clinics & Animal Doctors', 5),
  ('Other Services', 'Pet Shops', 6),
  ('Other Services', 'Agricultural Seeds & Fertilizer Centers', 7),
  ('Other Services', 'Agricultural Equipment & Services', 8)
) as seed(parent_name, name, position) join public.benefit_categories parent on parent.name = seed.parent_name and parent.parent_id is null;
