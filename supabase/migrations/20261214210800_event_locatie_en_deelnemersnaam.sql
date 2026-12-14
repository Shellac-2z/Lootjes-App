alter table public.groepen
  add column if not exists event_locatie text
    check (
      event_locatie is null
      or char_length(event_locatie) between 1 and 200
    );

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
  returning geheime_token into v_persoonlijke_token;

  return jsonb_build_object(
    'beheer_token', v_beheer_token,
    'persoonlijke_token', v_persoonlijke_token
  );
end;
$$;

create or replace function public.bekijk_event_metadata(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select jsonb_build_object(
    'event_datum', g.event_datum,
    'locatie', g.event_locatie,
    'cadeau_budget', g.cadeau_budget
  )
  from public.groepen g
  where g.slug = p_slug;
$$;

create or replace function public.bekijk_event_deelnemer_naam(
  p_slug text,
  p_token uuid
)
returns text
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select d.naam
  from public.groepen g
  join public.deelnemers d on d.groep_id = g.id
  where g.slug = p_slug
    and d.geheime_token = p_token;
$$;

revoke all on function public.maak_groep_met_eigenaar_en_metadata_locatie(
  text, text, text, text, date, numeric, text
) from public;
revoke all on function public.bekijk_event_metadata(text) from public;
revoke all on function public.bekijk_event_deelnemer_naam(text, uuid)
  from public;

grant execute on function public.maak_groep_met_eigenaar_en_metadata_locatie(
  text, text, text, text, date, numeric, text
) to anon, authenticated;
grant execute on function public.bekijk_event_metadata(text)
  to anon, authenticated;
grant execute on function public.bekijk_event_deelnemer_naam(text, uuid)
  to anon, authenticated;
