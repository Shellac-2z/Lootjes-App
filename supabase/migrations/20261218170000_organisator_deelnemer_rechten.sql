alter table public.groepen
  add column if not exists organisator_deelnemer_id uuid
    references public.deelnemers(id) on delete set null;

create or replace function public.maak_groep_met_eigenaar_en_metadata_locatie(
  p_slug text,
  p_naam text,
  p_eigenaar_naam text,
  p_eigenaar_email text,
  p_event_datum date,
  p_cadeau_budget numeric,
  p_event_locatie text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_groep_id uuid;
  v_beheer_token uuid;
  v_persoonlijke_token uuid;
  v_deelnemer_id uuid;
  v_email text := btrim(coalesce(p_eigenaar_email, ''));
  v_locatie text := nullif(btrim(coalesce(p_event_locatie, '')), '');
begin
  if p_slug is null
     or length(p_slug) > 100
     or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then
    raise exception 'Ongeldige eventlink.' using errcode = '22023';
  end if;

  if nullif(btrim(p_naam), '') is null or length(btrim(p_naam)) > 120 then
    raise exception 'Ongeldige eventnaam.' using errcode = '22023';
  end if;

  if nullif(btrim(p_eigenaar_naam), '') is null
     or length(btrim(p_eigenaar_naam)) > 120 then
    raise exception 'Vul een geldige naam in.' using errcode = '22023';
  end if;

  if length(v_email) > 254
     or position('@' in v_email) < 2
     or position('.' in split_part(v_email, '@', 2)) < 2 then
    raise exception 'Vul een geldig e-mailadres in.' using errcode = '22023';
  end if;

  if p_cadeau_budget is not null
     and (
       p_cadeau_budget < 0
       or p_cadeau_budget > 99999999.99
       or p_cadeau_budget <> round(p_cadeau_budget, 2)
     ) then
    raise exception 'Vul een geldig cadeaubudget in euro in.'
      using errcode = '22023';
  end if;

  if v_locatie is not null and length(v_locatie) > 200 then
    raise exception 'De locatie mag maximaal 200 tekens bevatten.'
      using errcode = '22023';
  end if;

  insert into public.groepen (
    slug,
    naam,
    event_datum,
    cadeau_budget,
    event_locatie
  )
  values (
    p_slug,
    btrim(p_naam),
    p_event_datum,
    p_cadeau_budget,
    v_locatie
  )
  returning id, beheer_token
  into v_groep_id, v_beheer_token;

  insert into public.deelnemers (groep_id, naam, email)
  values (v_groep_id, btrim(p_eigenaar_naam), v_email)
  returning id, geheime_token
  into v_deelnemer_id, v_persoonlijke_token;

  update public.groepen
  set organisator_deelnemer_id = v_deelnemer_id
  where id = v_groep_id;

  return jsonb_build_object(
    'beheer_token', v_beheer_token,
    'persoonlijke_token', v_persoonlijke_token
  );
end;
$$;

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

  v_is_beheerder := coalesce(
    p_beheer_token = v_groep.beheer_token,
    false
  );

  if p_deelnemer_token is not null then
    select id
    into v_deelnemer_id
    from public.deelnemers
    where geheime_token = p_deelnemer_token
      and groep_id = v_groep.id;
  end if;

  v_is_beheerder := v_is_beheerder
    or coalesce(v_deelnemer_id = v_groep.organisator_deelnemer_id, false);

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
    'organisator_ingesteld', v_groep.organisator_deelnemer_id is not null,
    'reserveringen_zichtbaar', v_deelnemer_id is not null,
    'deelnemers', v_deelnemers,
    'kinderen', v_kinderen
  );
end;
$$;

create or replace function public.stel_event_organisator_in(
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
  v_beheer_token uuid;
  v_organisator_id uuid;
begin
  select id, beheer_token, organisator_deelnemer_id
  into v_groep_id, v_beheer_token, v_organisator_id
  from public.groepen
  where slug = p_slug
  for update;

  if not found then
    raise exception 'Event niet gevonden.' using errcode = 'P0002';
  end if;

  if p_beheer_token is null or p_beheer_token <> v_beheer_token then
    raise exception 'Beheertoegang vereist.' using errcode = '42501';
  end if;

  if v_organisator_id is not null then
    raise exception 'De organisator is al ingesteld.'
      using errcode = '23505';
  end if;

  if p_deelnemer_id is null or not exists (
    select 1
    from public.deelnemers
    where id = p_deelnemer_id
      and groep_id = v_groep_id
  ) then
    raise exception 'De organisator moet een deelnemer van dit event zijn.'
      using errcode = '22023';
  end if;

  update public.groepen
  set organisator_deelnemer_id = p_deelnemer_id
  where id = v_groep_id;
end;
$$;

create or replace function public.trek_lootjes_als_organisator(
  p_slug text,
  p_deelnemer_token uuid
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_beheer_token uuid;
begin
  select g.beheer_token
  into v_beheer_token
  from public.groepen g
  join public.deelnemers d
    on d.groep_id = g.id
    and d.id = g.organisator_deelnemer_id
    and d.geheime_token = p_deelnemer_token
  where g.slug = p_slug
  for update of g;

  if not found then
    raise exception 'Alleen de organisator kan lootjes trekken.'
      using errcode = '42501';
  end if;

  perform public.trek_lootjes(p_slug, v_beheer_token);
end;
$$;

revoke all on function public.maak_groep_met_eigenaar_en_metadata_locatie(
  text, text, text, text, date, numeric, text
) from public;
revoke all on function public.bekijk_groep_voor_deelnemer(text, uuid, uuid)
  from public, anon, authenticated;
revoke all on function public.stel_event_organisator_in(text, uuid, uuid)
  from public, anon, authenticated;
revoke all on function public.trek_lootjes_als_organisator(text, uuid)
  from public, anon, authenticated;

grant execute on function public.maak_groep_met_eigenaar_en_metadata_locatie(
  text, text, text, text, date, numeric, text
) to anon, authenticated;
grant execute on function public.bekijk_groep_voor_deelnemer(text, uuid, uuid)
  to anon, authenticated;
grant execute on function public.stel_event_organisator_in(text, uuid, uuid)
  to anon, authenticated;
grant execute on function public.trek_lootjes_als_organisator(text, uuid)
  to anon, authenticated;
