import { logout } from "@/app/actions";
import { CategoryManager } from "@/components/CategoryManager";
import { AccountsManager } from "@/components/AccountsManager";
import { ImportPanel } from "@/components/ImportPanel";
import { DownloadIcon, LogOutIcon } from "@/components/Icons";
import { PluggyPanel } from "@/components/PluggyPanel";
import { listCustomCategories } from "@/lib/category-store";
import { isPluggyConfigured } from "@/lib/pluggy/client";
import { getAccounts, getPluggyItems } from "@/lib/queries";

// Sincronizar pode levar alguns segundos.
export const maxDuration = 60;

export default async function AccountsPage() {
  const [accounts, items, categories] = await Promise.all([getAccounts(), getPluggyItems(), listCustomCategories()]);
  const options = accounts.map(({ id, name, kind }) => ({ id, name, kind }));

  return (
    <div className="space-y-6">
      <h1 className="page-title px-1 pt-2">Contas</h1>

      <section className="space-y-2">
        <h2 className="section-title">Suas contas</h2>
        <AccountsManager accounts={accounts} />
      </section>

      <section className="space-y-2">
        <h2 className="section-title">Conexão com o banco (Open Finance)</h2>
        <PluggyPanel configured={isPluggyConfigured()} items={items} />
      </section>

      <section className="space-y-2">
        <h2 className="section-title">Importar arquivo</h2>
        <ImportPanel accounts={options} />
      </section>

      <section className="space-y-2">
        <h2 className="section-title">Suas categorias</h2>
        <CategoryManager categories={categories} />
      </section>

      <section className="space-y-2">
        <h2 className="section-title">Baixar seus lançamentos</h2>
        <div className="card space-y-3 p-4">
          <p className="text-sm text-muted">Uma planilha (CSV) com tudo o que está no app. Serve também de cópia de segurança.</p>
          <a href="/api/exportar" download className="btn btn-secondary w-full">
            <DownloadIcon className="size-[18px]" />
            Baixar planilha
          </a>
        </div>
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
