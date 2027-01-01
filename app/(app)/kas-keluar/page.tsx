import { redirect } from "next/navigation";
import { listFinanceEntries } from "@/lib/db";
import { getSessionPermissions } from "@/lib/app-user";
import { PageHeader } from "@/components/ui";
import { KasKeluarClient } from "./kas-keluar-client";

export const metadata = { title: "Buku Kas Keluar" };

export default async function KasKeluarPage() {
  const permissions = await getSessionPermissions();
  if (!permissions.canViewFinance) redirect("/dashboard");

  const entries = await listFinanceEntries();

  return (
    <div>
      <PageHeader
        title="Buku Kas Keluar"
        description="Catatan pengeluaran uang per bulan. Entri di sini otomatis tersinkron dengan modul Keuangan (bertipe keluar)."
      />
      <KasKeluarClient
        entries={entries}
        canMutate={permissions.canMutateFinance}
      />
    </div>
  );
}
