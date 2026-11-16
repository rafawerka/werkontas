"use client";

import { useActionState } from "react";
import { login, type ActionState } from "../actions";

export default function LoginPage() {
  const [state, action, pending] = useActionState<ActionState, FormData>(login, null);
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <form action={action} className="card w-full max-w-sm space-y-4 p-6">
        <div>
          <h1 className="text-xl font-semibold">werkontas</h1>
          <p className="text-sm text-muted">Digite sua senha para entrar.</p>
        </div>
        <input
          type="password"
          name="password"
          required
          autoFocus
          autoComplete="current-password"
          placeholder="Senha"
          className="field"
        />
        {state && !state.ok && <p className="text-sm text-danger">{state.message}</p>}
        <button type="submit" className="btn btn-primary w-full" disabled={pending}>
          {pending ? "Entrando..." : "Entrar"}
        </button>
      </form>
    </main>
  );
}
