import type { User } from "@supabase/supabase-js";
import type { Activity, Budget, Expense, TripDetail } from "@triply/core";
import type { Profile } from "@triply/db";

/**
 * Arquivo de "Baixar meus dados" (LGPD, art. 18, II e V): JSON, que outros programas leem.
 * Lista fechada de campos: coluna nova no banco não entra no arquivo sem alguém decidir.
 * Das outras pessoas, só o que o app já mostra (nome de exibição e papel), nunca o id da conta.
 */
export type ExportTrip = TripDetail & {
  readonly activities: readonly Activity[];
  readonly expenses: readonly Expense[];
  readonly budget: Budget | null;
};

/** Nome de quem viaja, como o app mostra. Nunca o id da pessoa. */
const nameIn = (trip: ExportTrip, participantId: string) => trip.participants.find((person) => person.id === participantId)?.name ?? null;

export function buildDataExport({
  user,
  profile,
  trips,
  now,
}: {
  user: User;
  profile: Profile | null;
  trips: readonly ExportTrip[];
  now: Date;
}) {
  return {
    about: "Triply: dados da sua conta, do seu perfil e das viagens que você vê no app. Outros pedidos: veja a Política de privacidade.",
    generatedAt: now.toISOString(),
    account: {
      id: user.id,
      email: user.email ?? null,
      createdAt: user.created_at,
      lastSignInAt: user.last_sign_in_at ?? null,
      signInMethods: user.app_metadata.providers ?? [],
      // O que o login guardou, como nome e foto vindos do Google.
      loginData: user.user_metadata ?? {},
      identities: (user.identities ?? []).map((identity) => ({
        provider: identity.provider,
        createdAt: identity.created_at ?? null,
        data: identity.identity_data ?? {},
      })),
    },
    profile:
      profile === null
        ? null
        : {
            displayName: profile.displayName,
            homeCurrency: profile.homeCurrency,
            timezone: profile.timezone,
            onboardedAt: profile.onboardedAt,
          },
    trips: trips.map((trip) => ({
      id: trip.id,
      title: trip.title,
      status: trip.status,
      startDate: trip.startDate,
      endDate: trip.endDate,
      baseCurrency: trip.baseCurrency,
      yourRole: trip.myRole,
      stops: trip.stops.map((stop) => ({
        name: stop.name,
        countryCode: stop.countryCode,
        arriveOn: stop.arriveOn,
        leaveOn: stop.leaveOn,
      })),
      participants: trip.participants.map((person) => ({
        name: person.name,
        isMinor: person.isMinor,
        isYou: person.userId === user.id,
      })),
      members: trip.members.map((member) => ({
        displayName: member.displayName,
        role: member.role,
        status: member.status,
        isYou: member.userId === user.id,
      })),
      invites: trip.invites.map((invite) => ({ role: invite.role, expiresAt: invite.expiresAt, uses: invite.uses })),
      itinerary: trip.activities.map((activity) => ({
        day: activity.localDate,
        startTime: activity.startTime,
        endTime: activity.endTime,
        title: activity.title,
        notes: activity.notes,
      })),
      // Valores como texto decimal ("45.50"): sem arredondar em número de ponto flutuante.
      expenses: trip.expenses.map((expense) => ({
        type: expense.kind === "settlement" ? "pagamento entre pessoas" : "gasto",
        date: expense.spentOn,
        description: expense.description,
        category: expense.category,
        amount: expense.amount.toDecimalString(),
        currency: expense.amount.currency,
        rateToTripCurrency: expense.fxRate,
        amountInTripCurrency: expense.baseAmount.toDecimalString(),
        paidBy: nameIn(trip, expense.paidBy),
        splitAmong: expense.splitAmong.map((id) => nameIn(trip, id)),
      })),
      budget: trip.budget === null ? null : { amount: trip.budget.amount.toDecimalString(), currency: trip.budget.amount.currency },
    })),
  };
}
