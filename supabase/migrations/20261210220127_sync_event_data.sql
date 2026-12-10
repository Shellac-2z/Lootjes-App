alter table public.groepen
  add column if not exists slug text,
  add column if not exists beheer_token uuid;

update public.groepen
set slug = 'legacy-' || id::text
where slug is null;

update public.groepen
set beheer_token = gen_random_uuid()
where beheer_token is null;

alter table public.groepen
  alter column slug set not null,
  alter column beheer_token set default gen_random_uuid(),
  alter column is_getrokken set default false,
  alter column beheer_token set not null;

create unique index if not exists groepen_slug_unique
  on public.groepen (slug);

create unique index if not exists groepen_beheer_token_unique
  on public.groepen (beheer_token);

update public.groepen
set is_getrokken = false
where is_getrokken is null;

alter table public.groepen
  alter column is_getrokken set not null;

alter table public.deelnemers
  add column if not exists email text not null default '';

alter table public.groepen enable row level security;
alter table public.deelnemers enable row level security;

revoke all on table public.groepen from public, anon, authenticated;
revoke all on table public.deelnemers from public, anon, authenticated;

drop policy if exists groepen_no_direct_api_access on public.groepen;
create policy groepen_no_direct_api_access
  on public.groepen
  for all
  to anon, authenticated
  using (false)
  with check (false);

drop policy if exists deelnemers_no_direct_api_access on public.deelnemers;
create policy deelnemers_no_direct_api_access
  on public.deelnemers
  for all
  to anon, authenticated
  using (false)
  with check (false);

create or replace function public.maak_groep(p_slug text, p_naam text)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_beheer_token uuid;
begin
  if p_slug is null
     or length(p_slug) > 100
     or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then
    raise exception 'Ongeldige eventlink.' using errcode = '22023';
  end if;

  if nullif(btrim(p_naam), '') is null or length(btrim(p_naam)) > 120 then
    raise exception 'Ongeldige eventnaam.' using errcode = '22023';
  end if;

  insert into public.groepen (slug, naam)
  values (p_slug, btrim(p_naam))
  returning beheer_token into v_beheer_token;

  return v_beheer_token;
end;
$$;

