"use client";

import { useActionState } from "react";
import { renameAccount, type ActionState } from "@/app/actions";
import type { Account } from "@/lib/db/schema";

function AccountRow({ account }: { account: Pick<Account, "id" | "name" | "kind" | "pluggyAccountId"> }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(renameAccount, null);
  return (
    <li className="p-4">
      <form action={action} className="space-y-2">
        <input type="hidden" name="id" value={account.id} />
        <div className="flex items-center justify-between text-xs text-muted">
          <span>{account.kind === "credito" ? "Cartão de crédito" : "Conta (débito)"}</span>
          {account.pluggyAccountId && <span className="text-primary">Conectada ao banco</span>}
        </div>
        <div className="flex gap-2">
          <input name="name" defaultValue={account.name} required maxLength={60} className="field" aria-label="Nome da conta" />
          <button type="submit" className="btn btn-secondary shrink-0" disabled={pending}>
            Salvar
          </button>
        </div>
        {state?.message && <p className={`text-xs ${state.ok ? "text-income" : "text-danger"}`}>{state.message}</p>}
      </form>
    </li>
  );
}

export function AccountsManager({ accounts }: { accounts: Pick<Account, "id" | "name" | "kind" | "pluggyAccountId">[] }) {
  return (
    <ul className="card divide-y divide-border">
      {accounts.map((a) => (
        <AccountRow key={a.id} account={a} />
      ))}
    </ul>
  );
}
