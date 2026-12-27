import "server-only";
import { eq } from "drizzle-orm";
import { generateVAPIDKeys, sendNotification } from "web-push";
import type { DailyNotice } from "./card";
import { getDb, schema } from "./db";

const { pushSubscriptions, settings } = schema;
const KEYS = "vapid";

type VapidKeys = { publicKey: string; privateKey: string };

export async function getSetting(key: string): Promise<string | null> {
  const db = await getDb();
  const [row] = await db.select().from(settings).where(eq(settings.key, key));
  return row?.value ?? null;
}

export async function setSetting(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
}

/** Chaves que identificam o app nas notificações. Criadas sozinhas no primeiro uso. */
async function vapidKeys(): Promise<VapidKeys> {
  const saved = await getSetting(KEYS);
  if (saved) return JSON.parse(saved) as VapidKeys;
  const db = await getDb();
  await db.insert(settings).values({ key: KEYS, value: JSON.stringify(generateVAPIDKeys()) }).onConflictDoNothing();
  // Lê de novo: se dois pedidos chegaram juntos, vale a primeira chave gravada.
  return JSON.parse((await getSetting(KEYS))!) as VapidKeys;
}

export async function getPushPublicKey(): Promise<string> {
  return (await vapidKeys()).publicKey;
}

/** Envia para todos os aparelhos. Os que não existem mais são esquecidos. */
export async function sendPush(notice: DailyNotice, url: string): Promise<{ sent: number; failed: number }> {
  const db = await getDb();
  const [keys, devices] = await Promise.all([vapidKeys(), db.select().from(pushSubscriptions)]);
  const site = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const vapidDetails = { subject: site ? `https://${site}` : "https://example.com", ...keys };
  const results = await Promise.all(
    devices.map(async (d) => {
      try {
        await sendNotification(
          { endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } },
          JSON.stringify({ ...notice, url }),
          { vapidDetails, TTL: 12 * 3600, timeout: 10_000 },
        );
        return true;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, d.endpoint));
        } else {
          console.error("Falha ao enviar notificação:", status ?? err);
        }
        return false;
      }
    }),
  );
  const sent = results.filter(Boolean).length;
  return { sent, failed: results.length - sent };
}