create or replace function public.importeer_groep(
  p_slug text,
  p_naam text,
  p_deelnemers jsonb
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_groep_id uuid;
  v_beheer_token uuid;
  v_aantal integer;
begin
  if p_slug is null
     or length(p_slug) > 100
     or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then
    raise exception 'Ongeldige eventlink.' using errcode = '22023';
  end if;

  if nullif(btrim(p_naam), '') is null or length(btrim(p_naam)) > 120 then
    raise exception 'Ongeldige eventnaam.' using errcode = '22023';
  end if;

  if p_deelnemers is null
     or jsonb_typeof(p_deelnemers) is distinct from 'array' then
    raise exception 'Ongeldige deelnemerslijst.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_deelnemers) > 500 then
    raise exception 'Maximaal 500 deelnemers kunnen worden overgezet.'
      using errcode = '22023';
  end if;

  insert into public.groepen (slug, naam)
  values (p_slug, btrim(p_naam))
  returning id, beheer_token into v_groep_id, v_beheer_token;

  insert into public.deelnemers (id, groep_id, naam, email, geheime_token)
  select lokaal.id, v_groep_id, btrim(lokaal.naam), coalesce(btrim(lokaal.email), ''),
         lokaal.token
  from jsonb_to_recordset(p_deelnemers) as lokaal(
    id uuid,
    naam text,
    email text,
    token uuid
  );

  get diagnostics v_aantal = row_count;
  if v_aantal <> jsonb_array_length(p_deelnemers) then
    raise exception 'Niet alle lokale deelnemers konden worden overgezet.'
      using errcode = '22023';
  end if;

  return v_beheer_token;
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
          case when v_is_beheerder then d.getrokken_deelnemer_id else null end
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

create or replace function public.registreer_deelnemer(
  p_slug text,
  p_naam text,
  p_email text
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_groep_id uuid;
  v_token uuid;
  v_email text := btrim(coalesce(p_email, ''));
begin
  if nullif(btrim(p_naam), '') is null or length(btrim(p_naam)) > 120 then
    raise exception 'Vul een geldige naam in.' using errcode = '22023';
  end if;

  if length(v_email) > 254
     or position('@' in v_email) < 2
     or position('.' in split_part(v_email, '@', 2)) < 2 then
    raise exception 'Vul een geldig e-mailadres in.' using errcode = '22023';
  end if;

  select id
  into v_groep_id
  from public.groepen
  where slug = p_slug
    and not is_getrokken
  for update;

  if not found then
    raise exception 'Event bestaat niet of de registratie is gesloten.'
      using errcode = 'P0002';
  end if;

  insert into public.deelnemers (groep_id, naam, email)
  values (v_groep_id, btrim(p_naam), v_email)
  returning geheime_token into v_token;

  return v_token;
end;
$$;

create or replace function public.verwijder_deelnemer(
  p_slug text,
  p_beheer_token uuid,
  p_deelnemer_id uuid
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_groep_id uuid;
  v_juiste_token uuid;
begin
  select id, beheer_token
  into v_groep_id, v_juiste_token
  from public.groepen
  where slug = p_slug
  for update;

  if not found then
    raise exception 'Event niet gevonden.' using errcode = 'P0002';
  end if;
  if p_beheer_token is null or p_beheer_token <> v_juiste_token then
    raise exception 'Beheertoegang vereist.' using errcode = '42501';
  end if;
  if not exists (
    select 1
    from public.deelnemers
    where id = p_deelnemer_id
      and groep_id = v_groep_id
  ) then
    raise exception 'Deelnemer niet gevonden.' using errcode = 'P0002';
  end if;

  update public.deelnemers
  set getrokken_deelnemer_id = null
  where groep_id = v_groep_id;

  delete from public.deelnemers
  where id = p_deelnemer_id
    and groep_id = v_groep_id;

  update public.groepen
  set is_getrokken = false
  where id = v_groep_id;
end;
$$;

create or replace function public.trek_lootjes(
  p_slug text,
  p_beheer_token uuid
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_groep_id uuid;
  v_juiste_token uuid;
  v_deelnemers uuid[];
  v_aantal integer;
  v_index integer;
  v_volgende_index integer;
begin
  select id, beheer_token
  into v_groep_id, v_juiste_token
  from public.groepen
  where slug = p_slug
  for update;

  if not found then
    raise exception 'Event niet gevonden.' using errcode = 'P0002';
  end if;
  if p_beheer_token is null or p_beheer_token <> v_juiste_token then
    raise exception 'Beheertoegang vereist.' using errcode = '42501';
  end if;

  select array_agg(id order by random())
  into v_deelnemers
  from public.deelnemers
  where groep_id = v_groep_id;

  v_aantal := coalesce(array_length(v_deelnemers, 1), 0);
  if v_aantal < 2 then
    raise exception 'Er zijn minimaal twee deelnemers nodig.'
      using errcode = '22023';
  end if;

  for v_index in 1..v_aantal loop
    v_volgende_index := case
      when v_index = v_aantal then 1
      else v_index + 1
    end;

    update public.deelnemers
    set getrokken_deelnemer_id = v_deelnemers[v_volgende_index]
    where id = v_deelnemers[v_index]
      and groep_id = v_groep_id;
  end loop;

  update public.groepen
  set is_getrokken = true
  where id = v_groep_id;
end;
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
    d.verlanglijstje,
    g.naam,
    g.verlanglijstje
  from public.deelnemers d
  left join public.deelnemers g on d.getrokken_deelnemer_id = g.id
  where d.geheime_token = p_token;
$$;

revoke all on function public.maak_groep(text, text) from public;
revoke all on function public.importeer_groep(text, text, jsonb) from public;
revoke all on function public.bekijk_groep(text, uuid) from public;
revoke all on function public.registreer_deelnemer(text, text, text) from public;
revoke all on function public.verwijder_deelnemer(text, uuid, uuid) from public;
revoke all on function public.trek_lootjes(text, uuid) from public;
revoke all on function public.bekijk_mijn_lootje(uuid) from public;

grant execute on function public.maak_groep(text, text) to anon, authenticated;
grant execute on function public.importeer_groep(text, text, jsonb) to anon, authenticated;
grant execute on function public.bekijk_groep(text, uuid) to anon, authenticated;
grant execute on function public.registreer_deelnemer(text, text, text) to anon, authenticated;
grant execute on function public.verwijder_deelnemer(text, uuid, uuid) to anon, authenticated;
grant execute on function public.trek_lootjes(text, uuid) to anon, authenticated;
grant execute on function public.bekijk_mijn_lootje(uuid) to anon, authenticated;
