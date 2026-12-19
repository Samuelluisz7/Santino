-- Correct staged presentation types and complete the conflict-free catalog.
-- All cleanup is guarded; no product or variant is activated.
begin;

do $$
declare
  invalid_count integer;
begin
  select count(*)::integer into invalid_count
  from public.product_variants v
  where (
    v.presentation_type = 'bottle'
    and v.volume_ml in (5, 10)
    and exists (
      select 1 from public.product_variants d
      where d.product_id = v.product_id
        and d.presentation_type = 'decant'
        and d.display_label = v.display_label
        and d.volume_ml = v.volume_ml
        and d.price_cents is not distinct from v.price_cents
        and d.currency_code = v.currency_code
        and d.price_on_request = v.price_on_request
        and d.is_active = v.is_active
    )
  ) or (
    v.presentation_type = 'decant'
    and v.volume_ml > 10
    and v.price_on_request
    and v.price_cents is null
    and exists (
      select 1 from public.product_variants b
      where b.product_id = v.product_id
        and b.presentation_type = 'bottle'
        and b.display_label = v.display_label
        and b.volume_ml = v.volume_ml
    )
  );

  if invalid_count <> 36 then
    raise exception 'Expected 36 staged presentation anomalies, found %; refusing to continue', invalid_count;
  end if;

  if exists (
    select 1
    from public.order_items oi
    join public.product_variants v
      on v.product_id = oi.product_id
     and v.display_label = oi.display_label
     and v.volume_ml = oi.volume_ml
    where (
      v.presentation_type = 'bottle'
      and v.volume_ml in (5, 10)
      and exists (
        select 1 from public.product_variants d
        where d.product_id = v.product_id
          and d.presentation_type = 'decant'
          and d.display_label = v.display_label
          and d.volume_ml = v.volume_ml
          and d.price_cents is not distinct from v.price_cents
          and d.currency_code = v.currency_code
          and d.price_on_request = v.price_on_request
          and d.is_active = v.is_active
      )
    ) or (
      v.presentation_type = 'decant'
      and v.volume_ml > 10
      and v.price_on_request
      and v.price_cents is null
      and exists (
        select 1 from public.product_variants b
        where b.product_id = v.product_id
          and b.presentation_type = 'bottle'
          and b.display_label = v.display_label
          and b.volume_ml = v.volume_ml
      )
    )
  ) then
    raise exception 'A staged variant anomaly is referenced by an order item; refusing to delete it';
  end if;

  if exists (
    select 1
    from public.kit_component_variants kcv
    join public.product_variants v on v.id = kcv.product_variant_id
    where (v.presentation_type = 'bottle' and v.volume_ml in (5, 10))
       or (v.presentation_type = 'decant' and v.volume_ml > 10 and v.price_on_request and v.price_cents is null)
  ) then
    raise exception 'A staged variant anomaly is referenced by a kit; refusing to delete it';
  end if;

  if exists (
    select 1 from public.products
    where slug in ('le-male', 'full-malbec-pure-gold', 'full-malbec-bleu', 'full-malbec-magnetic', 'full-malbec-black')
  ) then
    raise exception 'One or more target products already exist; refusing to overwrite catalog data';
  end if;
end;
$$;

-- Preserve optional image data from the duplicate small-size rows on their decant counterparts.
update public.product_variants as decant
set image_url = small_bottle.image_url
from public.product_variants as small_bottle
where decant.product_id = small_bottle.product_id
  and decant.presentation_type = 'decant'
  and small_bottle.presentation_type = 'bottle'
  and decant.display_label = small_bottle.display_label
  and decant.volume_ml = small_bottle.volume_ml
  and decant.price_cents is not distinct from small_bottle.price_cents
  and decant.currency_code = small_bottle.currency_code
  and decant.price_on_request = small_bottle.price_on_request
  and decant.is_active = small_bottle.is_active
  and decant.image_url is null
  and small_bottle.image_url is not null
  and small_bottle.volume_ml in (5, 10);

-- Preserve any optional image data from consultation-only full-size placeholders.
update public.product_variants as bottle
set image_url = placeholder.image_url
from public.product_variants as placeholder
where bottle.product_id = placeholder.product_id
  and bottle.presentation_type = 'bottle'
  and placeholder.presentation_type = 'decant'
  and bottle.display_label = placeholder.display_label
  and bottle.volume_ml = placeholder.volume_ml
  and placeholder.volume_ml > 10
  and placeholder.price_on_request
  and placeholder.price_cents is null
  and bottle.image_url is null
  and placeholder.image_url is not null;

