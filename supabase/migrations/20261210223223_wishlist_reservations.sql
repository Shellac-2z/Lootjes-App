create table if not exists public.verlanglijst_items (
  id uuid primary key default gen_random_uuid(),
  deelnemer_id uuid not null
    references public.deelnemers(id) on delete cascade,
  tekst text not null check (length(btrim(tekst)) between 1 and 300),
  volgorde integer not null check (volgorde >= 0),
  gereserveerd boolean not null default false,
  aangemaakt_op timestamptz not null default now(),
  constraint verlanglijst_items_deelnemer_volgorde_unique
    unique (deelnemer_id, volgorde)
    deferrable initially deferred
);

insert into public.verlanglijst_items (deelnemer_id, tekst, volgorde)
select d.id, btrim(d.verlanglijstje), 0
from public.deelnemers d
where nullif(btrim(d.verlanglijstje), '') is not null
  and not exists (
    select 1
    from public.verlanglijst_items vi
    where vi.deelnemer_id = d.id
  );

alter table public.verlanglijst_items enable row level security;
revoke all on table public.verlanglijst_items from public, anon, authenticated;

drop policy if exists verlanglijst_items_no_direct_api_access
  on public.verlanglijst_items;
create policy verlanglijst_items_no_direct_api_access
  on public.verlanglijst_items
  for all
  to anon, authenticated
  using (false)
  with check (false);

create or replace function public.opslaan_verlanglijst(
  p_token uuid,
  p_items jsonb
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_deelnemer_id uuid;
  v_aantal integer;
  v_unieke_ids integer;
  v_unieke_volgordes integer;
  v_min_volgorde integer;
  v_max_volgorde integer;
begin
  if p_items is null or jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'Ongeldige verlanglijst.' using errcode = '22023';
  end if;

  if jsonb_array_length(p_items) > 100 then
    raise exception 'Een verlanglijst mag maximaal 100 items bevatten.'
      using errcode = '22023';
  end if;

  select id
  into v_deelnemer_id
  from public.deelnemers
  where geheime_token = p_token
  for update;

  if not found then
    raise exception 'Persoonlijke link niet gevonden.' using errcode = 'P0002';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_items) as item(
      id uuid,
      tekst text,
      volgorde integer
    )
    where item.id is null
      or nullif(btrim(item.tekst), '') is null
      or length(btrim(item.tekst)) > 300
      or item.volgorde is null
      or item.volgorde < 0
  ) then
    raise exception 'Ongeldig verlanglijstitem.' using errcode = '22023';
  end if;

  select
    count(*),
    count(distinct item.id),
    count(distinct item.volgorde),
    coalesce(min(item.volgorde), 0),
    coalesce(max(item.volgorde), -1)
  into
    v_aantal,
    v_unieke_ids,
    v_unieke_volgordes,
    v_min_volgorde,
    v_max_volgorde
  from jsonb_to_recordset(p_items) as item(
    id uuid,
    tekst text,
    volgorde integer
  );

  if v_aantal <> v_unieke_ids
     or v_aantal <> v_unieke_volgordes
     or (v_aantal > 0 and (
       v_min_volgorde <> 0
       or v_max_volgorde <> v_aantal - 1
     )) then
    raise exception 'De itemvolgorde is ongeldig.' using errcode = '22023';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_items) as item(
      id uuid,
      tekst text,
      volgorde integer
    )
    join public.verlanglijst_items bestaand on bestaand.id = item.id
    where bestaand.deelnemer_id <> v_deelnemer_id
  ) then
    raise exception 'Een item hoort bij een andere deelnemer.'
      using errcode = '42501';
  end if;

  delete from public.verlanglijst_items bestaand
  where bestaand.deelnemer_id = v_deelnemer_id
    and not exists (
      select 1
      from jsonb_to_recordset(p_items) as item(
        id uuid,
        tekst text,
        volgorde integer
      )
      where item.id = bestaand.id
    );

  update public.verlanglijst_items bestaand
  set tekst = btrim(item.tekst),
      volgorde = item.volgorde
  from jsonb_to_recordset(p_items) as item(
    id uuid,
    tekst text,
    volgorde integer
  )
  where bestaand.id = item.id
    and bestaand.deelnemer_id = v_deelnemer_id;

  insert into public.verlanglijst_items (id, deelnemer_id, tekst, volgorde)
  select item.id, v_deelnemer_id, btrim(item.tekst), item.volgorde
  from jsonb_to_recordset(p_items) as item(
    id uuid,
    tekst text,
    volgorde integer
  )
  where not exists (
    select 1
    from public.verlanglijst_items bestaand
    where bestaand.id = item.id
  );
end;
$$;

