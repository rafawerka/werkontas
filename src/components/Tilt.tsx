"use client";

import { useRef } from "react";

const MAX_DEG = 9;

/**
 * Relevo 3D: o cartão inclina seguindo o mouse, com um reflexo de luz.
 * Só com mouse (sem efeito no toque) e desligado com "reduzir movimento".
 */
export function Tilt({
  className = "",
  children,
  ...rest
}: { className?: string; children: React.ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null);
  const frame = useRef(0);

  function enabled() {
    return (
      window.matchMedia("(hover: hover) and (pointer: fine)").matches &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const el = ref.current;
    if (!el || e.pointerType !== "mouse" || !enabled()) return;
    const { clientX, clientY } = e;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const r = el.getBoundingClientRect();
      const x = (clientX - r.left) / r.width; // 0..1
      const y = (clientY - r.top) / r.height;
      el.style.setProperty("--ry", `${(x - 0.5) * 2 * MAX_DEG}deg`);
      el.style.setProperty("--rx", `${(0.5 - y) * 2 * MAX_DEG}deg`);
      el.style.setProperty("--gx", `${x * 100}%`);
      el.style.setProperty("--gy", `${y * 100}%`);
      el.dataset.tilting = "";
    });
  }

  function onPointerLeave() {
    const el = ref.current;
    if (!el) return;
    cancelAnimationFrame(frame.current);
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
    delete el.dataset.tilting;
  }

  return (
    <div ref={ref} onPointerMove={onPointerMove} onPointerLeave={onPointerLeave} className={`tilt ${className}`} {...rest}>
      {children}
      <span aria-hidden className="tilt-glare" />
    </div>
  );
}
