create or replace function public.maak_groep_met_eigenaar(
  p_slug text,
  p_naam text,
  p_eigenaar_naam text,
  p_eigenaar_email text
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

  insert into public.groepen (slug, naam)
  values (p_slug, btrim(p_naam))
  returning id, beheer_token into v_groep_id, v_beheer_token;

  insert into public.deelnemers (groep_id, naam, email)
  values (v_groep_id, btrim(p_eigenaar_naam), v_email)
  returning geheime_token into v_persoonlijke_token;

  return jsonb_build_object(
    'beheer_token', v_beheer_token,
    'persoonlijke_token', v_persoonlijke_token
  );
end;
$$;

revoke all on function public.maak_groep_met_eigenaar(text, text, text, text)
  from public;
grant execute on function public.maak_groep_met_eigenaar(text, text, text, text)
  to anon, authenticated;
