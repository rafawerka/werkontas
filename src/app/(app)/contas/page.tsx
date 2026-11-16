import { logout } from "@/app/actions";
import { AccountsManager } from "@/components/AccountsManager";
import { ImportPanel } from "@/components/ImportPanel";
import { LogOutIcon } from "@/components/Icons";
import { PluggyPanel } from "@/components/PluggyPanel";
import { isPluggyConfigured } from "@/lib/pluggy/client";
import { getAccounts, getPluggyItems } from "@/lib/queries";

// Sincronizar pode levar alguns segundos.
export const maxDuration = 60;

export default async function AccountsPage() {
  const [accounts, items] = await Promise.all([getAccounts(), getPluggyItems()]);
  const options = accounts.map(({ id, name, kind }) => ({ id, name, kind }));

  return (
    <div className="space-y-6">
      <h1 className="pt-2 text-xl font-semibold">Contas</h1>

      <section className="space-y-2">
        <h2 className="px-1 text-sm font-semibold text-muted">Suas contas</h2>
        <AccountsManager accounts={accounts} />
      </section>

      <section className="space-y-2">
        <h2 className="px-1 text-sm font-semibold text-muted">Conexão com o banco (Open Finance)</h2>
        <PluggyPanel configured={isPluggyConfigured()} items={items} />
      </section>

      <section className="space-y-2">
        <h2 className="px-1 text-sm font-semibold text-muted">Importar arquivo</h2>
        <ImportPanel accounts={options} />
      </section>

      <form action={logout}>
        <button type="submit" className="btn btn-secondary w-full">
          <LogOutIcon className="size-[18px]" />
          Sair
        </button>
      </form>
    </div>
  );
}
