-- Free Rose | Luxury Screen Print Apparel
-- Initial Supabase Schema, RLS Policies, Triggers & Storage Configuration

create extension if not exists "pgcrypto";

-- 1. User Profiles (mirrors auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  phone text not null default '',
  default_shipping_address text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Users can view their own profile"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "Users can insert their own profile"
  on public.profiles for insert
  to authenticated
  with check ((select auth.uid()) = id);

create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Automatically provision profile row on user signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.email, '')
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = case
          when public.profiles.full_name = '' then excluded.full_name
          else public.profiles.full_name
        end;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. Custom Apparel Commissions (Atelier Backend)
create table if not exists public.custom_commissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  garment_type text not null check (
    garment_type in (
      'Heavyweight Luxury Tee',
      'Raw Denim Jacket',
      'Selvedge Denim Trouser',
      'Mesh Jersey',
      'Court Shorts',
      'Archival Canvas'
    )
  ),
  garment_color text not null check (garment_color in ('Obsidian Black', 'Chalk White')),
  placement text not null check (
    placement in (
      'Oversized Back Center',
      'Left Chest Emblem',
      'Full Front Graphic',
      'Sleeve & Trouser Stamp'
    )
  ),
  ink_finish text not null check (
    ink_finish in (
      'High-Density 3D Puff Print',
      'Matte Water-Base Discharge',
      'Vintage Distressed Crackle',
      'Silversmith Foil Shimmer'
    )
  ),
  size text not null check (size in ('S', 'M', 'L', 'XL')),
  gender text not null check (gender in ('unisex', 'men', 'ladies')),
  custom_artwork_name text not null default '',
  artwork_storage_path text,
  artwork_public_url text,
  custom_dedication_text text not null default '' check (char_length(custom_dedication_text) <= 48),
  atelier_notes text not null default '' check (char_length(atelier_notes) <= 300),
  quantity integer not null default 1 check (quantity >= 1 and quantity <= 20),
  unit_price numeric(10, 2) not null check (unit_price > 0),
  total_price numeric(10, 2) not null check (total_price > 0),
  status text not null default 'draft' check (
    status in ('draft', 'in_bag', 'submitted', 'in_production', 'completed', 'cancelled')
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_custom_commissions_user_id
  on public.custom_commissions (user_id, created_at desc);

alter table public.custom_commissions enable row level security;

create policy "Users can view their own custom commissions"
  on public.custom_commissions for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can create their own custom commissions"
  on public.custom_commissions for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own draft or bag commissions"
  on public.custom_commissions for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and status in ('draft', 'in_bag', 'submitted', 'cancelled'));

create policy "Users can delete their own draft commissions"
  on public.custom_commissions for delete
  to authenticated
  using ((select auth.uid()) = user_id and status in ('draft', 'in_bag'));

-- 3. Orders & Order Items (Authenticated Checkout)
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  user_id uuid not null references auth.users(id) on delete restrict,
  customer_name text not null,
  customer_email text not null,
  shipping_address text not null,
  shipping_phone text,
  order_notes text,
  subtotal numeric(10, 2) not null check (subtotal >= 0),
  shipping_fee numeric(10, 2) not null default 0 check (shipping_fee >= 0),
  total_amount numeric(10, 2) not null check (total_amount >= 0),
  status text not null default 'pending_confirmation' check (
    status in ('pending_confirmation', 'confirmed', 'in_production', 'shipped', 'delivered', 'cancelled')
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_orders_user_id
  on public.orders (user_id, created_at desc);

alter table public.orders enable row level security;

create policy "Users can view their own orders"
  on public.orders for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Authenticated users can create their own orders"
  on public.orders for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete restrict,
  product_id text not null,
  product_name text not null,
  collection_name text not null,
  category_name text not null,
  gender text not null check (gender in ('unisex', 'men', 'ladies')),
  size text not null check (size in ('S', 'M', 'L', 'XL')),
  quantity integer not null check (quantity >= 1 and quantity <= 50),
  unit_price numeric(10, 2) not null check (unit_price >= 0),
  ink_finish text,
  gift_card_message text,
  is_custom boolean not null default false,
  custom_commission_id uuid references public.custom_commissions(id) on delete set null,
  custom_details jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_order_items_order_id
  on public.order_items (order_id);

create index if not exists idx_order_items_user_id
  on public.order_items (user_id);

alter table public.order_items enable row level security;

create policy "Users can view their own order items"
  on public.order_items for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can insert order items for their own orders"
  on public.order_items for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.orders o
      where o.id = order_id and o.user_id = (select auth.uid())
    )
  );

-- 4. Newsletter / Free Rose Society
create table if not exists public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.newsletter_subscribers enable row level security;

create policy "Anyone can join the Free Rose Society newsletter"
  on public.newsletter_subscribers for insert
  to anon, authenticated
  with check (char_length(email) >= 5 and position('@' in email) > 1);

-- 5. Updated-at trigger helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at
  before update on public.profiles
  for each row execute procedure public.set_updated_at();

drop trigger if exists set_custom_commissions_updated_at on public.custom_commissions;
create trigger set_custom_commissions_updated_at
  before update on public.custom_commissions
  for each row execute procedure public.set_updated_at();

drop trigger if exists set_orders_updated_at on public.orders;
create trigger set_orders_updated_at
  before update on public.orders
  for each row execute procedure public.set_updated_at();

-- 6. Storage Bucket for Custom Apparel Artwork Uploads
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'custom-artworks',
  'custom-artworks',
  true,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
on conflict (id) do nothing;

create policy "Authenticated users can upload artwork to their folder"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'custom-artworks'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users can update their own artwork files"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'custom-artworks'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users can delete their own artwork files"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'custom-artworks'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Public read access for custom artworks"
  on storage.objects for select
  using (bucket_id = 'custom-artworks');
