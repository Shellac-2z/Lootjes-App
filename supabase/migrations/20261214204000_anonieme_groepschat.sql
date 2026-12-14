create table if not exists public.groepschat_berichten (
  id uuid primary key default gen_random_uuid(),
  groep_id uuid not null references public.groepen(id) on delete cascade,
  tekst text not null check (length(btrim(tekst)) between 1 and 500),
  aangemaakt_op timestamptz not null default now()
);

create index if not exists groepschat_berichten_groep_datum_idx
  on public.groepschat_berichten (groep_id, aangemaakt_op, id);

alter table public.groepschat_berichten enable row level security;
revoke all on table public.groepschat_berichten from public, anon, authenticated;

drop policy if exists groepschat_berichten_no_direct_api_access
  on public.groepschat_berichten;
create policy groepschat_berichten_no_direct_api_access
  on public.groepschat_berichten
  for all
  to anon, authenticated
  using (false)
  with check (false);

create or replace function public.bekijk_event_chat(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_groep_id uuid;
  v_berichten jsonb;
begin
  select g.id
  into v_groep_id
  from public.groepen g
  where g.slug = p_slug;

  if not found then
    return '[]'::jsonb;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', recent.id,
        'tekst', recent.tekst,
        'aangemaakt_op', recent.aangemaakt_op
      )
      order by recent.aangemaakt_op, recent.id
    ),
    '[]'::jsonb
  )
  into v_berichten
  from (
    select b.id, b.tekst, b.aangemaakt_op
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
  v_bericht_id uuid;
  v_tekst text := btrim(coalesce(p_tekst, ''));
begin
  if length(v_tekst) not between 1 and 500 then
    raise exception 'Een chatbericht moet 1 tot 500 tekens lang zijn.'
      using errcode = '22023';
  end if;

  select g.id
  into v_groep_id
  from public.groepen g
  join public.deelnemers d on d.groep_id = g.id
  where g.slug = p_slug
    and d.geheime_token = p_token;

  if not found then
    raise exception 'Een geldige persoonlijke deelnemerslink is vereist.'
      using errcode = '42501';
  end if;

  insert into public.groepschat_berichten (groep_id, tekst)
  values (v_groep_id, v_tekst)
  returning id into v_bericht_id;

  return v_bericht_id;
end;
$$;

revoke all on function public.bekijk_event_chat(text) from public;
revoke all on function public.plaats_event_chat_bericht(text, uuid, text)
  from public;

grant execute on function public.bekijk_event_chat(text)
  to anon, authenticated;
grant execute on function public.plaats_event_chat_bericht(text, uuid, text)
  to anon, authenticated;
