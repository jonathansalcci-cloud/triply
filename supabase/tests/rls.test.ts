import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

/**
 * Testes de isolamento e de segurança do banco (docs/05 §6 e docs/06).
 * Roda as migrações reais num banco novo, sobre a emulação mínima do Supabase (bootstrap.sql),
 * inclusive as permissões padrão que o Supabase dá a anon e authenticated.
 */
const baseUrl = process.env.TEST_DATABASE_URL;
const root = fileURLToPath(new URL("../..", import.meta.url));
const describeDb = baseUrl ? describe : describe.skip;

const ANA = "00000000-0000-4000-8000-00000000000a"; // dona
const BIA = "00000000-0000-4000-8000-00000000000b"; // leitora
const CAIO = "00000000-0000-4000-8000-00000000000c"; // editor
const DANI = "00000000-0000-4000-8000-00000000000d"; // entra por convite
const EDU = "00000000-0000-4000-8000-00000000000e"; // sem acesso

const sha256 = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

const LIMIT_REACHED = "PT409";
const RATE_LIMITED = "PT429";
const FORBIDDEN = "42501";
const CHECK_FAILED = "23514";
const FK_VIOLATION = "23503";
const UNIQUE_VIOLATION = "23505";

describeDb("RLS e isolamento", () => {
  const dbName = `triply_test_${Date.now()}_${process.pid}`;
  let admin: pg.Client;
  let db: pg.Client;

  const rows = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) =>
    (await db.query(sql, params)).rows as T[];

  const count = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rowCount ?? 0;

  /** Troca a identidade da sessão, como faz o PostgREST com o JWT. null = anônimo. */
  const as = async (userId: string | null) => {
    await db.query("reset role");
    await db.query("select set_config('request.jwt.claims', $1, true)", [
      userId === null ? "" : JSON.stringify({ sub: userId, role: "authenticated" }),
    ]);
    await db.query(userId === null ? "set local role anon" : "set local role authenticated");
  };

  /** Dono do banco (como o painel do Supabase ou uma tarefa de sistema): prepara cenários. */
  const asAdmin = async () => {
    await db.query("reset role");
    await db.query("select set_config('request.jwt.claims', '', true)");
  };

  const rejects = async (sql: string, params: unknown[], code: string) => {
    await db.query("savepoint attempt");
    try {
      await db.query(sql, params);
    } catch (error) {
      await db.query("rollback to savepoint attempt");
      expect((error as { code?: string }).code).toBe(code);
      return;
    }
    await db.query("release savepoint attempt");
    throw new Error(`esperava erro ${code}: ${sql}`);
  };

  const createTrip = async (owner: string, title = "Polônia") => {
    await as(owner);
    const [trip] = await rows<{ id: string }>(
      `insert into public.trips (owner_id, title, start_date, end_date, base_currency)
       values ($1, $2, '2027-04-12', '2027-04-26', 'BRL') returning id`,
      [owner, title],
    );
    if (!trip) throw new Error("viagem não criada");
    return trip.id;
  };

  /** Ana cria a viagem; Bia lê e Caio edita (como se tivessem aceitado convites). */
  const sharedTrip = async () => {
    const tripId = await createTrip(ANA);
    await asAdmin();
    await rows("insert into public.trip_members (trip_id, user_id, role) values ($1, $2, 'viewer'), ($1, $3, 'editor')", [
      tripId,
      BIA,
      CAIO,
    ]);
    return tripId;
  };

  /**
   * O PostgREST confirma cada pedido numa transação. Aqui os testes rodam dentro de uma transação que nunca
   * confirma: este passo roda na hora as regras adiadas (gasto sem divisão, acerto torto).
   */
  const commit = async () => {
    await db.query("set constraints all immediate");
    await db.query("set constraints all deferred");
  };

  /** Como `rejects`, mas o erro aparece na confirmação (regra adiada). */
  const rejectsAtCommit = async (sql: string, params: unknown[], code: string) => {
    await db.query("savepoint attempt");
    let failure: unknown = null;
    try {
      await db.query(sql, params);
      await db.query("set constraints all immediate");
    } catch (error) {
      failure = error;
    }
    await db.query("rollback to savepoint attempt");
    await db.query("set constraints all deferred");
    if (failure === null) throw new Error(`esperava erro ${code} na confirmação: ${sql}`);
    expect((failure as { code?: string }).code).toBe(code);
  };

  /** Ana, Bia e Caio em "quem viaja" (gravados pela Ana, dona da viagem). */
  const people = async (tripId: string) => {
    await as(ANA);
    const list = await rows<{ id: string; name: string }>(
      "insert into public.trip_participants (trip_id, name, position) values ($1, 'Ana', 0), ($1, 'Bia', 1), ($1, 'Caio', 2) returning id, name",
      [tripId],
    );
    const id = (name: string) => list.find((person) => person.name === name)?.id ?? "";
    return { ana: id("Ana"), bia: id("Bia"), caio: id("Caio") };
  };

  type Expense = {
    expenseId?: string | null;
    version?: number | null;
    kind?: "expense" | "settlement";
    description?: string;
    category?: string;
    spentOn?: string;
    amountMinor?: string;
    currency?: string;
    fxRate?: string;
    paidBy: string;
    split: string[];
  };

  const SAVE_EXPENSE = "select public.save_expense($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) as r";

  /** Padrão: jantar de zł 45,50 a 1,5234 (viagem em BRL). */
  const expenseArgs = (tripId: string, e: Expense) => [
    tripId,
    e.expenseId ?? null,
    e.version ?? null,
    e.kind ?? "expense",
    e.description ?? "Jantar",
    e.category ?? "food",
    e.spentOn ?? "2027-04-13",
    e.amountMinor ?? "4550",
    e.currency ?? "PLN",
    e.fxRate ?? "1.5234",
    e.paidBy,
    e.split,
  ];

  const saveExpense = async (tripId: string, e: Expense) =>
    (await rows<{ r: { status: string; id?: string; version?: number } }>(SAVE_EXPENSE, expenseArgs(tripId, e)))[0]?.r;

  const accept = async (token: string) =>
    (await rows<{ trip_id: string | null }>("select public.accept_trip_invite($1) as trip_id", [token]))[0]?.trip_id;

  beforeAll(async () => {
    admin = new pg.Client({ connectionString: baseUrl });
    await admin.connect();
    await admin.query(`create database ${dbName}`);
    const url = new URL(baseUrl as string);
    url.pathname = `/${dbName}`;
    db = new pg.Client({ connectionString: url.toString() });
    await db.connect();
    await db.query(readFileSync(path.join(root, "supabase/tests/bootstrap.sql"), "utf8"));
    const migrations = path.join(root, "supabase/migrations");
    for (const file of readdirSync(migrations).filter((name) => name.endsWith(".sql")).sort()) {
      await db.query(readFileSync(path.join(migrations, file), "utf8"));
    }
  });

  afterAll(async () => {
    await db?.end();
    await admin?.query(`drop database if exists ${dbName}`);
    await admin?.end();
  });

  beforeEach(async () => {
    await db.query("begin");
    const people: [string, string][] = [
      [ANA, "Ana"],
      [BIA, "Bia"],
      [CAIO, "Caio"],
      [DANI, "Dani"],
      [EDU, "Edu"],
    ];
    for (const [id, name] of people) {
      await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [
        id,
        `${name.toLowerCase()}@exemplo.invalid`,
        JSON.stringify({ full_name: name }),
      ]);
    }
  });

  afterEach(async () => {
    await db.query("rollback");
  });

  it("cria o perfil no cadastro e cada um só vê o próprio", async () => {
    await as(ANA);
    expect(await rows("select id, display_name from public.profiles")).toEqual([{ id: ANA, display_name: "Ana" }]);
    expect(await count("update public.profiles set display_name = 'Outra' where id = $1", [BIA])).toBe(0);
  });

  it("boas-vindas: cada um marca só o próprio perfil", async () => {
    await as(ANA);
    expect(await rows("select onboarded_at from public.profiles")).toEqual([{ onboarded_at: null }]);
    expect(await count("update public.profiles set onboarded_at = now(), display_name = 'Ana B.' where id = $1", [ANA])).toBe(1);
    expect(await count("update public.profiles set onboarded_at = now() where id = $1", [BIA])).toBe(0);
    expect(await rows("select display_name, onboarded_at is not null as done from public.profiles")).toEqual([
      { display_name: "Ana B.", done: true },
    ]);
  });

  it("perfil só aceita fuso e idioma bem formados", async () => {
    await as(ANA);
    expect(await count("update public.profiles set timezone = 'America/Argentina/Buenos_Aires' where id = $1", [ANA])).toBe(1);
    await rejects("update public.profiles set timezone = $2 where id = $1", [ANA, "x".repeat(65)], "23514");
    await rejects("update public.profiles set timezone = $2 where id = $1", [ANA, "UTC'; drop table x"], "23514");
    await rejects("update public.profiles set locale = 'português' where id = $1", [ANA], "23514");
    await rejects("update public.profiles set id = $2 where id = $1", [ANA, EDU], FORBIDDEN);
  });

  it("quem cria vira dono, e quem não é membro não vê nada", async () => {
    const tripId = await createTrip(ANA);
    expect(await rows("select my_role from public.my_trips")).toEqual([{ my_role: "owner" }]);

    await as(EDU);
    expect(await rows("select id from public.trips")).toEqual([]);
    expect(await rows("select * from public.my_trips")).toEqual([]);
    expect(await rows("select * from public.trip_members where trip_id = $1", [tripId])).toEqual([]);
    expect(await rows("select * from public.trip_member_list($1)", [tripId])).toEqual([]);
    expect(await count("update public.trips set title = 'Invadida' where id = $1", [tripId])).toBe(0);
    expect(await count("delete from public.trips where id = $1", [tripId])).toBe(0);
    await rejects("insert into public.trip_participants (trip_id, name) values ($1, 'Intrusa')", [tripId], FORBIDDEN);
  });

  it("ninguém cria viagem em nome de outra pessoa", async () => {
    await as(ANA);
    await rejects("insert into public.trips (owner_id, title) values ($1, 'Falsa')", [BIA], FORBIDDEN);
  });

  it("leitor lê, editor escreve, só o dono administra", async () => {
    const tripId = await sharedTrip();

    await as(BIA);
    expect(await rows("select my_role from public.my_trips")).toEqual([{ my_role: "viewer" }]);
    expect(await count("update public.trips set title = 'Mudou' where id = $1", [tripId])).toBe(0);
    await rejects("insert into public.trip_participants (trip_id, name) values ($1, 'Bia')", [tripId], FORBIDDEN);

    await as(CAIO);
    expect(await rows("update public.trips set title = 'Polônia e Chéquia' where id = $1 and version = 1 returning version", [tripId])).toEqual([
      { version: 2 },
    ]);
    expect(await count("update public.trips set title = 'Atrasado' where id = $1 and version = 1", [tripId])).toBe(0);
    expect(await count("insert into public.trip_participants (trip_id, name) values ($1, 'Caio')", [tripId])).toBe(1);
    await rejects("insert into public.trip_members (trip_id, user_id, role) values ($1, $2, 'viewer')", [tripId, DANI], FORBIDDEN);
    await rejects("update public.trips set status = 'archived' where id = $1", [tripId], FORBIDDEN);

    await as(ANA);
    expect(await count("update public.trips set status = 'archived' where id = $1", [tripId])).toBe(1);
  });

  it("o dono não muda, não é rebaixado nem removido pela API", async () => {
    const tripId = await sharedTrip();
    await as(ANA);
    await rejects("update public.trips set owner_id = $2 where id = $1", [tripId, BIA], FORBIDDEN);
    expect(await count("update public.trip_members set role = 'viewer' where trip_id = $1 and user_id = $2", [tripId, ANA])).toBe(0);
    expect(await count("delete from public.trip_members where trip_id = $1 and user_id = $2", [tripId, ANA])).toBe(0);
    await rejects("insert into public.trip_members (trip_id, user_id, role) values ($1, $2, 'owner')", [tripId, DANI], FORBIDDEN);
  });

  it("a API não altera colunas protegidas nem põe gente na viagem sem convite", async () => {
    const tripId = await sharedTrip();

    await as(CAIO);
    await rejects("update public.trips set deleted_at = now() where id = $1", [tripId], FORBIDDEN);
    await rejects("insert into public.trip_participants (trip_id, name, user_id) values ($1, 'Edu', $2)", [tripId, EDU], FORBIDDEN);

    await as(ANA);
    await rejects("update public.trips set created_at = now() - interval '1 year' where id = $1", [tripId], FORBIDDEN);
    await rejects("update public.trips set version = 99 where id = $1", [tripId], FORBIDDEN);
    await rejects("insert into public.trip_members (trip_id, user_id, role) values ($1, $2, 'viewer')", [tripId, EDU], FORBIDDEN);
    await rejects("insert into public.trips (owner_id, title, created_at) values ($1, 'Antiga', now() - interval '1 day')", [ANA], FORBIDDEN);

    await rows(
      "insert into public.trip_invites (trip_id, role, token_hash, created_by, expires_at) values ($1, 'viewer', $2, $3, now() + interval '1 day')",
      [tripId, sha256("um_convite_qualquer_1234"), ANA],
    );
    await rejects("select token_hash from public.trip_invites", [], FORBIDDEN);
    await rejects("update public.trip_invites set token_hash = $1", [sha256("fraco")], FORBIDDEN);
    await rejects("update public.trip_invites set uses = 0", [], FORBIDDEN);

    // Tirar alguém: o dono marca como removido. Apagar a linha é só para sair por conta própria.
    expect(await count("delete from public.trip_members where trip_id = $1 and user_id = $2", [tripId, BIA])).toBe(0);
    expect(await count("update public.trip_members set status = 'removed' where trip_id = $1 and user_id = $2", [tripId, BIA])).toBe(1);
    await as(CAIO);
    expect(await count("delete from public.trip_members where trip_id = $1 and user_id = $2", [tripId, CAIO])).toBe(1);
  });

  it("membros veem só o nome de exibição uns dos outros", async () => {
    const tripId = await sharedTrip();
    await as(BIA);
    expect(await rows("select display_name, role from public.trip_member_list($1)", [tripId])).toEqual([
      { display_name: "Ana", role: "owner" },
      { display_name: "Caio", role: "editor" },
      { display_name: "Bia", role: "viewer" },
    ]);
    expect(await rows("select id from public.profiles")).toEqual([{ id: BIA }]);
  });

  describe("convites por link", () => {
    const token = "convite_de_teste_bem_longo_123"; // gitleaks:allow (convite fictício, só existe no teste)

    const invite = async (tripId: string, role: "viewer" | "editor", extra = "now() + interval '7 days'", secret = token) => {
      await as(ANA);
      await rows(
        `insert into public.trip_invites (trip_id, role, token_hash, created_by, expires_at) values ($1, $2, $3, $4, ${extra})`,
        [tripId, role, sha256(secret), ANA],
      );
    };

    it("só o dono cria e vê convites", async () => {
      const tripId = await sharedTrip();
      await as(CAIO);
      await rejects(
        "insert into public.trip_invites (trip_id, role, token_hash, created_by, expires_at) values ($1, 'viewer', $2, $3, now() + interval '1 day')",
        [tripId, sha256(token), CAIO],
        FORBIDDEN,
      );
      await invite(tripId, "viewer");
      await as(BIA);
      expect(await rows("select id from public.trip_invites")).toEqual([]);
      await as(ANA);
      expect(await rows("select role, uses from public.trip_invites")).toEqual([{ role: "viewer", uses: 0 }]);
    });

    it("quem tem o link entra com o papel do convite", async () => {
      const tripId = await sharedTrip();
      await invite(tripId, "viewer");
      await as(DANI);
      expect(await accept(token)).toBe(tripId);
      expect(await rows("select my_role from public.my_trips")).toEqual([{ my_role: "viewer" }]);

      await as(CAIO);
      expect(await accept(token)).toBe(tripId);
      expect(await rows("select my_role from public.my_trips")).toEqual([{ my_role: "editor" }]);

      await as(ANA);
      expect(await rows("select uses from public.trip_invites")).toEqual([{ uses: 1 }]);
    });

    it("token errado, revogado ou vencido não funciona", async () => {
      const tripId = await sharedTrip();
      await invite(tripId, "editor", "now() - interval '1 minute'");
      await as(DANI);
      expect(await accept(token)).toBeNull();
      expect(await accept("outro_token_qualquer_123456")).toBeNull();

      await asAdmin();
      await rows("update public.trip_invites set expires_at = now() + interval '1 day'");
      await as(ANA);
      expect(await count("update public.trip_invites set revoked_at = now()")).toBe(1);
      await as(DANI);
      expect(await accept(token)).toBeNull();
      expect(await rows("select * from public.my_trips")).toEqual([]);
    });

    it("quem foi removido só volta com um convite novo", async () => {
      const tripId = await sharedTrip();
      await invite(tripId, "viewer");
      await as(DANI);
      await accept(token);

      await as(ANA);
      expect(await count("update public.trip_members set status = 'removed' where trip_id = $1 and user_id = $2", [tripId, DANI])).toBe(1);
      await as(DANI);
      expect(await accept(token)).toBeNull();

      await asAdmin();
      await rows("delete from public.trip_invites");
      await rows(
        `insert into public.trip_invites (trip_id, role, token_hash, created_by, created_at, expires_at)
         values ($1, 'viewer', $2, $3, now() + interval '1 minute', now() + interval '7 days')`,
        [tripId, sha256(token), ANA],
      );
      await as(DANI);
      expect(await accept(token)).toBe(tripId);
      expect(await rows("select my_role from public.my_trips")).toEqual([{ my_role: "viewer" }]);
    });

    it("bloqueia quem erra muito: 10 convites inválidos travam por 15 minutos", async () => {
      const tripId = await sharedTrip();
      await invite(tripId, "viewer");
      await as(DANI);
      for (let attempt = 1; attempt <= 10; attempt++) {
        expect(await accept(`chute_numero_${attempt}_abcdefghijk`)).toBeNull();
      }
      await rejects("select public.accept_trip_invite($1)", [token], RATE_LIMITED);
      expect(await rows("select * from public.my_trips")).toEqual([]);

      await asAdmin();
      expect(await rows("select count(*)::int as n from private.invite_attempts where user_id = $1", [DANI])).toEqual([{ n: 10 }]);
      await rows("update private.invite_attempts set created_at = now() - interval '16 minutes'");
      await as(DANI);
      expect(await accept(token)).toBe(tripId);
    });

    it("convite respeita o teto de membros e de convites", async () => {
      const tripId = await sharedTrip();
      await asAdmin();
      await rows(
        `with people as (
           insert into auth.users (id, email) select gen_random_uuid(), 'p' || g || '@exemplo.invalid' from generate_series(1, 47) g
           returning id)
         insert into public.trip_members (trip_id, user_id, role) select $1, id, 'viewer' from people`,
        [tripId],
      );
      await invite(tripId, "viewer");
      await as(DANI);
      await rejects("select public.accept_trip_invite($1)", [token], LIMIT_REACHED);

      for (let n = 2; n <= 20; n++) await invite(tripId, "viewer", undefined, `${token}_${n}`);
      await rejects(
        "insert into public.trip_invites (trip_id, role, token_hash, created_by, expires_at) values ($1, 'viewer', $2, $3, now() + interval '1 day')",
        [tripId, sha256("mais_um_convite_123456"), ANA],
        LIMIT_REACHED,
      );
      await rows("update public.trip_invites set revoked_at = now()");
      await rejects(
        "insert into public.trip_invites (trip_id, role, token_hash, created_by, expires_at) values ($1, 'viewer', $2, $3, now() + interval '1 day')",
        [tripId, sha256("mais_um_convite_123456"), ANA],
        RATE_LIMITED,
      );
    });
  });

  it("duplicar cria uma viagem nova, só de quem duplicou", async () => {
    const tripId = await sharedTrip();
    await as(ANA);
    await rows("insert into public.trip_stops (trip_id, name, country_code, position) values ($1, 'Cracóvia', 'PL', 0)", [tripId]);
    await rows(
      "insert into public.itinerary_items (trip_id, local_date, start_time, end_time, title, notes) values ($1, '2027-04-13', '09:00', '11:30', 'Wawel', 'Ingressos no app')",
      [tripId],
    );
    await asAdmin();
    await rows("insert into public.trip_participants (trip_id, name, user_id) values ($1, 'Ana', $2)", [tripId, ANA]);

    await as(BIA);
    const [copy] = await rows<{ id: string }>("select public.duplicate_trip($1, 'Cópia de Polônia') as id", [tripId]);
    expect(await rows("select title, my_role from public.my_trips where id = $1", [copy?.id])).toEqual([
      { title: "Cópia de Polônia", my_role: "owner" },
    ]);
    expect(await rows("select name, country_code from public.trip_stops where trip_id = $1", [copy?.id])).toEqual([
      { name: "Cracóvia", country_code: "PL" },
    ]);
    expect(await rows("select name, user_id from public.trip_participants where trip_id = $1", [copy?.id])).toEqual([
      { name: "Ana", user_id: null },
    ]);
    expect(
      await rows("select local_date::text, start_time::text, end_time::text, title, notes from public.itinerary_items where trip_id = $1", [copy?.id]),
    ).toEqual([{ local_date: "2027-04-13", start_time: "09:00:00", end_time: "11:30:00", title: "Wawel", notes: "Ingressos no app" }]);

    await as(ANA);
    expect(await rows("select id from public.trips where id = $1", [copy?.id])).toEqual([]);
  });

  it("limita itens por viagem e o ritmo de criação", async () => {
    const tripId = await createTrip(ANA);
    await as(ANA);
    await rows("insert into public.trip_participants (trip_id, name) select $1, 'Pessoa ' || g from generate_series(1, 50) g", [tripId]);
    await rejects("insert into public.trip_participants (trip_id, name) values ($1, 'Mais uma')", [tripId], LIMIT_REACHED);
    await rows("insert into public.trip_stops (trip_id, name) select $1, 'Parada ' || g from generate_series(1, 100) g", [tripId]);
    await rejects("insert into public.trip_stops (trip_id, name) values ($1, 'Mais uma')", [tripId], LIMIT_REACHED);

    await as(EDU);
    await rows("insert into public.trips (owner_id, title) select $1, 'Viagem ' || g from generate_series(1, 20) g", [EDU]);
    await rejects("insert into public.trips (owner_id, title) values ($1, 'A vigésima primeira')", [EDU], RATE_LIMITED);

    await asAdmin();
    await rows("delete from public.trips where owner_id = $1", [EDU]);
    await rows(
      "insert into public.trips (owner_id, title, created_at) select $1, 'Antiga ' || g, now() - interval '2 hours' from generate_series(1, 200) g",
      [EDU],
    );
    await as(EDU);
    await rejects("insert into public.trips (owner_id, title) values ($1, 'Passou do teto')", [EDU], LIMIT_REACHED);
  });

  it("registra quem fez o quê, e ninguém lê a auditoria pela API", async () => {
    const tripId = await sharedTrip();
    await as(ANA);
    await rows(
      "insert into public.trip_invites (trip_id, role, token_hash, created_by, expires_at) values ($1, 'viewer', $2, $3, now() + interval '1 day')",
      [tripId, sha256("convite_auditado_123456"), ANA],
    );
    await as(DANI);
    await accept("convite_auditado_123456");
    await accept("convite_que_nao_existe_123");
    await as(ANA);
    await rows("update public.trips set title = 'Polônia 2027' where id = $1", [tripId]);
    await rows("update public.trips set status = 'archived' where id = $1", [tripId]);
    await rejects("select * from private.audit_log", [], FORBIDDEN);

    await asAdmin();
    expect(await rows("select action, actor_id from private.audit_log order by id")).toEqual([
      { action: "trip.created", actor_id: ANA },
      { action: "member.joined", actor_id: null },
      { action: "member.joined", actor_id: null },
      { action: "invite.created", actor_id: ANA },
      { action: "member.joined", actor_id: DANI },
      { action: "invite.failed", actor_id: DANI },
      { action: "trip.updated", actor_id: ANA },
      { action: "trip.archived", actor_id: ANA },
    ]);
    expect(await rows("select details from private.audit_log where action = 'trip.updated'")).toEqual([
      { details: { fields: ["title"] } },
    ]);

    await as(ANA);
    await rows("delete from public.trips where id = $1", [tripId]);
    await asAdmin();
    expect(await rows("select action from private.audit_log where id > (select max(id) - 1 from private.audit_log)")).toEqual([
      { action: "trip.deleted" },
    ]);
    expect(await rows("select count(*)::int as n from private.audit_log where action = 'member.left'")).toEqual([{ n: 0 }]);
  });

  it("anônimo só lê a tabela de moedas", async () => {
    await createTrip(ANA);
    await as(null);
    await rejects("select * from public.trips", [], FORBIDDEN);
    await rejects("select * from public.my_trips", [], FORBIDDEN);
    await rejects("select public.accept_trip_invite('qualquer_token_123456789')", [], FORBIDDEN);
    await rejects("select private.is_trip_member(gen_random_uuid())", [], FORBIDDEN);
    expect(await rows("select code from public.currencies where code = 'PLN'")).toEqual([{ code: "PLN" }]);
  });

  it("a API expõe só o necessário: quatro funções e nenhuma permissão perigosa", async () => {
    await asAdmin();
    const callable = (role: string) =>
      rows<{ name: string }>(
        `select p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and has_function_privilege($1, p.oid, 'execute') order by 1`,
        [role],
      );
    expect(await callable("anon")).toEqual([]);
    expect(await callable("authenticated")).toEqual([
      { name: "accept_trip_invite" },
      { name: "duplicate_trip" },
      { name: "save_expense" },
      { name: "trip_member_list" },
    ]);
    expect(
      await rows(
        `select table_name, privilege_type from information_schema.role_table_grants
         where grantee = 'anon' and table_schema in ('public', 'private') order by 1, 2`,
      ),
    ).toEqual([{ table_name: "currencies", privilege_type: "SELECT" }]);
    expect(
      await rows(
        `select table_name, privilege_type from information_schema.role_table_grants
         where grantee = 'authenticated' and (table_schema = 'private' or privilege_type in ('TRUNCATE', 'REFERENCES', 'TRIGGER'))`,
      ),
    ).toEqual([]);

    await as(ANA);
    await rejects("select private.trip_role_rank('owner')", [], FORBIDDEN);
    await rejects("select private.limit_of('trips_per_hour')", [], FORBIDDEN);
    await rejects("select private.audit('forjado', null, null)", [], FORBIDDEN);
    await rejects("select * from private.invite_attempts", [], FORBIDDEN);
  });

  describe("roteiro", () => {
    const addItem = (tripId: string, title = "Wawel", day = "2027-04-13") =>
      rows<{ id: string; version: number }>(
        "insert into public.itinerary_items (trip_id, local_date, start_time, title) values ($1, $2, '09:00', $3) returning id, version",
        [tripId, day, title],
      );

    it("leitor lê, editor e dono escrevem, e quem não é membro não vê nada", async () => {
      const tripId = await sharedTrip();
      await as(ANA);
      const [mine] = await addItem(tripId);
      await as(CAIO);
      const [his] = await addItem(tripId, "Mina de sal", "2027-04-14");
      expect(await count("update public.itinerary_items set title = 'Castelo de Wawel' where id = $1", [mine?.id])).toBe(1);
      expect(await count("delete from public.itinerary_items where id = $1", [his?.id])).toBe(1);

      await as(BIA);
      expect(await rows("select title from public.itinerary_items")).toEqual([{ title: "Castelo de Wawel" }]);
      await rejects("insert into public.itinerary_items (trip_id, local_date, title) values ($1, '2027-04-13', 'Bia')", [tripId], FORBIDDEN);
      expect(await count("update public.itinerary_items set title = 'Mudou' where id = $1", [mine?.id])).toBe(0);
      expect(await count("delete from public.itinerary_items where id = $1", [mine?.id])).toBe(0);

      await as(EDU);
      expect(await rows("select id from public.itinerary_items")).toEqual([]);
      await rejects("insert into public.itinerary_items (trip_id, local_date, title) values ($1, '2027-04-13', 'Edu')", [tripId], FORBIDDEN);
      expect(await count("delete from public.itinerary_items where id = $1", [mine?.id])).toBe(0);

      await as(null);
      await rejects("select * from public.itinerary_items", [], FORBIDDEN);
    });

    it("salva só sobre a versão atual, e a API não troca a viagem nem a versão", async () => {
      const tripId = await sharedTrip();
      const other = await createTrip(ANA, "Lisboa");
      await as(ANA);
      const [item] = await addItem(tripId);
      expect(item?.version).toBe(1);

      await as(CAIO);
      expect(
        await rows("update public.itinerary_items set start_time = '10:00' where id = $1 and version = 1 returning version", [item?.id]),
      ).toEqual([{ version: 2 }]);
      expect(await count("update public.itinerary_items set start_time = '08:00' where id = $1 and version = 1", [item?.id])).toBe(0);

      await as(ANA);
      await rejects("update public.itinerary_items set trip_id = $2 where id = $1", [item?.id, other], FORBIDDEN);
      await rejects("update public.itinerary_items set version = 99 where id = $1", [item?.id], FORBIDDEN);
      await rejects("update public.itinerary_items set created_at = now() - interval '1 year' where id = $1", [item?.id], FORBIDDEN);
      await rejects(
        "insert into public.itinerary_items (trip_id, local_date, title, version) values ($1, '2027-04-13', 'Forjada', 7)",
        [tripId],
        FORBIDDEN,
      );
      await rejects(
        "insert into public.itinerary_items (id, trip_id, local_date, title) values (gen_random_uuid(), $1, '2027-04-13', 'Com id')",
        [tripId],
        FORBIDDEN,
      );
    });

    it("horário e tamanho dos campos têm regra", async () => {
      const tripId = await createTrip(ANA);
      await as(ANA);
      const insert = "insert into public.itinerary_items (trip_id, local_date, start_time, end_time, title, notes) values ($1, '2027-04-13', $2, $3, $4, $5)";
      await rejects(insert, [tripId, null, "10:00", "Fim sem início", null], CHECK_FAILED);
      await rejects(insert, [tripId, "10:00", "09:00", "Fim antes", null], CHECK_FAILED);
      await rejects(insert, [tripId, "10:00", "10:00", "Fim igual", null], CHECK_FAILED);
      await rejects(insert, [tripId, null, null, "   ", null], CHECK_FAILED);
      await rejects(insert, [tripId, null, null, "a".repeat(121), null], CHECK_FAILED);
      await rejects(insert, [tripId, null, null, "Notas longas", "a".repeat(1001)], CHECK_FAILED);
      expect(await count(insert, [tripId, "10:00", null, "Só início", "a".repeat(1000)])).toBe(1);
      expect(await count(insert, [tripId, null, null, "a".repeat(120), null])).toBe(1);
    });

    it("limita a 500 atividades por viagem", async () => {
      const tripId = await createTrip(ANA);
      await as(ANA);
      await rows(
        "insert into public.itinerary_items (trip_id, local_date, title) select $1, date '2027-04-12' + (g % 15), 'Atividade ' || g from generate_series(1, 500) g",
        [tripId],
      );
      await rejects("insert into public.itinerary_items (trip_id, local_date, title) values ($1, '2027-04-12', 'Mais uma')", [tripId], LIMIT_REACHED);
    });

    it("apagar a viagem leva o roteiro junto", async () => {
      const tripId = await createTrip(ANA);
      await as(ANA);
      await addItem(tripId);
      expect(await count("delete from public.trips where id = $1", [tripId])).toBe(1);
      await asAdmin();
      expect(await rows("select id from public.itinerary_items where trip_id = $1", [tripId])).toEqual([]);
    });
  });

  describe("finanças", () => {
    it("leitor lê, editor e dono lançam, e quem não é membro não vê nada", async () => {
      const tripId = await sharedTrip();
      const p = await people(tripId);
      await as(ANA);
      expect((await saveExpense(tripId, { paidBy: p.ana, split: [p.ana, p.bia] }))?.status).toBe("ok");
      await as(CAIO);
      const train = { description: "Trem", currency: "BRL", fxRate: "1", amountMinor: "9900", paidBy: p.caio, split: [p.caio] };
      expect((await saveExpense(tripId, train))?.status).toBe("ok");
      await commit();

      await as(BIA);
      expect(await rows("select description from public.expenses order by description")).toEqual([
        { description: "Jantar" },
        { description: "Trem" },
      ]);
      expect(await rows("select count(*)::int as n from public.expense_shares")).toEqual([{ n: 3 }]);
      await rejects(SAVE_EXPENSE, expenseArgs(tripId, { paidBy: p.bia, split: [p.bia] }), FORBIDDEN);
      await rejects(
        "insert into public.expenses (trip_id, description, spent_on, amount_minor, currency, fx_rate, paid_by) values ($1, 'Bia', '2027-04-13', 100, 'BRL', 1, $2)",
        [tripId, p.bia],
        FORBIDDEN,
      );
      expect(await count("update public.expenses set description = 'Mudou'")).toBe(0);
      expect(await count("delete from public.expense_shares")).toBe(0);
      expect(await count("delete from public.expenses")).toBe(0);

      await as(EDU);
      expect(await rows("select id from public.expenses")).toEqual([]);
      expect(await rows("select expense_id from public.expense_shares")).toEqual([]);
      await rejects(SAVE_EXPENSE, expenseArgs(tripId, { paidBy: p.ana, split: [p.ana] }), FORBIDDEN);

      await as(null);
      await rejects("select * from public.expenses", [], FORBIDDEN);
      await rejects("select * from public.trip_budgets", [], FORBIDDEN);
      await rejects(SAVE_EXPENSE, expenseArgs(tripId, { paidBy: p.ana, split: [p.ana] }), FORBIDDEN);
    });

    it("converte para a moeda da viagem com o arredondamento do Money", async () => {
      const tripId = await createTrip(ANA);
      const p = await people(tripId);
      const converted = async (amountMinor: string, currency: string, fxRate: string) => {
        const saved = await saveExpense(tripId, { amountMinor, currency, fxRate, paidBy: p.ana, split: [p.ana] });
        return (
          await rows<{ base: string; fx: string }>(
            "select base_amount_minor::text as base, fx_rate::text as fx from public.expenses where id = $1",
            [saved?.id],
          )
        )[0];
      };
      expect(await converted("4550", "PLN", "1.5234")).toEqual({ base: "6931", fx: "1.5234000000" }); // 69,3147
      expect(await converted("1000", "JPY", "0.0365")).toEqual({ base: "3650", fx: "0.0365000000" }); // iene sem centavos
      expect(await converted("1500", "KWD", "18.1234")).toEqual({ base: "2719", fx: "18.1234000000" }); // 3 casas → 2
      expect(await converted("1", "EUR", "0.5")).toEqual({ base: "1", fx: "0.5000000000" }); // meio para longe do zero
      expect(await converted("1234", "BRL", "9.99")).toEqual({ base: "1234", fx: "1.0000000000" }); // moeda da viagem: 1
      await rejects(SAVE_EXPENSE, expenseArgs(tripId, { amountMinor: "1", currency: "JPY", fxRate: "0.0001", paidBy: p.ana, split: [p.ana] }), CHECK_FAILED);
      await rejects(SAVE_EXPENSE, expenseArgs(tripId, { amountMinor: "0", paidBy: p.ana, split: [p.ana] }), CHECK_FAILED);
      await rejects(SAVE_EXPENSE, expenseArgs(tripId, { fxRate: "0", paidBy: p.ana, split: [p.ana] }), CHECK_FAILED);
      await rejects(SAVE_EXPENSE, expenseArgs(tripId, { description: "  ", paidBy: p.ana, split: [p.ana] }), CHECK_FAILED);
      await rejects(SAVE_EXPENSE, expenseArgs(tripId, { category: "luxo", paidBy: p.ana, split: [p.ana] }), CHECK_FAILED);
    });

    it("divide só entre gente da viagem; todo gasto tem divisão; acerto vai de uma pessoa a outra", async () => {
      const tripId = await createTrip(ANA);
      const p = await people(tripId);
      const other = await createTrip(ANA, "Lisboa");
      const [stranger] = await rows<{ id: string }>("insert into public.trip_participants (trip_id, name) values ($1, 'Zé') returning id", [other]);

      await rejects(SAVE_EXPENSE, expenseArgs(tripId, { paidBy: p.ana, split: [stranger?.id ?? ""] }), FK_VIOLATION);
      await rejects(SAVE_EXPENSE, expenseArgs(tripId, { paidBy: stranger?.id ?? "", split: [p.ana] }), FK_VIOLATION);
      await rejects(SAVE_EXPENSE, expenseArgs(tripId, { paidBy: p.ana, split: [] }), CHECK_FAILED);
      // Repetir a pessoa não dobra a parte dela.
      const twice = await saveExpense(tripId, { paidBy: p.ana, split: [p.bia, p.bia] });
      expect(await rows("select participant_id from public.expense_shares where expense_id = $1", [twice?.id])).toEqual([{ participant_id: p.bia }]);
      await commit();

      // Gasto sem divisão, gravado direto pela API, não passa da confirmação.
      await rejectsAtCommit(
        "insert into public.expenses (trip_id, description, spent_on, amount_minor, currency, fx_rate, paid_by) values ($1, 'Sem divisão', '2027-04-13', 100, 'BRL', 1, $2)",
        [tripId, p.ana],
        CHECK_FAILED,
      );
      const settlement = { kind: "settlement" as const, description: "Pagamento", category: "other", currency: "BRL", fxRate: "1", amountMinor: "5000" };
      await rejectsAtCommit(SAVE_EXPENSE, expenseArgs(tripId, { ...settlement, paidBy: p.bia, split: [p.ana, p.caio] }), CHECK_FAILED);
      await rejectsAtCommit(SAVE_EXPENSE, expenseArgs(tripId, { ...settlement, paidBy: p.bia, split: [p.bia] }), CHECK_FAILED);
      expect((await saveExpense(tripId, { ...settlement, paidBy: p.bia, split: [p.ana] }))?.status).toBe("ok");
      await commit();

      // Tirar a última pessoa da divisão também não passa; tirar uma de duas, sim.
      const dinner = await saveExpense(tripId, { paidBy: p.ana, split: [p.ana, p.bia] });
      await commit();
      await rejectsAtCommit("delete from public.expense_shares where expense_id = $1", [dinner?.id], CHECK_FAILED);
      expect(await count("delete from public.expense_shares where expense_id = $1 and participant_id = $2", [dinner?.id, p.bia])).toBe(1);
      await commit();
    });

    it("edita só sobre a versão atual e troca a divisão; a API não muda valor calculado, versão, tipo nem viagem", async () => {
      const tripId = await sharedTrip();
      const other = await createTrip(ANA, "Lisboa");
      const p = await people(tripId);
      await as(ANA);
      const created = await saveExpense(tripId, { paidBy: p.ana, split: [p.ana, p.bia, p.caio] });
      expect(created).toMatchObject({ status: "ok", version: 1 });
      await commit();

      await as(CAIO);
      const edit = { expenseId: created?.id, amountMinor: "10000", currency: "BRL", fxRate: "1" };
      expect(await saveExpense(tripId, { ...edit, version: 1, paidBy: p.caio, split: [p.caio, p.bia] })).toEqual({
        status: "ok",
        id: created?.id,
        version: 2,
      });
      await commit();
      expect(
        await rows("select participant_id from public.expense_shares where expense_id = $1 order by participant_id", [created?.id]),
      ).toEqual([p.bia, p.caio].sort().map((id) => ({ participant_id: id })));
      expect(await rows("select base_amount_minor::text as base, paid_by from public.expenses where id = $1", [created?.id])).toEqual([
        { base: "10000", paid_by: p.caio },
      ]);
      expect(await saveExpense(tripId, { ...edit, version: 1, paidBy: p.ana, split: [p.ana] })).toEqual({ status: "conflict" });
      expect(
        await saveExpense(tripId, { ...edit, expenseId: "00000000-0000-4000-8000-000000000999", version: 1, paidBy: p.ana, split: [p.ana] }),
      ).toEqual({ status: "not_found" });
      expect(await saveExpense(tripId, { ...edit, version: 2, kind: "settlement", paidBy: p.ana, split: [p.bia] })).toEqual({ status: "conflict" });

      await as(ANA);
      await rejects("update public.expenses set base_amount_minor = 1 where id = $1", [created?.id], FORBIDDEN);
      await rejects("update public.expenses set version = 99 where id = $1", [created?.id], FORBIDDEN);
      await rejects("update public.expenses set trip_id = $2 where id = $1", [created?.id, other], FORBIDDEN);
      await rejects("update public.expenses set kind = 'settlement' where id = $1", [created?.id], FORBIDDEN);
      await rejects("update public.expense_shares set participant_id = $2 where expense_id = $1", [created?.id, p.ana], FORBIDDEN);
      await rejects(
        "insert into public.expenses (trip_id, description, spent_on, amount_minor, currency, fx_rate, paid_by, base_amount_minor) values ($1, 'Forjado', '2027-04-13', 100, 'BRL', 1, $2, 1)",
        [tripId, p.ana],
        FORBIDDEN,
      );
      // Mudança direta pela API (sem a função) também passa pela conversão do banco.
      expect(
        await rows(
          "update public.expenses set amount_minor = 2000, currency = 'PLN', fx_rate = 2 where id = $1 returning base_amount_minor::text as base, version",
          [created?.id],
        ),
      ).toEqual([{ base: "4000", version: 3 }]);
    });

    it("quem está num gasto não sai de quem viaja; sem o gasto, sai", async () => {
      const tripId = await createTrip(ANA);
      const p = await people(tripId);
      const dinner = await saveExpense(tripId, { paidBy: p.ana, split: [p.ana, p.bia] });
      await commit();
      await rejects("delete from public.trip_participants where id = $1", [p.bia], FK_VIOLATION);
      await rejects("delete from public.trip_participants where id = $1", [p.ana], FK_VIOLATION);
      expect(await count("delete from public.trip_participants where id = $1", [p.caio])).toBe(1);
      expect(await count("delete from public.expenses where id = $1", [dinner?.id])).toBe(1);
      await commit();
      expect(await count("delete from public.trip_participants where id = $1", [p.bia])).toBe(1);
    });

    it("a moeda da viagem não muda depois de gastos ou orçamento", async () => {
      const tripId = await createTrip(ANA);
      const p = await people(tripId);
      await as(ANA);
      expect(await count("update public.trips set base_currency = 'EUR' where id = $1", [tripId])).toBe(1);
      expect(await count("update public.trips set base_currency = 'BRL' where id = $1", [tripId])).toBe(1);
      const dinner = await saveExpense(tripId, { paidBy: p.ana, split: [p.ana] });
      await commit();
      await rejects("update public.trips set base_currency = 'EUR' where id = $1", [tripId], CHECK_FAILED);
      expect(await count("update public.trips set title = 'Polônia 2027', base_currency = 'BRL' where id = $1", [tripId])).toBe(1);

      await rows("delete from public.expenses where id = $1", [dinner?.id]);
      await rows("insert into public.trip_budgets (trip_id, amount_minor) values ($1, 500000)", [tripId]);
      await rejects("update public.trips set base_currency = 'EUR' where id = $1", [tripId], CHECK_FAILED);
      await rows("delete from public.trip_budgets where trip_id = $1", [tripId]);
      expect(await count("update public.trips set base_currency = 'EUR' where id = $1", [tripId])).toBe(1);
    });

    it("orçamento: um por viagem, editor muda sobre a versão atual, leitor só lê", async () => {
      const tripId = await sharedTrip();
      await as(CAIO);
      expect(await rows("insert into public.trip_budgets (trip_id, amount_minor) values ($1, 800000) returning version", [tripId])).toEqual([
        { version: 1 },
      ]);
      await rejects("insert into public.trip_budgets (trip_id, amount_minor) values ($1, 900000)", [tripId], UNIQUE_VIOLATION);
      expect(
        await rows("update public.trip_budgets set amount_minor = 900000 where trip_id = $1 and version = 1 returning version", [tripId]),
      ).toEqual([{ version: 2 }]);
      expect(await count("update public.trip_budgets set amount_minor = 1 where trip_id = $1 and version = 1", [tripId])).toBe(0);
      await rejects("update public.trip_budgets set amount_minor = 0 where trip_id = $1", [tripId], CHECK_FAILED);
      await rejects("update public.trip_budgets set version = 9 where trip_id = $1", [tripId], FORBIDDEN);

      await as(BIA);
      expect(await rows("select amount_minor::text as amount from public.trip_budgets")).toEqual([{ amount: "900000" }]);
      expect(await count("update public.trip_budgets set amount_minor = 1")).toBe(0);
      expect(await count("delete from public.trip_budgets")).toBe(0);

      await as(EDU);
      expect(await rows("select trip_id from public.trip_budgets")).toEqual([]);
      await rejects("insert into public.trip_budgets (trip_id, amount_minor) values ($1, 1)", [tripId], FORBIDDEN);
    });

    it("limita a 1000 lançamentos por viagem", async () => {
      const tripId = await createTrip(ANA);
      const p = await people(tripId);
      await as(ANA);
      await rows(
        "insert into public.expenses (trip_id, description, spent_on, amount_minor, currency, fx_rate, paid_by) select $1, 'Gasto ' || g, '2027-04-13', 100, 'BRL', 1, $2 from generate_series(1, 1000) g",
        [tripId, p.ana],
      );
      await rejects(SAVE_EXPENSE, expenseArgs(tripId, { paidBy: p.ana, split: [p.ana] }), LIMIT_REACHED);
    });

    it("apagar a viagem leva gastos, divisões e orçamento; duplicar leva só o orçamento", async () => {
      const tripId = await createTrip(ANA);
      const p = await people(tripId);
      await saveExpense(tripId, { paidBy: p.ana, split: [p.ana, p.bia] });
      await rows("insert into public.trip_budgets (trip_id, amount_minor) values ($1, 500000)", [tripId]);
      await commit();

      const [copy] = await rows<{ id: string }>("select public.duplicate_trip($1, 'Cópia de Polônia') as id", [tripId]);
      expect(await rows("select amount_minor::text as amount from public.trip_budgets where trip_id = $1", [copy?.id])).toEqual([
        { amount: "500000" },
      ]);
      expect(await rows("select id from public.expenses where trip_id = $1", [copy?.id])).toEqual([]);

      expect(await count("delete from public.trips where id = $1", [tripId])).toBe(1);
      await commit();
      await asAdmin();
      for (const table of ["expenses", "expense_shares", "trip_budgets"]) {
        expect(await rows(`select 1 from public.${table} where trip_id = $1`, [tripId])).toEqual([]);
      }
    });
  });

  /**
   * Apagar a conta (LGPD, art. 18, VI). O app chama auth.admin.deleteUser, e o painel do Supabase faz o mesmo:
   * os dois apagam a linha de auth.users. Aqui o teste apaga direto, como faz o servidor do Supabase.
   */
  describe("apagar a conta", () => {
    /** Ana: dona de T1 (com Bia e Caio), editora em T2 da Bia e ligada a uma pessoa de "quem viaja" em T2. */
    const scenario = async () => {
      const t1 = await sharedTrip();
      await as(ANA);
      await rows("insert into public.trip_stops (trip_id, name, country_code) values ($1, 'Cracóvia', 'PL')", [t1]);
      const [ana] = await rows<{ id: string }>("insert into public.trip_participants (trip_id, name) values ($1, 'Ana') returning id", [t1]);
      await rows("insert into public.itinerary_items (trip_id, local_date, title) values ($1, '2027-04-13', 'Wawel')", [t1]);
      await saveExpense(t1, { paidBy: ana?.id ?? "", split: [ana?.id ?? ""] });
      await rows("insert into public.trip_budgets (trip_id, amount_minor) values ($1, 500000)", [t1]);
      await rows(
        "insert into public.trip_invites (trip_id, role, token_hash, created_by, expires_at) values ($1, 'viewer', $2, $3, now() + interval '1 day')",
        [t1, sha256("convite_da_ana_123456789"), ANA],
      );
      await accept("convite_errado_da_ana_123");

      const t2 = await createTrip(BIA, "Lisboa");
      await asAdmin();
      await rows("insert into public.trip_members (trip_id, user_id, role) values ($1, $2, 'editor')", [t2, ANA]);
      const [person] = await rows<{ id: string }>(
        "insert into public.trip_participants (trip_id, name, user_id) values ($1, 'Ana Souza', $2) returning id",
        [t2, ANA],
      );
      if (!person) throw new Error("pessoa não criada");
      await as(ANA);
      await rows("update public.trips set title = 'Lisboa 2027' where id = $1", [t2]);
      const lunch = { description: "Almoço", currency: "EUR", fxRate: "6.4", amountMinor: "2000", paidBy: person.id, split: [person.id] };
      const expense = await saveExpense(t2, lunch);
      await commit();
      return { t1, t2, personId: person.id, expenseId: expense?.id };
    };

    const deleteAccount = async (userId: string) => {
      await asAdmin();
      await rows("delete from auth.users where id = $1", [userId]);
    };

    it("leva o perfil e as viagens que a pessoa criou, também para os outros membros", async () => {
      const { t1 } = await scenario();
      await deleteAccount(ANA);

      expect(await rows("select id from public.profiles where id = $1", [ANA])).toEqual([]);
      for (const table of [
        "trips",
        "trip_members",
        "trip_stops",
        "trip_participants",
        "trip_invites",
        "itinerary_items",
        "expenses",
        "expense_shares",
        "trip_budgets",
      ]) {
        const column = table === "trips" ? "id" : "trip_id";
        expect(await rows(`select 1 from public.${table} where ${column} = $1`, [t1])).toEqual([]);
      }
      await as(BIA);
      expect(await rows("select title from public.my_trips order by title")).toEqual([{ title: "Lisboa 2027" }]);
      await as(CAIO);
      expect(await rows("select id from public.my_trips")).toEqual([]);
    });

    it("nas viagens dos outros, a pessoa sai e o nome digitado fica sem vínculo", async () => {
      const { t2, personId, expenseId } = await scenario();
      await deleteAccount(ANA);
      await commit();

      await as(BIA);
      expect(await rows("select user_id, role from public.trip_members where trip_id = $1", [t2])).toEqual([
        { user_id: BIA, role: "owner" },
      ]);
      expect(await rows("select id, name, user_id from public.trip_participants where trip_id = $1", [t2])).toEqual([
        { id: personId, name: "Ana Souza", user_id: null },
      ]);
      expect(await rows("select title from public.trips where id = $1", [t2])).toEqual([{ title: "Lisboa 2027" }]);
      // O gasto que a "Ana Souza" pagou continua na conta do grupo.
      expect(await rows("select id, paid_by from public.expenses where trip_id = $1", [t2])).toEqual([{ id: expenseId, paid_by: personId }]);
    });

    it("a auditoria deixa de apontar para a pessoa, e as tentativas de convite somem", async () => {
      await scenario();
      await asAdmin();
      const before = await rows<{ n: number }>("select count(*)::int as n from private.audit_log");
      await deleteAccount(ANA);

      expect(
        await rows("select count(*)::int as n from private.audit_log where actor_id = $1 or entity_id = $1", [ANA]),
      ).toEqual([{ n: 0 }]);
      // A exclusão não cria linhas novas (nem "saiu da viagem"); as dos outros ficam.
      expect(await rows("select count(*)::int as n from private.audit_log")).toEqual(before);
      expect(await rows("select count(*)::int as n from private.audit_log where action = 'member.left'")).toEqual([{ n: 0 }]);
      expect(await rows("select count(*)::int as n from private.audit_log where actor_id = $1", [BIA])).toEqual([{ n: 1 }]);
      expect(await rows("select count(*)::int as n from private.invite_attempts where user_id = $1", [ANA])).toEqual([{ n: 0 }]);
    });

    it("não mexe nas outras contas, e ninguém apaga conta pela API", async () => {
      await scenario();
      await as(ANA);
      await rejects("delete from auth.users where id = $1", [BIA], FORBIDDEN);
      await rejects("select private.handle_deleted_user()", [], FORBIDDEN);
      await deleteAccount(ANA);

      expect(await rows("select id from public.profiles where id in ($1, $2) order by id", [BIA, CAIO])).toEqual([
        { id: BIA },
        { id: CAIO },
      ]);
      await as(BIA);
      expect(await rows("select count(*)::int as n from public.my_trips")).toEqual([{ n: 1 }]);
    });

    it("o perfil não guarda a cidade de casa (coleta mínima)", async () => {
      await asAdmin();
      expect(
        await rows("select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'home_city'"),
      ).toEqual([]);
    });
  });
});
