import Link from "next/link";
import type { AccountOption } from "@/lib/queries";
import { SearchIcon } from "./Icons";

/** Busca por GET: o endereço guarda o filtro e o "voltar" do navegador funciona. */
export function TransactionSearch({
  text,
  category,
  accountId,
  categories,
  accounts,
  active,
}: {
  text: string;
  category: string;
  accountId: number | null;
  categories: string[];
  accounts: AccountOption[];
  active: boolean;
}) {
  return (
    <details open={active} className="card group">
      <summary className="flex cursor-pointer items-center gap-2 px-4 py-3 text-sm font-medium">
        <SearchIcon className="size-5 text-muted" />
        Buscar em todos os meses
      </summary>
      <form action="/lancamentos" className="space-y-3 px-4 pb-4">
        <input type="search" name="q" defaultValue={text} placeholder="Nome do lançamento" aria-label="Nome" className="field" />
        <div className="grid grid-cols-2 gap-3">
          <select name="categoria" defaultValue={category} aria-label="Categoria" className="field">
            <option value="">Toda categoria</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select name="conta" defaultValue={accountId ?? ""} aria-label="Conta" className="field">
            <option value="">Toda conta</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex gap-2">
          <button type="submit" className="btn btn-primary flex-1">
            Buscar
          </button>
          {active && (
            <Link href="/lancamentos" className="btn btn-secondary">
              Limpar
            </Link>
          )}
        </div>
      </form>
    </details>
  );
}