create or replace function public.stel_reservering_in(
  p_item_id uuid,
  p_gereserveerd boolean
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if p_gereserveerd is null then
    raise exception 'Kies een geldige reserveringsstatus.'
      using errcode = '22023';
  end if;

  if p_gereserveerd then
    update public.verlanglijst_items
    set gereserveerd = true
    where id = p_item_id
      and not gereserveerd;

    if found then
      return;
    end if;
    if not exists (
      select 1 from public.verlanglijst_items where id = p_item_id
    ) then
      raise exception 'Verlanglijstitem niet gevonden.' using errcode = 'P0002';
    end if;
    raise exception 'Dit cadeau is al gereserveerd.' using errcode = '23505';
  end if;

  update public.verlanglijst_items
  set gereserveerd = false
  where id = p_item_id;

  if not found then
    raise exception 'Verlanglijstitem niet gevonden.' using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.bekijk_groep(
  p_slug text,
  p_beheer_token uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_groep public.groepen%rowtype;
  v_is_beheerder boolean;
  v_deelnemers jsonb;
begin
  select *
  into v_groep
  from public.groepen
  where slug = p_slug;

  if not found then
    return null;
  end if;

  v_is_beheerder := p_beheer_token is not null
    and p_beheer_token = v_groep.beheer_token;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', d.id,
        'naam', d.naam,
        'email', case when v_is_beheerder then d.email else null end,
        'token', case when v_is_beheerder then d.geheime_token else null end,
        'getrokken_deelnemer_id',
          case when v_is_beheerder then d.getrokken_deelnemer_id else null end,
        'verlanglijst',
          coalesce((
            select jsonb_agg(
              jsonb_build_object(
                'id', vi.id,
                'tekst', vi.tekst,
                'volgorde', vi.volgorde,
                'gereserveerd', vi.gereserveerd
              )
              order by vi.volgorde
            )
            from public.verlanglijst_items vi
            where vi.deelnemer_id = d.id
          ), '[]'::jsonb)
      )
      order by d.naam
    ),
    '[]'::jsonb
  )
  into v_deelnemers
  from public.deelnemers d
  where d.groep_id = v_groep.id;

  return jsonb_build_object(
    'id', v_groep.id,
    'slug', v_groep.slug,
    'naam', v_groep.naam,
    'is_getrokken', v_groep.is_getrokken,
    'is_beheerder', v_is_beheerder,
    'deelnemers', v_deelnemers
  );
end;
$$;

create or replace function public.bekijk_persoonlijk_event(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select jsonb_build_object(
    'event_naam', gr.naam,
    'mijn_naam', d.naam,
    'getrokken_naam', getrokken.naam,
    'mijn_verlanglijst',
      coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'id', vi.id,
            'tekst', vi.tekst,
            'volgorde', vi.volgorde,
            'gereserveerd', vi.gereserveerd
          )
          order by vi.volgorde
        )
        from public.verlanglijst_items vi
        where vi.deelnemer_id = d.id
      ), '[]'::jsonb),
    'getrokken_verlanglijst',
      coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'id', vi.id,
            'tekst', vi.tekst,
            'volgorde', vi.volgorde,
            'gereserveerd', vi.gereserveerd
          )
          order by vi.volgorde
        )
        from public.verlanglijst_items vi
        where vi.deelnemer_id = getrokken.id
      ), '[]'::jsonb)
  )
  from public.deelnemers d
  join public.groepen gr on gr.id = d.groep_id
  left join public.deelnemers getrokken
    on getrokken.id = d.getrokken_deelnemer_id
  where d.geheime_token = p_token;
$$;

create or replace function public.bekijk_mijn_lootje(p_token uuid)
returns table (
  mijn_naam text,
  mijn_verlanglijstje text,
  getrokken_naam text,
  getrokken_verlanglijstje text
)
language sql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select
    d.naam,
    coalesce(
      (
        select string_agg(vi.tekst, E'\n' order by vi.volgorde)
        from public.verlanglijst_items vi
        where vi.deelnemer_id = d.id
      ),
      d.verlanglijstje
    ),
    getrokken.naam,
    coalesce(
      (
        select string_agg(vi.tekst, E'\n' order by vi.volgorde)
        from public.verlanglijst_items vi
        where vi.deelnemer_id = getrokken.id
      ),
      getrokken.verlanglijstje
    )
  from public.deelnemers d
  left join public.deelnemers getrokken
    on getrokken.id = d.getrokken_deelnemer_id
  where d.geheime_token = p_token;
$$;

revoke all on function public.opslaan_verlanglijst(uuid, jsonb) from public;
revoke all on function public.stel_reservering_in(uuid, boolean) from public;
revoke all on function public.bekijk_groep(text, uuid) from public;
revoke all on function public.bekijk_persoonlijk_event(uuid) from public;
revoke all on function public.bekijk_mijn_lootje(uuid) from public;

grant execute on function public.opslaan_verlanglijst(uuid, jsonb)
  to anon, authenticated;
grant execute on function public.stel_reservering_in(uuid, boolean)
  to anon, authenticated;
grant execute on function public.bekijk_groep(text, uuid)
  to anon, authenticated;
grant execute on function public.bekijk_persoonlijk_event(uuid)
  to anon, authenticated;
grant execute on function public.bekijk_mijn_lootje(uuid)
  to anon, authenticated;
