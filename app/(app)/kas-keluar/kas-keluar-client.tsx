"use client";

import { useMemo, useState } from "react";
import { FINANCE_TABS, PAYMENT_METHOD_LABELS, type FinanceTabKey, type PaymentMethodKey } from "@/lib/constants";
import { formatRp } from "@/lib/bagi-hasil";
import type { FinanceEntry } from "@/lib/types";
import { EmptyState } from "@/components/ui";
import { format } from "date-fns";
import { id as localeId } from "date-fns/locale";

const CATEGORY_LABELS = Object.fromEntries(
  FINANCE_TABS.map((t) => [t.key, t.label]),
) as Record<FinanceTabKey, string>;

const CATEGORY_ACCENTS = [
  "orange",
  "pink",
  "violet",
  "cyan",
  "brand",
  "green",
] as const;

function inMonth(iso: string, monthValue: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  return format(d, "yyyy-MM") === monthValue;
}

export function KasKeluarClient({ entries }: { entries: FinanceEntry[] }) {
  const [monthFilter, setMonthFilter] = useState(() =>
    format(new Date(), "yyyy-MM"),
  );
  const [allMonths, setAllMonths] = useState(false);
  const [query, setQuery] = useState("");

  const keluar = useMemo(
    () => entries.filter((e) => e.type === "keluar"),
    [entries],
  );

  const monthLabel = useMemo(() => {
    if (allMonths) return "Semua bulan";
    const [y, m] = monthFilter.split("-").map(Number);
    if (!y || !m) return monthFilter;
    return format(new Date(y, m - 1, 1), "MMM yyyy", { locale: localeId });
  }, [allMonths, monthFilter]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return keluar
      .filter((e) => (allMonths ? true : inMonth(e.occurredAt, monthFilter)))
      .filter((e) => {
        if (!q) return true;
        return [
          e.description,
          e.reference,
          CATEGORY_LABELS[e.category as FinanceTabKey] ?? e.category,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(q);
      })
      .sort(
        (a, b) =>
          new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime(),
      );
  }, [keluar, monthFilter, allMonths, query]);

  const total = filtered.reduce((sum, e) => sum + e.amount, 0);
  const average = filtered.length > 0 ? Math.round(total / filtered.length) : 0;

  const categoryStats = useMemo(() => {
    return FINANCE_TABS.map((item, idx) => {
      const rows = filtered.filter((e) => e.category === item.key);
      return {
        key: item.key,
        label: item.label,
        count: rows.length,
        total: rows.reduce((s, e) => s + e.amount, 0),
        accent: CATEGORY_ACCENTS[idx % CATEGORY_ACCENTS.length],
      };
    }).filter((s) => s.count > 0);
  }, [filtered]);

  return (
    <div className="space-y-4 md:space-y-5">
      <div className="grid gap-3 grid-cols-1 sm:grid-cols-3">
        <div className="panel kpi-card kpi-accent-pink p-4">
          <p className="relative z-[1] text-xs font-bold uppercase tracking-[0.12em] text-[var(--muted)]">
            Total Pengeluaran
          </p>
          <p className="relative z-[1] mt-2 text-xl font-bold break-words text-[var(--text)]">
            {formatRp(total)}
          </p>
          <p className="relative z-[1] mt-1 text-xs text-[var(--muted)]">
            {monthLabel}
          </p>
        </div>
        <div className="panel kpi-card kpi-accent-orange p-4">
          <p className="relative z-[1] text-xs font-bold uppercase tracking-[0.12em] text-[var(--muted)]">
            Jumlah Catatan
          </p>
          <p className="relative z-[1] mt-2 text-xl font-bold break-words text-[var(--text)]">
            {filtered.length}
          </p>
          <p className="relative z-[1] mt-1 text-xs text-[var(--muted)]">
            transaksi keluar · {monthLabel}
          </p>
        </div>
        <div className="panel kpi-card kpi-accent-violet p-4">
          <p className="relative z-[1] text-xs font-bold uppercase tracking-[0.12em] text-[var(--muted)]">
            Rata-rata
          </p>
          <p className="relative z-[1] mt-2 text-xl font-bold break-words text-[var(--text)]">
            {formatRp(average)}
          </p>
          <p className="relative z-[1] mt-1 text-xs text-[var(--muted)]">
            per transaksi
          </p>
        </div>
      </div>

      {categoryStats.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {categoryStats.map((stat) => (
            <div
              key={stat.key}
              className={`panel kpi-card kpi-accent-${stat.accent} p-4`}
            >
              <p className="relative z-[1] text-xs font-bold uppercase tracking-[0.12em] text-[var(--muted)]">
                {stat.label}
              </p>
              <p className="relative z-[1] mt-2 text-xl font-bold break-words text-[var(--text)]">
                {formatRp(stat.total)}
              </p>
              <p className="relative z-[1] mt-1 text-xs text-[var(--muted)]">
                {stat.count} catatan
              </p>
            </div>
          ))}
        </div>
      ) : null}

      <div className="grid gap-3 lg:grid-cols-[0.9fr_1.4fr]">
        <div>
          <label className="label" htmlFor="kas-month">
            Bulan pengeluaran
          </label>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              id="kas-month"
              className="input"
              type="month"
              value={monthFilter}
              disabled={allMonths}
              onChange={(e) => {
                setAllMonths(false);
                setMonthFilter(e.target.value);
              }}
            />
            <button
              type="button"
              className={`tab-chip shrink-0 ${allMonths ? "tab-chip-active" : ""}`}
              onClick={() => setAllMonths((v) => !v)}
              aria-pressed={allMonths}
            >
              Semua bulan
            </button>
          </div>
        </div>
        <div>
          <label className="label" htmlFor="kas-search">
            Cari
          </label>
          <input
            id="kas-search"
            className="input"
            placeholder="Deskripsi, referensi, jenis..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      <div className="space-y-3 lg:hidden">
        {filtered.map((entry) => (
          <article key={entry.id} className="panel p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-medium leading-snug text-[var(--text)]">
                  {entry.description}
                </h3>
                <p className="mt-1 text-xs text-[var(--muted)]">
                  {entry.reference ?? "Tanpa referensi"}
                </p>
              </div>
              <span className="badge badge-muted shrink-0">
                {CATEGORY_LABELS[entry.category as FinanceTabKey] ??
                  entry.category}
              </span>
            </div>

            <p className="mt-3 text-lg font-semibold text-[var(--text)]">
              {formatRp(entry.amount)}
            </p>
            <dl className="detail-grid mt-3">
              <div>
                <dt>Metode</dt>
                <dd>
                  {PAYMENT_METHOD_LABELS[
                    entry.paymentMethod as PaymentMethodKey
                  ] ?? entry.paymentMethod}
                </dd>
              </div>
              <div>
                <dt>Tgl transaksi</dt>
                <dd>{new Date(entry.occurredAt).toLocaleDateString("id-ID")}</dd>
              </div>
              {entry.paymentMethod === "gabungan" ? (
                <div className="sm:col-span-2">
                  <dt>Rincian</dt>
                  <dd>
                    Tunai {formatRp(entry.amountTunai)} · Transfer{" "}
                    {formatRp(entry.amountTransfer)}
                  </dd>
                </div>
              ) : null}
            </dl>
          </article>
        ))}
        {filtered.length === 0 ? (
          <EmptyState message="Belum ada catatan pengeluaran di periode ini." />
        ) : null}
      </div>

      <div className="panel hidden overflow-hidden lg:block">
        <div className="table-scroll">
          <table className="min-w-[880px] w-full text-left text-sm">
            <thead className="border-b border-[var(--border)] text-[var(--muted)]">
              <tr>
                <th className="px-4 py-3 font-medium">Tgl Transaksi</th>
                <th className="px-4 py-3 font-medium">Jenis keuangan</th>
                <th className="px-4 py-3 font-medium">Deskripsi</th>
                <th className="px-4 py-3 font-medium">Metode</th>
                <th className="px-4 py-3 font-medium">Nominal</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((entry) => (
                <tr key={entry.id} className="border-b border-[var(--border)]/70">
                  <td className="px-4 py-3">
                    {new Date(entry.occurredAt).toLocaleDateString("id-ID")}
                  </td>
                  <td className="px-4 py-3">
                    <span className="badge badge-muted">
                      {CATEGORY_LABELS[entry.category as FinanceTabKey] ??
                        entry.category}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-[var(--text)]">
                      {entry.description}
                    </div>
                    <div className="text-xs text-[var(--muted)]">
                      {entry.reference ?? "-"}
                      {entry.paymentMethod === "gabungan"
                        ? ` · Tunai ${formatRp(entry.amountTunai)} / Transfer ${formatRp(entry.amountTransfer)}`
                        : ""}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="badge badge-muted">
                      {PAYMENT_METHOD_LABELS[
                        entry.paymentMethod as PaymentMethodKey
                      ] ?? entry.paymentMethod}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-semibold text-[var(--text)]">
                    {formatRp(entry.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {filtered.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-[var(--muted)]">
            Belum ada catatan pengeluaran di periode ini.
          </p>
        ) : null}
      </div>
    </div>
  );
}
