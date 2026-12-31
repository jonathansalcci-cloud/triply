-- Finanças da viagem (docs/01 §6, MVP; docs/05 §5.3): gastos em qualquer moeda, divisão igual entre
-- quem viaja, acertos entre as pessoas e orçamento.
--
-- Dinheiro sempre em unidade menor (bigint), nunca ponto flutuante (ADR-0002). Cada gasto congela a cotação
-- que a pessoa informou (1 unidade da moeda do gasto = fx_rate na moeda da viagem) e o valor convertido,
-- calculado aqui, com o mesmo arredondamento do Money (meio para longe do zero). Cotação automática
-- (PTAX, BCE) fica para quando a rede do servidor puder buscar a fonte oficial (docs/07 §4).
--
-- Quem pagou e entre quem dividir são pessoas de "quem viaja" (trip_participants) da mesma viagem: as chaves
-- estrangeiras compostas garantem isso. Quem aparece num gasto só sai da lista depois que o gasto mudar.
-- Um acerto (kind = 'settlement') registra que uma pessoa pagou a outra: entra nos saldos, não nos totais.
--
-- Mesmas regras do roteiro: quem vê a viagem lê; editor e dono escrevem. Sem coluna de autor: nada a limpar
-- quando alguém apaga a conta (as viagens da pessoa saem em cascata; nas dos outros, o nome digitado fica).

-- 1. (id, trip_id) único: base das chaves estrangeiras "da mesma viagem".
alter table public.trip_participants add constraint trip_participants_id_trip_key unique (id, trip_id);

-- 2. Gastos e acertos
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  kind text not null default 'expense' check (kind in ('expense', 'settlement')),
  description text not null check (char_length(btrim(description)) between 1 and 120),
  category text not null default 'other'
    check (category in ('lodging', 'transport', 'food', 'activities', 'shopping', 'other')),
  spent_on date not null check (spent_on between date '2000-01-01' and date '2100-12-31'),
  amount_minor bigint not null check (amount_minor between 1 and 1000000000000),
  currency char(3) not null references public.currencies (code),
  -- Sem padrão: quem grava diz a cotação. Na moeda da viagem, o gatilho fixa 1.
  fx_rate numeric(20, 10) not null check (fx_rate > 0),
  -- Calculado pelo gatilho; a API não escreve.
  base_amount_minor bigint not null default 0,
  paid_by uuid not null,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint expenses_id_trip_key unique (id, trip_id),
  constraint expenses_paid_by_fkey foreign key (paid_by, trip_id) references public.trip_participants (id, trip_id),
  constraint expenses_base_amount check (base_amount_minor between 1 and 10000000000000)
);

create index expenses_trip_idx on public.expenses (trip_id, spent_on, created_at);
create index expenses_paid_by_idx on public.expenses (paid_by, trip_id);

-- 3. Entre quem dividir. Divisão igual: o valor de cada um sai do domínio (Money.allocate), não é guardado.
create table public.expense_shares (
  expense_id uuid not null,
  trip_id uuid not null references public.trips (id) on delete cascade,
  participant_id uuid not null,
  primary key (expense_id, participant_id),
  constraint expense_shares_expense_fkey foreign key (expense_id, trip_id)
    references public.expenses (id, trip_id) on delete cascade,
  constraint expense_shares_participant_fkey foreign key (participant_id, trip_id)
    references public.trip_participants (id, trip_id)
);

create index expense_shares_trip_idx on public.expense_shares (trip_id);
create index expense_shares_participant_idx on public.expense_shares (participant_id, trip_id);

