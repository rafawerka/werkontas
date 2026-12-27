import { formatBRL } from "@/lib/money";
import { Tilt } from "./Tilt";

type Props = {
  name: string;
  kind: string;
  value: number;
  /** Troca o texto padrão que explica o valor. */
  label?: string;
};
type Brand = "nubank" | "mercadopago" | null;

/** Reconhece o banco pelo nome da conta, só para escolher o visual do cartão. */
export function brandOf(name: string): Brand {
  const n = name.toLowerCase();
  if (n.includes("nubank") || /^nu\b/.test(n)) return "nubank";
  if (n.includes("mercado pago") || n.includes("mercadopago")) return "mercadopago";
  return null;
}

function Chip() {
  return (
    <span
      aria-hidden
      className="block h-7 w-9 rounded-md border border-black/20 bg-[linear-gradient(135deg,#d9dbe0,#9a9ea8_55%,#c9ccd3)] shadow-inner"
    />
  );
}

export function AccountCard({ name, kind, value, label: customLabel }: Props) {
  const credit = kind === "credito";
  const label = customLabel ?? (credit ? "Gastos do mês" : "Entradas menos saídas");
  const brand = brandOf(name);
  const valueTone = credit ? "" : value < 0 ? "text-expense" : "text-income";

  if (!brand) {
    return (
      <div className="card p-4">
        <p className="truncate font-semibold">{name}</p>
        <p className="text-xs text-muted">{label}</p>
        <p className={`figure mt-3 text-xl font-semibold ${valueTone}`}>{formatBRL(value)}</p>
      </div>
    );
  }

  const onCardTone = credit ? "" : value < 0 ? "text-[#ffc2b8]" : "text-[#b8f0c9]";

  return (
    <Tilt
      className={`isolate flex aspect-[1.75] flex-col justify-between overflow-hidden rounded-2xl p-5 text-white ${
        brand === "nubank"
          ? "bg-[#820ad1] shadow-[0_14px_30px_-14px_#820ad1]"
          : "bg-[linear-gradient(150deg,#3a3d46,#1d1f25_60%,#2a2c33)] shadow-[0_14px_30px_-14px_#000]"
      }`}
      aria-label={`${name}: ${label}, ${formatBRL(value)}`}
    >
      {brand === "mercadopago" && (
        <span
          aria-hidden
          className="pointer-events-none absolute -top-3 right-2 -z-10 font-display text-[4.2rem] leading-[0.82] font-bold tracking-tight text-transparent select-none [-webkit-text-stroke:1px_rgb(255_255_255/0.11)]"
        >
          MER
          <br />
          CADO
          <br />
          PAGO
        </span>
      )}

      <div className="flex items-start justify-between">
        {brand === "nubank" ? (
          <span className="font-display text-[2.6rem] leading-[0.7] font-bold tracking-tighter">nu</span>
        ) : (
          <Chip />
        )}
        <span className="text-xs font-medium text-white/75">{credit ? "crédito" : "débito"}</span>
      </div>

      <div>
        <p className="text-xs text-white/70">{label}</p>
        <p className={`figure text-[1.75rem] leading-tight font-semibold ${onCardTone}`}>{formatBRL(value)}</p>
        <p className="mt-0.5 truncate text-sm text-white/80">{name}</p>
      </div>
    </Tilt>
  );
}
