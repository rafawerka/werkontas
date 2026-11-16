"use client";

import { useActionState } from "react";
import { login, type ActionState } from "../actions";

export default function LoginPage() {
  const [state, action, pending] = useActionState<ActionState, FormData>(login, null);
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <form action={action} className="w-full max-w-sm space-y-4">
        <div className="banknote px-6 pt-10 pb-7">
          <h1 className="font-display text-4xl font-bold tracking-tight">werkontas</h1>
          <p className="mt-2 text-sm banknote-muted">Suas contas, seu dinheiro, num lugar só.</p>
        </div>
        <label htmlFor="password" className="block px-1 pt-2 text-sm font-medium">
          Digite sua senha para entrar
        </label>
        <input
          id="password"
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
