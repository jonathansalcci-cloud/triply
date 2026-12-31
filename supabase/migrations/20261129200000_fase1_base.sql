-- Fase 1 — base: moedas, perfis, viagens, membros, participantes, destinos e convites por link.
-- Regras (docs/05 e docs/06): RLS em todas as tabelas, negando por padrão; privilégio mínimo por coluna;
-- funções internas fora da API; limites contra abuso; trilha de auditoria. O Supabase fornece o schema
-- auth, auth.uid() e os papéis anon, authenticated e service_role.
-- Revisado em 2026-12-07 (revisão de segurança), antes do primeiro deploy.

-- 0. Schema interno e permissões padrão
-- O schema "private" não é exposto pela API (o Supabase expõe só "public"). Fica aqui o que
-- ninguém deve chamar de fora: funções de apoio, gatilhos, limites, tentativas e auditoria.
create schema private;
revoke all on schema private from public;

-- O Supabase dá tudo a anon e authenticated em cada objeto novo do "public". Aqui nada nasce aberto:
-- cada objeto recebe permissões explícitas no fim deste arquivo (e nas próximas migrações).
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges in schema private revoke execute on functions from public;

-- 1. Moedas e expoentes ISO 4217 (mesma lista de packages/core/src/domain/currency.ts)
create table public.currencies (
  code char(3) primary key check (code ~ '^[A-Z]{3}$'),
  minor_unit smallint not null check (minor_unit between 0 and 4)
);

insert into public.currencies (code, minor_unit) values
  ('AED', 2), ('ARS', 2), ('AUD', 2), ('BHD', 3), ('BRL', 2), ('CAD', 2), ('CHF', 2), ('CLP', 0), ('CNY', 2), ('COP', 2),
  ('CZK', 2), ('DKK', 2), ('EUR', 2), ('GBP', 2), ('HUF', 2), ('IDR', 2), ('ILS', 2), ('INR', 2), ('ISK', 0), ('JOD', 3),
  ('JPY', 0), ('KRW', 0), ('KWD', 3), ('MXN', 2), ('NOK', 2), ('NZD', 2), ('OMR', 3), ('PEN', 2), ('PLN', 2), ('PYG', 0),
  ('SEK', 2), ('THB', 2), ('TND', 3), ('TRY', 2), ('USD', 2), ('UYU', 2), ('VND', 0), ('ZAR', 2);

-- 2. Utilitários
create function private.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Limites contra abuso (docs/06 §2, "Abuso"). Tetos generosos; os limites dos planos virão depois e serão menores.
-- Quota estourada: 'limit_reached' (PT409 → HTTP 409). Ritmo estourado: 'rate_limited' (PT429 → HTTP 429).
create function private.limit_of(p_name text) returns integer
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

-- Serializa quem disputa o mesmo limite (duas abas criando ao mesmo tempo não furam o teto).
create function private.lock_key(p_scope text, p_id uuid) returns void
language sql volatile set search_path = '' as $$
  select pg_advisory_xact_lock(hashtextextended(p_scope || ':' || p_id::text, 0));
$$;

-- 3. Auditoria (docs/06 §6, "Repúdio"): quem fez o quê, sem conteúdo pessoal. Só o servidor lê.
create table private.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid,                                    -- auth.uid(); vazio = sistema
  action text not null check (char_length(action) <= 60),
  trip_id uuid,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb
);

create index audit_log_trip_idx on private.audit_log (trip_id, at desc);
create index audit_log_actor_idx on private.audit_log (actor_id, at desc);

create function private.audit(p_action text, p_trip_id uuid, p_entity_id uuid, p_details jsonb default '{}'::jsonb)
returns void
language sql volatile security definer set search_path = '' as $$
  insert into private.audit_log (actor_id, action, trip_id, entity_id, details)
  values ((select auth.uid()), p_action, p_trip_id, p_entity_id, coalesce(p_details, '{}'::jsonb));
$$;

