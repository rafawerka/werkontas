// Usa apenas Web Crypto para funcionar tanto no proxy quanto no servidor.

export const SESSION_COOKIE = "mf_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 365; // 1 ano: a senha é pedida uma vez por ano em cada aparelho

const encoder = new TextEncoder();

function signingKeyMaterial(): string {
  const secret = process.env.SESSION_SECRET;
  const password = process.env.APP_PASSWORD;
  if (!secret || secret.length < 16) throw new Error("SESSION_SECRET ausente ou curta (mínimo 16 caracteres).");
  if (!password) throw new Error("APP_PASSWORD não configurada.");
  // Incluir a senha faz com que trocar a senha encerre as sessões antigas.
  return `${secret}:${password}`;
}

function toBase64Url(buf: ArrayBuffer): string {
  let bin = "";
  for (const b of new Uint8Array(buf)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function hmac(data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(signingKeyMaterial()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return toBase64Url(await crypto.subtle.sign("HMAC", key, encoder.encode(data)));
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function createSessionToken(): Promise<string> {
  const payload = String(Date.now() + SESSION_MAX_AGE * 1000);
  return `${payload}.${await hmac(payload)}`;
}

export async function verifySessionToken(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return false;
  try {
    if (!safeEqual(sig, await hmac(payload))) return false;
  } catch {
    return false;
  }
  return Number(payload) > Date.now();
}

export async function checkPassword(input: string): Promise<boolean> {
  const expected = process.env.APP_PASSWORD;
  if (!expected) return false;
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(input)),
    crypto.subtle.digest("SHA-256", encoder.encode(expected)),
  ]);
  return safeEqual(toBase64Url(a), toBase64Url(b));
}
