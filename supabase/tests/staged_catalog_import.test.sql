begin;

select plan(17);

select is(
  (select count(*)::integer from public.products),
  56,
  'corrected staging contains all 56 conflict-free products'
);

select is(
  (select count(*)::integer from public.product_variants),
  87,
  'corrected staging contains 87 correctly classified variants'
);

select is(
  (select count(*)::integer from public.products where is_active),
  0,
  'all staged products remain inactive'
);

select is(
  (select count(*)::integer from public.product_variants where is_active),
  0,
  'all staged variants remain inactive'
);

select ok(
  not exists (
    select 1 from public.products where slug in ('k-max', 'full-cebolinha', 'full-nautica-voyage')
  ),
  'conflicting products remain excluded from the staged import'
);

select ok(
  exists (
    select 1 from public.product_variants
    where image_url is not null
  ),
  'presentation-specific source images are retained'
);

select ok(
  not exists (
    select 1 from public.product_variants
    where (price_on_request and price_cents is not null)
       or (not price_on_request and price_cents is null)
  ),
  'price state remains internally consistent'
);

select is(
  (select count(*)::integer from public.product_variants
   where presentation_type = 'bottle' and volume_ml <= 10),
  0,
  'no 5 ml or 10 ml row is classified as a full bottle'
);

select is(
  (select count(*)::integer from public.product_variants
   where presentation_type = 'decant' and volume_ml > 10),
  0,
  'no full-size bottle row is classified as a decant'
);

select is(
  (select count(*)::integer from public.product_variants
   where presentation_type = 'decant' and volume_ml in (2, 5, 10)),
  37,
  'decant variants use the catalog volumes, including Le Male 2 ml'
);

select is(
  (select count(*)::integer from public.product_variants
   where presentation_type = 'bottle' and volume_ml > 10),
  50,
  'full bottle variants use volumes above 10 ml'
);

select is(
  (select count(*)::integer from public.products
   where slug in ('le-male', 'full-malbec-pure-gold', 'full-malbec-bleu', 'full-malbec-magnetic', 'full-malbec-black')),
  5,
  'all five missing conflict-free products are imported'
);

select is(
  (select array_agg(volume_ml::text || ':' || price_cents::text order by volume_ml)
   from public.product_variants v
   join public.products p on p.id = v.product_id
   where p.slug = 'le-male' and v.presentation_type = 'decant'),
  array['2:1590', '5:2990', '10:5490']::text[],
  'Le Male decant volumes and prices match the current catalog source'
);

select is(
  (select array_agg(p.slug || ':' || v.price_cents::text order by p.slug)
   from public.product_variants v
   join public.products p on p.id = v.product_id
   where p.slug in ('full-malbec-pure-gold', 'full-malbec-bleu', 'full-malbec-magnetic', 'full-malbec-black')
     and v.presentation_type = 'bottle'
     and v.volume_ml = 100),
  array[
    'full-malbec-black:20690',
    'full-malbec-bleu:19692',
    'full-malbec-magnetic:20700',
    'full-malbec-pure-gold:21900'
  ]::text[],
  'Malbec 100 ml bottle prices match the current catalog source'
);

select is(
  (select count(*)::integer from public.products
   where slug in ('le-male', 'full-malbec-pure-gold', 'full-malbec-bleu', 'full-malbec-magnetic', 'full-malbec-black')
     and not is_active),
  5,
  'new product records remain inactive pending commercial review'
);

select is(
  (select count(*)::integer from public.product_variants v
   join public.products p on p.id = v.product_id
   where p.slug in ('le-male', 'full-malbec-pure-gold', 'full-malbec-bleu', 'full-malbec-magnetic', 'full-malbec-black')
     and not v.is_active),
  7,
  'all seven new variants remain inactive pending commercial review'
);

select is(
  (select count(*)::integer from public.product_variants v
   join public.products p on p.id = v.product_id
   where p.slug in ('le-male', 'full-malbec-pure-gold', 'full-malbec-bleu', 'full-malbec-magnetic', 'full-malbec-black')
     and (v.price_on_request or v.price_cents is null or v.price_cents <= 0)),
  0,
  'all new variants have explicit positive source prices'
);

select * from finish();
rollback;
