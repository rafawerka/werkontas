import { NextResponse } from "next/server";
import { isPluggyConfigured } from "@/lib/pluggy/client";
import { syncAllItems } from "@/lib/pluggy/sync";
import { postDueRecurring } from "@/lib/recurring";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Chamado pelo Vercel Cron, que envia "Authorization: Bearer <CRON_SECRET>".
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  if (!isPluggyConfigured()) {
    await postDueRecurring();
    return NextResponse.json({ skipped: "Pluggy não configurada." });
  }
  const result = await syncAllItems();
  // Depois do banco: assim uma conta fixa que ele já trouxe não é lançada de novo.
  await postDueRecurring();
  return NextResponse.json(result, { status: result.errors.length ? 207 : 200 });
}
