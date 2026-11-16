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
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 backdrop-blur"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {ITEMS.map(({ href, label, Icon }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <li key={href}>
              <Link
                href={href}
                className={`flex flex-col items-center gap-1 py-2.5 text-[10.5px] font-medium ${
                  active ? "text-primary" : "text-muted"
                }`}
              >
                <Icon className="size-6" />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
