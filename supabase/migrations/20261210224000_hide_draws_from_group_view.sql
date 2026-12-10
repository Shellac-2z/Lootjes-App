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

revoke all on function public.bekijk_groep(text, uuid) from public;
grant execute on function public.bekijk_groep(text, uuid)
  to anon, authenticated;
