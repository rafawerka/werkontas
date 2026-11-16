"use client";

import { useActionState } from "react";
import { Wordmark } from "@/components/AppHeader";
import { ThemeToggle } from "@/components/ThemeToggle";
import { login, type ActionState } from "../actions";

export default function LoginPage() {
  const [state, action, pending] = useActionState<ActionState, FormData>(login, null);
  return (
    <main className="relative grid min-h-dvh place-items-center p-4">
      <div className="absolute top-4 right-4" style={{ marginTop: "env(safe-area-inset-top)" }}>
        <ThemeToggle />
      </div>
      <form action={action} className="w-full max-w-sm space-y-4">
        <div className="pb-6">
          <h1>
            <Wordmark className="text-[2.6rem]" />
          </h1>
          <p className="mt-3 text-sm text-muted">Suas contas, seu dinheiro, num lugar só.</p>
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
