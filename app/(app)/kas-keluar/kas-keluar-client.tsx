"use client";

import { useMemo, useState, useTransition } from "react";
import { FINANCE_TABS, PAYMENT_METHODS, PAYMENT_METHOD_LABELS, type FinanceTabKey, type PaymentMethodKey } from "@/lib/constants";
import { formatRp } from "@/lib/bagi-hasil";
import type { FinanceEntry } from "@/lib/types";
import { EmptyState } from "@/components/ui";
import { NumberInput } from "@/components/number-input";
import {
  createKasKeluarEntry,
  updateKasKeluarEntry,
  deleteKasKeluarEntry,
} from "./actions";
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

function toDateInput(value?: string | null) {
  if (!value) return new Date().toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

function inMonth(iso: string, monthValue: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  return format(d, "yyyy-MM") === monthValue;
}

export function KasKeluarClient({
  entries,
  canMutate,
}: {
  entries: FinanceEntry[];
  canMutate: boolean;
}) {
  const [monthFilter, setMonthFilter] = useState(() =>
    format(new Date(), "yyyy-MM"),
  );
  const [allMonths, setAllMonths] = useState(false);
  const [query, setQuery] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<FinanceEntry | null>(null);
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethodKey>("tunai");
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState("");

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

  const today = new Date().toISOString().slice(0, 10);

  function openCreate() {
    setEditing(null);
    setPaymentMethod("tunai");
    setFormError("");
    setShowForm(true);
  }

  function openEdit(entry: FinanceEntry) {
    setEditing(entry);
    setPaymentMethod(entry.paymentMethod as PaymentMethodKey);
    setFormError("");
    setShowForm(true);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function closeForm() {
    setShowForm(false);
    setEditing(null);
    setPaymentMethod("tunai");
    setFormError("");
  }

  function handleDelete(entry: FinanceEntry) {
    if (
      !confirm(
        `Hapus pengeluaran "${entry.description}"? Tindakan ini tidak bisa dibatalkan.`,
      )
    ) {
      return;
    }
    startTransition(() => deleteKasKeluarEntry(entry.id));
  }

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

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-[var(--muted)]">
          {filtered.length} catatan pengeluaran · {monthLabel}
        </p>
        {canMutate ? (
          <button
            type="button"
            className="btn btn-primary w-full sm:w-auto"
            onClick={() => (showForm && !editing ? closeForm() : openCreate())}
          >
            {showForm && !editing ? "Tutup Form" : "Tambah Pengeluaran"}
          </button>
        ) : (
          <p className="text-sm text-[var(--muted)]">Mode lihat saja</p>
        )}
      </div>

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

      {showForm && canMutate ? (
        <form
          key={editing?.id ?? "new"}
          className="panel space-y-5 p-4 md:p-6"
          action={(fd) => {
            setFormError("");
            startTransition(async () => {
              try {
                if (editing) await updateKasKeluarEntry(fd);
                else await createKasKeluarEntry(fd);
                closeForm();
              } catch (e) {
                setFormError(
                  e instanceof Error ? e.message : "Gagal menyimpan pengeluaran",
                );
              }
            });
          }}
        >
          {editing ? <input type="hidden" name="id" value={editing.id} /> : null}

          <div className="flex items-center justify-between gap-3">
            <h3 className="text-lg font-semibold text-[var(--text)]">
              {editing ? "Edit Pengeluaran" : "Tambah Pengeluaran"}
            </h3>
            {editing ? <span className="badge">Mode edit</span> : null}
          </div>

          <section className="form-section">
            <h3 className="form-section-title">Detail Pengeluaran</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label">Jenis Pengeluaran</label>
                <select
                  className="input"
                  name="category"
                  defaultValue={editing?.category ?? "belanja"}
                >
                  {FINANCE_TABS.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Metode Bayar</label>
                <select
                  className="input"
                  name="paymentMethod"
                  value={paymentMethod}
                  onChange={(e) =>
                    setPaymentMethod(e.target.value as PaymentMethodKey)
                  }
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m.key} value={m.key}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="label">Deskripsi</label>
                <input
                  className="input"
                  name="description"
                  required
                  defaultValue={editing?.description ?? ""}
                />
              </div>
              <div>
                <label className="label">Referensi / No. Bukti</label>
                <input
                  className="input"
                  name="reference"
                  placeholder="Opsional"
                  defaultValue={editing?.reference ?? ""}
                />
              </div>
              {paymentMethod !== "gabungan" ? (
                <div>
                  <label className="label">Nominal (Rp)</label>
                  <NumberInput
                    name="amount"
                    required
                    defaultValue={editing?.amount ?? ""}
                  />
                </div>
              ) : null}
            </div>
          </section>

          {paymentMethod === "gabungan" ? (
            <section className="form-section">
              <h3 className="form-section-title">Rincian Gabungan</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label">Nominal Tunai (Rp)</label>
                  <NumberInput
                    name="amountTunai"
                    required
                    defaultValue={editing?.amountTunai ?? 0}
                  />
                </div>
                <div>
                  <label className="label">Nominal Transfer (Rp)</label>
                  <NumberInput
                    name="amountTransfer"
                    required
                    defaultValue={editing?.amountTransfer ?? 0}
                  />
                </div>
              </div>
              <p className="mt-2 text-xs text-[var(--muted)]">
                Total otomatis = tunai + transfer
              </p>
            </section>
          ) : null}

          <section className="form-section">
            <h3 className="form-section-title">Tanggal</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label">Tanggal Pengeluaran</label>
                <input
                  className="input"
                  name="occurredAt"
                  type="date"
                  defaultValue={toDateInput(editing?.occurredAt) || today}
                  required
                />
              </div>
              <div>
                <label className="label">Tanggal Input</label>
                <input
                  className="input"
                  name="inputAt"
                  type="date"
                  defaultValue={toDateInput(editing?.inputAt) || today}
                  required
                />
              </div>
            </div>
          </section>

          {formError ? (
            <p className="text-sm text-[var(--danger)]">{formError}</p>
          ) : null}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              className="btn btn-ghost w-full sm:w-auto"
              onClick={closeForm}
            >
              Batal
            </button>
            <button className="btn btn-primary w-full sm:w-auto" disabled={pending}>
              {pending
                ? "Menyimpan..."
                : editing
                  ? "Update Pengeluaran"
                  : "Simpan Pengeluaran"}
            </button>
          </div>
        </form>
      ) : null}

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

            {canMutate ? (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  className="btn btn-primary"
                  type="button"
                  disabled={pending}
                  onClick={() => openEdit(entry)}
                >
                  Edit
                </button>
                <button
                  className="btn btn-ghost"
                  type="button"
                  disabled={pending}
                  onClick={() => handleDelete(entry)}
                >
                  Hapus
                </button>
              </div>
            ) : null}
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
                {canMutate ? (
                  <th className="px-4 py-3 font-medium">Aksi</th>
                ) : null}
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
                  {canMutate ? (
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        <button
                          className="btn btn-primary"
                          type="button"
                          disabled={pending}
                          onClick={() => openEdit(entry)}
                        >
                          Edit
                        </button>
                        <button
                          className="btn btn-ghost"
                          type="button"
                          disabled={pending}
                          onClick={() => handleDelete(entry)}
                        >
                          Hapus
                        </button>
                      </div>
                    </td>
                  ) : null}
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