-- 4. Orçamento: um por viagem, na moeda da viagem.
create table public.trip_budgets (
  trip_id uuid primary key references public.trips (id) on delete cascade,
  amount_minor bigint not null check (amount_minor between 1 and 10000000000000),
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. Limites (docs/06 §2, "Abuso"). Mesma lista de antes, com o item novo.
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
    when 'expenses_per_trip' then 1000       -- gastos e acertos (uma página da API do Supabase)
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

-- 6. Gatilhos dos gastos: teto, versão, viagem fixa e conversão para a moeda da viagem.
create function private.expenses_before_write() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_base char(3);
  v_shift integer;
  v_converted numeric;
begin
  if tg_op = 'INSERT' then
    perform private.lock_key('expenses', new.trip_id);
    if (select count(*) from public.expenses e where e.trip_id = new.trip_id) >= private.limit_of('expenses_per_trip') then
      raise exception 'limit_reached' using errcode = 'PT409';
    end if;
  else
    if new.trip_id <> old.trip_id then
      raise exception 'trip_id is immutable' using errcode = '42501';
    end if;
    new.version := old.version + 1;
    new.updated_at := now();
  end if;

  -- "for share": enquanto o gasto não termina de gravar, ninguém troca a moeda da viagem (ver item 8).
  select t.base_currency into v_base from public.trips t where t.id = new.trip_id for share;
  if v_base is null then
    return new; -- viagem inexistente: a RLS e a chave estrangeira recusam
  end if;
  if new.currency = v_base then
    new.fx_rate := 1;
  end if;

  -- Mesma conta do Money.convert: valor × cotação, ajustado às casas decimais das duas moedas.
  select b.minor_unit - c.minor_unit into v_shift
  from public.currencies c, public.currencies b
  where c.code = new.currency and b.code = v_base;
  v_converted := round(new.amount_minor * new.fx_rate * power(10::numeric, v_shift));
  if v_converted < 1 or v_converted > 10000000000000 then
    raise exception 'base_amount_out_of_range' using errcode = '23514';
  end if;
  new.base_amount_minor := v_converted::bigint;
  return new;
end;
$$;

create trigger expenses_before_write before insert or update on public.expenses
  for each row execute function private.expenses_before_write();

-- 7. Regra checada na confirmação da transação (o PostgREST confirma cada pedido): todo gasto tem ao menos
--    uma pessoa na divisão, e um acerto vai de quem pagou para exatamente uma outra pessoa.
--    Por isso gasto e divisão são gravados juntos, pela função save_expense.
create function private.expenses_check_split() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_kind text;
  v_paid_by uuid;
  v_total integer;
  v_others integer;
begin
  if tg_table_name = 'expenses' then
    v_id := new.id;
  elsif tg_op = 'DELETE' then
    v_id := old.expense_id;
  else
    v_id := new.expense_id;
  end if;

  select e.kind, e.paid_by into v_kind, v_paid_by from public.expenses e where e.id = v_id;
  if not found then
    return null; -- o gasto saiu junto (removido, ou a viagem foi apagada)
  end if;

  select count(*), count(*) filter (where s.participant_id <> v_paid_by)
  into v_total, v_others
  from public.expense_shares s
  where s.expense_id = v_id;

  if v_total = 0 then
    raise exception 'expense_without_split' using errcode = '23514';
  end if;
  if v_kind = 'settlement' and (v_total <> 1 or v_others <> 1) then
    raise exception 'invalid_settlement' using errcode = '23514';
  end if;
  return null;
end;
$$;

create constraint trigger expenses_split_check after insert or update on public.expenses
  deferrable initially deferred
  for each row execute function private.expenses_check_split();
create constraint trigger expense_shares_split_check after insert or delete on public.expense_shares
  deferrable initially deferred
  for each row execute function private.expenses_check_split();

-- 8. Orçamento: versão, viagem fixa e a mesma trava da moeda da viagem.
create function private.trip_budgets_before_write() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.trip_id <> old.trip_id then
      raise exception 'trip_id is immutable' using errcode = '42501';
    end if;
    new.version := old.version + 1;
    new.updated_at := now();
  end if;
  perform 1 from public.trips t where t.id = new.trip_id for share;
  return new;
end;
$$;

create trigger trip_budgets_before_write before insert or update on public.trip_budgets
  for each row execute function private.trip_budgets_before_write();

-- Valores convertidos e orçamento estão na moeda da viagem: com eles gravados, ela não muda mais.
create function private.trips_lock_base_currency() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.base_currency is distinct from old.base_currency
     and (exists (select 1 from public.expenses e where e.trip_id = new.id)
          or exists (select 1 from public.trip_budgets b where b.trip_id = new.id)) then
    raise exception 'base_currency_locked' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger trips_lock_base_currency before update of base_currency on public.trips
  for each row execute function private.trips_lock_base_currency();

-- 9. Gravar gasto ou acerto com a divisão, numa transação só. security invoker: valem a RLS, as permissões
--    por coluna e os gatilhos de quem chama; a função não dá acesso a nada que a pessoa já não tenha.
--    Novo: p_expense_id nulo. Edição: só sobre a versão atual, e o tipo (gasto ou acerto) não muda.
create function public.save_expense(
  p_trip_id uuid,
  p_expense_id uuid,
  p_version integer,
  p_kind text,
  p_description text,
  p_category text,
  p_spent_on date,
  p_amount_minor bigint,
  p_currency text,
  p_fx_rate numeric,
  p_paid_by uuid,
  p_split uuid[]
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid;
  v_version integer;
begin
  if not exists (
    select 1 from public.trip_members m
    where m.trip_id = p_trip_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and m.role in ('owner', 'editor')
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_split is null or cardinality(p_split) not between 1 and 50 then
    raise exception 'invalid_split' using errcode = '23514';
  end if;

  if p_expense_id is null then
    insert into public.expenses (trip_id, kind, description, category, spent_on, amount_minor, currency, fx_rate, paid_by)
    values (p_trip_id, p_kind, p_description, p_category, p_spent_on, p_amount_minor, p_currency, p_fx_rate, p_paid_by)
    returning id, version into v_id, v_version;
  else
    update public.expenses e
    set description = p_description,
        category = p_category,
        spent_on = p_spent_on,
        amount_minor = p_amount_minor,
        currency = p_currency,
        fx_rate = p_fx_rate,
        paid_by = p_paid_by
    where e.id = p_expense_id and e.trip_id = p_trip_id and e.version = p_version and e.kind = p_kind
    returning e.id, e.version into v_id, v_version;
    if not found then
      return jsonb_build_object('status',
        case when exists (select 1 from public.expenses e where e.id = p_expense_id and e.trip_id = p_trip_id)
             then 'conflict' else 'not_found' end);
    end if;
    delete from public.expense_shares s where s.expense_id = v_id;
  end if;

  insert into public.expense_shares (expense_id, trip_id, participant_id)
  select distinct v_id, p_trip_id, person from unnest(p_split) as person;

  return jsonb_build_object('status', 'ok', 'id', v_id, 'version', v_version);
end;
$$;

-- 10. Duplicar leva o orçamento junto (é planejamento). Gastos e acertos não: são o que aconteceu.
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

  insert into public.trip_budgets (trip_id, amount_minor)
  select v_new, b.amount_minor
  from public.trip_budgets b where b.trip_id = p_trip_id;

  return v_new;
end;
$$;

-- 11. RLS: leitor lê; editor e dono escrevem.
alter table public.expenses enable row level security;
alter table public.expense_shares enable row level security;
alter table public.trip_budgets enable row level security;

create policy expenses_select on public.expenses for select to authenticated
  using (private.is_trip_member(trip_id, 'viewer'));
create policy expenses_insert on public.expenses for insert to authenticated
  with check (private.is_trip_member(trip_id, 'editor'));
create policy expenses_update on public.expenses for update to authenticated
  using (private.is_trip_member(trip_id, 'editor')) with check (private.is_trip_member(trip_id, 'editor'));
create policy expenses_delete on public.expenses for delete to authenticated
  using (private.is_trip_member(trip_id, 'editor'));

create policy expense_shares_select on public.expense_shares for select to authenticated
  using (private.is_trip_member(trip_id, 'viewer'));
create policy expense_shares_insert on public.expense_shares for insert to authenticated
  with check (private.is_trip_member(trip_id, 'editor'));
create policy expense_shares_delete on public.expense_shares for delete to authenticated
  using (private.is_trip_member(trip_id, 'editor'));

create policy trip_budgets_select on public.trip_budgets for select to authenticated
  using (private.is_trip_member(trip_id, 'viewer'));
create policy trip_budgets_insert on public.trip_budgets for insert to authenticated
  with check (private.is_trip_member(trip_id, 'editor'));
create policy trip_budgets_update on public.trip_budgets for update to authenticated
  using (private.is_trip_member(trip_id, 'editor')) with check (private.is_trip_member(trip_id, 'editor'));
create policy trip_budgets_delete on public.trip_budgets for delete to authenticated
  using (private.is_trip_member(trip_id, 'editor'));

-- 12. Permissões: nada além do necessário. Valor convertido, versão e datas de controle só o banco muda;
--     a viagem e o tipo do lançamento não trocam; divisão não se edita (troca inteira, pela save_expense).
revoke all on public.expenses, public.expense_shares, public.trip_budgets from public, anon, authenticated;

grant select, delete on public.expenses to authenticated;
grant insert (trip_id, kind, description, category, spent_on, amount_minor, currency, fx_rate, paid_by)
  on public.expenses to authenticated;
grant update (description, category, spent_on, amount_minor, currency, fx_rate, paid_by) on public.expenses to authenticated;

grant select, delete on public.expense_shares to authenticated;
grant insert (expense_id, trip_id, participant_id) on public.expense_shares to authenticated;

grant select, delete on public.trip_budgets to authenticated;
grant insert (trip_id, amount_minor) on public.trip_budgets to authenticated;
grant update (amount_minor) on public.trip_budgets to authenticated;

revoke all on function public.save_expense(uuid, uuid, integer, text, text, text, date, bigint, text, numeric, uuid, uuid[])
  from public, anon, authenticated;
grant execute on function public.save_expense(uuid, uuid, integer, text, text, text, date, bigint, text, numeric, uuid, uuid[])
  to authenticated;

revoke all on function private.expenses_before_write() from public, anon, authenticated;
revoke all on function private.expenses_check_split() from public, anon, authenticated;
revoke all on function private.trip_budgets_before_write() from public, anon, authenticated;
revoke all on function private.trips_lock_base_currency() from public, anon, authenticated;
