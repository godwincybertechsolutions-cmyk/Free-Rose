begin;

-- Artwork previews and originals are private user data. Signed URLs are issued by the app.
update storage.buckets
set public = false
where id = 'custom-artworks';

drop policy if exists "Public read access for custom artworks" on storage.objects;

-- Orders and commissions are written only through server endpoints that validate ownership,
-- product data, pricing, quantities, and state transitions.
drop policy if exists "Authenticated users can create their own orders" on public.orders;
drop policy if exists "Users can insert order items for their own orders" on public.order_items;
drop policy if exists "Users can create their own custom commissions" on public.custom_commissions;
drop policy if exists "Users can update their own draft or bag commissions" on public.custom_commissions;

commit;