-- 4. Perfis (1:1 com auth.users)
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) between 1 and 80),
  locale text not null default 'pt-BR' check (locale ~ '^[a-z]{2,3}(-[A-Z]{2})?$'),
  home_currency char(3) not null default 'BRL' references public.currencies (code),
  timezone text not null default 'America/Sao_Paulo'
    check (char_length(timezone) between 1 and 64 and timezone ~ '^[A-Za-z0-9_+/-]+$'),
  home_city text check (home_city is null or char_length(home_city) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();

create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    nullif(left(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '')), 80), '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- 5. Viagens
create type public.trip_status as enum ('draft', 'planned', 'ongoing', 'completed', 'archived');
create type public.trip_role as enum ('owner', 'editor', 'viewer');
create type public.member_status as enum ('invited', 'active', 'removed');

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  status public.trip_status not null default 'draft',
  start_date date,
  end_date date,
  base_currency char(3) not null default 'BRL' references public.currencies (code),
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint trips_dates_pair check ((start_date is null) = (end_date is null)),
  constraint trips_dates_order check (end_date >= start_date),
  constraint trips_max_length check (end_date - start_date <= 365)
);

create index trips_owner_idx on public.trips (owner_id, created_at);

create table public.trip_members (
  trip_id uuid not null references public.trips (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.trip_role not null,
  status public.member_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);

create index trip_members_user_idx on public.trip_members (user_id);

create trigger trip_members_updated_at before update on public.trip_members
  for each row execute function private.set_updated_at();

create function private.trip_role_rank(p_role public.trip_role) returns integer
language sql immutable set search_path = '' as $$
  select case p_role when 'owner' then 3 when 'editor' then 2 else 1 end;
$$;

-- Usada pelas políticas: membro ativo com papel mínimo. security definer evita recursão na RLS.
create function private.is_trip_member(p_trip_id uuid, p_min_role public.trip_role default 'viewer') returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.trip_members m
    where m.trip_id = p_trip_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and private.trip_role_rank(m.role) >= private.trip_role_rank(p_min_role)
  );
$$;

-- Limites ao criar viagem: total de quem é dono e ritmo por hora.
create function private.trips_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_key('trips:owner', new.owner_id);
  if (select count(*) from public.trips t where t.owner_id = new.owner_id and t.deleted_at is null)
     >= private.limit_of('trips_per_owner') then
    raise exception 'limit_reached' using errcode = 'PT409';
  end if;
  if (select count(*) from public.trips t where t.owner_id = new.owner_id and t.created_at > now() - interval '1 hour')
     >= private.limit_of('trips_per_hour') then
    raise exception 'rate_limited' using errcode = 'PT429';
  end if;
  return new;
end;
$$;

create trigger trips_before_insert before insert on public.trips
  for each row execute function private.trips_before_insert();

-- Quem cria a viagem vira dono.
create function private.add_trip_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.trip_members (trip_id, user_id, role, status) values (new.id, new.owner_id, 'owner', 'active');
  return new;
end;
$$;

create trigger trips_add_owner after insert on public.trips
  for each row execute function private.add_trip_owner();

-- Versão sobe a cada mudança (concorrência otimista). Dono não muda. Só o dono arquiva ou restaura.
create function private.trips_before_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.owner_id <> old.owner_id then
    raise exception 'owner_id is immutable' using errcode = '42501';
  end if;
  if (new.status = 'archived') is distinct from (old.status = 'archived') and old.owner_id <> (select auth.uid()) then
    raise exception 'only the owner archives or restores a trip' using errcode = '42501';
  end if;
  new.version := old.version + 1;
  new.updated_at := now();
  return new;
end;
$$;

create trigger trips_before_update before update on public.trips
  for each row execute function private.trips_before_update();

