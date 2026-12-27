"use client";

import { useState } from "react";
import { normalizeAmountInput } from "@/lib/money";

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "onBlur" | "defaultValue"> & {
  defaultValue?: string;
  /** Chamado ao sair do campo, já com o valor completado (ex.: "323,00"). */
  onCommit?: (value: string) => void;
  /** Chamado a cada tecla. */
  onValueChange?: (value: string) => void;
};

export function MoneyInput({ defaultValue = "", onCommit, onValueChange, className = "", ...props }: Props) {
  const [value, setValue] = useState(defaultValue);
  return (
    <div className="relative">
      <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted">R$</span>
      <input
        {...props}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={value}
        onChange={(e) => {
          const next = e.target.value.replace(/[^\d.,]/g, "");
          setValue(next);
          onValueChange?.(next);
        }}
        onBlur={() => {
          const normalized = normalizeAmountInput(value);
          setValue(normalized);
          onCommit?.(normalized);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && onCommit) e.currentTarget.blur();
        }}
        className={`field tabular pl-10 ${className}`}
      />
    </div>
  );
}
