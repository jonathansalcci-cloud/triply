import { Card } from "@triply/ui";

/** Mostrado enquanto o projeto Supabase não estiver ligado. Diz a verdade, sem dados de mentira. */
export function SetupNotice() {
  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">O app ainda não está ligado ao banco</h2>
      <p className="text-sm text-fg-secondary">
        Para entrar e salvar viagens, ligue um projeto Supabase. Preencha as variáveis públicas em <code>apps/web/.env.local</code>{" "}
        (modelo em <code>.env.example</code>) e aplique a migração de <code>supabase/migrations</code>.
      </p>
      <p className="text-sm text-fg-secondary">Nada é simulado: sem banco, nenhuma viagem aparece.</p>
    </Card>
  );
}
