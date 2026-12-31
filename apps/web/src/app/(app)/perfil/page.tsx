import { getProfile } from "@triply/db";
import { buttonClasses, Card } from "@triply/ui";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { SubmitButton } from "@/components/form-controls";
import { Notice } from "@/components/notice";
import { ProfileForm } from "@/components/profile-form";
import { DEFAULT_TIMEZONE } from "@/lib/format";
import { POLICY_PATH, PRIVACY_EMAIL } from "@/lib/legal";
import { message } from "@/lib/messages";
import { THEME_COOKIE, THEMES, isTheme, themeLabel } from "@/lib/theme";
import { signOutAction } from "@/server/actions/auth";
import { setThemeAction } from "@/server/actions/preferences";
import { requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Perfil" };

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { supabase, user } = await requireSession("/perfil");
  const exportFailed = (await searchParams).erro === "exportar";
  const profile = await getProfile(supabase, user.id);
  const saved = (await cookies()).get(THEME_COOKIE)?.value;
  const theme = isTheme(saved) ? saved : "system";
  const timezones = Intl.supportedValuesOf("timeZone");

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">Perfil</h1>
        {user.email ? <p className="text-sm text-fg-secondary">{user.email}</p> : null}
      </div>

      <Card className="flex flex-col gap-4" aria-labelledby="dados">
        <h2 id="dados" className="text-lg font-semibold">
          Seus dados
        </h2>
        <ProfileForm
          defaults={{
            displayName: profile?.displayName ?? "",
            homeCurrency: profile?.homeCurrency ?? "BRL",
            timezone: profile?.timezone ?? DEFAULT_TIMEZONE,
          }}
          timezones={timezones}
        />
      </Card>

      <Card className="flex flex-col gap-3" aria-labelledby="aparencia">
        <h2 id="aparencia" className="text-lg font-semibold">
          Aparência
        </h2>
        <p className="text-sm text-fg-secondary">No sol, o tema claro é mais fácil de ler.</p>
        <form action={setThemeAction} className="flex flex-wrap gap-2">
          {THEMES.map((option) => (
            <button
              key={option}
              type="submit"
              name="theme"
              value={option}
              aria-pressed={theme === option}
              className={buttonClasses({ variant: theme === option ? "primary" : "secondary" })}
            >
              {themeLabel[option]}
            </button>
          ))}
        </form>
      </Card>

      <Card className="flex flex-col gap-3" aria-labelledby="privacidade">
        <h2 id="privacidade" className="text-lg font-semibold">
          Privacidade
        </h2>
        {exportFailed ? (
          <Notice tone="danger">{message("export_failed")}</Notice>
        ) : null}
        <p className="text-sm text-fg-secondary">
          Baixe os dados da sua conta, do perfil e das viagens num arquivo JSON, que outros programas conseguem ler.
        </p>
        {/* POST e não link: nada baixa sozinho por pré-carregamento, e o proxy barra envio de outro site. */}
        <form method="post" action="/conta/exportar">
          <button type="submit" className={buttonClasses({ variant: "secondary", block: true })}>
            Baixar meus dados
          </button>
        </form>
        <Link href="/perfil/apagar-conta" className={buttonClasses({ variant: "danger", block: true })}>
          Apagar minha conta
        </Link>
        <p className="text-xs text-fg-muted">
          Outros pedidos sobre seus dados:{" "}
          <a href={`mailto:${PRIVACY_EMAIL}`} className="underline">
            {PRIVACY_EMAIL}
          </a>
          . Leia a{" "}
          <Link href={POLICY_PATH} className="underline">
            Política de privacidade
          </Link>
          .
        </p>
      </Card>

      <form action={signOutAction}>
        <SubmitButton variant="ghost" pendingLabel="Saindo…">
          Sair da conta
        </SubmitButton>
      </form>
    </>
  );
}
