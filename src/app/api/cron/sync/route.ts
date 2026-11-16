import { NextResponse } from "next/server";
import { isPluggyConfigured } from "@/lib/pluggy/client";
import { syncAllItems } from "@/lib/pluggy/sync";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Chamado pelo Vercel Cron, que envia "Authorization: Bearer <CRON_SECRET>".
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  if (!isPluggyConfigured()) {
    return NextResponse.json({ skipped: "Pluggy não configurada." });
  }
  const result = await syncAllItems();
  return NextResponse.json(result, { status: result.errors.length ? 207 : 200 });
}
