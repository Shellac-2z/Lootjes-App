create table if not exists public.event_eten_drinken_items (
  id uuid primary key default gen_random_uuid(),
  groep_id uuid not null references public.groepen(id) on delete cascade,
  naam text not null check (length(btrim(naam)) between 1 and 200),
  category text not null check (
    category in ('voorgerecht', 'hoofdgerecht', 'dessert', 'drankjes')
  ),
  position integer not null check (position >= 0),
  reserved_by_participant_id uuid
    references public.deelnemers(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists event_eten_drinken_items_group_category_position_idx
  on public.event_eten_drinken_items (groep_id, category, position);

alter table public.event_eten_drinken_items enable row level security;
revoke all on table public.event_eten_drinken_items
  from public, anon, authenticated;

drop policy if exists event_eten_drinken_items_no_direct_api_access
  on public.event_eten_drinken_items;
create policy event_eten_drinken_items_no_direct_api_access
  on public.event_eten_drinken_items
  for all
  to anon, authenticated
  using (false)
  with check (false);

create or replace function public.bekijk_event_eten_drinken(
  p_slug text,
  p_deelnemer_token uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_groep_id uuid;
  v_deelnemer_id uuid;
  v_deelnemer_naam text;
  v_items jsonb;
begin
  select g.id
  into v_groep_id
  from public.groepen g
  where g.slug = p_slug;

  if not found then
    return null;
  end if;

  if p_deelnemer_token is not null then
    select d.id, d.naam
    into v_deelnemer_id, v_deelnemer_naam
    from public.deelnemers d
    where d.groep_id = v_groep_id
      and d.geheime_token = p_deelnemer_token;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', i.id,
        'naam', i.naam,
        'category', i.category,
        'position', i.position,
        'reserved_by_participant_id', i.reserved_by_participant_id,
        'reserved_by_name', reservering.naam
      )
      order by
        case i.category
          when 'voorgerecht' then 1
          when 'hoofdgerecht' then 2
          when 'dessert' then 3
          else 4
        end,
        i.position,
        i.created_at,
        i.id
    ),
    '[]'::jsonb
  )
  into v_items
  from public.event_eten_drinken_items i
  left join public.deelnemers reservering
    on reservering.id = i.reserved_by_participant_id
  where i.groep_id = v_groep_id;

  return jsonb_build_object(
    'current_participant_id', v_deelnemer_id,
    'current_participant_name', v_deelnemer_naam,
    'items', v_items
  );
end;
$$;

