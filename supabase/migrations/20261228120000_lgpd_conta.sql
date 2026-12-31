-- LGPD (auditoria de 2026-12-28): apagar a conta por inteiro e guardar só o necessário.
--
-- Apagar a conta = apagar o usuário no Supabase Auth: o app chama auth.admin.deleteUser no servidor
-- (Perfil > Privacidade), e a equipe faz o mesmo pelo painel quando o pedido chega por e-mail.
-- As chaves estrangeiras já levam, na mesma transação: perfil, viagens criadas pela pessoa (com destinos,
-- quem viaja, membros e convites), participação em viagens de outros e convites; e soltam o vínculo em
-- "quem viaja" (user_id vira null, o nome digitado pelo organizador fica). O Supabase apaga junto a
-- identidade do Google e as sessões. Esta migração cuida do que fica fora disso, no schema private.

-- 1. Saída causada pela exclusão da conta não é "saiu da viagem": não gera linha nova com o id da pessoa.
--    (Igual ao que trips já fazia: "sem o dono, foi a conta que saiu".)
create or replace function private.audit_trip_members() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.role <> 'owner' then
      perform private.audit('member.joined', new.trip_id, new.user_id, jsonb_build_object('role', new.role));
    end if;
  elsif tg_op = 'DELETE' then
    -- Viagem já apagada (cascata): a exclusão dela está registrada. Conta apagada: não deixa rastro.
    if exists (select 1 from public.trips t where t.id = old.trip_id)
       and exists (select 1 from auth.users u where u.id = old.user_id) then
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

-- 2. Conta apagada: a auditoria deixa de apontar para a pessoa e as tentativas de convite somem.
--    Roda depois das cascatas (gatilhos de chave estrangeira disparam antes, pela ordem do nome).
create function private.handle_deleted_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update private.audit_log set actor_id = null where actor_id = old.id;
  update private.audit_log set entity_id = null where entity_id = old.id;
  delete from private.invite_attempts where user_id = old.id;
  return null;
end;
$$;

revoke all on function private.handle_deleted_user() from public, anon, authenticated;

create trigger on_auth_user_deleted after delete on auth.users
  for each row execute function private.handle_deleted_user();

-- 3. Coleta mínima: nenhuma tela pede a cidade de casa. A permissão de editar a coluna sai junto.
alter table public.profiles drop column home_city;
