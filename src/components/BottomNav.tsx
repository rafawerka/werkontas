"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { HomeIcon, ListIcon, TagIcon, TargetIcon, WalletIcon } from "./Icons";

const ITEMS = [
  { href: "/", label: "Início", Icon: HomeIcon },
  { href: "/lancamentos", label: "Lançamentos", Icon: ListIcon },
  { href: "/categorizar", label: "Categorizar", Icon: TagIcon },
  { href: "/orcamento", label: "Orçamento", Icon: TargetIcon },
  { href: "/contas", label: "Contas", Icon: WalletIcon },
];

export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/90 backdrop-blur-md"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5 sm:max-w-2xl">
        {ITEMS.map(({ href, label, Icon }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`relative flex flex-col items-center gap-1 pt-3 pb-2.5 text-[10.5px] transition-colors ${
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
