"use client";

import dynamic from "next/dynamic";
import { useState, useTransition } from "react";
import { getPluggyConnectToken, registerPluggyItem, removePluggyItem, syncNow } from "@/app/actions";
import { formatDateTime } from "@/lib/dates";
import { ConfirmDialog } from "./Dialogs";
import { LinkIcon, RefreshIcon } from "./Icons";

type PluggyConnectProps = {
  connectToken: string;
  updateItem?: string;
  connectorIds?: number[];
  includeSandbox?: boolean;
  onSuccess: (data: { item: { id: string } }) => void;
  onError: (error: { message?: string }) => void;
  onClose: () => void;
};

// O widget usa `window`, então só carrega no navegador.
const PluggyConnect = dynamic(
  () =>
    import("react-pluggy-connect").then(
      (m) => m.PluggyConnect as unknown as React.ComponentType<PluggyConnectProps>,
    ),
  { ssr: false },
);

type Item = {
  id: string;
  connectorName: string | null;
  status: string | null;
  lastSyncAt: Date | null;
  lastError: string | null;
};

const STATUS_LABEL: Record<string, string> = {
  UPDATED: "Atualizada",
  UPDATING: "Atualizando",
  LOGIN_ERROR: "Erro de login, reconecte",
  OUTDATED: "Desatualizada, reconecte",
  WAITING_USER_INPUT: "Aguardando confirmação",
};

export function PluggyPanel({ configured, items }: { configured: boolean; items: Item[] }) {
  const [widget, setWidget] = useState<{ token: string; connectorId: number | null; updateItem?: string } | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [removing, setRemoving] = useState<Item | null>(null);
  const [pending, startTransition] = useTransition();

  if (!configured) {
    return (
      <div className="card space-y-2 p-4 text-sm text-muted">
        <p>Falta ligar o app à sua conta da Pluggy, o serviço gratuito que lê seus bancos pelo Open Finance.</p>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Em meu.pluggy.ai, crie sua conta e autorize o Nubank e o Mercado Pago.</li>
          <li>Abra Acesso à API, ative e escolha as duas conexões.</li>
          <li>Copie o Client ID e o Client Secret para PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET no servidor.</li>
          <li>Reinicie o app e cole aqui o itemId de cada banco.</li>
        </ol>
      </div>
    );
  }

  function openWidget(updateItem?: string) {
    setMessage(null);
    startTransition(async () => {
      const res = await getPluggyConnectToken(updateItem);
      if (res.ok) setWidget({ token: res.token, connectorId: res.connectorId, updateItem });
      else setMessage({ ok: false, text: res.message });
    });
  }

  function onConnected(itemId: string) {
    setWidget(null);
    setMessage({ ok: true, text: "Conectado. Buscando lançamentos..." });
    startTransition(async () => {
      const res = await registerPluggyItem(itemId);
      setMessage({ ok: !!res?.ok, text: res?.message ?? "" });
    });
  }

  function sync() {
    setMessage(null);
    startTransition(async () => {
      const res = await syncNow();
      setMessage({ ok: !!res?.ok, text: res?.message ?? "" });
    });
  }

  function remove() {
    if (!removing) return;
    startTransition(async () => {
      await removePluggyItem(removing.id);
      setRemoving(null);
    });
  }

  return (
    <div className="space-y-3">
      {items.length > 0 && (
        <ul className="card divide-y divide-border">
          {items.map((item) => {
            const needsReconnect = item.status === "LOGIN_ERROR" || item.status === "OUTDATED";
            return (
              <li key={item.id} className="space-y-1 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium">{item.connectorName ?? "Conexão"}</p>
                  <span className={`text-xs ${needsReconnect || item.lastError ? "text-danger" : "text-muted"}`}>
                    {STATUS_LABEL[item.status ?? ""] ?? item.status ?? ""}
                  </span>
                </div>
                <p className="text-xs text-muted">Última sincronização: {formatDateTime(item.lastSyncAt)}</p>
                {item.lastError && <p className="text-xs break-words text-danger">{item.lastError}</p>}
                <div className="flex gap-4 pt-1 text-sm">
                  {needsReconnect && (
                    // No MeuPluggy a autorização (válida por 1 ano) só se renova com uma nova conexão.
                    <button type="button" className="font-semibold text-primary" onClick={() => openWidget()} disabled={pending}>
                      Reconectar
                    </button>
                  )}
                  <button type="button" className="text-muted hover:text-danger" onClick={() => setRemoving(item)}>
                    Remover
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn btn-primary" onClick={() => openWidget()} disabled={pending}>
          <LinkIcon className="size-[18px]" />
          Conectar banco
        </button>
        <button type="button" className="btn btn-secondary" onClick={sync} disabled={pending || items.length === 0}>
          <RefreshIcon className={`size-[18px] ${pending ? "animate-spin" : ""}`} />
          Sincronizar agora
        </button>
      </div>

      <details open={items.length < 2} className="card p-4 text-sm">
        <summary className="cursor-pointer font-medium">Conectar pelo itemId do Meu Pluggy</summary>
        <form
          className="mt-3 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            const id = new FormData(e.currentTarget).get("itemId");
            if (typeof id === "string" && id.trim()) onConnected(id.trim());
          }}
        >
          <p className="text-xs text-muted">
            Em meu.pluggy.ai, abra Acesso à API e copie o itemId de cada banco. Adicione um de cada vez.
          </p>
          <div className="flex gap-2">
            <input name="itemId" placeholder="itemId" autoComplete="off" className="field font-mono text-sm" />
            <button type="submit" className="btn btn-secondary shrink-0" disabled={pending}>
              Adicionar
            </button>
          </div>
        </form>
      </details>

      {message && <p className={`text-sm ${message.ok ? "text-income" : "text-danger"}`}>{message.text}</p>}

      {widget && (
        <PluggyConnect
          connectToken={widget.token}
          updateItem={widget.updateItem}
          connectorIds={widget.connectorId ? [widget.connectorId] : undefined}
          includeSandbox={process.env.NEXT_PUBLIC_PLUGGY_SANDBOX === "true"}
          onSuccess={(data) => onConnected(data.item.id)}
          onError={(err) => setMessage({ ok: false, text: err?.message ?? "Erro ao conectar." })}
          onClose={() => setWidget(null)}
        />
      )}

      {removing && (
        <ConfirmDialog
          title="Remover conexão?"
          message="A sincronização automática deste banco vai parar. Os lançamentos já importados continuam salvos."
          confirmLabel="Remover"
          pending={pending}
          onConfirm={remove}
          onCancel={() => setRemoving(null)}
        />
      )}
    </div>
  );
}
