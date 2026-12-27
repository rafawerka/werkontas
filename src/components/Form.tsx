"use client";

import { useActionState, useEffect, useOptimistic, useState, useTransition } from "react";
import type { ActionState } from "@/app/actions";
import { REPEAT_LABELS, REPEATS } from "@/lib/schedule";
import { ConfirmDialog, Sheet } from "./Dialogs";
import { CheckIcon } from "./Icons";

type FormAction = (prev: ActionState, formData: FormData) => Promise<ActionState>;

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-sm text-muted">{label}</span>
      {children}
    </label>
  );
}

/** Formulário em painel: fecha sozinho quando salva e pode ter "Excluir". */
export function FormSheet({
  title,
  id,
  action,
  onClose,
  submitLabel = "Salvar",
  remove,
  children,
}: {
  title: string;
  id?: number;
  action: FormAction;
  onClose: () => void;
  submitLabel?: string;
  remove?: { question: string; message: string; run: () => Promise<ActionState> };
  children: React.ReactNode;
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(action, null);
  const [confirming, setConfirming] = useState(false);
  const [removing, startRemoving] = useTransition();

  useEffect(() => {
    if (state?.ok) onClose();
  }, [state, onClose]);

  if (confirming && remove) {
    return (
      <ConfirmDialog
        title={remove.question}
        message={remove.message}
        pending={removing}
        onCancel={() => setConfirming(false)}
        onConfirm={() =>
          startRemoving(async () => {
            await remove.run();
            onClose();
          })
        }
      />
    );
  }

  return (
    <Sheet title={title} onClose={onClose}>
      {/* onSubmit (em vez de action) mantém o que foi digitado quando o servidor recusa. */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          startRemoving(() => formAction(data));
        }}
        className="space-y-4"
      >
        {id !== undefined && <input type="hidden" name="id" value={id} />}
        {children}
        {state && !state.ok && (
          <p role="alert" className="text-sm text-danger">
            {state.message}
          </p>
        )}
        <div className={`grid gap-2 ${remove ? "grid-cols-[auto_1fr]" : ""}`}>
          {remove && (
            <button type="button" className="btn btn-secondary text-danger" onClick={() => setConfirming(true)}>
              Excluir
            </button>
          )}
          <button type="submit" className="btn btn-primary" disabled={pending}>
            {pending ? "Salvando..." : submitLabel}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

export function RepeatSelect({ defaultValue }: { defaultValue?: string | null }) {
  return (
    <select name="repeat" defaultValue={defaultValue ?? ""} className="field">
      <option value="">Não repete</option>
      {REPEATS.map((r) => (
        <option key={r} value={r}>
          {REPEAT_LABELS[r]}
        </option>
      ))}
    </select>
  );
}

/** Botão de marcar/desmarcar que responde na hora, sem esperar o servidor. */
export function CheckButton({
  checked,
  label,
  onToggle,
  round = false,
}: {
  checked: boolean;
  label: string;
  onToggle: (next: boolean) => Promise<ActionState>;
  round?: boolean;
}) {
  const [optimistic, setOptimistic] = useOptimistic(checked);
  const [, startTransition] = useTransition();
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={optimistic}
      aria-label={label}
      onClick={() =>
        startTransition(async () => {
          setOptimistic(!optimistic);
          await onToggle(!optimistic);
        })
      }
      className="group grid size-11 shrink-0 place-items-center"
    >
      <span
        className={`grid size-6 place-items-center border-2 transition-colors ${round ? "rounded-full" : "rounded-lg"} ${
          optimistic ? "border-primary bg-primary text-primary-fg" : "border-muted/50 group-hover:border-primary"
        }`}
      >
        {optimistic && <CheckIcon className="size-4 stroke-[3]" />}
      </span>
    </button>
  );
}
