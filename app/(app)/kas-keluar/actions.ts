"use server";

import { revalidatePath } from "next/cache";
import { createFinance, deleteFinance, updateFinance } from "@/lib/db";
import type { FinanceCategory, PaymentMethod } from "@/lib/types";
import { parseThousands } from "@/lib/number-format";
import { requireFinanceMutate } from "@/lib/app-user";

function parseDate(value: FormDataEntryValue | null, fallback = new Date()) {
  const raw = String(value ?? "").trim();
  if (!raw) return fallback.toISOString();
  const date = new Date(raw);
  return Number.isNaN(date.getTime())
    ? fallback.toISOString()
    : date.toISOString();
}

function parseAmount(value: FormDataEntryValue | null) {
  return parseThousands(String(value ?? ""));
}

/** Buku Kas Keluar hanya mencatat pengeluaran, jadi type selalu "keluar". */
function parseKasKeluarForm(formData: FormData) {
  const category = String(formData.get("category") ?? "belanja") as FinanceCategory;
  const paymentMethod = String(
    formData.get("paymentMethod") ?? "tunai",
  ) as PaymentMethod;
  const description = String(formData.get("description") ?? "").trim();
  const reference = String(formData.get("reference") ?? "").trim() || null;
  const occurredAt = parseDate(formData.get("occurredAt"));
  const inputAt = parseDate(formData.get("inputAt"));

  let amount = parseAmount(formData.get("amount"));
  let amountTunai = parseAmount(formData.get("amountTunai"));
  let amountTransfer = parseAmount(formData.get("amountTransfer"));

  if (paymentMethod === "tunai") {
    amountTunai = amount;
    amountTransfer = 0;
  } else if (paymentMethod === "transfer") {
    amountTransfer = amount;
    amountTunai = 0;
  } else if (paymentMethod === "gabungan") {
    amount = amountTunai + amountTransfer;
  }

  if (!description || amount <= 0) {
    throw new Error("Deskripsi dan nominal wajib diisi");
  }

  return {
    category,
    type: "keluar" as const,
    amount,
    amount_tunai: amountTunai,
    amount_transfer: amountTransfer,
    payment_method: paymentMethod,
    description,
    reference,
    occurred_at: occurredAt,
    input_at: inputAt,
  };
}

function revalidateFinance() {
  revalidatePath("/kas-keluar");
  revalidatePath("/keuangan");
  revalidatePath("/dashboard");
  revalidatePath("/bagi-hasil");
}

export async function createKasKeluarEntry(formData: FormData) {
  await requireFinanceMutate();
  await createFinance(parseKasKeluarForm(formData));
  revalidateFinance();
}

export async function updateKasKeluarEntry(formData: FormData) {
  await requireFinanceMutate();
  const id = String(formData.get("id") ?? "").trim();
  if (!id) throw new Error("ID transaksi tidak ditemukan");

  await updateFinance(id, parseKasKeluarForm(formData));
  revalidateFinance();
}

export async function deleteKasKeluarEntry(id: string) {
  await requireFinanceMutate();
  await deleteFinance(id);
  revalidateFinance();
}
