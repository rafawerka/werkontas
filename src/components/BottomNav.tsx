"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { CalendarIcon, MoreIcon, TaskIcon, TodayIcon, WalletIcon } from "./Icons";

const MONEY = [
  { href: "/dinheiro", label: "Resumo" },
  { href: "/lancamentos", label: "Lançamentos" },
  { href: "/fatura", label: "Fatura" },
  { href: "/fixas", label: "Fixas" },
  { href: "/orcamento", label: "Orçamento" },
  { href: "/metas", label: "Metas" },
  { href: "/analise", label: "Análise" },
  { href: "/categorizar", label: "Categorizar" },
  { href: "/contas", label: "Contas" },
];

const ITEMS = [
  { href: "/", label: "Hoje", Icon: TodayIcon, paths: ["/"] },
  { href: "/dinheiro", label: "Dinheiro", Icon: WalletIcon, paths: MONEY.map((m) => m.href) },
  { href: "/tarefas", label: "Tarefas", Icon: TaskIcon, paths: ["/tarefas"] },
  { href: "/agenda", label: "Agenda", Icon: CalendarIcon, paths: ["/agenda"] },
  { href: "/mais", label: "Mais", Icon: MoreIcon, paths: ["/mais", "/habitos", "/notas", "/listas"] },
];

export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Principal"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/90 backdrop-blur-md"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5 sm:max-w-2xl">
        {ITEMS.map(({ href, label, Icon, paths }) => {
          const active = paths.includes(pathname);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`relative flex flex-col items-center gap-1 pt-3 pb-2.5 text-[11px] transition-colors ${
                  active ? "font-semibold text-primary" : "font-medium text-muted hover:text-text"
                }`}
              >
                <span
                  aria-hidden
                  className={`absolute top-0 h-[3px] w-8 rounded-b-full bg-primary transition-opacity ${
                    active ? "opacity-100" : "opacity-0"
                  }`}
                />
                <Icon className={`size-6 ${active ? "stroke-[2.25]" : ""}`} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Abas da parte de dinheiro; some nas outras telas. */
export function MoneyNav() {
  const pathname = usePathname();
  const activeRef = useRef<HTMLAnchorElement>(null);
  const visible = MONEY.some((m) => m.href === pathname);

  // Traz a aba atual para dentro da tela no celular, sem rolar a página.
  useEffect(() => {
    const el = activeRef.current;
    const box = el?.closest("ul");
    if (el && box) box.scrollLeft = el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2;
  }, [pathname]);

  if (!visible) return null;
  return (
    <nav aria-label="Dinheiro" className="mx-auto w-full max-w-lg sm:max-w-2xl">
      <ul className="no-scrollbar relative flex gap-1.5 overflow-x-auto px-4 pt-3 sm:px-6">
        {MONEY.map(({ href, label }) => {
          const active = href === pathname;
          return (
            <li key={href}>
              <Link
                ref={active ? activeRef : undefined}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`block rounded-full px-3.5 py-2 text-sm whitespace-nowrap ${
                  active ? "bg-primary font-semibold text-primary-fg" : "bg-surface-2 font-medium text-muted hover:text-text"
                }`}
              >
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