-- 6. Participantes (quem viaja; pode não ter conta) e destinos
create table public.trip_participants (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  user_id uuid references auth.users (id) on delete set null,
  is_minor boolean not null default false,
  position integer not null default 0 check (position between 0 and 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index trip_participants_trip_idx on public.trip_participants (trip_id, position);

create trigger trip_participants_updated_at before update on public.trip_participants
  for each row execute function private.set_updated_at();

create table public.trip_stops (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  country_code char(2) check (country_code ~ '^[A-Z]{2}$'),
  place_id uuid, -- referência a places na Fase 3b
  arrive_on date,
  leave_on date,
  position integer not null default 0 check (position between 0 and 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint trip_stops_dates_order check (leave_on >= arrive_on)
);

create index trip_stops_trip_idx on public.trip_stops (trip_id, position);

create trigger trip_stops_updated_at before update on public.trip_stops
  for each row execute function private.set_updated_at();

-- Teto de itens por viagem (a contagem vê as linhas anteriores do mesmo comando).
create function private.trip_items_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_count bigint;
begin
  perform private.lock_key(tg_table_name, new.trip_id);
  if tg_table_name = 'trip_participants' then
    select count(*) into v_count from public.trip_participants where trip_id = new.trip_id;
    if v_count >= private.limit_of('participants_per_trip') then
      raise exception 'limit_reached' using errcode = 'PT409';
    end if;
  else
    select count(*) into v_count from public.trip_stops where trip_id = new.trip_id;
    if v_count >= private.limit_of('stops_per_trip') then
      raise exception 'limit_reached' using errcode = 'PT409';
    end if;
  end if;
  return new;
end;
$$;

create trigger trip_participants_before_insert before insert on public.trip_participants
  for each row execute function private.trip_items_before_insert();
create trigger trip_stops_before_insert before insert on public.trip_stops
  for each row execute function private.trip_items_before_insert();

-- 7. Convites por link. O banco guarda só o hash SHA-256 do token.
create table public.trip_invites (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  role public.trip_role not null check (role <> 'owner'),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_by uuid not null references auth.users (id) on delete cascade,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  uses integer not null default 0,
  created_at timestamptz not null default now(),
  constraint trip_invites_expiry check (expires_at <= created_at + interval '30 days')
);

create index trip_invites_trip_idx on public.trip_invites (trip_id, created_at);

create function private.trip_invites_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_key('trip_invites', new.trip_id);
  if (select count(*) from public.trip_invites i
      where i.trip_id = new.trip_id and i.revoked_at is null and i.expires_at > now())
     >= private.limit_of('active_invites_per_trip') then
    raise exception 'limit_reached' using errcode = 'PT409';
  end if;
  if (select count(*) from public.trip_invites i where i.trip_id = new.trip_id and i.created_at > now() - interval '1 hour')
     >= private.limit_of('invites_per_hour') then
    raise exception 'rate_limited' using errcode = 'PT429';
  end if;
  return new;
end;
$$;

create trigger trip_invites_before_insert before insert on public.trip_invites
  for each row execute function private.trip_invites_before_insert();

-- Tentativas com convite inválido: base do bloqueio de quem erra muito. Guardadas por 1 dia.
create table private.invite_attempts (
  user_id uuid not null,
  created_at timestamptz not null default now()
);

create index invite_attempts_user_idx on private.invite_attempts (user_id, created_at);

create function private.record_invite_failure(p_user_id uuid) returns void
language sql volatile security definer set search_path = '' as $$
  delete from private.invite_attempts where user_id = p_user_id and created_at < now() - interval '1 day';
  insert into private.invite_attempts (user_id) values (p_user_id);
  select private.audit('invite.failed', null, null);
$$;

-- Aceita o convite. Inválido, vencido ou revogado: devolve null (e conta a tentativa).
-- 10 tentativas inválidas em 15 minutos bloqueiam a pessoa por esse tempo ('rate_limited').
create function public.accept_trip_invite(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_invite public.trip_invites%rowtype;
  v_member public.trip_members%rowtype;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  if (select count(*) from private.invite_attempts a
      where a.user_id = v_uid and a.created_at > now() - interval '15 minutes')
     >= private.limit_of('invite_failures_15min') then
    raise exception 'rate_limited' using errcode = 'PT429';
  end if;

  select * into v_invite
  from public.trip_invites
  where token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
    and revoked_at is null
    and expires_at > now()
  for update;
  if not found then
    perform private.record_invite_failure(v_uid);
    return null;
  end if;

  perform private.lock_key('trip_members', v_invite.trip_id);
  select * into v_member from public.trip_members where trip_id = v_invite.trip_id and user_id = v_uid for update;

  if not found then
    if (select count(*) from public.trip_members m where m.trip_id = v_invite.trip_id and m.status = 'active')
       >= private.limit_of('members_per_trip')
       or (select count(*) from public.trip_members m where m.user_id = v_uid and m.status = 'active')
       >= private.limit_of('trips_per_member') then
      raise exception 'limit_reached' using errcode = 'PT409';
    end if;
    insert into public.trip_members (trip_id, user_id, role, status) values (v_invite.trip_id, v_uid, v_invite.role, 'active');
  elsif v_member.status = 'removed' and v_invite.created_at <= v_member.updated_at then
    -- Quem foi removido só volta com um convite criado depois da remoção.
    perform private.record_invite_failure(v_uid);
    return null;
  elsif v_member.status <> 'active' then
    update public.trip_members set status = 'active', role = v_invite.role
    where trip_id = v_invite.trip_id and user_id = v_uid;
  else
    return v_invite.trip_id; -- membro ativo mantém o papel que já tem; não conta como uso
  end if;

  update public.trip_invites set uses = uses + 1 where id = v_invite.id;
  return v_invite.trip_id;
end;
$$;

-- 8. Leituras de apoio
-- Viagens do usuário com o papel dele. security_invoker: a RLS de quem consulta continua valendo.
create view public.my_trips with (security_invoker = true) as
  select t.id, t.title, t.status, t.start_date, t.end_date, t.base_currency, t.version, t.owner_id,
         t.created_at, t.updated_at, m.role as my_role
  from public.trips t
  join public.trip_members m on m.trip_id = t.id and m.user_id = (select auth.uid()) and m.status = 'active'
  where t.deleted_at is null;

-- Membros de uma viagem com o nome de exibição (e só ele) dos perfis.
create function public.trip_member_list(p_trip_id uuid)
returns table (user_id uuid, display_name text, role public.trip_role, status public.member_status)
language sql stable security definer set search_path = '' as $$
  select m.user_id, p.display_name, m.role, m.status
  from public.trip_members m
  left join public.profiles p on p.id = m.user_id
  where m.trip_id = p_trip_id
    and m.status <> 'removed'
    and private.is_trip_member(p_trip_id, 'viewer')
  order by private.trip_role_rank(m.role) desc, m.created_at
  limit 200;
$$;

-- Duplica viagem, destinos e participantes para quem pediu. security invoker: respeita a RLS e os limites.
create function public.duplicate_trip(p_trip_id uuid, p_title text) returns uuid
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

  return v_new;
end;
$$;

-- 9. Gatilhos de auditoria. Mudanças em cascata (viagem ou conta apagada) não geram uma linha por item.
create function private.audit_trips() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_fields text[];
begin
  if tg_op = 'INSERT' then
    perform private.audit('trip.created', new.id, new.id);
  elsif tg_op = 'DELETE' then
    -- Sem o dono, foi a conta que saiu (exclusão em cascata): não é uma ação sobre a viagem.
    if exists (select 1 from auth.users u where u.id = old.owner_id) then
      perform private.audit('trip.deleted', old.id, old.id);
    end if;
  elsif (new.status = 'archived') and (old.status <> 'archived') then
    perform private.audit('trip.archived', new.id, new.id);
  elsif (old.status = 'archived') and (new.status <> 'archived') then
    perform private.audit('trip.restored', new.id, new.id);
  else
    v_fields := array_remove(array[
      case when new.title is distinct from old.title then 'title' end,
      case when new.start_date is distinct from old.start_date or new.end_date is distinct from old.end_date then 'dates' end,
      case when new.base_currency is distinct from old.base_currency then 'base_currency' end,
      case when new.status is distinct from old.status then 'status' end,
      case when new.deleted_at is distinct from old.deleted_at then 'deleted_at' end
    ], null);
    if cardinality(v_fields) > 0 then
      perform private.audit('trip.updated', new.id, new.id, jsonb_build_object('fields', to_jsonb(v_fields)));
    end if;
  end if;
  return null;
end;
$$;

create trigger trips_audit after insert or update or delete on public.trips
  for each row execute function private.audit_trips();

create function private.audit_trip_members() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.role <> 'owner' then
      perform private.audit('member.joined', new.trip_id, new.user_id, jsonb_build_object('role', new.role));
    end if;
  elsif tg_op = 'DELETE' then
    -- Se a viagem já não existe, a saída veio da exclusão dela (cascata) e já está registrada.
    if exists (select 1 from public.trips t where t.id = old.trip_id) then
      perform private.audit('member.left', old.trip_id, old.user_id);
    end if;
  else
    if new.role is distinct from old.role then
      perform private.audit('member.role_changed', new.trip_id, new.user_id,
        jsonb_build_object('from', old.role, 'to', new.role));
    end if;
    if new.status is distinct from old.status then
      perform private.audit(case new.status when 'removed' then 'member.removed' else 'member.reactivated' end,
        new.trip_id, new.user_id);
    end if;
  end if;
  return null;
end;
$$;

create trigger trip_members_audit after insert or update or delete on public.trip_members
  for each row execute function private.audit_trip_members();

create function private.audit_trip_invites() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform private.audit('invite.created', new.trip_id, new.id,
      jsonb_build_object('role', new.role, 'expires_at', new.expires_at));
  elsif new.revoked_at is not null and old.revoked_at is null then
    perform private.audit('invite.revoked', new.trip_id, new.id);
  end if;
  return null;
end;
$$;

create trigger trip_invites_audit after insert or update on public.trip_invites
  for each row execute function private.audit_trip_invites();

-- Retenção (docs/06 §4.1). Agendar no Supabase com pg_cron: ver docs/06 §8.
create function private.purge_security_data() returns void
language sql volatile security definer set search_path = '' as $$
  delete from private.invite_attempts where created_at < now() - interval '1 day';
  delete from private.audit_log where at < now() - interval '400 days';
$$;

-- 10. RLS: tudo fechado por padrão; cada política abre só o necessário.
alter table public.currencies enable row level security;
alter table public.profiles enable row level security;
alter table public.trips enable row level security;
alter table public.trip_members enable row level security;
alter table public.trip_participants enable row level security;
alter table public.trip_stops enable row level security;
alter table public.trip_invites enable row level security;
alter table private.audit_log enable row level security;
alter table private.invite_attempts enable row level security;

create policy currencies_read on public.currencies for select to anon, authenticated using (true);

create policy profiles_select_own on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy trips_select on public.trips for select to authenticated
  using (owner_id = (select auth.uid()) or private.is_trip_member(id, 'viewer'));
create policy trips_insert on public.trips for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy trips_update on public.trips for update to authenticated
  using (private.is_trip_member(id, 'editor')) with check (private.is_trip_member(id, 'editor'));
create policy trips_delete on public.trips for delete to authenticated
  using (owner_id = (select auth.uid()));

-- Ninguém entra numa viagem pela API: só pelo convite (accept_trip_invite) ou ao criá-la.
create policy trip_members_select on public.trip_members for select to authenticated
  using (user_id = (select auth.uid()) or private.is_trip_member(trip_id, 'viewer'));
create policy trip_members_update on public.trip_members for update to authenticated
  using (role <> 'owner' and private.is_trip_member(trip_id, 'owner'))
  with check (role <> 'owner' and private.is_trip_member(trip_id, 'owner'));
-- Apagar a própria participação é sair da viagem. Para tirar alguém, o dono marca status 'removed'.
create policy trip_members_delete on public.trip_members for delete to authenticated
  using (role <> 'owner' and user_id = (select auth.uid()));

create policy trip_participants_select on public.trip_participants for select to authenticated
  using (private.is_trip_member(trip_id, 'viewer'));
create policy trip_participants_insert on public.trip_participants for insert to authenticated
  with check (private.is_trip_member(trip_id, 'editor'));
create policy trip_participants_update on public.trip_participants for update to authenticated
  using (private.is_trip_member(trip_id, 'editor')) with check (private.is_trip_member(trip_id, 'editor'));
create policy trip_participants_delete on public.trip_participants for delete to authenticated
  using (private.is_trip_member(trip_id, 'editor'));

create policy trip_stops_select on public.trip_stops for select to authenticated
  using (private.is_trip_member(trip_id, 'viewer'));
create policy trip_stops_insert on public.trip_stops for insert to authenticated
  with check (private.is_trip_member(trip_id, 'editor'));
create policy trip_stops_update on public.trip_stops for update to authenticated
  using (private.is_trip_member(trip_id, 'editor')) with check (private.is_trip_member(trip_id, 'editor'));
create policy trip_stops_delete on public.trip_stops for delete to authenticated
  using (private.is_trip_member(trip_id, 'editor'));

create policy trip_invites_select on public.trip_invites for select to authenticated
  using (private.is_trip_member(trip_id, 'owner'));
create policy trip_invites_insert on public.trip_invites for insert to authenticated
  with check (created_by = (select auth.uid()) and private.is_trip_member(trip_id, 'owner'));
create policy trip_invites_update on public.trip_invites for update to authenticated
  using (private.is_trip_member(trip_id, 'owner')) with check (private.is_trip_member(trip_id, 'owner'));
create policy trip_invites_delete on public.trip_invites for delete to authenticated
  using (private.is_trip_member(trip_id, 'owner'));

-- 11. Privilégios mínimos. Primeiro tira tudo; depois abre por tabela, por operação e por coluna.
-- Colunas como owner_id, version, created_at, deleted_at, user_id e token_hash não são alteráveis pela API.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;
revoke all on all tables in schema private from public, anon, authenticated;

grant select on public.currencies to anon, authenticated;

grant select on public.profiles to authenticated;
grant update (display_name, locale, home_currency, timezone, home_city) on public.profiles to authenticated;

grant select, delete on public.trips to authenticated;
grant insert (owner_id, title, status, start_date, end_date, base_currency) on public.trips to authenticated;
grant update (title, status, start_date, end_date, base_currency) on public.trips to authenticated;

grant select, delete on public.trip_members to authenticated;
grant update (role, status) on public.trip_members to authenticated;

grant select, delete on public.trip_participants to authenticated;
grant insert (trip_id, name, is_minor, position) on public.trip_participants to authenticated;
grant update (name, is_minor, position) on public.trip_participants to authenticated;

grant select, delete on public.trip_stops to authenticated;
grant insert (trip_id, name, country_code, arrive_on, leave_on, position) on public.trip_stops to authenticated;
grant update (name, country_code, arrive_on, leave_on, position) on public.trip_stops to authenticated;

-- O hash do token não volta nem para o dono.
grant select (id, trip_id, role, created_by, expires_at, revoked_at, uses, created_at), delete
  on public.trip_invites to authenticated;
grant insert (trip_id, role, token_hash, created_by, expires_at) on public.trip_invites to authenticated;
grant update (revoked_at) on public.trip_invites to authenticated;

grant select on public.my_trips to authenticated;

-- Funções chamáveis pela API (RPC): só estas três, e só por quem está logado.
grant execute on function public.trip_member_list(uuid), public.accept_trip_invite(text), public.duplicate_trip(uuid, text)
  to authenticated;

-- As políticas chamam is_trip_member com o papel de quem consulta: basta o EXECUTE.
-- Sem USAGE no schema private, ninguém chama nada dele diretamente (testado em supabase/tests).
grant execute on function private.is_trip_member(uuid, public.trip_role) to authenticated;
