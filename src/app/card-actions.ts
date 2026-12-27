"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import type { ActionState } from "./actions";
import { getDailyNotice } from "@/lib/card-queries";
import { getDb, schema } from "@/lib/db";
import { getPushPublicKey, sendPush } from "@/lib/push";
import { requireSession } from "@/lib/session";

const { accounts, cardBills, pushSubscriptions } = schema;
const dayField = z.coerce.number().int("Dia inválido.").min(1, "Dia inválido.").max(31, "Dia inválido.");
const idField = z.coerce.number().int().positive();
const fail = (message: string): ActionState => ({ ok: false, message });

export async function saveCardDays(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = z
    .object({ id: idField, closingDay: dayField, dueDay: dayField })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const { id, closingDay, dueDay } = parsed.data;
  if (closingDay === dueDay) return fail("O fechamento e o vencimento são em dias diferentes.");
  const db = await getDb();
  await db
    .update(accounts)
    .set({ closingDay, dueDay })
    .where(and(eq(accounts.id, id), eq(accounts.kind, "credito")));
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function setCardBillPaid(accountId: number, dueMonth: string, paid: boolean): Promise<ActionState> {
  await requireSession();
  const parsed = z
    .object({ accountId: idField, dueMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/), paid: z.boolean() })
    .safeParse({ accountId, dueMonth, paid });
  if (!parsed.success) return fail("Fatura inválida.");
  const db = await getDb();
  await db
    .insert(cardBills)
    .values(parsed.data)
    .onConflictDoUpdate({ target: [cardBills.accountId, cardBills.dueMonth], set: { paid } });
  revalidatePath("/", "layout");
  return { ok: true };
}

// ---------- Notificações ----------

export async function getPushKey(): Promise<string> {
  await requireSession();
  return getPushPublicKey();
}

const subscriptionSchema = z.object({
  endpoint: z.url({ protocol: /^https$/ }).max(1000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

export async function savePushSubscription(input: unknown): Promise<ActionState> {
  await requireSession();
  const parsed = subscriptionSchema.safeParse(input);
  if (!parsed.success) return fail("O navegador não informou um endereço de notificação válido.");
  const { endpoint, keys } = parsed.data;
  const db = await getDb();
  await db
    .insert(pushSubscriptions)
    .values({ endpoint, ...keys })
    .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: keys });
  return { ok: true };
}

export async function removePushSubscription(endpoint: string): Promise<ActionState> {
  await requireSession();
  const db = await getDb();
  await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, z.string().parse(endpoint)));
  return { ok: true };
}

/** Manda agora o mesmo aviso que chega todo dia. */
export async function sendTestNotice(): Promise<ActionState> {
  await requireSession();
  const notice = (await getDailyNotice()) ?? {
    title: "Notificações ligadas",
    body: "Informe os dias da fatura no cartão para receber o aviso diário.",
  };
  const { sent } = await sendPush(notice, "/fatura");
  return sent > 0 ? { ok: true, message: "Aviso enviado." } : fail("Não consegui enviar. Desligue e ligue de novo.");
}
