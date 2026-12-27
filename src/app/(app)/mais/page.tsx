import Link from "next/link";
import { logout } from "@/app/actions";
import { CartIcon, ChevronRightIcon, FlameIcon, LogOutIcon, NoteIcon, WalletIcon } from "@/components/Icons";

const LINKS = [
  { href: "/habitos", label: "Hábitos", text: "O que você quer fazer todo dia, com sequência", Icon: FlameIcon },
  { href: "/listas", label: "Listas", text: "Mercado, mala de viagem, o que precisar", Icon: CartIcon },
  { href: "/notas", label: "Notas", text: "Ideias e coisas para não esquecer", Icon: NoteIcon },
  { href: "/contas", label: "Contas e ajustes", text: "Banco, importação, categorias e planilha", Icon: WalletIcon },
];

export default function MorePage() {
  return (
    <div className="space-y-4">
      <h1 className="page-title px-1">Mais</h1>
      <ul className="card divide-y divide-border">
        {LINKS.map(({ href, label, text, Icon }) => (
          <li key={href}>
            <Link href={href} className="flex items-center gap-4 px-4 py-4 hover:bg-surface-2/50">
              <Icon className="size-6 shrink-0 text-primary" />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{label}</span>
                <span className="block text-sm text-muted">{text}</span>
              </span>
              <ChevronRightIcon className="size-5 shrink-0 text-muted" />
            </Link>
          </li>
        ))}
      </ul>
      <form action={logout}>
        <button type="submit" className="btn btn-secondary w-full">
          <LogOutIcon className="size-[18px]" />
          Sair
        </button>
      </form>
    </div>
  );
}