with removed as (
  delete from public.product_variants v
  where (
    v.presentation_type = 'bottle'
    and v.volume_ml in (5, 10)
    and exists (
      select 1 from public.product_variants d
      where d.product_id = v.product_id
        and d.presentation_type = 'decant'
        and d.display_label = v.display_label
        and d.volume_ml = v.volume_ml
        and d.price_cents is not distinct from v.price_cents
        and d.currency_code = v.currency_code
        and d.price_on_request = v.price_on_request
        and d.is_active = v.is_active
    )
  ) or (
    v.presentation_type = 'decant'
    and v.volume_ml > 10
    and v.price_on_request
    and v.price_cents is null
    and exists (
      select 1 from public.product_variants b
      where b.product_id = v.product_id
        and b.presentation_type = 'bottle'
        and b.display_label = v.display_label
        and b.volume_ml = v.volume_ml
    )
  )
  returning v.id
)
select count(*) from removed;

-- Add the five conflict-free product IDs missing from the staged import.
-- Prices below are copied from the current site source; records remain inactive.
insert into public.products (slug, name, brand, description, image_url, is_active, sort_order)
values
  ('le-male', 'Le Male Le Parfum', 'Jean Paul Gaultier',
   'Cardamomo na saída; lavanda e íris no coração; baunilha no fundo.',
   'https://raw.githubusercontent.com/Samuelluisz7/Santino/main/imagens-perfumes-inteiros/file_0000000090b8820e844f7da009f781b4.png', false, 0),
  ('full-malbec-pure-gold', 'Malbec Pure Gold', 'O Boticário',
   'Desodorante colônia masculino amadeirado ambarado, com acorde de mel vegano e madeiras quentes.',
   'https://raw.githubusercontent.com/Samuelluisz7/Santino/main/imagens-perfumes-inteiros/file_00000000085c820e8c2617dfc17f8030.png', false, 0),
  ('full-malbec-bleu', 'Malbec Bleu', 'O Boticário',
   'Desodorante colônia masculino com frescor marcante e coração amadeirado.',
   'https://raw.githubusercontent.com/Samuelluisz7/Santino/main/imagens-perfumes-inteiros/file_000000006ed0820eb7350568db34df53.png', false, 0),
  ('full-malbec-magnetic', 'Malbec Magnetic', 'O Boticário',
   'Desodorante colônia masculino amadeirado frutal, com uva Riesling, patchouli e âmbar.',
   'https://raw.githubusercontent.com/Samuelluisz7/Santino/main/imagens-perfumes-inteiros/file_000000001998820e938f2ea6e26fd449.png', false, 0),
  ('full-malbec-black', 'Malbec Black', 'O Boticário',
   'Desodorante colônia masculino amadeirado intenso, com acorde Neroamaro.',
   'https://raw.githubusercontent.com/Samuelluisz7/Santino/main/imagens-perfumes-inteiros/file_000000007a4c820e8f7527e83577e748.png', false, 0);

insert into public.product_variants
  (product_id, presentation_type, display_label, volume_ml, price_cents, currency_code, price_on_request, is_active, sort_order, image_url)
select id, 'decant', '2 ml', 2, 1590, 'BRL', false, false, 2, null from public.products where slug = 'le-male';

insert into public.product_variants
  (product_id, presentation_type, display_label, volume_ml, price_cents, currency_code, price_on_request, is_active, sort_order, image_url)
select id, 'decant', '5 ml', 5, 2990, 'BRL', false, false, 5, null from public.products where slug = 'le-male';

insert into public.product_variants
  (product_id, presentation_type, display_label, volume_ml, price_cents, currency_code, price_on_request, is_active, sort_order, image_url)
select id, 'decant', '10 ml', 10, 5490, 'BRL', false, false, 10, null from public.products where slug = 'le-male';

insert into public.product_variants
  (product_id, presentation_type, display_label, volume_ml, price_cents, currency_code, price_on_request, is_active, sort_order, image_url)
select id, 'bottle', '100 ml', 100, 21900, 'BRL', false, false, 100, null from public.products where slug = 'full-malbec-pure-gold';

insert into public.product_variants
  (product_id, presentation_type, display_label, volume_ml, price_cents, currency_code, price_on_request, is_active, sort_order, image_url)
select id, 'bottle', '100 ml', 100, 19692, 'BRL', false, false, 100, null from public.products where slug = 'full-malbec-bleu';

insert into public.product_variants
  (product_id, presentation_type, display_label, volume_ml, price_cents, currency_code, price_on_request, is_active, sort_order, image_url)
select id, 'bottle', '100 ml', 100, 20700, 'BRL', false, false, 100, null from public.products where slug = 'full-malbec-magnetic';

insert into public.product_variants
  (product_id, presentation_type, display_label, volume_ml, price_cents, currency_code, price_on_request, is_active, sort_order, image_url)
select id, 'bottle', '100 ml', 100, 20690, 'BRL', false, false, 100, null from public.products where slug = 'full-malbec-black';

commit;
