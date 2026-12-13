create table if not exists public.kinderen (
  id uuid primary key default gen_random_uuid(),
  groep_id uuid not null references public.groepen(id) on delete cascade,
  naam text not null check (length(btrim(naam)) between 1 and 120),
  aangemaakt_door uuid not null
    references public.deelnemers(id) on delete cascade,
  aangemaakt_op timestamptz not null default now()
);

create index if not exists kinderen_groep_id_idx
  on public.kinderen (groep_id, naam);

create table if not exists public.kinder_verlanglijst_items (
  id uuid primary key default gen_random_uuid(),
  kind_id uuid not null references public.kinderen(id) on delete cascade,
  tekst text not null check (length(btrim(tekst)) between 1 and 300),
  volgorde integer not null check (volgorde >= 0),
  gereserveerd boolean not null default false,
  aangemaakt_door uuid not null
    references public.deelnemers(id) on delete cascade,
  aangemaakt_op timestamptz not null default now(),
  constraint kinder_verlanglijst_kind_volgorde_unique
    unique (kind_id, volgorde)
    deferrable initially deferred
);

create index if not exists kinder_verlanglijst_items_kind_id_idx
  on public.kinder_verlanglijst_items (kind_id, volgorde);

alter table public.kinderen enable row level security;
alter table public.kinder_verlanglijst_items enable row level security;
revoke all on table public.kinderen from public, anon, authenticated;
revoke all on table public.kinder_verlanglijst_items
  from public, anon, authenticated;

drop policy if exists kinderen_no_direct_api_access on public.kinderen;
create policy kinderen_no_direct_api_access
  on public.kinderen
  for all
  to anon, authenticated
  using (false)
  with check (false);

drop policy if exists kinder_verlanglijst_items_no_direct_api_access
  on public.kinder_verlanglijst_items;
create policy kinder_verlanglijst_items_no_direct_api_access
  on public.kinder_verlanglijst_items
  for all
  to anon, authenticated
  using (false)
  with check (false);

