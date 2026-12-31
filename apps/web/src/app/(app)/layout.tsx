import type { ReactNode } from "react";
import { BottomNav } from "@/components/bottom-nav";
import { requireSession } from "@/server/session";

export default async function AppLayout({ children }: { children: ReactNode }) {
  await requireSession();
  return (
    <div className="min-h-dvh pb-[calc(104px+env(safe-area-inset-bottom))]">
      <main className="mx-auto flex w-full max-w-[640px] flex-col gap-5 px-5 pt-5">{children}</main>
      <BottomNav />
    </div>
  );
}