create or replace function public.voeg_event_eten_drinken_item_toe(
  p_slug text,
  p_deelnemer_token uuid,
  p_naam text,
  p_category text
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_groep_id uuid;
  v_deelnemer_id uuid;
  v_position integer;
  v_item_id uuid;
  v_naam text := btrim(coalesce(p_naam, ''));
begin
  if length(v_naam) not between 1 and 200 then
    raise exception 'Vul een naam van maximaal 200 tekens in.'
      using errcode = '22023';
  end if;
  if p_category is null
     or p_category not in ('voorgerecht', 'hoofdgerecht', 'dessert', 'drankjes') then
    raise exception 'Ongeldige categorie.' using errcode = '22023';
  end if;

  select g.id, d.id
  into v_groep_id, v_deelnemer_id
  from public.groepen g
  join public.deelnemers d on d.groep_id = g.id
  where g.slug = p_slug
    and d.geheime_token = p_deelnemer_token
  for update of g;

  if not found then
    raise exception 'Een geldige persoonlijke deelnemerslink is vereist.'
      using errcode = '42501';
  end if;

  if (
    select count(*)
    from public.event_eten_drinken_items i
    where i.groep_id = v_groep_id
  ) >= 200 then
    raise exception 'Er kunnen maximaal 200 items worden toegevoegd.'
      using errcode = '22023';
  end if;

  select coalesce(max(i.position) + 1, 0)
  into v_position
  from public.event_eten_drinken_items i
  where i.groep_id = v_groep_id
    and i.category = p_category;

  insert into public.event_eten_drinken_items (
    groep_id,
    naam,
    category,
    position
  )
  values (
    v_groep_id,
    v_naam,
    p_category,
    v_position
  )
  returning id into v_item_id;

  return v_item_id;
end;
$$;

create or replace function public.pas_event_eten_drinken_item_aan(
  p_slug text,
  p_deelnemer_token uuid,
  p_item_id uuid,
  p_naam text,
  p_category text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_groep_id uuid;
  v_deelnemer_id uuid;
  v_oude_category text;
  v_oude_position integer;
  v_nieuwe_position integer;
  v_naam text := btrim(coalesce(p_naam, ''));
begin
  if length(v_naam) not between 1 and 200 then
    raise exception 'Vul een naam van maximaal 200 tekens in.'
      using errcode = '22023';
  end if;
  if p_category is null
     or p_category not in ('voorgerecht', 'hoofdgerecht', 'dessert', 'drankjes') then
    raise exception 'Ongeldige categorie.' using errcode = '22023';
  end if;

  select g.id, d.id
  into v_groep_id, v_deelnemer_id
  from public.groepen g
  join public.deelnemers d on d.groep_id = g.id
  where g.slug = p_slug
    and d.geheime_token = p_deelnemer_token
  for update of g;

  if not found then
    raise exception 'Een geldige persoonlijke deelnemerslink is vereist.'
      using errcode = '42501';
  end if;

  select i.category, i.position
  into v_oude_category, v_oude_position
  from public.event_eten_drinken_items i
  where i.id = p_item_id
    and i.groep_id = v_groep_id
  for update;

  if not found then
    raise exception 'Dit eten- of drinkitem bestaat niet.'
      using errcode = '22023';
  end if;

  if v_oude_category <> p_category then
    update public.event_eten_drinken_items
    set position = position - 1
    where groep_id = v_groep_id
      and category = v_oude_category
      and position > v_oude_position;

    select count(*)::integer
    into v_nieuwe_position
    from public.event_eten_drinken_items i
    where i.groep_id = v_groep_id
      and i.category = p_category;

    update public.event_eten_drinken_items
    set naam = v_naam,
        category = p_category,
        position = v_nieuwe_position
    where id = p_item_id;
  else
    update public.event_eten_drinken_items
    set naam = v_naam
    where id = p_item_id;
  end if;
end;
$$;

create or replace function public.reserveer_event_eten_drinken_item(
  p_slug text,
  p_deelnemer_token uuid,
  p_item_id uuid
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_groep_id uuid;
  v_deelnemer_id uuid;
  v_reservering uuid;
begin
  select g.id, d.id
  into v_groep_id, v_deelnemer_id
  from public.groepen g
  join public.deelnemers d on d.groep_id = g.id
  where g.slug = p_slug
    and d.geheime_token = p_deelnemer_token
  for update of g;

  if not found then
    raise exception 'Een geldige persoonlijke deelnemerslink is vereist.'
      using errcode = '42501';
  end if;

  select i.reserved_by_participant_id
  into v_reservering
  from public.event_eten_drinken_items i
  where i.id = p_item_id
    and i.groep_id = v_groep_id
  for update;

  if not found then
    raise exception 'Dit eten- of drinkitem bestaat niet.'
      using errcode = '22023';
  end if;
  if v_reservering is not null then
    raise exception 'Dit item is inmiddels al gereserveerd.'
      using errcode = '23505';
  end if;

  update public.event_eten_drinken_items
  set reserved_by_participant_id = v_deelnemer_id
  where id = p_item_id;
end;
$$;

create or replace function public.geef_event_eten_drinken_item_vrij(
  p_slug text,
  p_deelnemer_token uuid,
  p_item_id uuid
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_groep_id uuid;
  v_deelnemer_id uuid;
  v_reservering uuid;
begin
  select g.id, d.id
  into v_groep_id, v_deelnemer_id
  from public.groepen g
  join public.deelnemers d on d.groep_id = g.id
  where g.slug = p_slug
    and d.geheime_token = p_deelnemer_token
  for update of g;

  if not found then
    raise exception 'Een geldige persoonlijke deelnemerslink is vereist.'
      using errcode = '42501';
  end if;

  select i.reserved_by_participant_id
  into v_reservering
  from public.event_eten_drinken_items i
  where i.id = p_item_id
    and i.groep_id = v_groep_id
  for update;

  if not found or v_reservering is distinct from v_deelnemer_id then
    raise exception 'Je kunt alleen je eigen reservering opheffen.'
      using errcode = '42501';
  end if;

  update public.event_eten_drinken_items
  set reserved_by_participant_id = null
  where id = p_item_id;
end;
$$;

create or replace function public.verwijder_event_eten_drinken_item(
  p_slug text,
  p_deelnemer_token uuid,
  p_item_id uuid
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_groep_id uuid;
  v_deelnemer_id uuid;
  v_category text;
  v_position integer;
  v_reservering uuid;
begin
  select g.id, d.id
  into v_groep_id, v_deelnemer_id
  from public.groepen g
  join public.deelnemers d on d.groep_id = g.id
  where g.slug = p_slug
    and d.geheime_token = p_deelnemer_token
  for update of g;

  if not found then
    raise exception 'Een geldige persoonlijke deelnemerslink is vereist.'
      using errcode = '42501';
  end if;

  select i.category, i.position, i.reserved_by_participant_id
  into v_category, v_position, v_reservering
  from public.event_eten_drinken_items i
  where i.id = p_item_id
    and i.groep_id = v_groep_id
  for update;

  if not found or v_reservering is distinct from v_deelnemer_id then
    raise exception 'Je kunt alleen je eigen gereserveerde item verwijderen.'
      using errcode = '42501';
  end if;

  delete from public.event_eten_drinken_items
  where id = p_item_id;

  update public.event_eten_drinken_items
  set position = position - 1
  where groep_id = v_groep_id
    and category = v_category
    and position > v_position;
end;
$$;

create or replace function public.verplaats_event_eten_drinken_item(
  p_slug text,
  p_deelnemer_token uuid,
  p_item_id uuid,
  p_category text,
  p_position integer
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_groep_id uuid;
  v_deelnemer_id uuid;
  v_oude_category text;
  v_oude_position integer;
  v_doel_position integer;
begin
  if p_category is null
     or p_category not in ('voorgerecht', 'hoofdgerecht', 'dessert', 'drankjes') then
    raise exception 'Ongeldige categorie.' using errcode = '22023';
  end if;
  if p_position is null or p_position < 0 then
    raise exception 'Ongeldige itempositie.' using errcode = '22023';
  end if;

  select g.id, d.id
  into v_groep_id, v_deelnemer_id
  from public.groepen g
  join public.deelnemers d on d.groep_id = g.id
  where g.slug = p_slug
    and d.geheime_token = p_deelnemer_token
  for update of g;

  if not found then
    raise exception 'Een geldige persoonlijke deelnemerslink is vereist.'
      using errcode = '42501';
  end if;

  select i.category, i.position
  into v_oude_category, v_oude_position
  from public.event_eten_drinken_items i
  where i.id = p_item_id
    and i.groep_id = v_groep_id
  for update;

  if not found then
    raise exception 'Dit eten- of drinkitem bestaat niet.'
      using errcode = '22023';
  end if;

  select least(
    p_position,
    count(*)::integer
  )
  into v_doel_position
  from public.event_eten_drinken_items i
  where i.groep_id = v_groep_id
    and i.category = p_category
    and i.id <> p_item_id;

  if v_oude_category = p_category then
    if v_doel_position < v_oude_position then
      update public.event_eten_drinken_items
      set position = position + 1
      where groep_id = v_groep_id
        and category = p_category
        and position >= v_doel_position
        and position < v_oude_position;
    elsif v_doel_position > v_oude_position then
      update public.event_eten_drinken_items
      set position = position - 1
      where groep_id = v_groep_id
        and category = p_category
        and position > v_oude_position
        and position <= v_doel_position;
    end if;
  else
    update public.event_eten_drinken_items
    set position = position - 1
    where groep_id = v_groep_id
      and category = v_oude_category
      and position > v_oude_position;

    update public.event_eten_drinken_items
    set position = position + 1
    where groep_id = v_groep_id
      and category = p_category
      and position >= v_doel_position;
  end if;

  update public.event_eten_drinken_items
  set category = p_category,
      position = v_doel_position
  where id = p_item_id;
end;
$$;

revoke all on function public.bekijk_event_eten_drinken(text, uuid)
  from public;
revoke all on function public.voeg_event_eten_drinken_item_toe(
  text, uuid, text, text
) from public;
revoke all on function public.pas_event_eten_drinken_item_aan(
  text, uuid, uuid, text, text
) from public;
revoke all on function public.reserveer_event_eten_drinken_item(
  text, uuid, uuid
) from public;
revoke all on function public.geef_event_eten_drinken_item_vrij(
  text, uuid, uuid
) from public;
revoke all on function public.verwijder_event_eten_drinken_item(
  text, uuid, uuid
) from public;
revoke all on function public.verplaats_event_eten_drinken_item(
  text, uuid, uuid, text, integer
) from public;

grant execute on function public.bekijk_event_eten_drinken(text, uuid)
  to anon, authenticated;
grant execute on function public.voeg_event_eten_drinken_item_toe(
  text, uuid, text, text
) to anon, authenticated;
grant execute on function public.pas_event_eten_drinken_item_aan(
  text, uuid, uuid, text, text
) to anon, authenticated;
grant execute on function public.reserveer_event_eten_drinken_item(
  text, uuid, uuid
) to anon, authenticated;
grant execute on function public.geef_event_eten_drinken_item_vrij(
  text, uuid, uuid
) to anon, authenticated;
grant execute on function public.verwijder_event_eten_drinken_item(
  text, uuid, uuid
) to anon, authenticated;
grant execute on function public.verplaats_event_eten_drinken_item(
  text, uuid, uuid, text, integer
) to anon, authenticated;
