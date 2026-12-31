import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "core",
          include: ["packages/core/test/**/*.test.ts"],
          environment: "node",
        },
      },
      {
        // Regras de segurança do app web que não dependem do Next (redirecionamento, proxy, log).
        test: {
          name: "web",
          include: ["apps/web/test/**/*.test.ts"],
          environment: "node",
        },
      },
      {
        // Precisa de TEST_DATABASE_URL (Postgres local via scripts/db-local.sh ou serviço do CI).
        test: {
          name: "db",
          include: ["supabase/tests/**/*.test.ts"],
          environment: "node",
          fileParallelism: false,
          testTimeout: 30_000,
          hookTimeout: 60_000,
        },
      },
    ],
  },
});
