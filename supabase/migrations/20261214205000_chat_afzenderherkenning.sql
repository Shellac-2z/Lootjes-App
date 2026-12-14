alter table public.groepschat_berichten
  add column if not exists deelnemer_id uuid
    references public.deelnemers(id) on delete set null;

create or replace function public.bekijk_event_chat(
  p_slug text,
  p_token uuid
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
  v_berichten jsonb;
begin
  select g.id
  into v_groep_id
  from public.groepen g
  where g.slug = p_slug;

  if not found then
    return '[]'::jsonb;
  end if;

  if p_token is not null then
    select d.id
    into v_deelnemer_id
    from public.deelnemers d
    where d.groep_id = v_groep_id
      and d.geheime_token = p_token;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', recent.id,
        'tekst', recent.tekst,
        'aangemaakt_op', recent.aangemaakt_op,
        'is_eigen_bericht',
          coalesce(v_deelnemer_id = recent.deelnemer_id, false)
      )
      order by recent.aangemaakt_op, recent.id
    ),
    '[]'::jsonb
  )
  into v_berichten
  from (
    select b.id, b.tekst, b.aangemaakt_op, b.deelnemer_id
    from public.groepschat_berichten b
    where b.groep_id = v_groep_id
    order by b.aangemaakt_op desc, b.id desc
    limit 100
  ) recent;

  return v_berichten;
end;
$$;

create or replace function public.plaats_event_chat_bericht(
  p_slug text,
  p_token uuid,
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
  v_bericht_id uuid;
  v_tekst text := btrim(coalesce(p_tekst, ''));
begin
  if length(v_tekst) not between 1 and 500 then
    raise exception 'Een chatbericht moet 1 tot 500 tekens lang zijn.'
      using errcode = '22023';
  end if;

  select g.id, d.id
  into v_groep_id, v_deelnemer_id
  from public.groepen g
  join public.deelnemers d on d.groep_id = g.id
  where g.slug = p_slug
    and d.geheime_token = p_token;

  if not found then
    raise exception 'Een geldige persoonlijke deelnemerslink is vereist.'
      using errcode = '42501';
  end if;

  insert into public.groepschat_berichten (
    groep_id,
    deelnemer_id,
    tekst
  )
  values (
    v_groep_id,
    v_deelnemer_id,
    v_tekst
  )
  returning id into v_bericht_id;

  return v_bericht_id;
end;
$$;

revoke all on function public.bekijk_event_chat(text, uuid) from public;
revoke all on function public.plaats_event_chat_bericht(text, uuid, text)
  from public;

grant execute on function public.bekijk_event_chat(text, uuid)
  to anon, authenticated;
grant execute on function public.plaats_event_chat_bericht(text, uuid, text)
  to anon, authenticated;
