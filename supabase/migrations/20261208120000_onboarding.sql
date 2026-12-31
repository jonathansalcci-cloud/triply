-- Onboarding do perfil (Fase 1, item 3 do roadmap).
-- Marca quando a pessoa passou pela tela de boas-vindas, tenha preenchido ou pulado.
-- Nulo = ainda não passou: depois do login, o app leva para /comecar.

alter table public.profiles
  add column onboarded_at timestamptz;

comment on column public.profiles.onboarded_at is
  'Quando a pessoa concluiu ou pulou o onboarding. Só muda a experiência; não dá acesso a nada.';

-- A própria pessoa marca (RLS: só o próprio perfil). Demais colunas seguem como na base.
grant update (onboarded_at) on public.profiles to authenticated;