create or replace function public.bekijk_groep_voor_deelnemer(
  p_slug text,
  p_beheer_token uuid default null,
  p_deelnemer_token uuid default null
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
  v_deelnemer_id uuid;
  v_deelnemers jsonb;
  v_kinderen jsonb;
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

  if p_deelnemer_token is not null then
    select id
    into v_deelnemer_id
    from public.deelnemers
    where geheime_token = p_deelnemer_token
      and groep_id = v_groep.id;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', d.id,
        'naam', d.naam,
        'email', case when v_is_beheerder then d.email else null end,
        'token', case when v_is_beheerder then d.geheime_token else null end,
        'verlanglijst',
          coalesce((
            select jsonb_agg(
              jsonb_build_object(
                'id', vi.id,
                'tekst', vi.tekst,
                'volgorde', vi.volgorde,
                'gereserveerd',
                  case
                    when v_deelnemer_id is null or v_deelnemer_id = d.id
                      then null
                    else vi.gereserveerd
                  end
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

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', k.id,
        'naam', k.naam,
        'mag_beheren', coalesce(v_deelnemer_id = k.aangemaakt_door, false),
        'verlanglijst',
          coalesce((
            select jsonb_agg(
              jsonb_build_object(
                'id', vi.id,
                'tekst', vi.tekst,
                'volgorde', vi.volgorde,
                'gereserveerd',
                  case
                    when v_deelnemer_id is null
                      or v_deelnemer_id = k.aangemaakt_door
                      then null
                    else vi.gereserveerd
                  end,
                'mag_bewerken',
                  coalesce(v_deelnemer_id = vi.aangemaakt_door, false),
                'mag_verwijderen',
                  coalesce(v_deelnemer_id = vi.aangemaakt_door, false)
              )
              order by vi.volgorde
            )
            from public.kinder_verlanglijst_items vi
            where vi.kind_id = k.id
          ), '[]'::jsonb)
      )
      order by k.naam
    ),
    '[]'::jsonb
  )
  into v_kinderen
  from public.kinderen k
  where k.groep_id = v_groep.id;

  return jsonb_build_object(
    'id', v_groep.id,
    'slug', v_groep.slug,
    'naam', v_groep.naam,
    'is_getrokken', v_groep.is_getrokken,
    'is_beheerder', v_is_beheerder,
    'reserveringen_zichtbaar', v_deelnemer_id is not null,
    'deelnemers', v_deelnemers,
    'kinderen', v_kinderen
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
            'gereserveerd', null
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

create or replace function public.stel_reservering_in_met_token(
  p_item_id uuid,
  p_gereserveerd boolean,
  p_deelnemer_token uuid
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_deelnemer_id uuid;
  v_eigenaar_id uuid;
  v_deelnemer_groep_id uuid;
  v_item_groep_id uuid;
begin
  select id, groep_id
  into v_deelnemer_id, v_deelnemer_groep_id
  from public.deelnemers
  where geheime_token = p_deelnemer_token;

  if not found then
    raise exception 'Open je persoonlijke link om dit te doen.'
      using errcode = '42501';
  end if;

  select vi.deelnemer_id, eigenaar.groep_id
  into v_eigenaar_id, v_item_groep_id
  from public.verlanglijst_items vi
  join public.deelnemers eigenaar on eigenaar.id = vi.deelnemer_id
  where vi.id = p_item_id;

  if not found then
    raise exception 'Verlanglijstitem niet gevonden.' using errcode = 'P0002';
  end if;
  if v_item_groep_id <> v_deelnemer_groep_id then
    raise exception 'Dit item hoort bij een ander event.' using errcode = '42501';
  end if;
  if v_eigenaar_id = v_deelnemer_id then
    raise exception 'Je kunt je eigen items niet reserveren.'
      using errcode = '42501';
  end if;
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

create or replace function public.voeg_kind_toe(
  p_slug text,
  p_deelnemer_token uuid,
  p_naam text
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_groep_id uuid;
  v_deelnemer_id uuid;
  v_kind_id uuid;
begin
  if nullif(btrim(p_naam), '') is null or length(btrim(p_naam)) > 120 then
    raise exception 'Vul een geldige naam in.' using errcode = '22023';
  end if;

  select id
  into v_groep_id
  from public.groepen
  where slug = p_slug;

  if not found then
    raise exception 'Event niet gevonden.' using errcode = 'P0002';
  end if;

  select id
  into v_deelnemer_id
  from public.deelnemers
  where geheime_token = p_deelnemer_token
    and groep_id = v_groep_id;

  if not found then
    raise exception 'Open je persoonlijke link om een kind toe te voegen.'
      using errcode = '42501';
  end if;

  insert into public.kinderen (groep_id, naam, aangemaakt_door)
  values (v_groep_id, btrim(p_naam), v_deelnemer_id)
  returning id into v_kind_id;

  return v_kind_id;
end;
$$;

create or replace function public.verwijder_kind(
  p_kind_id uuid,
  p_deelnemer_token uuid
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_deelnemer_id uuid;
  v_kind_id uuid;
begin
  select id
  into v_deelnemer_id
  from public.deelnemers
  where geheime_token = p_deelnemer_token;

  if not found then
    raise exception 'Open je persoonlijke link om dit te doen.'
      using errcode = '42501';
  end if;

  select id
  into v_kind_id
  from public.kinderen
  where id = p_kind_id
    and aangemaakt_door = v_deelnemer_id
  for update;

  if not found then
    raise exception 'Alleen de maker kan dit kind verwijderen.'
      using errcode = '42501';
  end if;

  if exists (
    select 1
    from public.kinder_verlanglijst_items vi
    where vi.kind_id = p_kind_id
      and vi.aangemaakt_door <> v_deelnemer_id
  ) then
    raise exception 'Verwijder eerst items die door anderen zijn toegevoegd.'
      using errcode = '42501';
  end if;

  delete from public.kinderen
  where id = p_kind_id
    and aangemaakt_door = v_deelnemer_id;

  if not found then
    raise exception 'Alleen de maker kan dit kind verwijderen.'
      using errcode = '42501';
  end if;
end;
$$;

create or replace function public.voeg_kind_item_toe(
  p_kind_id uuid,
  p_deelnemer_token uuid,
  p_tekst text
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_groep_id uuid;
  v_deelnemer_id uuid;
  v_kind_id uuid;
  v_volgorde integer;
  v_item_id uuid;
begin
  if nullif(btrim(p_tekst), '') is null or length(btrim(p_tekst)) > 300 then
    raise exception 'Vul een geldig item in van maximaal 300 tekens.'
      using errcode = '22023';
  end if;

  select id, groep_id
  into v_kind_id, v_groep_id
  from public.kinderen
  where id = p_kind_id
  for update;

  if not found then
    raise exception 'Kind niet gevonden.' using errcode = 'P0002';
  end if;

  select id
  into v_deelnemer_id
  from public.deelnemers
  where geheime_token = p_deelnemer_token
    and groep_id = v_groep_id;

  if not found then
    raise exception 'Open je persoonlijke link om een item toe te voegen.'
      using errcode = '42501';
  end if;

  select coalesce(max(volgorde) + 1, 0)
  into v_volgorde
  from public.kinder_verlanglijst_items
  where kind_id = v_kind_id;

  insert into public.kinder_verlanglijst_items (
    kind_id,
    tekst,
    volgorde,
    aangemaakt_door
  )
  values (v_kind_id, btrim(p_tekst), v_volgorde, v_deelnemer_id)
  returning id into v_item_id;

  return v_item_id;
end;
$$;

create or replace function public.wijzig_kind_item(
  p_item_id uuid,
  p_deelnemer_token uuid,
  p_tekst text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_deelnemer_id uuid;
begin
  if nullif(btrim(p_tekst), '') is null or length(btrim(p_tekst)) > 300 then
    raise exception 'Vul een geldig item in van maximaal 300 tekens.'
      using errcode = '22023';
  end if;

  select id
  into v_deelnemer_id
  from public.deelnemers
  where geheime_token = p_deelnemer_token;

  if not found then
    raise exception 'Open je persoonlijke link om dit te doen.'
      using errcode = '42501';
  end if;

  update public.kinder_verlanglijst_items
  set tekst = btrim(p_tekst)
  where id = p_item_id
    and aangemaakt_door = v_deelnemer_id;

  if not found then
    raise exception 'Alleen de maker kan dit item aanpassen.'
      using errcode = '42501';
  end if;
end;
$$;

create or replace function public.verwijder_kind_item(
  p_item_id uuid,
  p_deelnemer_token uuid
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_deelnemer_id uuid;
begin
  select id
  into v_deelnemer_id
  from public.deelnemers
  where geheime_token = p_deelnemer_token;

  if not found then
    raise exception 'Open je persoonlijke link om dit te doen.'
      using errcode = '42501';
  end if;

  delete from public.kinder_verlanglijst_items
  where id = p_item_id
    and aangemaakt_door = v_deelnemer_id;

  if not found then
    raise exception 'Alleen de maker kan dit item verwijderen.'
      using errcode = '42501';
  end if;
end;
$$;

create or replace function public.stel_kinder_reservering_in_met_token(
  p_item_id uuid,
  p_gereserveerd boolean,
  p_deelnemer_token uuid
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_deelnemer_id uuid;
  v_eigenaar_id uuid;
  v_deelnemer_groep_id uuid;
  v_item_groep_id uuid;
begin
  select id, groep_id
  into v_deelnemer_id, v_deelnemer_groep_id
  from public.deelnemers
  where geheime_token = p_deelnemer_token;

  if not found then
    raise exception 'Open je persoonlijke link om dit te doen.'
      using errcode = '42501';
  end if;

  select k.aangemaakt_door, k.groep_id
  into v_eigenaar_id, v_item_groep_id
  from public.kinder_verlanglijst_items vi
  join public.kinderen k on k.id = vi.kind_id
  where vi.id = p_item_id;

  if not found then
    raise exception 'Verlanglijstitem niet gevonden.' using errcode = 'P0002';
  end if;
  if v_item_groep_id <> v_deelnemer_groep_id then
    raise exception 'Dit item hoort bij een ander event.' using errcode = '42501';
  end if;
  if v_eigenaar_id = v_deelnemer_id then
    raise exception 'Je kunt de reserveringen voor je eigen kinderwens niet zien.'
      using errcode = '42501';
  end if;
  if p_gereserveerd is null then
    raise exception 'Kies een geldige reserveringsstatus.'
      using errcode = '22023';
  end if;

  if p_gereserveerd then
    update public.kinder_verlanglijst_items
    set gereserveerd = true
    where id = p_item_id
      and not gereserveerd;

    if found then
      return;
    end if;
    if not exists (
      select 1
      from public.kinder_verlanglijst_items
      where id = p_item_id
    ) then
      raise exception 'Verlanglijstitem niet gevonden.' using errcode = 'P0002';
    end if;
    raise exception 'Dit cadeau is al gereserveerd.' using errcode = '23505';
  end if;

  update public.kinder_verlanglijst_items
  set gereserveerd = false
  where id = p_item_id;

  if not found then
    raise exception 'Verlanglijstitem niet gevonden.' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.bekijk_groep(text, uuid)
  from public, anon, authenticated;
revoke all on function public.stel_reservering_in(uuid, boolean)
  from public, anon, authenticated;
revoke all on function public.bekijk_groep_voor_deelnemer(text, uuid, uuid)
  from public;
revoke all on function public.bekijk_persoonlijk_event(uuid)
  from public;
revoke all on function public.stel_reservering_in_met_token(uuid, boolean, uuid)
  from public;
revoke all on function public.voeg_kind_toe(text, uuid, text)
  from public;
revoke all on function public.verwijder_kind(uuid, uuid)
  from public;
revoke all on function public.voeg_kind_item_toe(uuid, uuid, text)
  from public;
revoke all on function public.wijzig_kind_item(uuid, uuid, text)
  from public;
revoke all on function public.verwijder_kind_item(uuid, uuid)
  from public;
revoke all on function public.stel_kinder_reservering_in_met_token(uuid, boolean, uuid)
  from public;

grant execute on function public.bekijk_groep_voor_deelnemer(text, uuid, uuid)
  to anon, authenticated;
grant execute on function public.bekijk_persoonlijk_event(uuid)
  to anon, authenticated;
grant execute on function public.stel_reservering_in_met_token(uuid, boolean, uuid)
  to anon, authenticated;
grant execute on function public.voeg_kind_toe(text, uuid, text)
  to anon, authenticated;
grant execute on function public.verwijder_kind(uuid, uuid)
  to anon, authenticated;
grant execute on function public.voeg_kind_item_toe(uuid, uuid, text)
  to anon, authenticated;
grant execute on function public.wijzig_kind_item(uuid, uuid, text)
  to anon, authenticated;
grant execute on function public.verwijder_kind_item(uuid, uuid)
  to anon, authenticated;
grant execute on function public.stel_kinder_reservering_in_met_token(uuid, boolean, uuid)
  to anon, authenticated;
