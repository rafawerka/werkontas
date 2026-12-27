"use client";

import { useEffect, useState, useTransition } from "react";
import { getPushKey, removePushSubscription, savePushSubscription, sendTestNotice } from "@/app/card-actions";

type Status = "carregando" | "sem-suporte" | "bloqueada" | "desligada" | "ligada";

async function readStatus(): Promise<Status> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "sem-suporte";
  if (Notification.permission === "denied") return "bloqueada";
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ? "ligada" : "desligada";
}

export function Notifications() {
  const [status, setStatus] = useState<Status>("carregando");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    readStatus().then(setStatus, () => setStatus("sem-suporte"));
  }, []);

  function run(task: () => Promise<void>) {
    setMessage(null);
    startTransition(async () => {
      try {
        await task();
      } catch {
        setMessage({ ok: false, text: "Não deu certo neste navegador. Tente de novo ou use o Chrome." });
      }
      setStatus(await readStatus());
    });
  }

  const enable = () =>
    run(async () => {
      if ((await Notification.requestPermission()) !== "granted") return;
      await navigator.serviceWorker.register("/sw.js");
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: await getPushKey(),
      });
      const res = await savePushSubscription(subscription.toJSON());
      if (!res?.ok) {
        await subscription.unsubscribe();
        setMessage({ ok: false, text: res?.message ?? "" });
      }
    });

  const disable = () =>
    run(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      if (!subscription) return;
      await removePushSubscription(subscription.endpoint);
      await subscription.unsubscribe();
    });

  const test = () =>
    run(async () => {
      const res = await sendTestNotice();
      setMessage({ ok: !!res?.ok, text: res?.message ?? "" });
    });

  return (
    <div className="card space-y-3 p-4">
      <p className="text-sm text-muted">
        {status === "sem-suporte"
          ? "Este navegador não recebe avisos. No iPhone, abra o site no Safari, toque em Compartilhar, depois em Adicionar à Tela de Início, e ligue por lá."
          : status === "bloqueada"
            ? "As notificações estão bloqueadas. Libere nas configurações do navegador para este site."
            : "Todo dia de manhã: quanto está a fatura, quando fecha, quando vence e as contas fixas chegando."}
      </p>
      {status === "desligada" && (
        <button type="button" className="btn btn-primary w-full" onClick={enable} disabled={pending}>
          {pending ? "Ligando..." : "Ligar aviso neste aparelho"}
        </button>
      )}
      {status === "ligada" && (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="btn btn-secondary" onClick={test} disabled={pending}>
            Enviar um agora
          </button>
          <button type="button" className="btn btn-secondary" onClick={disable} disabled={pending}>
            Desligar
          </button>
        </div>
      )}
      {message && (
        <p role="status" className={`text-sm ${message.ok ? "text-income" : "text-danger"}`}>
          {message.text}
        </p>
      )}
    </div>
  );
}
