import {
  EXPENSE_CATEGORIES,
  EXPENSE_KINDS,
  INVITE_ROLES,
  TRIP_ROLES,
  TRIP_STATUSES,
  isCurrencyCode,
  parseFxRate,
  parseLocalDate,
  parseLocalTime,
  type CurrencyCode,
  type FxRate,
  type LocalDate,
  type LocalTime,
} from "@triply/core";
import { z } from "zod";

/** O que vem do banco passa por validação antes de virar tipo de domínio. */
const requiredLocalDate = z.string().transform((value, ctx): LocalDate => {
  const date = parseLocalDate(value);
  if (date === null) {
    ctx.addIssue({ code: "custom", message: `data inválida: ${value}` });
    return z.NEVER;
  }
  return date;
});

const localDate = requiredLocalDate.nullable();

const currency = z.string().transform((value, ctx): CurrencyCode => {
  const code = value.trim();
  if (!isCurrencyCode(code)) {
    ctx.addIssue({ code: "custom", message: `moeda não suportada: ${value}` });
    return z.NEVER;
  }
  return code;
});

export const TripRow = z.object({
  id: z.string().min(1),
  title: z.string(),
  status: z.enum(TRIP_STATUSES),
  start_date: localDate,
  end_date: localDate,
  base_currency: currency,
  version: z.number().int(),
  owner_id: z.string().min(1),
  my_role: z.enum(TRIP_ROLES),
});

export const ParticipantRow = z.object({
  id: z.string().min(1),
  name: z.string(),
  is_minor: z.boolean(),
  user_id: z.string().nullable(),
  position: z.number().int(),
});

export const StopRow = z.object({
  id: z.string().min(1),
  name: z.string(),
  country_code: z.string().nullable(),
  arrive_on: localDate,
  leave_on: localDate,
  position: z.number().int(),
});

/** O banco devolve "HH:MM:SS"; o domínio usa "HH:MM". */
const localTime = z
  .string()
  .nullable()
  .transform((value, ctx): LocalTime | null => {
    if (value === null) return null;
    const time = parseLocalTime(value);
    if (time === null) {
      ctx.addIssue({ code: "custom", message: `horário inválido: ${value}` });
      return z.NEVER;
    }
    return time;
  });

export const ActivityRow = z.object({
  id: z.string().min(1),
  local_date: requiredLocalDate,
  start_time: localTime,
  end_time: localTime,
  title: z.string(),
  notes: z.string().nullable(),
  position: z.number().int(),
  version: z.number().int(),
  created_at: z.string(),
});

export const ACTIVITY_COLUMNS = "id,local_date,start_time,end_time,title,notes,position,version,created_at";

export const MemberRow = z.object({
  user_id: z.string().min(1),
  display_name: z.string().nullable(),
  role: z.enum(TRIP_ROLES),
  status: z.enum(["invited", "active", "removed"]),
});

export const InviteRow = z.object({
  id: z.string().min(1),
  role: z.enum(INVITE_ROLES),
  expires_at: z.string(),
  uses: z.number().int(),
});

export const ProfileRow = z.object({
  id: z.string().min(1),
  display_name: z.string().nullable(),
  home_currency: currency,
  timezone: z.string(),
  onboarded_at: z.string().nullable(),
});

export const TRIP_COLUMNS = "id,title,status,start_date,end_date,base_currency,version,owner_id,my_role";

/**
 * Dinheiro vem como texto (coluna::text no select): bigint e numeric não passam por número do JavaScript,
 * que perde precisão. Número inteiro também é aceito, por segurança.
 */
const minorUnits = z.union([z.string().regex(/^-?\d{1,19}$/), z.number().int()]).transform((value) => BigInt(value));

/** numeric(20,10) como texto: "1.5234000000" → "1.5234". */
const fxRate = z.string().transform((value, ctx): FxRate => {
  const rate = parseFxRate(value);
  if (rate === null) {
    ctx.addIssue({ code: "custom", message: `cotação inválida: ${value}` });
    return z.NEVER;
  }
  return rate;
});

export const ExpenseRow = z.object({
  id: z.string().min(1),
  kind: z.enum(EXPENSE_KINDS),
  description: z.string(),
  category: z.enum(EXPENSE_CATEGORIES),
  spent_on: requiredLocalDate,
  amount_minor: minorUnits,
  currency,
  fx_rate: fxRate,
  base_amount_minor: minorUnits,
  paid_by: z.string().min(1),
  version: z.number().int(),
  created_at: z.string(),
  expense_shares: z.array(z.object({ participant_id: z.string().min(1) })),
});

export const EXPENSE_COLUMNS =
  "id,kind,description,category,spent_on,amount_minor::text,currency,fx_rate::text,base_amount_minor::text,paid_by,version,created_at,expense_shares(participant_id)";

export const BudgetRow = z.object({ amount_minor: minorUnits, version: z.number().int() });

export const BUDGET_COLUMNS = "amount_minor::text,version";

/** Resposta da função save_expense. */
export const SaveExpenseResult = z.discriminatedUnion("status", [
  z.object({ status: z.literal("ok"), id: z.string().min(1), version: z.number().int() }),
  z.object({ status: z.literal("conflict") }),
  z.object({ status: z.literal("not_found") }),
]);
