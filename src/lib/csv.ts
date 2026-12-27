/** Célula de CSV. Textos que o Excel leria como fórmula ganham um apóstrofo. */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** CSV com ";" e BOM, que o Excel em português abre direto. */
export function toCsv(header: string[], rows: string[][]): string {
  return "\uFEFF" + [header, ...rows].map((r) => r.join(";")).join("\r\n") + "\r\n";
}
