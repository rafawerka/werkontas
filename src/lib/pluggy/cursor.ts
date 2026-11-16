/** `next` do /v2/transactions pode vir como cursor ou como URL com o parâmetro `after`. */
export function nextCursor(next: string | null | undefined): string | null {
  if (!next) return null;
  if (next.includes("after=")) {
    return new URL(next, "https://api.pluggy.ai").searchParams.get("after");
  }
  return next;
}
