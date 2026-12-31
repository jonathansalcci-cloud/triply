-- Roteiro por dia (docs/01 §6, MVP; docs/05 §5.2).
--
-- Cada atividade cai num dia da viagem. O dia é a data local do destino, e os horários são de relógio local,
-- como a pessoa lê no papel: sem fuso, sem conversão. Fuso, categoria, status e origem (IA, importação)
-- entram quando o Modo Hoje, as reservas e o assistente chegarem.
--
-- Mesmas regras de destinos e de "quem viaja": quem vê a viagem lê, editor e dono escrevem, o dono não tem
-- regra a mais. A tabela não guarda quem criou cada atividade: nada a limpar quando alguém apaga a conta.
-- Ficar dentro das datas da viagem é regra do app (packages/core): se as datas da viagem mudarem depois,
-- o que ficou fora aparece à parte na tela, sem sumir.

create table public.itinerary_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  local_date date not null,
  start_time time,
  end_time time,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  notes text check (char_length(notes) <= 1000),
  position integer not null default 0 check (position between 0 and 10000),
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Fim só com início, e depois dele. Atravessar a meia-noite fica para as reservas (com data e hora).
  constraint itinerary_items_times check (end_time is null or (start_time is not null and end_time > start_time))
);

create index itinerary_items_trip_day_idx on public.itinerary_items (trip_id, local_date, position);

-- Concorrência otimista, como em trips: quem salva por cima de uma versão velha não grava.
create function private.itinerary_items_before_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.trip_id <> old.trip_id then
    raise exception 'trip_id is immutable' using errcode = '42501';
  end if;
  new.version := old.version + 1;
  new.updated_at := now();
  return new;
end;
$$;

create trigger itinerary_items_before_update before update on public.itinerary_items
  for each row execute function private.itinerary_items_before_update();

-- Teto por viagem (docs/06 §2, "Abuso"). Mesma lista de limites, com o item novo.
create or replace function private.limit_of(p_name text) returns integer
language plpgsql immutable set search_path = '' as $$
declare
  v_limit integer;
begin
  v_limit := case p_name
    when 'trips_per_owner' then 200          -- viagens ativas de quem é dono
    when 'trips_per_hour' then 20            -- viagens criadas por hora (inclui duplicar)
    when 'trips_per_member' then 500         -- viagens em que a pessoa é membro ativo
    when 'members_per_trip' then 50          -- membros ativos numa viagem
    when 'participants_per_trip' then 50
    when 'stops_per_trip' then 100
    when 'itinerary_items_per_trip' then 500 -- atividades do roteiro (uma viagem pode ter até 366 dias)
    when 'active_invites_per_trip' then 20
    when 'invites_per_hour' then 20          -- convites criados por hora em uma viagem
    when 'invite_failures_15min' then 10     -- convites inválidos antes do bloqueio
  end;
  if v_limit is null then
    raise exception 'unknown limit: %', p_name;
  end if;
  return v_limit;
end;
$$;

-- A contagem vê as linhas anteriores do mesmo comando (duplicar copia tudo de uma vez).
create function private.itinerary_items_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_key('itinerary_items', new.trip_id);
  if (select count(*) from public.itinerary_items i where i.trip_id = new.trip_id)
     >= private.limit_of('itinerary_items_per_trip') then
    raise exception 'limit_reached' using errcode = 'PT409';
  end if;
  return new;
end;
$$;

create trigger itinerary_items_before_insert before insert on public.itinerary_items
  for each row execute function private.itinerary_items_before_insert();

-- Duplicar leva o roteiro junto. Mesmas datas da original, então os dias batem.
create or replace function public.duplicate_trip(p_trip_id uuid, p_title text) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_new uuid;
begin
  insert into public.trips (owner_id, title, status, start_date, end_date, base_currency)
  select (select auth.uid()), p_title,
         case when t.start_date is null then 'draft'::public.trip_status else 'planned'::public.trip_status end,
         t.start_date, t.end_date, t.base_currency
  from public.trips t
  where t.id = p_trip_id and t.deleted_at is null
  returning id into v_new;
  if v_new is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  insert into public.trip_stops (trip_id, name, country_code, arrive_on, leave_on, position)
  select v_new, s.name, s.country_code, s.arrive_on, s.leave_on, s.position
  from public.trip_stops s where s.trip_id = p_trip_id;

  insert into public.trip_participants (trip_id, name, is_minor, position)
  select v_new, p.name, p.is_minor, p.position
  from public.trip_participants p where p.trip_id = p_trip_id;

  insert into public.itinerary_items (trip_id, local_date, start_time, end_time, title, notes, position)
  select v_new, i.local_date, i.start_time, i.end_time, i.title, i.notes, i.position
  from public.itinerary_items i where i.trip_id = p_trip_id;

  return v_new;
end;
$$;

-- RLS: leitor lê; editor e dono escrevem.
alter table public.itinerary_items enable row level security;

create policy itinerary_items_select on public.itinerary_items for select to authenticated
  using (private.is_trip_member(trip_id, 'viewer'));
create policy itinerary_items_insert on public.itinerary_items for insert to authenticated
  with check (private.is_trip_member(trip_id, 'editor'));
create policy itinerary_items_update on public.itinerary_items for update to authenticated
  using (private.is_trip_member(trip_id, 'editor')) with check (private.is_trip_member(trip_id, 'editor'));
create policy itinerary_items_delete on public.itinerary_items for delete to authenticated
  using (private.is_trip_member(trip_id, 'editor'));

-- Permissões: nada além do necessário (versão e datas de controle só o banco muda; a viagem não troca).
revoke all on public.itinerary_items from public, anon, authenticated;
grant select, delete on public.itinerary_items to authenticated;
grant insert (trip_id, local_date, start_time, end_time, title, notes, position) on public.itinerary_items to authenticated;
grant update (local_date, start_time, end_time, title, notes, position) on public.itinerary_items to authenticated;

revoke all on function private.itinerary_items_before_update() from public, anon, authenticated;
revoke all on function private.itinerary_items_before_insert() from public, anon, authenticated;
