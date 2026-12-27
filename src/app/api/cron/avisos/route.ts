import { NextResponse } from "next/server";
import { getDailyNotice } from "@/lib/card-queries";
import { todayISO } from "@/lib/dates";
import { getSetting, sendPush, setSetting } from "@/lib/push";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Chamado pelo Vercel Cron todo dia, depois da sincronização com o banco.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  const today = todayISO();
  // A Vercel pode chamar mais de uma vez; o aviso sai uma vez por dia.
  if ((await getSetting("ultimo-aviso")) === today) return NextResponse.json({ skipped: "Já enviado hoje." });
  const notice = await getDailyNotice();
  if (!notice) return NextResponse.json({ skipped: "Nada para avisar." });
  const result = await sendPush(notice, "/fatura");
  if (result.sent > 0) await setSetting("ultimo-aviso", today);
  return NextResponse.json(result, { status: result.failed ? 207 : 200 });
}
